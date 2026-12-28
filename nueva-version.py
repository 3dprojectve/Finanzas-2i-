# Cambia la versión de la app en todos los lugares a la vez.
# Uso:  python nueva-version.py 2027.01.18
# Actualiza: la etiqueta app-version, version.json, los ?v= de app.css, app.js y logos, y la versión del service worker.
import re, sys, json

from unir import unir

ver = sys.argv[1]
assert re.fullmatch(r'\d{4}\.\d{2}\.\d{2}[a-z0-9.]*', ver), 'Formato: 2027.01.18'

# une las secciones de partes/ antes de publicar
open('app.js', 'w', encoding='utf-8', newline='\n').write(unir())

def cambiar(ruta, fn):
    t = open(ruta, encoding='utf-8').read()
    n = fn(t)
    open(ruta, 'w', encoding='utf-8', newline='\n').write(n)

cambiar('index.html', lambda t: re.sub(r'(\b(?:app\.css|app\.js|logo-3dp\.png|logo-3dp-icon\.png)\?v=)[^"\']+', r'\g<1>' + ver,
                                       re.sub(r'(<meta name="app-version" content=")[^"]+', r'\g<1>' + ver, t)))

def sw(t):
    t = re.sub(r"const VERSION = '3dp-v(\d+)'", lambda m: "const VERSION = '3dp-v%d'" % (int(m.group(1)) + 1), t)
    return re.sub(r"(const APP_VER = ')[^']+", r'\g<1>' + ver, t)
cambiar('sw.js', sw)

json.dump({'v': ver}, open('version.json', 'w'))
print('Versión', ver, 'lista. Revisa con: git diff --stat')
