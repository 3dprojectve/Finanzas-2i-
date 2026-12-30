    // ── Pestaña Pedidos ──
    window.setOrdersView=v=>{
      if(v==='historial'){goTab('history');return;}
      ordersView=v;
      if(activeTab==='orders')render();else goTab('orders');
    };
    window.setOrdersFilter=f=>{ordersFilter=f;render();};
    // Cuatro pestañas; las vistas que van juntas se eligen debajo
    const ORD_TABS=[['pedidos','En curso',['pedidos']],['taller','Taller',['estados','produccion','impresoras','filamento']],['trabajos','Trabajos',['trabajos']],['clientes','Clientes',['clientes']],['reportes','Reportes',['reportes','historial','aprendizaje']]];
    const ORD_SUB={estados:'Estados',produccion:'Cola de impresión',impresoras:'Impresoras',filamento:'Filamento',reportes:'Ventas',historial:'Movimientos',aprendizaje:'Aprendizaje'};
    function ordersSeg(on){
      const tab=ORD_TABS.find(t=>t[2].includes(on))||ORD_TABS[0];
      return `<div class="tabs" role="tablist">${ORD_TABS.map(t=>`<button type="button" role="tab" aria-selected="${t===tab}" class="${t===tab?'on':''}" onclick="setOrdersView('${t[2][0]}')">${t[1]}</button>`).join('')}</div>
        ${tab[2].length>1?`<div class="subtabs">${tab[2].map(v=>`<button type="button" class="${v===on?'on':''}" onclick="setOrdersView('${v}')">${ORD_SUB[v]}</button>`).join('')}</div>`:''}`;
    }
    function renderOrders(){
      document.getElementById('main-content').innerHTML=`
        <div class="page-title" style="margin-bottom:6px">Pedidos</div>
        ${ordersSeg(ordersView)}
        ${ordersView==='filamento'?spoolsHTML():ordersView==='aprendizaje'?learnHTML():ordersView==='produccion'?prodHTML():ordersView==='impresoras'?impPanelHTML():ordersView==='trabajos'?bancoHTML():ordersView==='clientes'?clientsHTML():ordersView==='reportes'?ordersKpis()+reportesHTML():ordersView==='estados'?`<div class="gj-mt">${tallerHTML()}</div>`+(activeOrdersHTML()||'<div class="empty"><i class="fa-solid fa-list-check" style="font-size:28px;margin-bottom:10px;display:block"></i>No hay pedidos en curso.<br>Aquí aparecen las cotizaciones enviadas y los pedidos confirmados, para cambiarles el estado rápido.</div>'):(ordersSearch?'':`<div class="gj-mini" id="gj-mini">${gjMini()}</div>`)+ordersListHTML()}`;
      if(ordersView==='estados')montaTaller();
      drawPedido();
    }
    function ordersKpis(){
      const now=new Date();
      const inMonth=q=>{const d=qDate(q);return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();};
      const cotizado=quotes.filter(inMonth).reduce((s,q)=>s+qTotRef(q),0);
      const won=quotes.filter(isWon),lost=quotes.filter(q=>q.status==='rechazada');
      const cierre=won.length+lost.length>0?Math.round(won.length/(won.length+lost.length)*100)+'%':'—';
      const a=orderAlerts();
      return `<div class="kpi-grid">
          <div class="kpi"><span>Cotizado este mes</span><strong>$${fmt(cotizado)}</strong></div>
          <div class="kpi"><span>Tasa de cierre</span><strong>${cierre}</strong></div>
          <div class="kpi"><span>Por cobrar</span><strong class="${a.porCobrar>0.009?'neg':''}">$${fmt(a.porCobrar)}</strong></div>
          <div class="kpi"><span>En producción</span><strong>${quotes.filter(q=>IN_PROD.includes(q.status)).length}</strong></div>
        </div>`;
    }
    const hayPago=q=>!!q.track&&proofs.some(p=>p.track===q.track);
    // El siguiente paso de cada pedido: es el único botón de su tarjeta. [función, texto, es WhatsApp]
    function nextAct(q){
      const st=q.status||'borrador',id=q.id,pend=qPend(q)*qTotRef(q);
      if(!canWrite())return null;
      if(hayPago(q))return [`openPedido('${id}')`,'Revisar pago'];
      if(quiereRetiro(q))return [`toggleEnvio('${id}',null,true)`,'Cambiar a retiro'];
      if(q.autoPend?.texto&&st!=='rechazada')return [`sendPend('${id}',this)`,'Enviar aviso',1];
      if(!isWon(q)&&clientApproved(q))return [`setQuoteStatus('${id}','aprobada')`,'Aprobar'];
      if(st==='borrador')return q.origen==='web'?[`setQuoteStatus('${id}','aprobada')`,'Confirmar']:[`waQuote('${id}','enviar')`,'Enviar',1];
      if(st==='enviada')return isExpired(q)?[`renewQuote('${id}')`,'Renovar']:[`waQuote('${id}','recordar')`,'Recordar',1];
      if(st==='aprobada')return pend>0.009&&(q.paidFrac||0)<0.001?[`payQuote('${id}')`,'Cobrar 70 %']:[`setQuoteStatus('${id}','imprimiendo')`,'Imprimir'];
      if(st==='imprimiendo')return q.noPack?[`setQuoteStatus('${id}','lista')`,'Ya está lista']:[`setQuoteStatus('${id}','empacando')`,'Empacar'];
      if(st==='empacando')return [`setQuoteStatus('${id}','lista')`,'Ya está lista'];
      if(st==='lista')return pend>0.009?[`payQuote('${id}')`,'Cobrar']:q.envio?(q.guia?[`deliverQuote('${id}')`,'Marcar enviado']:[`guideDialog('${id}')`,'Subir guía']):[`deliverQuote('${id}')`,'Entregar'];
      if(st==='entregada'&&pend>0.009)return [`waQuote('${id}','cobrar')`,'Cobrar',1];
      if(st==='entregada')return [`repetirPedido('${id}')`,'Repetir'];
      return null;
    }
    const capasHTML=q=>{const n=isWon(q)?WON.indexOf(q.status)+1:0;return `<span class="capas" role="img" aria-label="${stName(q.status||'borrador',q.envio)}">${[5,4,3,2,1].map(k=>`<i class="${k<=n?'on':''}"></i>`).join('')}</span>`;};
    const diaCorto=s=>new Date(s+'T12:00:00').toLocaleDateString('es-VE',{weekday:'short',day:'numeric'}).replace(/[.,]/g,'');
    // Una frase con lo que importa del pedido ahora mismo
    function pedEstado(q){
      const st=q.status||'borrador',pend=qPend(q)*qTotRef(q),hoy=today(),d=daysSince(Math.max(q.sentAt||0,q.remindedAt||0)||qDate(q).getTime());
      if(hayPago(q))return ['Reportó un pago, revísalo'];
      if(quiereRetiro(q))return ['Prefiere pasarlo buscando'];
      if(isLate(q))return ['Atrasado, era para el '+diaCorto(q.fechaEntrega),1];
      if(!isWon(q)&&clientApproved(q))return ['El cliente la aprobó'];
      if(isExpired(q))return ['Venció, revisa el precio',1];
      if(st==='borrador')return [q.origen==='web'?'Pedido de la tienda por confirmar':'Borrador sin enviar'];
      if(st==='enviada')return [d>=2?'Sin respuesta hace '+d+' días':'Enviada, esperando respuesta'];
      const paga=pend>0.009?(q.paidFrac>0.001?'faltan $'+fmt(pend):'falta cobrar todo'):'pagado';
      if(st==='rechazada')return ['Rechazada'];
      return [stName(st,q.envio)+(q.fechaEntrega&&st!=='entregada'?(q.fechaEntrega===hoy?', se entrega hoy':', para el '+diaCorto(q.fechaEntrega)):'')+', '+paga,q.fechaEntrega===hoy&&pend>0.009];
    }
    function pedRow(q){
      const a=nextAct(q),[txt,mal]=pedEstado(q);
      return `<div class="ped"><button type="button" class="ped-ver" onclick="openPedido('${q.id}')">${nFotos(q)?fotoHTML(q,1,capasHTML(q)):''}<span class="ped-t"><b>${esc(q.cliente||'Sin nombre')}</b><small>${esc(qLabel(q))}</small>${q.detalle?`<small class="ped-det">${esc(q.detalle)}</small>`:''}<small class="ped-est ${mal?'mal':''}">${esc(txt)}</small>${isWon(q)?capasHTML(q):''}</span></button><span class="ped-d"><b>$${fmt(qTotRef(q))}</b>${a?`<button type="button" class="ped-btn ${a[2]?'wa':''}" onclick="${a[0]}">${a[1]}</button>`:''}</span></div>`;
    }
    function ordersListHTML(){
      const filters=[['activos','En curso'],['cobrar','Por cobrar'],['cerrados','Cerrados'],['todos','Todos']];
      const done=q=>q.status==='rechazada'||(q.status==='entregada'&&qPend(q)*qTotRef(q)<=0.009);
      const list=quotes.filter(q=>ordersFilter==='todos'?true:ordersFilter==='cerrados'?done(q):ordersFilter==='cobrar'?(isWon(q)&&qPend(q)*qTotRef(q)>0.009):!done(q)).filter(matchSearch);
      const grupo=q=>{
        const st=q.status||'borrador',pend=qPend(q)*qTotRef(q);
        if(hayPago(q)||quiereRetiro(q)||clientApproved(q)&&!isWon(q)||st==='borrador'||q.autoPend?.texto||isLate(q)||isExpired(q)||(st==='aprobada'&&(q.paidFrac||0)<0.001)||(st==='entregada'&&pend>0.009))return 0;
        if(st==='enviada')return daysSince(Math.max(q.sentAt||0,q.remindedAt||0)||qDate(q).getTime())>=2?0:3;
        return st==='lista'?2:1;
      };
      const rec=canWrite()?reminderList().length:0;
      const G=['Te toca a ti','En el taller','Listos','Esperando al cliente'].map((n,i)=>[n,list.filter(q=>grupo(q)===i)]).filter(g=>g[1].length);
      const cuerpo=ordersFilter==='activos'?G.map(([n,l],i)=>`<div class="ped-h"><span>${n}<em>${l.length}</em></span>${i===0&&rec?`<button type="button" onclick="openReminders()">Recordatorios (${rec})</button>`:''}</div><div class="ped-lista">${l.map(pedRow).join('')}</div>`).join(''):`<div class="ped-h"><span>${filters.find(f=>f[0]===ordersFilter)[1]}<em>${list.length}</em></span></div><div class="ped-lista">${list.map(pedRow).join('')}</div>`;
      return `
        <div class="ord-busca"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i><input type="search" id="ord-search" aria-label="Buscar pedidos" placeholder="Cliente, número o pieza" value="${esc(ordersSearch)}" oninput="setOrdersSearch(this.value)" autocomplete="off"/></div>
        <select aria-label="Qué pedidos ver" onchange="setOrdersFilter(this.value)">${filters.map(([k,l])=>`<option value="${k}" ${ordersFilter===k?'selected':''}>${l}</option>`).join('')}</select></div>
        ${list.length===0?`<div class="empty"><i class="fa-regular fa-clipboard" style="font-size:28px;margin-bottom:10px;display:block"></i>${quotes.length?'Nada por aquí.':'Aún no hay cotizaciones guardadas.<br>Toca <strong>+</strong> y elige <strong>Cotización</strong>.'}</div>`:cuerpo}`;
    }
    // ── Detalle del pedido ──
    let pedidoAbierto=null;
    window.openPedido=id=>{pedidoAbierto=id;if(activeTab!=='orders')goTab('orders');else drawPedido(true);document.querySelector('.hoja')?.classList.add('entra');document.querySelector('.hoja-x')?.focus({preventScroll:true});};
    window.closePedido=()=>{pedidoAbierto=null;document.getElementById('hoja')?.remove();};
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pedidoAbierto&&document.getElementById('g-modal')?.style.display!=='flex')closePedido();});
    function drawPedido(){
      const q=pedidoAbierto&&findQ(pedidoAbierto);let h=document.getElementById('hoja');
      if(!q||activeTab!=='orders'){pedidoAbierto=null;h?.remove();return;}
      const y=h?.firstElementChild?.scrollTop||0,mas=h?.dataset.id===pedidoAbierto?h.querySelector('.hoja-g[open]')?.dataset.g:null;
      if(!h){h=document.createElement('div');h.id='hoja';h.className='hoja-fondo';h.addEventListener('click',e=>{if(e.target===h)closePedido();});document.body.appendChild(h);}
      h.innerHTML=`<div class="hoja" role="dialog" aria-modal="true" aria-label="Pedido ${esc(q.num||'')}">${orderCard(q)}</div>`;
      h.dataset.id=pedidoAbierto;
      if(mas)h.querySelector(`.hoja-g[data-g="${mas}"]`)?.setAttribute('open','');
      verFotos(h);
      h.firstElementChild.scrollTop=y;
    }
    function orderCard(q){
      const tot=qTotRef(q),pend=qPend(q)*tot,paidPct=Math.min(100,Math.round((q.paidFrac||0)*100));
      const st=q.status||'borrador',w=canWrite();
      const btn=(fn,icon,label,cls)=>`<button class="ord-btn ${cls||''}" onclick="${fn}"><i class="fa-${icon.startsWith('whatsapp')?'brands':'solid'} fa-${icon}"></i> ${label}</button>`;
      const notes=[];
      if(q.fechaEntrega&&isWon(q)&&st!=='entregada')notes.push(`<div class="ord-note ${isLate(q)?'ord-note--late':''}"><i class="fa-solid fa-calendar-day"></i> ${isLate(q)?'<strong>Atrasado.</strong> Se prometió para el':'Entrega prometida:'} ${fmtFecha(q.fechaEntrega)}</div>`);
      const fin=impFinHTML(q,true);if(fin)notes.push(fin);
      const fd=st!=='rechazada'?fidOf(q):null;
      if(q.premio)notes.push(`<div class="ord-note ord-note--ok"><i class="fa-solid fa-gift"></i> Premio de fidelidad aplicado: ${Number(q.premio.pct)||0} % de descuento</div>`);
      if(q.referido)notes.push(`<div class="ord-note ord-note--ok"><i class="fa-solid fa-user-plus"></i> Recomendado por ${esc(q.referido.nombre||q.referido.num||'')}: ${Number(q.referido.pct)||0} % de descuento</div>`);
      else if(fd?.listo&&!q.premio)notes.push(`<div class="ord-note ord-note--ok"><i class="fa-solid fa-gift"></i> <strong>Completó su tarjeta.</strong> ${isWon(q)?`Su próximo pedido lleva ${fd.pct} % de descuento.`:`Tiene ${fd.pct} % de descuento disponible.`}</div>`);
      else if(fd?.s&&!q.premio)notes.push(`<div class="ord-note"><i class="fa-solid fa-gift"></i> Tarjeta: ${fd.s} de ${fd.n} sellos</div>`);
      const op=q.track&&opinions[q.track];
      if(op)notes.push(`<div class="ord-note ord-note--ok"><span class="stars">${stars(op.estrellas||0)}</span> Opinión del cliente${op.comentario?': “'+esc(op.comentario)+'”':''}</div>`);
      if(q.origen==='web'&&q.web)notes.push(webHTML(q));
      if(q.autoPend?.texto&&st!=='rechazada')notes.push(`<div class="ord-note ord-note--warn"><i class="fa-brands fa-whatsapp"></i> <strong>${esc(AUTO_K[q.autoPend.kind]||'Aviso')}</strong> no salió solo: el cliente no escribe hace más de 24 h.<div class="order-actions"><button class="ord-btn ord-btn--wa" onclick="sendPend('${q.id}',this)"><i class="fa-brands fa-whatsapp"></i> Enviarlo tú</button></div></div>`);
      else{const la=(q.autoLog||[]).filter(x=>!x.manual).slice(-1)[0];if(la&&Date.now()-la.t<3*864e5)notes.push(`<div class="ord-note ord-note--ok"><i class="fa-brands fa-whatsapp"></i> Enviado solo: ${esc(AUTO_K[la.k]||la.k)} · ${fmtD(new Date(la.t))}</div>`);}
      if(q.envio&&st!=='rechazada')notes.push(shipHTML(q));
      if(clientApproved(q))notes.push(`<div class="ord-note ord-note--ok"><i class="fa-solid fa-circle-check"></i> <strong>El cliente la aprobó desde su enlace</strong> el ${fmtD(clientOks[q.track].creadoEn)}${Math.abs((Number(clientOks[q.track].total)||0)-r2(tot))>0.009?`, cuando el total era <strong>$${fmt(Number(clientOks[q.track].total)||0)}</strong> (hoy es $${fmt(tot)})`:''}. Toca <strong>Aprobar</strong> para confirmarla y pasarla a producción.</div>`);
      if(q.track)proofs.filter(p=>p.track===q.track).forEach(p=>notes.push(proofHTML(p,q)));
      if(!isWon(q)&&st!=='rechazada'&&q.refUnit&&Math.abs(qRef(q)-q.refUnit)>0.009)
        notes.push(`<div class="ord-note"><i class="fa-solid fa-arrows-rotate"></i> Precio actualizado por la tasa de hoy: $${fmt(q.refUnit)} → <strong>$${fmt(qRef(q))}</strong> ${isMulti(q)?'en total':'por pieza'}</div>`);
      if(isExpired(q))notes.push(`<div class="ord-note ord-note--warn"><i class="fa-solid fa-calendar-xmark"></i> Venció el ${fmtD(q.validUntil)}. Revisa costos y tasas antes de aprobarla, o renuévala.</div>`);
      else if(!isWon(q)&&st!=='rechazada'&&q.validUntil)notes.push(`<div class="ord-note"><i class="fa-regular fa-calendar"></i> Válida hasta el ${fmtD(q.validUntil)}</div>`);
      if(isWon(q)&&q.noPack&&st!=='entregada')notes.push(`<div class="ord-note"><i class="fa-solid fa-box-open"></i> Va sin empaque</div>`);
      if(st==='enviada'){const d=daysSince(Math.max(q.sentAt||0,q.remindedAt||0)||qDate(q).getTime());if(d>=2)notes.push(`<div class="ord-note ord-note--warn"><i class="fa-solid fa-clock"></i> Sin respuesta hace ${d} días</div>`);}
      const s=spools.find(x=>x.id===q.spoolId),g=Math.round(qPieces(q).reduce((t,p)=>t+(p.gramos||0)*(p.cant||1),0));
      const acts=[];
      if(w){
        if(st==='borrador'&&q.origen==='web')acts.push(btn(`setQuoteStatus('${q.id}','aprobada')`,'check','Confirmar pedido','ord-btn--main'),btn(`setQuoteStatus('${q.id}','rechazada')`,'xmark','Rechazar'));
        else if(st==='borrador')acts.push(btn(`waQuote('${q.id}','enviar')`,'whatsapp','Enviar','ord-btn--wa'),btn(`setQuoteStatus('${q.id}','aprobada')`,'check','Aprobar','ord-btn--main'),btn(`setQuoteStatus('${q.id}','rechazada')`,'xmark','Rechazar'));
        if(st==='enviada')acts.push(btn(`waQuote('${q.id}','recordar')`,'whatsapp','Recordar','ord-btn--wa'),btn(`setQuoteStatus('${q.id}','aprobada')`,'check','Aprobar','ord-btn--main'),btn(`setQuoteStatus('${q.id}','rechazada')`,'xmark','Rechazar'));
        if(isWon(q)&&pend>0.009)acts.push(btn(`payQuote('${q.id}')`,'dollar-sign',(q.paidFrac||0)<0.001?'Registrar anticipo 70 %':'Registrar saldo','ord-btn--main'));
        if(isWon(q)&&pend>0.009&&(q.paidFrac||0)<0.001)acts.push(btn(`payFull('${q.id}')`,'circle-check','Pagó el 100 %','ord-btn--main'));
        if(st!=='rechazada'&&pend>0.009)acts.push(btn(`sendPago('${q.id}')`,'whatsapp','Datos de pago','ord-btn--wa'));
        if(isExpired(q))acts.push(btn(`renewQuote('${q.id}')`,'calendar-plus','Renovar'));
        if(st==='aprobada')acts.push(btn(`setQuoteStatus('${q.id}','imprimiendo')`,'print','Empezar a imprimir','ord-btn--main'));
        if(st==='imprimiendo'){
          if(q.noPack)acts.push(btn(`setQuoteStatus('${q.id}','lista')`,'box','Marcar lista','ord-btn--main'));
          else acts.push(btn(`setQuoteStatus('${q.id}','empacando')`,'box','Pasar a empaque','ord-btn--main'),btn(`skipPack('${q.id}')`,'box-open','Va sin empaque'));
        }
        if(st==='empacando')acts.push(btn(`setQuoteStatus('${q.id}','lista')`,'check','Marcar lista','ord-btn--main'));
        if(isWon(q)&&st!=='entregada')acts.push(btn(`sendTrack('${q.id}')`,'whatsapp','Seguimiento','ord-btn--wa'),btn(`setFecha('${q.id}')`,'calendar-day',q.fechaEntrega?'Cambiar fecha':'Fecha de entrega'));
        if(q.envio&&['lista','entregada','empacando'].includes(st))acts.push(btn(`guideDialog('${q.id}')`,'receipt',q.guia?'Cambiar guía':'Subir guía','ord-btn--main'));
        if(st==='lista')acts.push(btn(`waQuote('${q.id}','listo')`,'whatsapp','Avisar que está lista','ord-btn--wa'),btn(`deliverQuote('${q.id}')`,'truck',q.envio?'Marcar enviado':'Entregar'));
        if(st==='entregada'&&pend>0.009)acts.push(btn(`waQuote('${q.id}','cobrar')`,'whatsapp','Cobrar saldo','ord-btn--wa'));
        if(st==='entregada'&&!q.real)acts.push(btn(`deliverQuote('${q.id}')`,'brain','Datos reales'));
        if(puedeReferido(q))acts.push(btn(`refDialog('${q.id}')`,'user-plus','Vino recomendado'));
        if(fd?.listo&&sinDescuento(q))acts.push(btn(`applyPrize('${q.id}')`,'gift','Aplicar premio '+fd.pct+' %','ord-btn--main'));
        if(autoWAOn()&&waPhone(q.telefono)&&st!=='rechazada')acts.push(btn(`toggleNoAuto('${q.id}')`,q.noAuto?'robot':'hand',q.noAuto?'Avisos automáticos':'Solo manual'));
        acts.push(btn(`repetirPedido('${q.id}')`,'copy','Repetir pedido'),btn(`editQuote('${q.id}')`,'pen','Editar'),btn(`pdfQuote('${q.id}')`,'file-pdf','Enviar PDF'));
        if(st==='rechazada')acts.push(btn(`setQuoteStatus('${q.id}','enviada')`,'rotate-left','Reabrir'));
        if(isAdmin())acts.push(btn(`deleteQuote('${q.id}')`,'trash-can','Eliminar'));
      }
      // Arriba solo el siguiente paso. Lo demás va en cuatro grupos cerrados: se abre uno a la vez
      const nx=nextAct(q),ver=nx&&nx[0].startsWith('openPedido');
      const parts=qPieces(q),gan=parts.reduce((t,i)=>{const x=isMulti(q)?i:q;return t+((x.precioUSD||0)-(x.costoUnit||0))*(x.cant||1);},0),conCosto=isMulti(q)?q.items.every(i=>i.costoUnit>0):q.costoUnit>0;
      const grupos=[['cobro','dollar-sign','Cobro',/^(payQuote|payFull|sendPago)/],['cliente','comment','Mensajes al cliente',/^(waQuote|sendTrack|pdfQuote|refDialog|applyPrize|toggleNoAuto)/],['entrega','truck','Entrega',/^(setFecha|guideDialog|deliverQuote)/],['pedido','pen','Editar y cambiar etapa',/./]].map(g=>[...g,[]]);
      acts.filter(a=>!nx||!a.includes(`onclick="${nx[0]}"`)).forEach(a=>{const fn=a.match(/onclick="([^"]*)/)[1];grupos.find(g=>g[3].test(fn))[4].push(a);});
      if(w&&st!=='entregada'&&st!=='rechazada')grupos[2][4].push(`<label class="check-line ord-check"><input type="checkbox" ${q.envio?'checked':''} onchange="toggleEnvio('${q.id}',this)"/> Es envío nacional (MRW, Zoom o Tealca)</label>`);
      if(w&&isWon(q)&&st!=='entregada')grupos[3][4].push(impPedidoHTML(q));
      const nf=nFotos(q),tel=waPhone(q.telefono);
      return `
        <div class="hoja-h">${capasHTML(q)}<span class="ped-t"><b>${esc(q.cliente||'Sin nombre')}</b><small>${esc(q.num||'')} · ${esc(qLabel(q))}</small></span>${tel?`<button type="button" class="hoja-x wa" onclick="window.open('https://wa.me/${tel}','_blank','noopener')" aria-label="Escribirle por WhatsApp"><i class="fa-brands fa-whatsapp"></i></button>`:''}<button type="button" class="hoja-x" onclick="closePedido()" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button></div>
        ${q.detalle?`<div class="pidio"><small>Pidió</small>${esc(q.detalle)}</div>`:''}
        ${isWon(q)?stTrack(q):`<div style="margin-bottom:10px"><span class="st st-${st}">${stIcon(st,q.envio)} ${stName(st,q.envio)}</span></div>`}
        ${isWon(q)?`<div class="pay-bar"><div class="pay-bar-fill" style="width:${paidPct}%"></div></div><div class="pay-info">${paidPct>0&&pend>0.009?'Anticipo recibido: ':'Cobrado '}${paidPct}%${paidPct>0?` ($${fmt(tot-pend)})`:''}${pend>0.009?'':' · pagado completo'}</div>${pend>0.009?`<div class="pay-rest"><span>Resta por pagar</span><strong>$${fmt(pend)}</strong>${bcvRate>0?`<em>Bs. ${fmt(pend*bcvRate)}</em><small>a tasa BCV de hoy (${fmt(bcvRate)})</small>`:'<small>sin tasa BCV del día</small>'}</div>`:''}`:''}
        <div class="hoja-dos"><div><small>Precio</small><b>$${fmt(tot)}</b><small>${q.div?'Paga en divisas':'$'+fmt(qTotDiv(q))+' si paga en divisas'}</small></div><div><small>Tu ganancia estimada</small><b>${conCosto?'$'+fmt(gan):'—'}</b><small>${conCosto?'sobre tu costo':'Edita y pon los gramos'}</small></div></div>
        ${nx&&!ver&&w?`<button type="button" class="ped-btn hoja-main ${nx[2]?'wa':''}" onclick="${nx[0]}">${nx[1]}</button>`:''}
        ${isWon(q)&&(nf||w)?`<div class="hoja-fotos">${[1,2,3].slice(0,nf).map(k=>`<button type="button" onclick="verTrabajo('${q.id}')" aria-label="Ver foto ${k}">${fotoHTML(q,k)}</button>`).join('')}${w&&nf<3?`<button type="button" class="mas" onclick="document.getElementById('ph-${q.id}').click()"><i class="fa-solid fa-camera"></i> ${nf?'Otra foto':'Subir foto de la pieza'}</button>`:''}</div>`:''}
        ${notes.join('')}
        <div class="order-meta" style="margin-top:12px">${[s?s.name:q.material,q.dims,g>0?g+' g en total':''].filter(Boolean).map(esc).join(', ')}<br>Creada el ${fmtD(qDate(q))}${q.by?' por '+esc(String(q.by).split('@')[0]):''}</div>
        <div class="hoja-gs">${grupos.filter(g=>g[4].length).map(g=>`<details class="hoja-g" name="hoja-g" data-g="${g[0]}"><summary><i class="fa-solid fa-${g[1]}"></i>${g[2]}<i class="fa-solid fa-chevron-down"></i></summary>${g[4].join('')}</details>`).join('')}</div>
        ${isWon(q)&&w?`<input type="file" accept="image/*" hidden id="ph-${q.id}" onchange="uploadPhoto('${q.id}',this.files[0]);this.value=''"/>`:''}`;
    }

    // ── 4) Inventario de filamento ──
    function spoolsHTML(){
      return `
        <div class="page-head--row" style="margin-bottom:12px">
          <div class="page-sub">Cada pedido aprobado descuenta sus gramos de la bobina elegida.</div>
          ${canWrite()?`<button class="btn-ghost" onclick="spoolForm()"><i class="fa-solid fa-plus"></i> Agregar bobina</button>`:''}
        </div>
        ${(()=>{const ps=proveedores();if(!ps.length)return '';return `<div class="order-card prov-card"><div class="section-label" style="margin:0 0 8px">Tus proveedores de filamento</div>${ps.slice(0,6).map((p,i)=>`<div class="prov-row">
          <div><strong>${i===0?'<i class="fa-solid fa-star"></i> ':''}${esc(p.nombre)}</strong><small>${p.compras} compra${p.compras>1?'s':''} · ${p.bobinas} bobina${p.bobinas>1?'s':''} · ${[...p.mats].map(esc).join(', ')} · última ${fmtD(p.ultima)}${p.contacto?' · '+esc(p.contacto):''}</small></div>
          <span>$${fmt(p.kg>0?p.total/p.kg:0)}/kg</span></div>`).join('')}</div>`;})()}
        ${spools.length===0?'<div class="empty">Aún no hay bobinas. Agrega las que tienes para llevar el inventario y usar su costo real al cotizar.</div>':spools.map(s=>{
          const pct=s.peso>0?Math.max(0,Math.min(100,Math.round((s.restante||0)/s.peso*100))):0,low=(s.restante||0)<LOW_STOCK;
          return `<div class="order-card">
            <div class="order-top"><span class="order-title" style="margin:0">${esc(s.name)}</span>${low?'<span class="st st-rechazada">Queda poco</span>':`<span class="st st-aprobada">${esc(s.material||'')}</span>`}</div>
            <div class="order-meta">${esc(s.material||'')}${s.color?' · '+esc(s.color):''}${s.marca?' · '+esc(s.marca):''} · $${fmt(s.costo||0)} la bobina · $${fmt(s.peso>0?s.costo/s.peso*1000:0)}/kg${s.proveedor?' · '+esc(s.proveedor):''}</div>
            <div class="pay-bar"><div class="pay-bar-fill ${low?'pay-bar-fill--low':''}" style="width:${pct}%"></div></div>
            <div class="pay-info">Quedan <strong>${Math.round(s.restante||0)} g</strong> de ${Math.round(s.peso||0)} g</div>
            ${canWrite()?`<div class="order-actions"><button class="ord-btn" onclick="spoolForm('${s.id}')"><i class="fa-solid fa-pen"></i> Editar</button>${isAdmin()?`<button class="ord-btn" onclick="deleteSpool('${s.id}')"><i class="fa-solid fa-trash-can"></i> Eliminar</button>`:''}</div>`:''}
          </div>`;}).join('')}`;
    }
    window.spoolForm=id=>{
      const s=spools.find(x=>x.id===id)||{name:'',material:'PLA',costo:25,peso:1000,restante:1000};
      const mats=['PLA','PETG','ABS','TPU','ASA','PLA-CF'];
      if(s.material&&!mats.includes(s.material))mats.push(s.material);
      openModal(id?'Editar bobina':'Nueva bobina',`
        <div class="form-group"><label>Nombre</label><input type="text" id="sp-name" placeholder="Ej: PLA negro Bambu" value="${esc(s.name)}"/></div>
        <div class="form-row">
          <div class="form-group"><label>Material</label><select id="sp-mat">${mats.map(m=>`<option ${m===s.material?'selected':''}>${esc(m)}</option>`).join('')}</select></div>
          <div class="form-group"><label>Costo de la bobina ($)</label><input type="text" inputmode="decimal" autocomplete="off" id="sp-costo" min="0" step="0.01" value="${nv(s.costo)}"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Peso total (g)</label><input type="number" id="sp-peso" min="1" value="${s.peso}"/></div>
          <div class="form-group"><label>Quedan (g)</label><input type="number" id="sp-rest" min="0" value="${Math.round(s.restante||0)}"/></div>
        </div>
        ${id?'':`<label class="check-line"><input type="checkbox" id="sp-gasto" checked/> Registrar la compra como egreso (Filamento)</label>
        <div class="form-group"><label>¿Cómo la pagaste?</label><select id="sp-metodo">${METHODS.map(m=>`<option>${m}</option>`).join('')}</select></div>`}`,
        async()=>{
          const v=i=>document.getElementById(i).value;
          const data={name:v('sp-name').trim(),material:v('sp-mat'),costo:Math.max(0,pn(v('sp-costo'))||0),peso:Math.max(1,pn(v('sp-peso'))||1000),restante:Math.max(0,pn(v('sp-rest'))||0)};
          if(!data.name){showToast('Ponle un nombre a la bobina','err');return;}
          try{
            if(id)await updateDoc(sDoc(id),data);
            else{
              const gasto=document.getElementById('sp-gasto')?.checked,metodo=document.getElementById('sp-metodo')?.value||'Efectivo';
              await addDoc(collection(db,'users',ws,'spools'),{...data,createdAt:serverTimestamp()});
              // La compra queda anotada como gasto, sin tener que registrarla aparte
              if(gasto&&data.costo>0)addDoc(collection(db,'users',ws,'transactions'),{
                concept:'Bobina '+data.name,amount:r2(data.costo),type:'Egreso',category:'Filamento',paymentMethod:metodo,
                bcvRate:bcvRate||0,parRate:parRate||0,rateType:'BCV',rateUsed:bcvRate||0,currency:'USD',amountBs:r2(data.costo*(bcvRate||0)),
                date:new Date(),createdAt:serverTimestamp(),by:currentUser.email||'',quoteId:null
              }).catch(()=>{});
            }
            closeModal();showToast('Bobina guardada ✓');
          }catch(_){showToast('No se pudo guardar la bobina','err');}
        });
    };
    window.deleteSpool=async id=>{
      if(!isAdmin())return;
      if(!confirm('¿Eliminar esta bobina del inventario?'))return;
      try{await deleteDoc(sDoc(id));showToast('Bobina eliminada');}catch(_){showToast('No se pudo eliminar','err');}
    };

    // ── 3) Aprendizaje: lo cotizado contra lo que pasó de verdad ──
    function learnStats(){
      const done=quotes.filter(q=>q.status==='entregada'&&q.real);
      const gQ=done.reduce((s,q)=>s+(q.gramos||0)*(q.cant||1),0);
      const waste=done.reduce((s,q)=>s+(q.real.waste||0),0);
      const mQ=done.reduce((s,q)=>s+(q.minutos||0)*(q.cant||1),0);
      const mR=done.reduce((s,q)=>s+(q.real.min||0),0);
      const rows=done.map(q=>{
        const cant=q.cant||1,est=((q.precioUSD||0)-(q.costoUnit||0))*cant;
        // colchón por fallas ya incluido en el costo (las cotizaciones nuevas lo guardan; las viejas solo tenían el de material)
        const matIncl=q.colchon!=null?q.colchon:(q.gramos||0)*cant*((q.errPct||0)/100)*((q.costMat||0)/1000);
        const costoReal=(q.costoUnit||0)*cant-matIncl+(q.real.waste||0)*((q.costMat||0)/1000)+((q.real.min||0)-(q.minutos||0)*cant)/60*(q.amort||0);
        const real=qTotDiv(q)*Math.min(1,q.paidFrac||0)-costoReal;
        return {q,est,real};
      });
      return {n:done.length,wastePct:gQ>0?waste/gQ*100:0,timeDev:mQ>0?(mR/mQ-1)*100:0,rows,
        est:rows.reduce((s,r)=>s+r.est,0),real:rows.reduce((s,r)=>s+r.real,0)};
    }
    function learnHTML(){
      const L=learnStats();
      if(!L.n)return '<div class="empty"><i class="fa-solid fa-brain" style="font-size:28px;margin-bottom:10px;display:block"></i>Aquí verás cuánto se desvían tus impresiones reales de lo cotizado.<br>Aparece cuando entregues tu primer pedido y llenes sus datos reales.</div>';
      const sug=Math.max(0,Math.ceil(L.wastePct)),cur=Number(cotizCfg.error)||0;
      return `
        <div class="kpi-grid">
          <div class="kpi"><span>Pedidos analizados</span><strong>${L.n}</strong></div>
          <div class="kpi"><span>Desperdicio real</span><strong>${L.wastePct.toFixed(1)}%</strong></div>
          <div class="kpi"><span>Tiempo real vs laminado</span><strong>${L.timeDev>=0?'+':''}${L.timeDev.toFixed(0)}%</strong></div>
          <div class="kpi"><span>Ganancia real</span><strong class="${L.real>=0?'pos':'neg'}">$${fmt(L.real)}</strong></div>
        </div>
        <div class="panel" style="margin-bottom:12px">
          <div class="section-label">Lo que la app aprendió</div>
          <div class="learn-row"><i class="fa-solid fa-recycle"></i><span>Pierdes <strong>${L.wastePct.toFixed(1)}%</strong> del filamento en fallas y hoy cotizas con <strong>${cur}%</strong> de colchón.${sug!==cur?` Lo recomendable es <strong>${sug}%</strong>.`:' Está bien calibrado.'}</span></div>
          ${sug!==cur&&isAdmin()?`<button class="btn-action" style="margin:4px 0 10px" onclick="applyLearnedError(${sug})"><i class="fa-solid fa-wand-magic-sparkles"></i> Usar ${sug}% en el cotizador</button>`:''}
          <div class="learn-row"><i class="fa-solid fa-stopwatch"></i><span>${Math.abs(L.timeDev)<3?'Tus tiempos reales coinciden con el laminador.':`Tus impresiones tardan <strong>${Math.abs(L.timeDev).toFixed(0)}% ${L.timeDev>0?'más':'menos'}</strong> de lo que dice el laminador.`}</span></div>
          <div class="learn-row"><i class="fa-solid fa-sack-dollar"></i><span>Esperabas ganar <strong>$${fmt(L.est)}</strong> y, con lo cobrado y lo que realmente costó, ganaste <strong>$${fmt(L.real)}</strong>.</span></div>
        </div>
        <div class="section-label">Ganancia por pedido</div>
        <div class="tx-list">${L.rows.map(r=>`<div class="tx-item"><div class="tx-body"><div class="tx-concept">${esc(r.q.num)} · ${esc(r.q.cliente||'')}</div><div class="tx-meta">${esc(qLabel(r.q))} · esperado $${fmt(r.est)}</div></div><div class="tx-right"><div class="tx-amt ${r.real>=0?'pos':'neg'}">$${fmt(r.real)}</div></div></div>`).join('')}</div>`;
    }
    window.applyLearnedError=p=>{
      if(!isAdmin())return;
      cotizCfg={...cotizCfg,error:p};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      if(quoteDraft){quoteDraft['q-error']=String(p);try{localStorage.setItem('3dp-draft',JSON.stringify(quoteDraft));}catch(_){}}
      setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).catch(()=>{});
      showToast('El cotizador ahora usa '+p+'% de colchón ✓');render();
    };

    // ── Ventana genérica (bobinas, entrega) ──
    function openModal(title,body,onSave,saveLabel){
      let m=document.getElementById('g-modal');
      if(!m){m=document.createElement('div');m.id='g-modal';m.className='g-modal';m.addEventListener('click',e=>{if(e.target===m)closeModal();});document.body.appendChild(m);}
      m.innerHTML=`<div class="modal-box"><div class="modal-head"><div class="g-modal-title">${esc(title)}</div><button class="modal-x" onclick="closeModal()"><i class="fa-solid fa-xmark"></i></button></div>${body}<button type="button" class="btn-save" id="g-modal-save"><i class="fa-solid fa-floppy-disk"></i> ${esc(saveLabel||'Guardar')}</button></div>`;
      document.getElementById('g-modal-save').onclick=onSave;
      m.style.display='flex';
    }
    window.closeModal=()=>{const m=document.getElementById('g-modal');if(m)m.style.display='none';};

