import html, json, sys, pathlib
out=pathlib.Path(sys.argv[1])
rows=[line.split('\t',2) for line in (out/'stages.tsv').read_text().splitlines() if '\t' in line]
details=[]
for file in sorted(out.glob('*-results.json')):
    try:
        for x in json.loads(file.read_text()):
            if isinstance(x,list):status,name=x;error=''
            else:status=x.get('status','?');name=x.get('name','?');error=x.get('error','')
            details.append((file.stem,status,name,error))
    except Exception as e:details.append((file.stem,'BLOCKED','Cannot parse results',str(e)))
def esc(x):return html.escape(str(x))
def tag(x):return '<span class="'+('pass' if x=='PASS' else 'fail' if x=='FAIL' else 'blocked')+'">'+esc(x)+'</span>'
s='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Portfolio QA report</title><style>body{font:16px system-ui,sans-serif;margin:32px auto;padding:0 20px;max-width:1000px;color:#152e2c;background:#f5f8f6}h1{font-size:32px}table{border-collapse:collapse;width:100%;background:white;margin:16px 0 30px}td,th{padding:12px;text-align:left;border-bottom:1px solid #ddd;overflow-wrap:anywhere;vertical-align:top}th{background:#153d37;color:white}.pass{background:#d8f2dc;color:#175824}.fail{background:#ffe2df;color:#9e2622}.blocked{background:#fff0ca;color:#805805}td span{padding:5px 8px;border-radius:6px;font-weight:700}a{color:#176245}</style><h1>Portfolio — Mac QA results</h1><p>Isolated synthetic environment. PASS means the named check actually completed. FAIL or BLOCKED needs review; no release approval is implied.</p>'''
s+='<h2>Execution stages</h2><table><thead><tr><th>Stage</th><th>Result</th><th>Evidence</th></tr></thead><tbody>'
for name,stat,log in rows:
    s+='<tr><td>'+esc(name)+'</td><td>'+tag(stat)+'</td><td>'+('<a href="'+esc(log)+'">'+esc(log)+'</a>' if log and (out/log).is_file() else esc(log))+'</td></tr>'
s+='</tbody></table><h2>Individual API / browser results</h2><table><thead><tr><th>Suite</th><th>Result</th><th>Check</th><th>Detail</th></tr></thead><tbody>'
for suite,stat,name,err in details:s+='<tr><td>'+esc(suite)+'</td><td>'+tag(stat)+'</td><td>'+esc(name)+'</td><td>'+esc(err)+'</td></tr>'
s+='</tbody></table><h2>Evidence</h2><ul>'
for p in sorted(out.iterdir()):
    if p.is_file() and p.suffix in {'.log','.json','.png'}:s+='<li><a href="'+esc(p.name)+'">'+esc(p.name)+'</a></li>'
s+='</ul><h2>Not automatically certified</h2><p>Real provider authorization, account data, Safari application itself (WebKit engine used), actual mobile devices, native installer builds, production configuration and independent security review. Clipboard tests are intentionally manual to avoid modifying the host clipboard.</p></html>'
(out/'QA-Report.html').write_text(s)
print(out/'QA-Report.html')
