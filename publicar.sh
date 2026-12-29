# Uso: bash publicar.sh 2027.01.26 "Qué cambió"   — une, prueba y solo publica si todas las pruebas pasan
set -e
python nueva-version.py "$1" >/dev/null
node pruebas/probar.mjs
git add -A partes pruebas *.webp CREDITOS-FOTOS.txt *.py publicar.sh app.js pieza.js app.css index.html seguimiento.html sw.js version.json 2>/dev/null
git -c user.name="3dprojectve" -c user.email="3dprojectve@users.noreply.github.com" commit -q -m "$2" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
git -c http.version=HTTP/1.1 push -q
git status -sb | head -1; git log --oneline -1
