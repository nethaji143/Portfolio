"""Run with Python Playwright and Chromium. All requests are intercepted locally."""
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'backend/src/main/resources/static'

def intercept(route):
    path = route.request.url.split('localhost/')[1].split('?')[0]
    if path.startswith('api/'):
        data = {'currencies': {}, 'notice': '', 'unvaluedItems': 0} if path.endswith('dashboard') else []
        route.fulfill(json=data)
    elif path in ('', 'life.css') or path.endswith('.js'):
        route.fulfill(path=root / (path or 'index.html'))
    else:
        route.abort()

with sync_playwright() as api:
    browser = api.chromium.launch()
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.route('**/*', intercept)
    page.goto('http://localhost/')
    for width, dark, fixture in [(1280, False, 'sample'), (390, True, 'sample'), (320, False, 'blank')]:
        page.set_viewport_size({'width':width,'height':900})
        page.evaluate("""async ([fixture, dark]) => {
          location.hash = 'overview';
          Life.data = fixture === 'sample' ? sample('Sam', 'INR') : blank();
          Life.data.dark = dark;
          Life.date = addDays(today(), -2); Life.resetOverview(); store.queue = () => {};
          $('app').hidden = false;
          $('login').hidden = true;
          await Life.render();
        }""", [fixture, dark])
        page.wait_for_selector('#ov-quick')
        assert page.locator('.ovWidget').count() == 10
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate("""[...document.querySelectorAll('.ovDashboard button,.ovDashboard .taskCheck')]
          .every(b => !b.offsetWidth || (b.offsetHeight >= 44 && b.offsetWidth >= 44))""")
        if width <= 900:
            page.locator('.ovJump').click()
            assert page.evaluate("document.activeElement.name === 'message'")
            assert page.evaluate("$('ov-assistant').offsetTop > $('ov-notes').offsetTop")
        else:
            assert page.evaluate("$('ov-assistant').offsetTop === $('ov-today').offsetTop")
        page.locator('.ovActions button').first.click()
        page.fill('#dialog input[name=title]', 'Test task')
        page.locator('#dialog button[type=submit]').click()
        page.get_by_text('Test task', exact=True).first.wait_for()
        page.locator('.ovSearch input').fill('Test task')
        page.locator('.ovResults button').first.click()
        page.wait_for_selector('.planTasks')
        assert page.evaluate('Life.date === today()')
        page.locator('.planTasks button').last.click()
        page.wait_for_function("document.querySelector('.planTasks button.on')?.textContent==='Done'")
        assert page.locator('.planTasks').get_by_text('Test task', exact=True).count() == 0
        print(width, fixture, 'passed')
    assert not errors, errors
    browser.close()
