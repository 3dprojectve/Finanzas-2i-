    // ── Avisos en el teléfono: pagos reportados, datos de envío y opiniones de clientes ──
    // Funcionan mientras la app está abierta o en segundo plano. Con la app cerrada del todo haría falta el servidor.
    const seenIds={};
    // Historial: sale de los datos guardados, así aparece lo ocurrido antes y en cualquier dispositivo
    let notesSeen=0;try{notesSeen=+localStorage.getItem('3dp-notif-vistas')||0;}catch(_){}
    const localNotes=()=>{try{return JSON.parse(localStorage.getItem('3dp-notif-tareas')||'[]');}catch(_){return [];}};
    function noteList(){
      const L=[],add=(at,ico,t,b,num)=>{if(at>0)L.push({at,ico,t,b,num});};
      proofs.forEach(p=>add(p.creadoEn,'money-bill-wave','Pago reportado · '+(p.num||''),(p.moneda==='Bs'?'Bs. ':'$')+fmt(Number(p.monto)||0)+' por '+(p.metodo||'')+', ref. '+(p.ref||'—')+' · por revisar',p.num));
      allTxs.filter(t=>t.proofId).forEach(t=>add((t.createdAt?.seconds||0)*1000,'circle-check','Pago registrado',(t.concept||'')+' · $'+fmt(t.amount||0),findQ(t.quoteId)?.num));
      Object.values(clientOks).forEach(o=>add(o.creadoEn,'thumbs-up','El cliente aprobó '+(o.num||''),'Total: $'+fmt(Number(o.total)||0)+' ref. BCV',o.num));
      Object.values(ships).forEach(x=>add(x.creadoEn,'truck-fast','Datos de envío · '+(x.num||''),(x.agencia||'')+' · '+(x.nombre||''),x.num));
      Object.values(opinions).forEach(o=>add(o.creadoEn,'star','Opinión · '+(o.num||''),stars(Math.max(0,Math.min(5,o.estrellas||0)))+(o.comentario?' '+o.comentario:''),o.num));
      localNotes().forEach(n=>add(n.at,'square-check',n.t,n.b,'tareas'));
      return L.sort((a,b)=>b.at-a.at).slice(0,60);
    }
    function drawBell(){
      const n=noteList().filter(x=>x.at>notesSeen).length,b=document.getElementById('bell-n');
      if(b){b.textContent=n>9?'9+':n;b.style.display=n?'flex':'none';}
    }
    let notesShown=[];
    window.openNotes=()=>{
      notesShown=noteList();
      openModal('Notificaciones',`<div class="note-list">${notesShown.map((n,i)=>`<button type="button" class="note-row ${n.at>notesSeen?'new':''}" onclick="goNote(${i})"><i class="fa-solid fa-${n.ico}"></i><span><strong>${esc(n.t)}</strong><small>${esc(n.b)}</small><em>${new Date(n.at).toLocaleString('es-VE',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</em></span></button>`).join('')
        ||'<div class="empty">Todavía no hay notificaciones.<br>Aquí verás pagos, aprobaciones, datos de envío y opiniones de tus clientes.</div>'}</div>
        ${'Notification' in window&&Notification.permission!=='granted'?'<button type="button" class="btn-ghost" onclick="enableNotif()"><i class="fa-solid fa-bell"></i> Activar avisos en este dispositivo</button>':''}`,()=>closeModal(),'Cerrar');
      notesSeen=Date.now();try{localStorage.setItem('3dp-notif-vistas',notesSeen);}catch(_){}
      drawBell();
    };
    window.goNote=i=>{
      const n=notesShown[i];if(!n)return;
      closeModal();
      if(n.num==='tareas')goTab('tasks');
      else if(n.num){ordersSearch=n.num;ordersView='pedidos';ordersFilter='todos';goTab('orders');}
    };
    function notifyNew(kind,ids,make){
      const prev=seenIds[kind];seenIds[kind]=new Set(ids);
      if(!prev)return; // primera carga: no avisa de lo que ya estaba
      ids.filter(i=>!prev.has(i)).forEach(i=>{const n=make(i);if(n)notify(n[0],n[1],kind+i);});
    }
    function notify(title,body,tag){
      showToast(title);
      try{
        if(!('Notification' in window)||Notification.permission!=='granted')return;
        const opt={body,tag,icon:'icono-192.png',badge:'icono-192.png'};
        if(navigator.serviceWorker?.ready)navigator.serviceWorker.ready.then(r=>r.showNotification(title,opt)).catch(()=>{});
        else new Notification(title,opt);
      }catch(_){}
    }
    function setBadge(){
      drawBell();
      try{const n=proofs.length;if(navigator.setAppBadge){n?navigator.setAppBadge(n):navigator.clearAppBadge();}}catch(_){}
    }
    const notifState=()=>!('Notification' in window)?'no':Notification.permission;
    // ── Avisos con la app cerrada (Web Push). Los envía el servidor de Cloudflare del cotizador cada 5 minutos ──
    const VAPID_PUBLICA='BJU11HuqH4A9io0lW_T3Ugn8DSqiuMGYWUGMH4czAq_QlJHIq7aJaj4u-YzoQNtA9xlla_8k6S-uV9WHrJmQcJk';
    const deB64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((t.length+3)%4)),c=>c.charCodeAt(0));
    async function pushSub(){try{const r=await navigator.serviceWorker.ready;return await r.pushManager.getSubscription();}catch(_){return null;}}
    async function pushGuardada(end){
      try{const d=await getDoc(doc(db,'users',ws,'settings','push'));return !!(d.exists()&&(d.data().subs||[]).some(x=>x.endpoint===end));}catch(_){return null;}
    }
    async function drawPush(){
      const slot=document.getElementById('push-slot');if(!slot)return;
      const s=await pushSub();
      if(!(s&&Notification.permission==='granted'))return;
      let ok=await pushGuardada(s.endpoint);
      if(ok===false){try{await guardarPush(s,false);ok=true;}catch(_){}}
      if(!document.body.contains(slot))return;
      slot.innerHTML=ok
        ?'<span class="settings-desc" style="margin:0"><strong>Activado en este dispositivo ✓</strong> · guardado en el servidor</span> <button class="btn-ghost" onclick="pushOn(true)">Enviarme otra prueba</button> <button class="btn-ghost" onclick="pushOff()">Desactivar</button>'
        :'<span class="settings-desc" style="margin:0">Este teléfono tiene permiso, pero no se pudo guardar en el servidor.</span> <button class="btn-action" onclick="pushOn()"><i class="fa-solid fa-rotate"></i> Reintentar</button>';
    }
    async function guardarPush(sub,nuevo=true){
      const j=sub.toJSON(),disp=/iPhone|iPad/.test(navigator.userAgent)?'iPhone':/Android/.test(navigator.userAgent)?'Android':'Computadora';
      await guardarSubs(l=>{const prev=l.find(x=>x.endpoint===j.endpoint);return [...l.filter(x=>x.endpoint!==j.endpoint),{endpoint:j.endpoint,keys:j.keys,disp,at:Date.now(),nuevo:nuevo||!prev}].slice(-8);});
    }
    // Al entrar: si este teléfono ya tiene avisos pero el servidor no lo conoce, se vuelve a guardar solo
    async function syncPush(){
      if(!isAdmin()||!('PushManager' in window)||Notification.permission!=='granted')return;
      const s=await pushSub();if(!s)return;
      if(await pushGuardada(s.endpoint)===false)guardarPush(s,true).catch(()=>{});
    }
    async function guardarSubs(cambiar){
      const ref=doc(db,'users',ws,'settings','push'),s=await getDoc(ref);
      const subs=cambiar((s.exists()&&s.data().subs)||[]);
      await setDoc(ref,{subs},{merge:true});
    }
    window.pushOn=async(prueba)=>{
      if(!isAdmin()){showToast('Solo el administrador puede activar estos avisos','err');return;}
      try{
        if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted'){showToast('No diste permiso para los avisos','err');return;}
        const r=await navigator.serviceWorker.ready;
        const sub=(await r.pushManager.getSubscription())||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:deB64(VAPID_PUBLICA)});
        await guardarPush(sub,true);
        showToast(prueba?'Prueba pedida: llega en menos de 5 minutos ✓':'Listo: en menos de 5 minutos te llega un aviso de prueba ✓');
        drawPush();
      }catch(e){showToast(/iPhone|iPad/.test(navigator.userAgent)?'En iPhone, primero instala la app en la pantalla de inicio y ábrela desde ahí.':'No se pudieron activar los avisos: '+(e?.code||e?.message||'error').toString().slice(0,90),'err');}
    };
    window.pushOff=async()=>{
      const s=await pushSub();if(!s)return;
      const end=s.endpoint;await s.unsubscribe().catch(()=>{});
      await guardarSubs(l=>l.filter(x=>x.endpoint!==end)).catch(()=>{});
      showToast('Avisos con la app cerrada desactivados');renderSettings();
    };
    window.enableNotif=async()=>{
      if(!('Notification' in window)){showToast('Este navegador no permite avisos. En iPhone, primero instala la app en la pantalla de inicio.','err');return;}
      const p=await Notification.requestPermission();
      showToast(p==='granted'?'Avisos activados en este dispositivo ✓':'Los avisos quedaron bloqueados. Actívalos en los ajustes del teléfono.',p==='granted'?'ok':'err');
      if(p==='granted')notify('Avisos activados','Así te avisará la app cuando un cliente reporte un pago.','prueba');
      if(activeTab==='settings')renderSettings();
    };

    // ═════════ AUTOMATIZACIONES: mensaje por etapa · fecha sugerida · recordatorios en lote ═════════
    const autoMsgOn=()=>{try{return localStorage.getItem('3dp-automsg')!=='0';}catch(_){return true;}};
    window.setAutoMsg=v=>{try{localStorage.setItem('3dp-automsg',v?'1':'0');}catch(_){}showToast(v?'Mensajes por etapa activados ✓':'Mensajes por etapa desactivados');};

    // ── Fecha de entrega sugerida según la cola de impresión ──
    const prodHoras=()=>Math.min(240,Math.max(1,Number(cotizCfg.horasDia)||10));
    function fechaSugerida(){
      const mine=allPieces().reduce((s,i)=>s+(i.minutos||0)*(i.cant||1),0);
      if(!(mine>0))return null;
      const cola=quotes.filter(q=>['aprobada','imprimiendo'].includes(q.status)&&q.id!==editingQuote?.id).reduce((s,q)=>s+(q.minutos||0)*(q.cant||1),0);
      // días de impresión + 1 día para acabado y empaque; los domingos no cuentan
      let n=Math.ceil((cola+mine)/60/prodHoras())+1;
      const d=new Date();
      while(n>0){d.setDate(d.getDate()+1);if(d.getDay()!==0)n--;}
      const p=x=>String(x).padStart(2,'0');
      return {iso:d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()),cola,mine};
    }
    function updateFechaSug(){
      const el=document.getElementById('q-fecha-sug');if(!el)return;
      const s=fechaSugerida();
      if(!s){el.innerHTML='';return;}
      const cur=document.getElementById('q-fecha')?.value||'';
      el.innerHTML=`<span class="sug-main">Sugerida: <strong>${fmtFecha(s.iso)}</strong>`+(cur===s.iso?' ✓':` <button type="button" class="link-btn" onclick="useFechaSug('${s.iso}')">Usar</button>`)+`</span>`
        +`<span class="sug-detail">En cola ${s.cola?fmtMin(s.cola):'nada'} + este pedido ${fmtMin(s.mine)}, a ${prodHoras()} h de impresión al día. <button type="button" class="link-btn" onclick="setProdHoras()">Cambiar horas</button></span>`;
    }
    window.useFechaSug=iso=>{const el=document.getElementById('q-fecha');if(el){el.value=iso;calcQuote();}};
    window.setProdHoras=()=>{
      const v=prompt('¿Cuántas horas al día imprimen tus máquinas en total?\n(Con 2 impresoras a 10 h cada una, escribe 20)',prodHoras());
      if(v===null)return;
      const n=pn(v);
      if(!(n>0)){showToast('Escribe un número de horas','err');return;}
      cotizCfg={...cotizCfg,horasDia:Math.min(240,n)};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      if(isAdmin())setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).catch(()=>{});
      calcQuote();
    };

    // ── Recordatorios en lote: cotizaciones sin respuesta y saldos por cobrar, uno tras otro ──
    function reminderList(){
      const out=[],hoy=today();
      quotes.forEach(q=>{
        const st=q.status||'borrador';
        if(q.autoPend?.texto&&st!=='rechazada')out.push({q,kind:'auto',txt:(AUTO_K[q.autoPend.kind]||'Aviso')+' listo para mandar'});
        if(st==='enviada'){
          const d=daysSince(Math.max(q.sentAt||0,q.remindedAt||0)||qDate(q).getTime());
          if(d>=2)out.push({q,kind:'recordar',perder:(q.reminders||0)>=1,txt:(q.reminders?'Ya le recordaste '+q.reminders+' vez'+(q.reminders>1?'es':'')+' · ':'')+'Sin respuesta hace '+d+' días · $'+fmt(qTotRef(q))});
        }else if(st==='borrador'&&q.origen==='web'){
          out.push({q,kind:'web',txt:'Pedido de la tienda por confirmar · $'+fmt(qTotRef(q))});
        }else if(st==='borrador'&&q.createdAt){
          const d=daysSince(qDate(q).getTime());
          if(d>=1)out.push({q,kind:'enviar',txt:'Borrador sin enviar hace '+d+' día'+(d!==1?'s':'')+' · $'+fmt(qTotRef(q))});
        }else if(isWon(q)&&qPend(q)*qTotRef(q)>0.009&&daysSince(q.cobroAt||0)>=1&&(st==='lista'||st==='entregada'||(q.fechaEntrega&&q.fechaEntrega<=hoy))){
          out.push({q,kind:'cobrar',txt:'Saldo por cobrar: $'+fmt(qPend(q)*qTotRef(q))+(st==='lista'?' · lista para entregar':st==='entregada'?' · ya entregado':q.fechaEntrega===hoy?' · se entrega hoy':' · ya pasó la fecha de entrega')});
        }
      });
      const orden={web:0,auto:1,cobrar:2,recordar:3,enviar:4};
      return out.sort((a,b)=>orden[a.kind]-orden[b.kind]);
    }
    function reminderResumen(l){
      const c=k=>l.filter(x=>x.kind===k).length,p=[];
      if(c('web'))p.push(c('web')+' pedido'+(c('web')>1?'s':'')+' de la web');
      if(c('auto'))p.push(c('auto')+' aviso'+(c('auto')>1?'s':'')+' por mandar');
      if(c('cobrar'))p.push('cobrar a '+c('cobrar'));
      if(c('recordar'))p.push(c('recordar')+' sin respuesta');
      if(c('enviar'))p.push(c('enviar')+' borrador'+(c('enviar')>1?'es':'')+' sin enviar');
      return p.join(' · ');
    }
    function remindersBtnHTML(){
      if(!canWrite())return '';
      const n=reminderList().length;
      return n?`<div class="rem-wrap"><button class="btn-action" onclick="openReminders()"><i class="fa-brands fa-whatsapp"></i> Recordatorios pendientes (${n})</button></div>`:'';
    }
    window.openReminders=()=>{
      const l=reminderList();
      openModal('Recordatorios pendientes',
        `<div class="settings-desc">Toca cada uno: se abre WhatsApp con el mensaje ya escrito y solo le das a enviar.</div>`+
        (l.length?l.map(({q,kind,txt,perder})=>`<div class="act-row">
          <div class="act-info"><strong>${esc(q.num||'')} · ${esc(q.cliente||'')}</strong><span>${esc(txt)}</span></div>
          ${kind==='auto'?`<button class="ord-btn ord-btn--wa" onclick="sendPend('${q.id}',this)"><i class="fa-brands fa-whatsapp"></i> Enviar</button>`:kind==='web'?`<button class="ord-btn ord-btn--main" onclick="closeModal();goTab('orders')"><i class="fa-solid fa-cart-shopping"></i> Ver</button>`:waPhone(q.telefono)?`<button class="ord-btn ord-btn--wa" onclick="remindOne('${q.id}','${kind}',this)"><i class="fa-brands fa-whatsapp"></i> ${kind==='cobrar'?'Cobrar':kind==='enviar'?'Enviar':'Recordar'}</button>`:'<span class="st">Sin teléfono</span>'}
          ${perder?`<button class="ord-btn" onclick="closeModal();setQuoteStatus('${q.id}','rechazada')" title="Marcarla como perdida"><i class="fa-solid fa-xmark"></i> Perdida</button>`:''}
        </div>`).join(''):'<div class="empty">No hay nada pendiente por recordar.</div>')+'<div style="height:12px"></div>',
        closeModal,'Cerrar');
    };
    window.remindOne=(id,kind,btn)=>{
      waQuote(id,kind);
      if(kind==='cobrar')qUpdate(id,{cobroAt:Date.now()});
      if(kind==='recordar')qUpdate(id,{reminders:(findQ(id)?.reminders||0)+1});
      if(btn){btn.disabled=true;btn.innerHTML='Enviado ✓';btn.classList.remove('ord-btn--wa');}
    };

