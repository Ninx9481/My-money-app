# Builds symbols.js (line icons for categories on the web pages) from lucide-static.
#   npm pack lucide-static@1.89.0 && tar xzf lucide-static-1.89.0.tgz
#   python3 tools/build-symbols.py package > symbols.js
# tools/symbols-map.txt: one line per iPhone-app symbol name -> Lucide icon name.
import json, os, re, sys
pkg = sys.argv[1]; here = os.path.dirname(os.path.abspath(__file__))
m = {}
for line in open(os.path.join(here, 'symbols-map.txt')):
    if not line.strip(): continue
    s, l = line.split()
    t = open(os.path.join(pkg, 'icons', l + '.svg')).read()
    m[s] = re.sub(r'\s*\n\s*', '', re.search(r'<svg[^>]*>(.*)</svg>', t, re.S).group(1)).replace(' />', '/>')
lic = open(os.path.join(pkg, 'LICENSE')).read().split('---')[0].strip()
sys.stdout.write("/* Category icons for the web pages: line icons from Lucide (lucide-static 1.89.0), keyed by the iPhone app's symbol names.\n"
                 "   Rebuild with tools/build-symbols.py from tools/symbols-map.txt.\n\n" + lic + "\n\n"
                 "Some Lucide icons come from Feather, MIT License, Copyright (c) 2013-present Cole Bemis. */\n"
                 'window.LMSYM = ' + json.dumps(m, ensure_ascii=False, separators=(',', ':')) + ';\n')
