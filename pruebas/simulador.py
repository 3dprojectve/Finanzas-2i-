# Copia de prueba: cambia Firebase por un simulador en memoria, sin tocar datos reales.
# Uso: python simulador.py <carpeta de la app> <carpeta de salida>   (lo llama probar.mjs)
import re,os,sys
src=os.path.abspath(sys.argv[1])+'/'
sal=os.path.abspath(sys.argv[2])+'/'
import shutil
s=open(src+'index.html',encoding='utf-8').read()
os.makedirs(sal,exist_ok=True)
for f in ['app.css','pieza.js','taller3d.js','three-r170.min.js','logo-3dp.png','logo-3dp-icon.png','version.json','manifest.webmanifest','icono-192.png','icono-180.png','icono-512.png','seguimiento.html']:
    shutil.copy(src+f,sal+f)
code=open(src+'app.js',encoding='utf-8').read()
body=re.sub(r'import\s*\{[^}]*\}\s*from\s*"[^"]+";','',code)
mock="""
const __db=window.__db={transactions:{},quotes:{},log:[]};
const initializeApp=()=>({}),getAuth=()=>({}),initializeFirestore=()=>({}),getFirestore=()=>({}),persistentLocalCache=()=>({}),persistentMultipleTabManager=()=>({});
const initializeAuth=initializeApp,deleteApp=async()=>{},inMemoryPersistence={},EmailAuthProvider={};
const createUserWithEmailAndPassword=async()=>({}),signInWithEmailAndPassword=async()=>({}),signOut=async()=>{},sendPasswordResetEmail=async()=>{},updatePassword=async()=>{},reauthenticateWithCredential=async()=>{};
const onAuthStateChanged=(a,f)=>setTimeout(()=>f({uid:'U1',email:'prueba@local.test',getIdToken:async()=>'x.y.z'}),100);
const collection=(d,...p)=>({path:p.join('/')});
const doc=(a,...p)=>p.length?{path:p.join('/'),id:p[p.length-1]}:{path:a.path+'/n'+Math.random().toString(36).slice(2),id:'n'+Math.random().toString(36).slice(2)};
const query=c=>c,orderBy=()=>0,where=()=>0,serverTimestamp=()=>({seconds:Date.now()/1000}),increment=n=>({__inc:n});
const __subs={};
const __ahora=Date.now();
const __extra={comprobantes:{abcdefghijkl:{ws:'U1',num:'COT-0001',monto:500,moneda:'Bs',metodo:'Pago Móvil',ref:'1234',estado:'nuevo',track:'trk1234567890',creadoEn:__ahora-36e5}},opiniones:{trk1234567890:{num:'COT-0001',estrellas:5,comentario:'Excelente <b>trabajo</b>',creadoEn:__ahora-864e5}},aprobaciones:{trk1234567890:{num:'COT-0001',total:12,creadoEn:__ahora-2*864e5}},envios:{trk1234567890:{num:'COT-0001',agencia:'MRW',nombre:'Ana Perez',creadoEn:__ahora-5e6}}};
const __emit=path=>{const f=__subs[path];if(typeof f!=='function')return;const o=path.endsWith('transactions')?__db.transactions:path.endsWith('quotes')?__db.quotes:__extra[path]||{};
 const docs=Object.entries(o).map(([id,v])=>({id,data:()=>v}));f({docs,forEach:g=>docs.forEach(g),docChanges:()=>[],exists:()=>false,data:()=>null,metadata:{}});};
const onSnapshot=(r,f)=>{__subs[r.path]=f;setTimeout(()=>__emit(r.path),50);return()=>{}};
window.__bobinas=o=>{const p=Object.keys(__subs).find(k=>k.endsWith('/spools'));__extra[p]={...(__extra[p]||{}),...o};__emit(p);};
window.__envio=o=>{__extra.envios=o;__emit('envios');};
const __cont={cot:0};const runTransaction=async(d,f)=>{if(window.__offline)throw new Error('offline');return f({get:async()=>({exists:()=>__cont.cot>0,data:()=>({cot:__cont.cot})}),set:(r,v)=>{__cont.cot=v.cot}})};window.__cont=__cont;
const __fotos=window.__fotos={};const getDoc=async r=>{const f=r&&__fotos[r.path];return{exists:()=>!!f,data:()=>f||{}}},getDocFromCache=async()=>{throw new Error('sin caché')},getDocs=async()=>({docs:[],empty:true,forEach(){}});
const __at=r=>{const p=r.path.split('/'),id=p.pop(),col=p[p.length-1];return col==='transactions'||col==='quotes'?[__db[col],id,p.join('/')]:null};
let __n=0;
const addDoc=async(c,d)=>{__db.log.push(['add',c.path,d]);const col=c.path.split('/').pop();if(__db[col]&&col!=='log'){__db[col]['a'+(++__n)]=d;__emit(c.path);}return{id:'a'+__n}};
const GoogleAuthProvider=class{static credential(){return{}}addScope(){}setCustomParameters(){}};const OAuthProvider=class{static credential(){return{}}addScope(){}setCustomParameters(){}};const browserPopupRedirectResolver=async()=>({});const sendEmailVerification=async()=>({});const signInWithPopup=async()=>({});const updateCurrentUser=async()=>({});const updateProfile=async()=>({});const browserLocalPersistence={type:'browserLocalPersistence'};const browserSessionPersistence={type:'browserSessionPersistence'};const indexedDBLocalPersistence={type:'indexedDBLocalPersistence'};
const writeBatch=()=>{const l=[];return{update:(r,d)=>l.push([r,d]),set:(r,d)=>l.push([r,d]),delete(){},commit:async()=>{for(const [r,d] of l)await updateDoc(r,d)}}};
const setDoc=async(r,d)=>{if(r.path.startsWith('fotos/')||r.path.endsWith('/taller-antes'))__fotos[r.path]=d;__db.log.push(['set',r.path,d]);const s=__at(r);if(s){s[0][s[1]]=d;__emit(s[2]);}};
const updateDoc=async(r,d)=>{__db.log.push(['update',r.path,d]);const s=__at(r);if(s){s[0][s[1]]={...s[0][s[1]],...d};__emit(s[2]);}};
const deleteDoc=async r=>{__db.log.push(['delete',r.path]);const s=__at(r);if(s){delete s[0][s[1]];__emit(s[2]);}};
window.__seed=()=>{__db.quotes.Q1={num:'COT-0001',cliente:'Ana Perez',telefono:'04120000000',pieza:'Llavero',cant:1,precioUSD:10,refUnit:12,status:'lista',envio:true,paidFrac:1,gramos:20,minutos:60,createdAt:{seconds:Date.now()/1000}};__emit('users/U1/quotes');};
"""
# Datos inventados: pedidos en cada etapa, movimientos y tareas
seed=r"""
(()=>{const D=Date.now(),d=864e5,iso=n=>new Date(D-n*d).toISOString().slice(0,10),ts=n=>({seconds:Math.floor((D-n*d)/1000)});
const q=(id,num,cliente,pieza,cant,usd,ref,status,paid,dias,x={})=>window.__db.quotes[id]={num,cliente,telefono:'0412000000'+num.slice(-1),pieza,cant,precioUSD:usd,refUnit:ref,refFix:ref,costoUnit:usd*.45,status,paidFrac:paid,gramos:40,minutos:150,material:'PLA',createdAt:ts(dias),date:ts(dias),track:'trk'+id+'abcdefghij',...x};
q('q1','COT-0019','Cliente Uno','Soporte de teléfono',1,12,14.43,'borrador',0,2);
q('q2','COT-0018','Angel Ejemplo','Servilleteros personalizados',7,7,8.5,'imprimiendo',.7,3,{fechaEntrega:iso(-1)});
q('q3','COT-0017','Luis Ejemplo','Vaso copa',2,20,24.78,'aprobada',0,4,{fechaEntrega:iso(0)});
q('q4','COT-0016','Alexa Ejemplo','Porta vasos',1,23,27.72,'enviada',0,5,{sentAt:D-4*d});
q('q5','COT-0014','Valeria Ejemplo','Figura pintada',1,15,18.12,'empacando',1,6,{fechaEntrega:iso(-1)});
q('q6','COT-0013','Heither Ejemplo','Rack HP',2,20,23.9,'lista',1,8,{envio:true});
q('q7','COT-0011','Jonathan Ejemplo','Soportes portátiles',35,3.4,4.13,'entregada',1,12,{opinion:5});
q('q8','COT-0010','Yussi Ejemplo','Llaveros abrelatas',36,2.2,2.7,'entregada',1,15);
window.__db.quotes.n1={status:'porcotizar',hecha:false,num:'Por cotizar',texto:'Comprar cinta y bolsas para empaques',creadoEn:D-d};
window.__db.quotes.n2={status:'porcotizar',hecha:false,num:'Por cotizar',origen:'whatsapp',cliente:'Pedro',telefono:'04140000000',texto:'Cotizar (WhatsApp): Pedro pide soporte para Echo Dot × 2',creadoEn:D-3600e3,datos:{pieza:'Soporte Echo Dot',cantidad:2,mensajes:['me haces 2 soportes para echo dot?'],modelos:[],enlaces:[{sitio:'MakerWorld',url:'https://makerworld.com/'}]}};
const t=(id,type,amount,category,concept,paymentMethod,n)=>window.__db.transactions[id]={type,amount,amountUSD:amount,category,concept,paymentMethod,date:ts(n),createdAt:ts(n),rateType:'BCV',rateUsed:940,bcvRate:940,parRate:1097,amountBs:amount*940,currency:paymentMethod==='Pago Móvil'?'Bs':'USD'};
t('t1','Ingreso',41.65,'Ventas','70 % COT-0018 · Servilleteros','Pago Móvil',1);t('t2','Egreso',60,'Filamento','PLA negro ×2 (1 kg)','Zelle',2);t('t3','Ingreso',18.12,'Ventas','COT-0014 · Figura pintada','Efectivo',4);t('t4','Egreso',21,'Publicidad','Anuncios de la semana','PayPal',5);t('t5','Ingreso',144.55,'Ventas','COT-0011 · Soportes portátiles','Binance',9);t('t6','Ingreso',97.2,'Ventas','COT-0010 · Llaveros','Pago Móvil',12);t('t7','Egreso',15,'Gastos Operativos','Internet','Pago Móvil',14);
})();
"""
todo=mock+body
todo=todo.replace('const initializeApp=',seed+'const initializeApp=',1).replace("uid:'U1'","uid:'Rsj0XrkxkQRpabCqmHlRCYjC6QJ2'").replace("ws:'U1'","ws:'Rsj0XrkxkQRpabCqmHlRCYjC6QJ2'")
open(sal+'app.js','w',encoding='utf-8').write(todo)
open(sal+'index.html','w',encoding='utf-8').write(s)
