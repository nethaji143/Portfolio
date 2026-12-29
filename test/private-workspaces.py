"""Disposable localhost app only. Point SMTP to 127.0.0.1:55222 without TLS or authentication."""
import os, re, socketserver, threading, uuid
from playwright.sync_api import sync_playwright

messages=[]
class Mail(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b'220 local\r\n')
        for line in self.rfile:
            if line.startswith(b'QUIT'):
                self.wfile.write(b'221 bye\r\n')
                return
            if line.startswith(b'DATA'):
                self.wfile.write(b'354 continue\r\n')
                messages.append(b''.join(iter(self.rfile.readline,b'.\r\n')))
            self.wfile.write(b'250 OK\r\n')

socketserver.TCPServer.allow_reuse_address=True
server=socketserver.TCPServer(('127.0.0.1',55222),Mail)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:8080'
password='test-'+uuid.uuid4().hex
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu'])
    errors=[]
    def page():
        p=browser.new_page(viewport={'width':390,'height':844})
        p.set_default_timeout(6000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url)
        return p
    def click(p,s):p.get_by_role('button',name=s,exact=True).first.click()
    def account(name):
        p=page()
        click(p,'Create account')
        for k,v in dict(display=name,username=name,email=name+'@example.org',password=password).items():
            p.fill('#register [name='+k+']',v)
        click(p,'Send verification code')
        p.get_by_text('Check your email',exact=False).wait_for()
        p.fill('#register [name=code]',re.search(rb'code is (\d+)',messages[-1]).group(1).decode())
        click(p,'Verify and sign in')
        click(p,'Start my planner')
        click(p,'Workspace')
        p.get_by_text('Share my data',exact=True).wait_for()
        return p
    def call(p,path,status=200,method='GET',data=None):
        t=p.evaluate("sessionStorage.getItem('portfolio_token')")
        r=p.request.fetch(url+'/api/'+path,method=method,data=data,headers={'Authorization':'Bearer '+t})
        assert r.status==status,(path,r.status,r.text()[:200])
        if status==200:return r.json()
    owner,partner=account('alice'),account('bobby')
    a,b=[call(p,'me')['id'] for p in (owner,partner)]
    call(owner,'admin/summary',403)
    call(owner,'login',200,'POST',{'username':'alice@example.org','password':password})
    call(partner,'sharing/'+str(a)+'/NOTES',403)
    owner.fill('[aria-label="Recipient username"]','bobby')
    click(owner,'Select all')
    click(owner,'Generate code')
    code=owner.locator('.metric').inner_text()
    call(owner,'sharing/claim',400,'POST',{'code':code})
    partner.fill('[aria-label="Invitation code"]',code)
    click(partner,'Add to my workspace')
    partner.locator('.card').get_by_role('button',name='Notes',exact=True).click()
    partner.get_by_text('No records',exact=True).wait_for()
    call(partner,'sharing/claim',400,'POST',{'code':code})
    for s in 'PLAN TODAY PORTFOLIO LOANS WELLBEING NOTES'.split():
        call(partner,f'sharing/{a}/{s}')
        call(owner,f'sharing/{b}/{s}',403)
    click(owner,'Refresh access')
    click(owner,'Revoke access')
    owner.get_by_text('Only you have access.',exact=True).wait_for()
    call(partner,f'sharing/{a}/NOTES',403)
    assert owner.evaluate('document.documentElement.scrollWidth<=innerWidth')
    admin=page()
    admin.fill('#loginForm [name=username]','admin')
    admin.fill('#loginForm [name=password]',os.environ['PORTFOLIO_TEST_ADMIN_PASSWORD'])
    click(admin,'Sign in')
    admin.get_by_text('System overview',exact=True).wait_for()
    assert call(admin,'admin/summary')['users']==2
    for path in ['profile','sharing','planner/state','notes','finance/items?scope=family','entries?scope=family']:
        call(admin,path,403)
    assert not errors,errors
    print('PASS registration, email login, recipient binding, all sections, replay, revocation, admin isolation')
    browser.close()
