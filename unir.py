# El código de la app vive separado por secciones en partes/ y aquí se une en app.js, que es lo que descarga el teléfono.
# Uso:  python unir.py            une las partes
#       python unir.py --revisar  solo comprueba que app.js esté al día (no cambia nada)
import glob, sys

def unir():
    return ''.join(open(p, encoding='utf-8').read() for p in sorted(glob.glob('partes/*.js')))

if __name__ == '__main__':
    t = unir()
    if '--revisar' in sys.argv:
        ok = t == open('app.js', encoding='utf-8').read()
        print('app.js al día' if ok else 'app.js NO coincide con partes/: corre python unir.py')
        sys.exit(0 if ok else 1)
    open('app.js', 'w', encoding='utf-8', newline='\n').write(t)
    print('app.js unido:', t.count('\n'), 'líneas')
