"""Fill only one bank sheet in a template from a disposable QA instance."""
import sys,zipfile,xml.etree.ElementTree as ET
src,dest=sys.argv[1:3];n='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
with zipfile.ZipFile(src) as z,zipfile.ZipFile(dest,'w') as w:
    for f in z.infolist():
        b=z.read(f.filename)
        if f.filename=='xl/worksheets/sheet1.xml':
            root=ET.fromstring(b);sd=root.find('{'+n+'}sheetData');row=ET.SubElement(sd,'{'+n+'}row',r='2')
            for letter,val in [('A','Imported QA UI bank'),('B','Savings'),('C','125.50')]:
                cell=ET.SubElement(row,'{'+n+'}c',r=letter+'2',t='inlineStr');s=ET.SubElement(cell,'{'+n+'}is');ET.SubElement(s,'{'+n+'}t').text=val
            b=ET.tostring(root)
        w.writestr(f,b)
