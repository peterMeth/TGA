#!/usr/bin/env python3
# Baut aus dem Quellcode eine einzelne HTML-Datei, die per Doppelklick ohne Server läuft.
# Aufruf: python3 build-offline.py [Zieldatei]   (Standard: hausplaner-offline.html neben diesem Skript)
import re, json, base64, sys, os
src = os.path.dirname(os.path.abspath(__file__)) + '/'
out_path = sys.argv[1] if len(sys.argv) > 1 else src + 'hausplaner-offline.html'
mods, exported, needs = {}, {}, []
def norm(p): return os.path.normpath(p).replace('\\', '/')
def load(rel):
    if rel in mods: return
    s = open(src + rel, encoding='utf-8').read(); mods[rel] = None
    base = os.path.dirname(rel); deps = []
    def target(p): t = norm(os.path.join(base, p)); deps.append(t); return t
    def imp(mo):
        names, t = mo.group(1), target(mo.group(2))
        parts = [n.strip() for n in names.split(',') if n.strip()]
        needs.extend((t, n.split(' as ')[0].strip()) for n in parts)
        names = ', '.join(re.sub(r'\s+as\s+', ': ', n) for n in parts)
        return f"const {{{names}}} = __m['{t}'];"
    s = re.sub(r"^import\s*\{([^}]*)\}\s*from\s*'([^']+)';", imp, s, flags=re.M)
    s = re.sub(r"^import\s*\*\s*as\s*(\w+)\s*from\s*'([^']+)';", lambda mo: f"const {mo.group(1)} = __m['{target(mo.group(2))}'];", s, flags=re.M)
    exps = re.findall(r"^export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)", s, flags=re.M)
    for mo in re.findall(r"^export\s*\{([^}]*)\};", s, flags=re.M): exps += [x.strip() for x in mo.split(',')]
    s = re.sub(r"^export\s*\{[^}]*\};", "", s, flags=re.M)
    s = re.sub(r"^export\s+", '', s, flags=re.M)
    assert not re.search(r"^\s*(import|export)\s", s, flags=re.M), rel
    exported[rel] = set(exps)
    for d in deps: load(d)
    mods[rel] = (s, deps)
load('js/app.js')
miss = [(a, b) for a, b in needs if b not in exported.get(a, ())]
assert not miss, miss
order, seen = [], set()
def visit(m):
    if m in seen: return
    seen.add(m)
    for d in mods[m][1]: visit(d)
    order.append(m)
visit('js/app.js')
js = "window.__OFFLINE = true;\nconst __m = {};\n" + "\n".join(f"// ===== {m} =====\n__m['{m}'] = (() => {{\n{mods[m][0]}\nreturn {{ {', '.join(sorted(exported[m]))} }};\n}})();" for m in order)
geo = open(src + 'data/geometrie.json', encoding='utf-8').read()
assets = {f'assets/{f}': 'data:image/png;base64,' + base64.b64encode(open(src + 'assets/' + f, 'rb').read()).decode() for f in sorted(os.listdir(src + 'assets')) if f.endswith('.png')}
css = open(src + 'css/app.css', encoding='utf-8').read()
html = open(src + 'index.html', encoding='utf-8').read()
html = html.replace('<link rel="stylesheet" href="css/app.css">', '<style>\n' + css + '\n</style>')
data = '<script>window.__GEO = ' + geo.replace('<', '\\u003c') + ';\nwindow.__ASSETS = ' + json.dumps(assets) + ';</script>\n'
html = html.replace('<script type="module" src="js/app.js"></script>', data + '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>')
html = html.replace('<title>Hausplaner</title>', '<title>Hausplaner (offline)</title>')
open(out_path, 'w', encoding='utf-8').write(html)
print(out_path, len(html), 'Bytes,', len(order), 'Module')
