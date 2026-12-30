// Recorre cada pantalla y prueba el siguiente paso de cada pedido
export default async function({ev,sl,ok,s}){
  const hasta=async x=>{for(let i=0;i<30;i++){if(await ev(x))return;await sl(100)}};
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
  await ev("openPedido('q2');document.querySelector('.hoja-main').click()");await hasta("return __db.quotes.q2.status==='empacando'");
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
  await ev("document.getElementById('q-gramos').value=40;calcQuote()");ok('el precio va en la barra en Pieza',await ev("return getComputedStyle(document.getElementById('q-bar')).display!=='none'&&document.getElementById('q-res-bcvusd').offsetParent===null"));
  await ev("document.getElementById('q-sig').click()");ok('el precio va en la barra en Cliente',await ev("return getComputedStyle(document.getElementById('q-bar')).display!=='none'"));ok('Siguiente lleva a Cliente',await ev("return qPasoActual()===2&&document.getElementById('q-cliente').offsetParent!==null"));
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
  await ev("[...document.querySelectorAll('.ped-btn')].find(b=>b.textContent==='Cambiar a retiro').click()");await hasta("return __db.quotes.q6.envio===false&&[...document.querySelectorAll('.ped')].some(p=>p.innerText.includes('Heither')&&p.innerText.includes('Entregar'))");
  ok('queda como retiro y sigue con Entregar',await ev("return __db.quotes.q6.envio===false&&[...document.querySelectorAll('.ped')].some(p=>p.innerText.includes('Heither')&&p.innerText.includes('Entregar'))"));
  // Enlace único: todos los pedidos de un WhatsApp comparten la misma página
  const pub="const L=__db.log.filter(l=>l[0]==='set'&&l[1].startsWith('seguimiento/')&&l[2].tipo==='cliente');";
  await sl(1500);
  ok('cada cliente tiene su enlace',await ev("const q=__db.quotes.q2;return q.cli?.length===15&&q.cliTel==='584120000008'"),await ev("return JSON.stringify([__db.quotes.q2.cli,__db.quotes.q2.cliTel])"));
  ok('los clientes no comparten enlace',await ev("const c=Object.values(__db.quotes).filter(q=>q.cli).map(q=>q.cliTel+q.cli),k=Object.values(__db.quotes).filter(q=>q.cli);return new Set(k.map(q=>q.cli)).size===new Set(k.map(q=>q.cliTel)).size&&c.length>4"));
  await ev("__db.quotes.q9={...__db.quotes.q2,num:'COT-0030',pieza:'Letrero',track:'trkq9abcdefghij',status:'aprobada',cli:undefined,cliTel:undefined,costoUnit:1.23,detalle:'nota privada'};await cambiarCategoria('q9','Otros')");await sl(1600);
  ok('el pedido nuevo entra al mismo enlace',await ev("return __db.quotes.q9.cli===__db.quotes.q2.cli"));
  ok('la lista trae los dos pedidos',await ev(pub+"const d=L.filter(l=>l[1].endsWith(__db.quotes.q2.cli)).pop()[2];return d.pedidos.length===2&&d.pedidos.some(p=>p.n.startsWith('Letrero'))"));
  ok('la lista no lleva teléfono, costos ni notas',await ev(pub+"return L.every(l=>!/584120|costo|ganancia|nota privada|0412/.test(JSON.stringify({...l[2],taller:0})))"));
  ok('no publica borradores',await ev(pub+"return !JSON.stringify(L).includes('COT-0019')"));
  await ev("__abiertos.length=0;localStorage.setItem('3dp-track-ok','1');sendTrack('q9')");await sl(150);
  ok('el mensaje lleva el enlace único',await ev("return __abiertos.some(u=>decodeURIComponent(u).includes('seguimiento.html?c='+__db.quotes.q2.cli))"),await ev("return __abiertos.join()"));
  await ev("__db.quotes.q9.telefono='0414-9998877';await cambiarCategoria('q9','Hogar y cocina')");await sl(1600);
  ok('si el teléfono es de otro cliente, se separan',await ev(pub+"const d=L.filter(l=>l[1].endsWith(__db.quotes.q2.cli)).pop()[2];return __db.quotes.q9.cli!==__db.quotes.q2.cli&&d.pedidos.length===1"));
  await ev("const a=window.confirm;window.confirm=()=>true;window.__viejo=__db.quotes.q9.cli;await deleteQuote('q9');window.confirm=a");await sl(100);
  ok('al borrar su único pedido se borra el enlace',await ev("return __db.log.some(l=>l[0]==='delete'&&l[1]==='seguimiento/'+__viejo)"));
  // Lo que pidió el cliente queda en la ficha
  await ev("closePedido();resetQuote();goTab('dashboard');goTab('cotizador');document.getElementById('q-gramos').value=30;document.getElementById('q-cliente').value='Prueba Detalle';document.getElementById('q-detalle').value='Dos nombres <b>en verde</b>';calcQuote();goTab('dashboard');goTab('cotizador')");await sl(200);
  ok('conserva lo que pidió al cambiar de pestaña',await ev("return document.getElementById('q-detalle').value.startsWith('Dos nombres')"));
  await ev("irPaso(2);irPaso(3);document.getElementById('qb-btn').click()");await sl(500);
  ok('guarda lo que pidió',await ev("return Object.values(__db.quotes).some(q=>q.cliente==='Prueba Detalle'&&q.detalle.startsWith('Dos nombres'))"));
  await ev("openPedido(Object.keys(__db.quotes).find(k=>__db.quotes[k].cliente==='Prueba Detalle'))");await sl(150);
  ok('se lee en el pedido, sin ejecutar código',await ev("const p=document.querySelector('.pidio');return p&&p.innerText.includes('<b>en verde</b>')&&!p.querySelector('b')"));await ev('closePedido()');
  // Vitrina: la pieza 3D de Inicio y las cajas
  await ev("goTab('dashboard');setDashVista('resumen')");await sl(1200);
  ok('la pieza de Inicio carga o se esconde',await ev("const l=document.getElementById('mt');return !!l&&(!!l.querySelector('canvas')||l.classList.contains('sin'))"));
  await ev("goTab('orders');goTab('dashboard')");await sl(150);ok('no se duplica al volver',await ev("return document.querySelectorAll('.mt canvas').length<=1&&!document.querySelector('.lz')"));
  await ev("setDashVista('cajas')");await sl(120);
  ok('las siete cajas siguen ahí',await ev("return document.querySelectorAll('.gz-f').length+1===7"),await ev("return document.querySelectorAll('.gz-f').length"));
  await ev("[...document.querySelectorAll('.gz-acc button')][0].click()");await sl(150);ok('anotar gasto abre Egreso',await ev("return document.getElementById('f-type').value==='Egreso'"));
  await ev("closeForm?.()");await ev("setDashVista('resumen')");
  // Datos del taller: deshacer
  const marca="getComputedStyle(document.documentElement).getPropertyValue('--brand').trim().toLowerCase()";
  await ev("goTab('settings')");await sl(200);
  const pon=(c,n)=>ev(`document.getElementById('tl-color').value='${c}';document.getElementById('tl-nombre').value='${n}';saveTaller()`);
  await pon('#1133cc','Taller Azul');await sl(150);ok('guardar cambia el color',await ev(`return ${marca}==='#1133cc'`));
  await pon('#11aa44','Taller Verde');await sl(150);
  await ev("document.getElementById('tl-lema').value='sin guardar';colorOriginal()");await sl(150);
  ok('vuelve al verde original',await ev(`return ${marca}==='#2f5145'&&document.getElementById('tl-color').value==='#2f5145'`));
  ok('no borra lo que estaba escribiendo',await ev("return document.getElementById('tl-lema').value==='sin guardar'"));
  await ev("openVersiones()");await sl(150);
  const vs=await ev("return [...document.querySelectorAll('.ver-marca')].map(b=>b.innerText.replace(/\\s+/g,' '))");
  ok('lista las versiones anteriores',vs.length===3&&vs[0].includes('Taller Verde')&&vs[1].includes('Taller Azul'),JSON.stringify(vs));
  await ev("closeModal();document.getElementById('tl-color').value='#aa2222';saveTaller();colorOriginal();openVersiones()");await sl(200);
  ok('dos cambios seguidos quedan los dos',await ev("return document.querySelector('.ver-pt').style.background==='rgb(170, 34, 34)'"));
  await ev("[...document.querySelectorAll('.ver-marca')].find(b=>b.innerText.includes('Taller Azul')).click()");await sl(150);
  ok('recupera la versión elegida',await ev(`return ${marca}==='#1133cc'&&document.getElementById('tl-nombre').value==='Taller Azul'`));
  await ev("openVersiones()");await sl(150);
  ok('la de ahora también se puede recuperar',await ev("return document.querySelector('.ver-marca').innerText.includes('Taller Verde')"));
  await ev("[...document.querySelectorAll('.ver-marca')].find(b=>b.innerText.includes('3dproject.ve')).click()");await sl(150);
  ok('queda como al principio',await ev(`return ${marca}==='#2f5145'&&document.getElementById('tl-nombre').value==='3dproject.ve'`));
  ok('arriba se ve la tasa BCV y no la de cobro',await ev("goTab('dashboard');const v=i=>document.getElementById(i).offsetWidth>0;return v('bcv-pill')&&!v('cobro-pill')&&/^BCV Bs\\.\\d/.test(document.getElementById('bcv-pill').textContent)"),await ev("return document.getElementById('bcv-pill').textContent"));
  // Las ventanas nunca quedan atascadas: caben en la pantalla, se desplazan y la X se puede tocar (también con teclado)
  for(const alto of [844,667,360]){
    await s('Emulation.setDeviceMetricsOverride',{width:375,height:alto,deviceScaleFactor:1,mobile:true});await sl(150);
    for(const t of ['Ingreso','Egreso','Cambio']){
      await ev(`goTab('dashboard');abrirMov('${t}')`);await sl(180);
      const r=await ev(`await Promise.all(document.querySelector('#tx-modal .modal-box').getAnimations().map(a=>a.finished.catch(()=>{})));const b=document.querySelector('#tx-modal .modal-box'),x=b.querySelector('.modal-x'),v=()=>{const q=x.getBoundingClientRect();return q.top>=0&&q.bottom<=innerHeight&&document.elementFromPoint(q.left+q.width/2,q.top+q.height/2)?.closest('.modal-x')===x};const a=v();b.scrollTop=1e5;const f=b.querySelector('#tx-form').getBoundingClientRect().bottom<=innerHeight+1,c=v(),q=b.getBoundingClientRect();x.click();return {a,f,c,cabe:q.top>=0&&q.bottom<=innerHeight+1,cierra:document.getElementById('tx-modal').style.display==='none'}`);
      ok(t+' no se congela a '+alto,r&&r.a&&r.f&&r.c&&r.cabe&&r.cierra,JSON.stringify(r));
    }
  }
  // Todas las demás ventanas, en pantalla baja: la X se puede tocar, el final se alcanza y "atrás" las cierra
  for(const alto of [667,360]){
    await s('Emulation.setDeviceMetricsOverride',{width:375,height:alto,deviceScaleFactor:1,mobile:true});await sl(150);
    for(const [n,abre] of [['crear','openCreate()'],['notificaciones','openNotes()'],['recordatorios','openReminders()'],['meta','editMeta()'],['asistente inicial','openOnboarding()'],['trabajo nuevo','nuevoTrabajo()'],['impresora nueva','editImpresora()'],['asistente','openAssistant()'],['pedido',"goTab('orders');openPedido('q2')"]]){
      await ev(`goTab('dashboard');${abre}`);await sl(220);
      const r=await ev(`const F=['.asst','.g-modal','.hoja-fondo'].flatMap(q=>[...document.querySelectorAll(q)]).find(e=>getComputedStyle(e).display!=='none');if(!F)return {falta:1};await Promise.all(F.getAnimations({subtree:true}).filter(a=>a.effect.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));const x=[...F.querySelectorAll('.modal-x,.hoja-x')].find(b=>!b.classList.contains('wa')),b=F.firstElementChild,q=x.getBoundingClientRect(),z=b.getBoundingClientRect();const o={x:q.top>=0&&q.bottom<=innerHeight&&!!document.elementFromPoint(q.left+q.width/2,q.top+q.height/2)?.closest('.modal-x,.hoja-x'),cabe:z.top>=-1&&z.bottom<=innerHeight+1,baja:b.scrollHeight<=b.clientHeight+1||['auto','scroll'].includes(getComputedStyle(b).overflowY)};history.back();await new Promise(r=>setTimeout(r,250));o.atras=!F.isConnected||getComputedStyle(F).display==='none';if(!o.atras)x.click();return o`);
      ok('ventana '+n+' a '+alto,r&&r.x&&r.cabe&&r.baja&&r.atras,JSON.stringify(r));
    }
  }
  await s('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
}
