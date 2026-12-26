// Pruebas automáticas del cotizador, con una base de datos simulada (nunca toca datos reales).
//   node pruebas/probar.mjs            compara los precios con precios.json y recorre todas las pantallas
//   node pruebas/probar.mjs --grabar   guarda los precios actuales como referencia (solo si cambiaste la fórmula a propósito)
import {spawn,execFileSync} from 'node:child_process';import {readFileSync,writeFileSync,mkdtempSync,existsSync,rmSync} from 'node:fs';import {createServer} from 'node:http';
import {tmpdir} from 'node:os';import {join,dirname,extname} from 'node:path';import {fileURLToPath} from 'node:url';
const aqui=dirname(fileURLToPath(import.meta.url)),grabar=process.argv.includes('--grabar'),app=process.env.APP||join(aqui,'..'),ref=join(aqui,'precios.json');
const tmp=mkdtempSync(join(tmpdir(),'cotiz-')),sitio=join(tmp,'sitio');execFileSync('python',['-I',join(aqui,'simulador.py'),app,sitio]);
const tipos={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.json':'application/json','.webmanifest':'application/json'};
const srv=createServer((q,r)=>{let p=new URL(q.url,'http://x').pathname;if(p==='/')p='/index.html';const f=join(sitio,p);if(!f.startsWith(sitio)||!existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':tipos[extname(f)]||'text/plain'});r.end(readFileSync(f))});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port+'/';
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const sl=ms=>new Promise(r=>setTimeout(r,ms)),ch=spawn(chrome,['--headless=new','--remote-debugging-port=0','--user-data-dir='+join(tmp,'perfil'),'--no-first-run','about:blank'],{stdio:'ignore'});
let port;for(let i=0;i<60&&!port;i++){await sl(150);try{port=readFileSync(join(tmp,'perfil','DevToolsActivePort'),'utf8').split('\n')[0]}catch{}}
const tg=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'),ws=new WebSocket(tg.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pend={},errs=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)pend[m.id]?.(m);else if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description?.slice(0,200))};
const s=(method,params={})=>new Promise(r=>{pend[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const ev=async x=>{const r=await s('Runtime.evaluate',{expression:`(async()=>{${x}})()`,awaitPromise:true,returnByValue:true});if(r.result.exceptionDetails)errs.push(x.slice(0,60)+' -> '+r.result.exceptionDetails.exception?.description?.slice(0,160));return r.result.result?.value};
await s('Page.enable');await s('Runtime.enable');await s('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
// Tasas fijas: así el precio solo cambia si cambia la fórmula
await s('Page.addScriptToEvaluateOnNewDocument',{source:`const _f=window.fetch;window.fetch=(u,o)=>String(u).includes('dolarapi')?Promise.resolve(new Response(JSON.stringify([{fuente:'oficial',promedio:940},{fuente:'paralelo',promedio:1097}]))):_f(u,o);window.__abiertos=[];window.open=u=>{window.__abiertos.push(String(u));return null};window.confirm=()=>true;`});
// Todo lo que la política de seguridad bloquee queda anotado
await s('Page.addScriptToEvaluateOnNewDocument',{source:`window.__bloqueos=[];addEventListener('securitypolicyviolation',e=>__bloqueos.push(e.effectiveDirective+' '+e.blockedURI),true)`});
await s('Page.navigate',{url:base});await sl(2200);
let bien=0,mal=0;const ok=(n,c,x='')=>{if(c)bien++;else{mal++;console.log('FALLA:',n,x)}};
// ── 1) Precios ──
const B={'q-gramos':25,'q-horas':1,'q-minutos':30,'q-cant':1,'q-costoMat':'30,00','q-amort':'0,15','q-error':10,'q-postmin':10,'q-mano':'2,00','q-ganancia':100,'q-emp-costo':'0,50','q-emp-margen':20,'q-manual':'','q-noempaque':false,'q-divisas':false,'x-argolla':false,'x-nfc':false,'x-pintura':false,'q-modo':0};
const casos={base:{},pesada:{'q-gramos':480,'q-horas':22,'q-minutos':15},lote:{'q-cant':36,'q-gramos':6,'q-horas':0,'q-minutos':20},'lote total':{'q-cant':36,'q-modo':1},'ganancia 250':{'q-ganancia':250},'ganancia mínima':{'q-ganancia':10},'sin empaque':{'q-noempaque':true},argolla:{'x-argolla':true,'q-cant':12},nfc:{'x-nfc':true},pintura:{'x-pintura':true},'todo junto':{'x-argolla':true,'x-nfc':true,'x-pintura':true,'q-cant':5,'q-ganancia':140},divisas:{'q-divisas':true},'precio a mano':{'q-manual':'12,50'},'a mano en divisas':{'q-manual':'12,50','q-divisas':true},'sin error':{'q-error':0},'mano cara':{'q-mano':'6,50','q-postmin':45},'costo alto':{'q-costoMat':'48,75','q-amort':'0,42'}};
const lee=`['q-res-material','q-res-maquina','q-res-postproc','q-res-costo-total','q-res-bcvusd','q-res-ves','q-res-usd','q-gan-usd','q-lote-refbcv','q-lote-usd'].map(i=>{const n=parseFloat((document.getElementById(i)?.textContent||'').replace(/[^\\d.,-]/g,'').replace(/[.,](?=\\d{3}(\\D|$))/g,'').replace(',','.'));return isNaN(n)?null:n})`;
const sal={};await ev(`goTab('cotizador')`);await sl(400);
for(const [n,c] of Object.entries(casos))sal[n]=await ev(`const v=${JSON.stringify({...B,...c})};for(const [i,x] of Object.entries(v)){const e=document.getElementById(i);if(!e)throw new Error('falta '+i);if(e.type==='checkbox')e.checked=x;else if(i==='q-modo')e.selectedIndex=x;else e.value=x}calcQuote();return ${lee}`);
if(grabar){writeFileSync(ref,JSON.stringify(sal,null,1));console.log('Referencia guardada:',Object.keys(sal).length,'casos')}
else{const r=JSON.parse(readFileSync(ref,'utf8'));for(const n in r)ok('precio '+n,JSON.stringify(r[n])===JSON.stringify(sal[n]),`\n  antes ${JSON.stringify(r[n])}\n  ahora ${JSON.stringify(sal[n])}`);ok('los precios no son cero',Object.values(sal).every(x=>x&&x[3]>0&&x[4]>0))}
// ── 2) Pantallas sin errores ni desborde ──
if(!grabar&&existsSync(join(aqui,'pantallas.mjs'))){const m=await import('./pantallas.mjs');await m.default({ev,sl,ok,s})}
// ── Apertura instantánea: la última pantalla de Inicio se ve antes de que lleguen los datos, y se borra al salir ──
if(!grabar){
  await ev(`goTab('dashboard')`);await sl(1700);
  ok('guarda la última pantalla de Inicio',await ev(`return (localStorage.getItem('3dp-foto')||'').length>500`));
  await ev(`localStorage.setItem('3dp-auth','1');localStorage.setItem('3dp-foto','<b id="marca-foto">vista guardada</b>')`);
  const r=await s('Page.addScriptToEvaluateOnNewDocument',{source:`document.addEventListener('DOMContentLoaded',()=>{});new MutationObserver((_,o)=>{if(document.getElementById('marca-foto')){window.__vio=performance.now();o.disconnect()}}).observe(document,{childList:true,subtree:true})`});
  await s('Page.navigate',{url:base});await sl(2500);
  ok('muestra la última pantalla al abrir',await ev(`return window.__vio>0`));
  ok('la cambia por los datos nuevos',await ev(`return !document.getElementById('marca-foto')&&!document.getElementById('main-content').inert&&document.getElementById('main-content').innerHTML.length>500`));
  await s('Page.removeScriptToEvaluateOnNewDocument',{identifier:r.result.identifier});
}
// ── 3) Seguridad: la política existe, las librerías con huella cargan y nada propio queda bloqueado ──
if(!grabar){
  ok('la app trae política de seguridad',await ev(`return /default-src 'self'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content||'')`));
  ok('PDF y lector de archivos cargan con huella',await ev(`const u=['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js'];await goTab('cotizador');for(let i=0;i<60&&!(window.jspdf?.jsPDF?.API?.autoTable);i++)await new Promise(r=>setTimeout(r,100));return !!window.jspdf?.jsPDF?.API?.autoTable&&[...document.scripts].filter(s=>s.src.startsWith(u[0])).every(s=>s.integrity.length>60)`));
  const b=await ev(`return __bloqueos`);ok('la política no bloquea nada de la app',b&&!b.length,JSON.stringify(b));
  ok('la política frena un robo de datos',await ev(`try{await fetch('https://example.com/robo',{mode:'no-cors'});return false}catch{return true}`));
}
if(!grabar)ok('sin errores en la app',!errs.length,errs.slice(0,6).join('\n  '));else if(errs.length)console.log(errs);
if(!grabar)console.log(`${bien} bien, ${mal} fallas`);ws.close();ch.kill();srv.close();await sl(300);try{rmSync(tmp,{recursive:true,force:true})}catch{}process.exit(mal?1:0);
