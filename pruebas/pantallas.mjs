// Recorre cada pantalla y prueba el siguiente paso de cada pedido
export default async function({ev,sl,ok}){
  const ancho=()=>ev(`const m=document.getElementById('main-content');return Math.max(document.documentElement.scrollWidth-innerWidth,m.scrollWidth-m.clientWidth)`);
  for(const [n,js] of [['inicio',"goTab('dashboard')"],['cajas',"setDashVista('cajas')"],['resumen',"setDashVista('resumen')"],['convertir',"goTab('converter')"],['cotizador',"goTab('cotizador')"],['pedidos',"goTab('orders');setOrdersView('pedidos')"],...['estados','produccion','filamento','trabajos','clientes','reportes','aprendizaje'].map(v=>[v,`setOrdersView('${v}')`]),['historial',"goTab('history')"],['tareas',"goTab('tasks')"],['ajustes',"goTab('settings')"]]){
    await ev(js);await sl(150);const l=await ev(`return document.getElementById('main-content').innerText.length`);
    ok(n+' muestra algo',l>40,l);const d=await ancho();ok(n+' cabe en el teléfono',d<=1,d+' px de más');
  }
  await ev("goTab('orders');setOrdersView('pedidos');setOrdersFilter('activos')");await sl(150);
  const cat=await ev(`return [...document.querySelectorAll('.ped')].map(p=>p.querySelector('b').textContent+'|'+(p.querySelector('.ped-btn')?.textContent||''))`);
  const debe={'Cliente Uno':'Enviar','Luis Ejemplo':'Cobrar 70 %','Alexa Ejemplo':'Recordar','Angel Ejemplo':'Empacar','Valeria Ejemplo':'Ya está lista','Heither Ejemplo':'Subir guía'};
  for(const [c,b] of Object.entries(debe))ok('siguiente paso de '+c,cat.includes(c+'|'+b),JSON.stringify(cat));
  for(const q of ['q1','q2','q3','q4','q5','q6','q7']){await ev(`openPedido('${q}')`);await sl(80);ok('detalle '+q,await ev(`const h=document.querySelector('.hoja');return !!h&&h.scrollWidth<=h.clientWidth+1&&h.querySelectorAll('button').length>3`))}
  await ev("closePedido()");ok('el detalle se cierra',await ev("return !document.getElementById('hoja')"));
  await ev("openPedido('q2');document.querySelector('.hoja-main').click()");await sl(300);
  ok('empacar cambia la etapa y sigue abierto',await ev("return __db.quotes.q2.status==='empacando'&&!!document.getElementById('hoja')"),await ev("return __db.quotes.q2.status"));
  await ev("closePedido();[...document.querySelectorAll('.ped')].find(p=>p.innerText.includes('Alexa')).querySelector('.ped-btn').click()");await sl(200);
  ok('recordar abre WhatsApp',await ev("return __abiertos.some(u=>u.includes('wa.me/58412'))"));
  await ev("openPedido('q2');goTab('tasks')");await sl(100);ok('al cambiar de pestaña se cierra el detalle',await ev("return !document.getElementById('hoja')"));
  // Banco de trabajos: todo lo confirmado, por categoría; las fotos las sube el taller
  await ev("goTab('orders');setOrdersView('trabajos')");await sl(200);
  const cats=await ev("return [...document.querySelectorAll('.subtabs button')].map(b=>b.textContent)");
  ok('el banco separa por categoría',['Llaveros 1','Hogar y cocina 2','Soportes y organizadores 2','Figuras 1'].every(c=>cats.includes(c)),JSON.stringify(cats));
  ok('el banco no lleva cotizaciones sin confirmar',await ev("return !document.getElementById('main-content').innerText.includes('Porta vasos')"));
  ok('sin fotos hasta que las suba',await ev("return !document.querySelector('.bk-t')"));
  const f=`await new Promise(r=>{const c=document.createElement('canvas');c.width=c.height=300;const x=c.getContext('2d');x.fillStyle='#7aa58f';x.fillRect(0,0,300,300);x.fillStyle='#f6e3b0';x.fillRect(80,80,140,140);c.toBlob(b=>r(new File([b],'a.png',{type:'image/png'})))})`;
  await ev(`await uploadPhoto('q8',${f});await uploadPhoto('q2',${f});await uploadPhoto('q2',${f})`);await sl(200);
  ok('la foto del pedido queda en el banco',await ev("return document.querySelectorAll('.bk-t img').length===2&&__db.quotes.q2.nfotos===2"));
  await ev("window.__comp=null;navigator.canShare=()=>true;navigator.share=async d=>{__comp=d};elegirTrabajo('q8');elegirTrabajo('q2')");
  ok('cuenta las elegidas',await ev("return !document.getElementById('bk-bar').hidden&&document.getElementById('bk-bar').innerText.includes('2 fotos')"));
  await ev("await enviarTrabajos()");ok('comparte las fotos sin datos del cliente',await ev("return __comp&&__comp.files.length===2&&__comp.files[0].size>200&&!/Yussi|Angel|http/.test(__comp.text+__comp.files.map(f=>f.name))"),await ev("return __comp&&__comp.files.length"));
  await ev("cambiarCategoria('q8','Repuestos')");await sl(150);ok('se cambia de categoría',await ev("return __db.quotes.q8.catTrabajo==='Repuestos'&&[...document.querySelectorAll('.subtabs button')].some(b=>b.textContent==='Repuestos 1')"));
  await ev("nuevoTrabajo();document.getElementById('bk-n').value='Letrero de prueba';document.getElementById('g-modal-save').click()");await sl(250);
  ok('agrega un trabajo de antes',await ev("return document.getElementById('main-content').innerText.includes('Letreros y logos')"));
  await ev("setOrdersView('pedidos');setOrdersFilter('todos')");await sl(150);
  ok('ese trabajo no cuenta como pedido',await ev("return !document.getElementById('main-content').innerText.includes('Letrero de prueba')"));
  ok('el pedido muestra su foto',await ev("return !!document.querySelector('.ped .bf img')"));await ev("setOrdersFilter('activos')");
  // Ficha del pedido: pocos botones a la vista, sin perder funciones
  for(const q of ['q1','q2','q3','q4','q6','q7']){await ev(`openPedido('${q}')`);await sl(60);const n=await ev("return [...document.querySelectorAll('.hoja button,.hoja summary')].filter(b=>b.checkVisibility()).length");ok('ficha simple '+q,n<=10,n+' a la vista')}
  await ev("__db.quotes.q2.status='imprimiendo';await cambiarCategoria('q2','Hogar y cocina');openPedido('q2')");await sl(60);const fns=await ev("return document.querySelector('.hoja').innerHTML");
  for(const x of ['payQuote','sendPago','sendTrack','pdfQuote','setFecha','toggleEnvio','skipPack','editQuote','deleteQuote','uploadPhoto','wa.me'])ok('la ficha conserva '+x,fns.includes(x));
  await ev("closePedido()");
  // Cotizador en tres pasos
  await ev("resetQuote();goTab('dashboard');goTab('cotizador')");await sl(200);
  ok('empieza en Pieza',await ev("return qPasoActual()===1&&document.getElementById('q-gramos').offsetParent!==null&&document.getElementById('q-cliente').offsetParent===null"));
  await ev("document.getElementById('q-gramos').value='';calcQuote();irPaso(2)");ok('sin gramos no avanza',await ev("return qPasoActual()===1"));
  await ev("document.getElementById('q-gramos').value=40;calcQuote()");ok('el precio no sale en Pieza',await ev("return getComputedStyle(document.getElementById('q-bar')).display==='none'&&document.getElementById('q-res-bcvusd').offsetParent===null"));
  await ev("document.getElementById('q-sig').click()");ok('el precio no sale en Cliente',await ev("return getComputedStyle(document.getElementById('q-bar')).display==='none'"));ok('Siguiente lleva a Cliente',await ev("return qPasoActual()===2&&document.getElementById('q-cliente').offsetParent!==null"));
  await ev("document.getElementById('q-cliente').value='Prueba Pasos';calcQuote();document.getElementById('q-sig').click()");ok('el precio sale al final',await ev("return getComputedStyle(document.getElementById('q-bar')).display==='flex'"));ok('después a Precio',await ev("return qPasoActual()===3&&document.getElementById('q-res-bcvusd').offsetParent!==null&&document.getElementById('qb-btn').textContent==='Guardar'"));
  await ev("document.getElementById('qb-btn').click()");await sl(500);
  ok('guarda la cotización',await ev("return Object.values(__db.quotes).some(q=>q.cliente==='Prueba Pasos'&&q.gramos===40&&q.precioUSD>0)"));
  ok('todos los campos tienen nombre',await ev("goTab('cotizador');return [...document.querySelectorAll('#main-content input:not([type=hidden]):not([type=file]),#main-content select')].filter(e=>!e.labels?.length&&!e.getAttribute('aria-label')).map(e=>e.id).join(',')")==='');
  // Inicio y Ajustes
  await ev("goTab('dashboard');setDashVista('resumen')");await sl(150);
  ok('la meta y el taller salen en Inicio',await ev("return !!document.querySelector('.hero-meta b')&&document.querySelectorAll('.rail button').length>=2"));
  await ev("goTab('settings')");await sl(150);
  const temas=await ev("return [...document.querySelectorAll('.aj-it')].map(b=>b.dataset.t)");ok('Ajustes es un menú completo',temas.length>=14,temas);
  for(const t of temas){await ev(`abrirAjuste(${JSON.stringify(t)})`);ok('ajuste '+t,await ev("return [...document.querySelectorAll('.settings-section')].filter(e=>e.offsetParent).length===1"));await ev("abrirAjuste('')")}
  await ev("irAjuste('Cajas del dinero')");ok('Cajas abre su ajuste directo',await ev("return document.querySelector('.settings-section[style=\"\"]')?.innerText.includes('Cajas del dinero')||[...document.querySelectorAll('.settings-section')].find(e=>e.offsetParent)?.innerText.includes('Cajas del dinero')"));
  // El cliente pidió pasar buscando un pedido que iba por envío
  await ev("__envio({['trkq6abcdefghij']:{ws:'Rsj0XrkxkQRpabCqmHlRCYjC6QJ2',num:'COT-0013',agencia:'Retiro',nombre:'Heither',creadoEn:1}});goTab('orders');setOrdersView('pedidos')");await sl(200);
  ok('ofrece cambiar a retiro',await ev("return [...document.querySelectorAll('.ped')].some(p=>p.innerText.includes('Prefiere pasarlo buscando')&&p.innerText.includes('Cambiar a retiro'))"));
  await ev("[...document.querySelectorAll('.ped-btn')].find(b=>b.textContent==='Cambiar a retiro').click()");await sl(300);
  ok('queda como retiro y sigue con Entregar',await ev("return __db.quotes.q6.envio===false&&[...document.querySelectorAll('.ped')].some(p=>p.innerText.includes('Heither')&&p.innerText.includes('Entregar'))"));
}
