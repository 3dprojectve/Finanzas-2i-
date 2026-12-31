    // ═════════ PEDIDOS · INVENTARIO · APRENDIZAJE · WHATSAPP · ARCHIVO LAMINADO ═════════
    const Q_STATUS={borrador:'Borrador',enviada:'Enviada',aprobada:'Confirmado',imprimiendo:'Imprimiendo',empacando:'Empacando',lista:'Lista para entregar',entregada:'Entregada',rechazada:'Rechazada'};
    // Icono de cada etapa. Los mismos dibujos están en seguimiento.html (lo que ve el cliente).
    const ST_ICONS={
      borrador:'<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
      enviada:'<path d="M21 3L3 10l7 3 3 7z"/><path d="M21 3L10 13"/>',
      aprobada:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/>',
      imprimiendo:'<path d="M5 21V3h14v18M2.5 21h19M5 6.5h14"/><path d="M9 21v-4.5h6V21"/><g class="ic-boq"><path d="M10 6.5v3l2 2.5 2-2.5v-3"/></g>',
      empacando:'<path d="M3 8l9-5 9 5v9l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v9M7.5 5.5l9 5"/>',
      lista:'<path d="M5 8h14l1 13H4z"/><path d="M9 11V7a3 3 0 016 0v4"/>',
      listaEnvio:'<path d="M4 10v11h16V10M2 10l2-6h16l2 6z"/><path d="M9 21v-6h6v6"/>',
      entregada:'<path d="M3 11l9-8 9 8M5 9.5V21h14V9.5"/><path d="M9 15l2 2 4-4"/>',
      entregadaEnvio:'<g class="ic-cam"><path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/></g>',
      rechazada:'<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'
    };
    const stIcon=(st,envio)=>`<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true">${(envio&&ST_ICONS[st+'Envio'])||ST_ICONS[st]||ST_ICONS.borrador}</svg>`;
    const stName=(st,envio)=>envio&&st==='entregada'?'Enviado':envio&&st==='lista'?'Lista para enviar':Q_STATUS[st]||st;
    // Recorrido del pedido en iconos: lo hecho, lo actual y lo que falta
    function stTrack(q){
      const fl=WON.filter(x=>!(x==='empacando'&&q.noPack)),at=fl.indexOf(q.status);
      return `<div class="st-track" role="img" aria-label="Etapa ${at+1} de ${fl.length}: ${stName(q.status,q.envio)}">${fl.map((x,i)=>`<span class="${i<at?'done':i===at?'now':''}" title="${stName(x,q.envio)}">${stIcon(x,q.envio)}</span>`).join('')}</div>`;
    }
    const WON=['aprobada','imprimiendo','empacando','lista','entregada'];
    const IN_PROD=['aprobada','imprimiendo','empacando'];
    const LOW_STOCK=150; // gramos: por debajo de esto la bobina se marca como baja
    const r2=n=>Math.round(n*100)/100;
    const qDate=q=>q.createdAt?.seconds?new Date(q.createdAt.seconds*1000):new Date();
    const isWon=q=>WON.includes(q.status);
    // Precio ref. BCV por pieza: queda fijo al aprobar; antes de eso se recalcula con las tasas de hoy
    // Precio en $ referencial BCV de un precio en divisas, con las tasas de hoy
    // ── Tarjeta de fidelidad: un sello por compra pagada y entregada; al completarla, descuento en el pedido siguiente ──
    // Cada cliente se reconoce por su WhatsApp. "desde" evita contar compras anteriores al programa.
    const FID_DEFAULT={on:true,min:10,n:5,pct:15,desde:'2026-12-13',refPct:10};
    const fidCfg=()=>({...FID_DEFAULT,...(cotizCfg.fid||{})});
    function fidOf(q){
      const c=fidCfg(),tel=waPhone(q.telefono);
      if(!c.on||!tel)return null;
      const t0=new Date(c.desde+'T00:00:00').getTime();
      const suyos=[...quotes.filter(x=>x.id!==q.id),q].filter(x=>waPhone(x.telefono)===tel);
      const cuenta=x=>x.status==='entregada'&&(x.deliveredAt||x.steps?.entregada||0)>=t0&&qPend(x)<0.005&&qTotRef(x)>=c.min-0.005;
      // También suma un sello por cada amigo recomendado que ya recibió y pagó su primera compra
      const amigos=[...quotes.filter(x=>x.id!==q.id),q].filter(x=>x.referido?.tel===tel&&waPhone(x.telefono)!==tel&&cuenta(x)).length;
      const ganados=suyos.filter(cuenta).length+amigos;
      const usados=suyos.reduce((a,x)=>a+(x.premio&&x.status!=='rechazada'?Number(x.premio.n)||0:0),0);
      const s=Math.max(0,ganados-usados);
      return {s:Math.min(s,c.n),n:c.n,min:c.min,pct:c.pct,listo:s>=c.n,usado:q.premio?Number(q.premio.pct)||0:0,refPct:c.refPct,amigo:q.referido?Number(q.referido.pct)||0:0};
    }
    const fidKey=f=>f?[f.s,f.n,f.min,f.pct,f.listo,f.usado,f.refPct,f.amigo].join('|'):'off';
    // Cuando cambian los sellos de un cliente, se actualizan sus enlaces recientes
    let cotizLoaded=false,quotesLive=false;
    const fidSent={};
    function fidSync(){
      if(!cotizLoaded||!quotesLive||!canWrite())return;
      quotes.filter(q=>q.track&&q.status!=='rechazada'&&Date.now()-qDate(q).getTime()<120*864e5).filter(q=>{
        const k=fidKey(fidOf(q));
        return k!==(q.fidKey||'off')&&fidSent[q.id]!==k;
      }).slice(0,20).forEach(async q=>{
        const k=fidSent[q.id]=fidKey(fidOf(q));
        if(await pushTrack(q))updateDoc(qDoc(q.id),{fidKey:k}).catch(()=>{});
      });
    }
    // Precio de una cotización sin confirmar con un descuento; queda como precio puesto a mano para que no se pierda al editar
    function discountPatch(q,pct){
      const k=bcvRate>0&&cobroRate()>0?cobroRate()/bcvRate:1;
      const baja=i=>{
        if(q.div){const p=r2((i.precioUSD||0)*(1-pct/100));return {refFix:0,precioUSD:p,draft:{...(i.draft||{}),'q-manual':nv(p),'q-manual-tipo':'div'}};}
        const ref=r2(itemRef(i)*(1-pct/100));
        return {refFix:ref,precioUSD:r2(ref/k),draft:{...(i.draft||{}),'q-manual':nv(ref),'q-manual-tipo':'ref'}};
      };
      if(isMulti(q)){
        const items=q.items.map(i=>({...i,...baja(i)}));
        return {items,precioUSD:r2(items.reduce((a,i)=>a+i.precioUSD*(i.cant||1),0)),refUnit:r2(items.reduce((a,i)=>a+(q.div?i.precioUSD:i.refFix)*(i.cant||1),0)),draft:items[items.length-1].draft};
      }
      const b=baja(q);return {...b,refUnit:q.div?b.precioUSD:b.refFix};
    }
    function discountText(q,patch){
      const n=q.cant||1,gana=(patch.precioUSD-(q.costoUnit||0))*n;
      return 'Total: $'+fmt(qTotRef(q))+' → $'+fmt(patch.refUnit*n)+' '+monQ(q)+'\nTe quedan $'+fmt(gana)+' de ganancia.'+(gana<0?'\n\nOJO: estarías cobrando por debajo de tu costo.':'');
    }
    const sinDescuento=q=>!q.premio&&!q.referido&&!isWon(q)&&q.status!=='rechazada';
    window.applyPrize=async id=>{
      const q=findQ(id),f=q&&fidOf(q);
      if(!f||!f.listo||!sinDescuento(q)||!canWrite())return;
      const patch=discountPatch(q,f.pct);
      if(!confirm('¿Aplicar el premio de '+f.pct+' % a '+q.num+'?\n'+discountText(q,patch)+'\n\nSe usan sus '+f.n+' sellos.'))return;
      patch.premio={pct:f.pct,n:f.n,at:Date.now()};
      if(await qUpdate(id,patch,'Premio aplicado a '+q.num+' ✓')&&q.track)pushTrack({...q,...patch});
    };

    // ── Referidos: el código es el número de un pedido de quien recomienda ──
    const esNuevo=q=>{const t=waPhone(q.telefono);return !!t&&!quotes.some(x=>x.id!==q.id&&waPhone(x.telefono)===t&&(isWon(x)||(x.referido&&x.status!=='rechazada')));};
    const puedeReferido=q=>{const c=fidCfg();return c.on&&c.refPct>0&&sinDescuento(q)&&esNuevo(q);};
    function findReferrer(codigo){
      const n=parseInt(String(codigo||'').replace(/\D/g,''),10);
      if(!(n>0))return null;
      return quotes.find(x=>isWon(x)&&waPhone(x.telefono)&&parseInt(String(x.num||'').replace(/\D/g,''),10)===n)||null;
    }
    window.refDialog=id=>{
      const q=findQ(id);if(!q||!puedeReferido(q)||!canWrite())return;
      const pct=fidCfg().refPct;
      openModal('Vino recomendado · '+q.num,`
        <div class="settings-desc">Escribe el código que te dio. Es el número de pedido de quien lo recomendó. Este cliente recibe ${pct} % de descuento, y quien lo recomendó gana un sello cuando este pedido esté pagado y entregado.</div>
        <div class="form-group"><label>Código</label><input type="text" id="ref-code" maxlength="20" placeholder="Ej: COT-0007" autocomplete="off"/></div>`,
        async()=>{
          const r=findReferrer(document.getElementById('ref-code').value);
          if(!r){showToast('No encontré un pedido confirmado con ese código y con WhatsApp','err');return;}
          if(waPhone(r.telefono)===waPhone(q.telefono)){showToast('Ese código es del mismo cliente','err');return;}
          const patch=discountPatch(q,pct);
          if(!confirm('Lo recomendó '+(r.cliente||r.num)+'.\n¿Aplicar '+pct+' % a '+q.num+'?\n'+discountText(q,patch)))return;
          patch.referido={tel:waPhone(r.telefono),num:r.num,nombre:String(r.cliente||'').slice(0,60),pct,at:Date.now()};
          if(await qUpdate(id,patch,'Recomendación registrada ✓')){closeModal();if(q.track)pushTrack({...q,...patch});}
        },'Aplicar descuento');
    };
    window.saveFid=()=>{
      if(!isAdmin())return;
      const v=(i,d,a,b)=>{const n=pn(document.getElementById(i)?.value);return isNaN(n)?d:Math.min(b,Math.max(a,n));},c=fidCfg();
      cotizCfg={...cotizCfg,fid:{...c,on:!!document.getElementById('fid-on')?.checked,min:r2(v('fid-min',c.min,0,100000)),n:Math.round(v('fid-n',c.n,2,10)),pct:Math.round(v('fid-pct',c.pct,1,50)),refPct:Math.round(v('fid-ref',c.refPct,0,50))}};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).then(()=>{showToast('Tarjeta de fidelidad guardada ✓');fidSync();}).catch(()=>showToast('Guardado solo en este dispositivo','err'));
      renderSettings();
    };
    window.saveCajas=()=>{
      if(!isAdmin())return;
      const v=id=>document.getElementById(id)?.value||'',num=(id,d)=>{const n=pn(v(id));return isNaN(n)?d:Math.max(0,n);},c=cajasCfg();
      const fijos=v('cj-fijos').split('\n').map(l=>l.match(/^(.+?)[:=\-–]\s*\$?\s*([\d.,]+)\s*$/)).filter(Boolean).map(m=>({n:m[1].trim().slice(0,40),m:r2(pn(m[2])||0)}));
      const pcts=(pre,keys)=>Object.fromEntries(keys.map(k=>[k,Math.round(num(pre+k,0))]));
      const con=pcts('cj-c-',['deuda','reg','res','sueldo']),sin=pcts('cj-s-',['reg','res','sueldo','crec']);
      const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
      if(sum(con)!==100||sum(sin)!==100){showToast('Cada reparto debe sumar 100 %','err');return;}
      cotizCfg={...cotizCfg,cajas:{...c,on:!!document.getElementById('cj-on')?.checked,desde:v('cj-desde')||c.desde,repPct:Math.min(90,num('cj-rep',c.repPct)),deuda:r2(num('cj-deuda',c.deuda)),meta:r2(num('cj-meta',c.meta)),fijos,conDeuda:con,sinDeuda:sin}};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).then(()=>showToast('Cajas guardadas ✓')).catch(()=>showToast('Guardado solo en este dispositivo','err'));
      renderSettings();
    };
    function cajasSettingsHTML(){
      const c=cajasCfg(),inp=(id,val,lab)=>`<div class="form-group"><label>${lab}</label><input type="text" inputmode="decimal" id="${id}" value="${val}"/></div>`;
      return `<div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-piggy-bank"></i> Cajas del dinero</div>
          <div class="settings-desc">Cada pago se reparte solo: primero el costo de la pieza (Reposición), luego los gastos fijos del mes (Operación) y la ganancia en porcentajes. Cuenta desde la fecha de inicio.</div>
          <div class="form-group"><label><input type="checkbox" id="cj-on" ${c.on?'checked':''}/> Mostrar las cajas en Inicio</label></div>
          <div class="form-group"><label>Empezar a contar desde</label><input type="date" id="cj-desde" value="${c.desde}"/></div>
          <div class="form-group"><label>Gastos fijos del mes (uno por línea: "Nombre: monto")</label><textarea id="cj-fijos" rows="4" class="cj-txt">${esc((c.fijos||[]).map(f=>f.n+': '+f.m).join('\n'))}</textarea><div class="rate-info">Total: $${fmt(fijosTotal(c))} al mes</div></div>
          <div class="cotiz-row-2">${inp('cj-deuda',nv(c.deuda),'Deuda del negocio ($)')}${inp('cj-meta',nv(c.meta),'Meta para registrar la empresa ($)')}</div>
          ${inp('cj-rep',c.repPct,'Costo estimado de ventas sin pedido (%)')}
          <div class="settings-desc"><strong>Reparto de la ganancia mientras hay deuda</strong> (debe sumar 100)</div>
          <div class="cj-pcts">${['deuda','reg','res','sueldo'].map(k=>inp('cj-c-'+k,c.conDeuda[k]||0,CAJA_NOM[k]+' %')).join('')}</div>
          <div class="settings-desc"><strong>Reparto sin deuda</strong> (debe sumar 100). Cuando se completa el registro, su parte va a Crecimiento.</div>
          <div class="cj-pcts">${['reg','res','sueldo','crec'].map(k=>inp('cj-s-'+k,c.sinDeuda[k]||0,CAJA_NOM[k]+' %')).join('')}</div>
          <button class="btn-action" onclick="saveCajas()"><i class="fa-solid fa-floppy-disk"></i> Guardar cajas</button>
        </div>`;
    }
    function fidSettingsHTML(){
      const c=fidCfg();
      return `<div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-gift"></i> Tarjeta de fidelidad</div>
          <div class="settings-desc">El cliente la ve en su enlace. Gana un sello por cada compra pagada y entregada, y se reconoce por su número de WhatsApp.</div>
          <div class="form-group"><label><input type="checkbox" id="fid-on" ${c.on?'checked':''}/> Mostrar la tarjeta a mis clientes</label></div>
          <div class="form-group"><label>Compra mínima para ganar un sello ($ ref. BCV)</label><input type="text" inputmode="decimal" id="fid-min" value="${nv(c.min)}"/></div>
          <div class="form-group"><label>Sellos para ganar el premio (2 a 10)</label><input type="number" id="fid-n" min="2" max="10" value="${c.n}"/></div>
          <div class="form-group"><label>Descuento del premio (%)</label><input type="number" id="fid-pct" min="1" max="50" value="${c.pct}"/></div>
          <div class="form-group"><label>Descuento para un amigo recomendado (%). Pon 0 para apagar los referidos</label><input type="number" id="fid-ref" min="0" max="50" value="${c.refPct}"/></div>
          <button class="btn-action" onclick="saveFid()"><i class="fa-solid fa-floppy-disk"></i> Guardar tarjeta</button>
        </div>`;
    }
    const refOf=p=>(bcvRate>0&&cobroRate()>0)?Math.ceil(r2(p||0)*cobroRate()/bcvRate*100-1e-9)/100:r2(p||0);
    // Las cotizaciones con varias piezas guardan cant = 1 y los totales; el detalle va en q.items
    const isMulti=q=>(q.items?.length||0)>1;
    // Precio ref. BCV de una pieza: el puesto a mano (fijo) o el calculado con las tasas de hoy
    const itemRef=i=>i.refFix>0?i.refFix:refOf(i.precioUSD);
    function qRef(q){
      // Cliente que paga en divisas: su precio es directamente el de divisas (sin brecha)
      if(q.div)return isWon(q)?(q.refUnit||q.precioUSD||0):(q.precioUSD||0);
      if(isWon(q)||!(bcvRate>0&&cobroRate()>0))return q.refUnit||q.precioUSD||0;
      if(isMulti(q))return r2(q.items.reduce((s,i)=>s+itemRef(i)*(i.cant||1),0));
      return itemRef(q);
    }
    const monQ=q=>q.div?'en divisas':'ref. BCV';
    const qPieces=q=>isMulti(q)?q.items:[{pieza:q.pieza,cant:q.cant||1,gramos:q.gramos,errPct:q.errPct,spoolId:q.spoolId}];
    const qLabel=q=>isMulti(q)?q.items.map(i=>`${i.pieza} × ${i.cant||1}`).join(' + '):`${q.pieza||'Pieza'} × ${q.cant||1}`;
    // Vencida: sigue sin aprobarse y ya pasó su fecha de vigencia
    const isExpired=q=>['borrador','enviada'].includes(q.status||'borrador')&&q.validUntil>0&&Date.now()>q.validUntil;
    const qTotRef=q=>qRef(q)*(q.cant||1);
    const qTotDiv=q=>(q.precioUSD||0)*(q.cant||1);
    const qPend=q=>{const p=Math.max(0,1-(q.paidFrac||0));return p*qTotRef(q)<0.01?0:p;}; // menos de 1 centavo cuenta como pagado
    const fmtMin=m=>{m=Math.round(m||0);const h=Math.floor(m/60);return (h?h+' h ':'')+(m%60)+' min';};
    const daysSince=ms=>Math.floor((Date.now()-ms)/864e5);
    const qDoc=id=>doc(db,'users',ws,'quotes',id);
    const sDoc=id=>doc(db,'users',ws,'spools',id);
    const findQ=id=>quotes.find(q=>q.id===id);

    function subscribeOrders(){
      subscribeImpresoras();
      [unsubQuotes,unsubSpools].forEach(u=>{if(u)u();});
      quotes=[];spools=[];
      unsubQuotes=onSnapshot(query(collection(db,'users',ws,'quotes'),orderBy('createdAt','desc')),snap=>{
        const todo=snap.docs.map(d=>({id:d.id,...d.data()}));
        quotes=todo.filter(q=>!['plantilla','porcotizar','trabajo'].includes(q.status));
        trabajos=todo.filter(q=>q.status==='trabajo');
        quotesLive=!snap.metadata.fromCache;
        todos=todo.filter(q=>q.status==='porcotizar'&&!q.hecha&&/^[A-Za-z0-9_-]+$/.test(q.id)).sort((a,b)=>(a.creadoEn||0)-(b.creadoEn||0));
        templates=todo.filter(q=>q.status==='plantilla').sort((a,b)=>String(a.nombre||'').localeCompare(String(b.nombre||'')));
        syncShips();fidSync();cliSyncPronto();
        if(activeTab==='cotizador'){fillTemplates();fillClients();}
        if(activeTab==='tasks')render();
        if(activeTab==='orders'||activeTab==='dashboard')render();
      },()=>{});
      unsubSpools=onSnapshot(collection(db,'users',ws,'spools'),snap=>{
        spools=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
        if(activeTab==='orders')render();else if(activeTab==='cotizador')fillSpoolSelect();
      },()=>{});
    }
    function stopOrders(){if(unsubDin){unsubDin();unsubDin=null;}dinero=conteo=null;if(unsubImp){unsubImp();unsubImp=null;}if(unsubVivo){unsubVivo();unsubVivo=null;}impresoras=null;vivo=null;cotizLoaded=quotesLive=false;Object.keys(fidSent).forEach(k=>delete fidSent[k]);[unsubQuotes,unsubSpools,unsubProofs,unsubShips].forEach(u=>{if(u)u();});if(unsubOps){unsubOps();unsubOps=null;}if(unsubAprob){unsubAprob();unsubAprob=null;}clientOks={};todos=[];unsubQuotes=unsubSpools=unsubProofs=unsubShips=null;quotes=[];spools=[];proofs=[];ships={};templates=[];trabajos=[];fotoMem.clear();bkSel.clear();bkCat='';opinions={};Object.keys(seenIds).forEach(k=>delete seenIds[k]);}
    // Lo que el cliente hace desde su enlace: aprobar la cotización y reportar pagos
    function subscribeClient(){
      [unsubProofs,unsubShips].forEach(u=>{if(u)u();});proofs=[];ships={};
      const rer=()=>{if(activeTab==='orders'||activeTab==='dashboard')render();};
      unsubProofs=onSnapshot(query(collection(db,'comprobantes'),where('ws','==',ws),where('estado','==','nuevo')),s=>{
        // Los reportes los escribe gente de fuera: solo se aceptan los que tienen un identificador normal
        proofs=s.docs.filter(d=>/^[A-Za-z0-9]{10,40}$/.test(d.id)).map(d=>({...d.data(),id:d.id})).sort((a,b)=>(a.creadoEn||0)-(b.creadoEn||0));
        notifyNew('pago',proofs.map(p=>p.id),id=>{const p=proofs.find(x=>x.id===id);return ['Pago reportado · '+(p.num||''),(p.moneda==='Bs'?'Bs. ':'$')+fmt(Number(p.monto)||0)+' por '+(p.metodo||'')+', ref. '+(p.ref||'—')];});
        setBadge();rer();
      },()=>{});
      // Datos de envío nacional que el cliente llena en su enlace (agencia, cédula, teléfono, dirección)
      if(unsubOps)unsubOps();opinions={};
      unsubOps=onSnapshot(query(collection(db,'opiniones'),where('ws','==',ws)),s=>{
        opinions={};s.docs.forEach(d=>{opinions[d.id]=d.data();});
        notifyNew('opinion',Object.keys(opinions),id=>['Nueva opinión · '+(opinions[id].num||''),stars(opinions[id].estrellas||0)+(opinions[id].comentario?' '+opinions[id].comentario:'')]);
        syncShips();rer();drawBell();
      },()=>{});
      // Cotizaciones que el cliente aprobó con el botón de su enlace. Es un aviso: la confirmación la sigues dando tú.
      if(unsubAprob)unsubAprob();clientOks={};aprobDenied=false;
      unsubAprob=onSnapshot(query(collection(db,'aprobaciones'),where('ws','==',ws)),s=>{
        clientOks={};s.docs.forEach(d=>{if(/^[A-Za-z0-9]{10,40}$/.test(d.id))clientOks[d.id]=d.data();});
        notifyNew('aprob',Object.keys(clientOks).map(k=>k+'_'+(clientOks[k].creadoEn||0)),id=>{const o=clientOks[id.split('_')[0]]||{};return ['El cliente aprobó la cotización '+(o.num||''),'Entra a Pedidos y confírmala para pasarla a producción.'];});
        rer();drawBell();
      },e=>{aprobDenied=e?.code==='permission-denied';});
      unsubShips=onSnapshot(query(collection(db,'envios'),where('ws','==',ws)),s=>{
        ships={};s.docs.forEach(d=>{ships[d.id]=d.data();});
        notifyNew('envio',Object.keys(ships),id=>['Datos de envío recibidos · '+(ships[id].num||''),(ships[id].agencia||'')+' · '+(ships[id].nombre||'')]);
        syncShips();rer();drawBell();
      },()=>{});
    }
    // Cuando llegan los datos de envío de un pedido, se le avisa a su enlace para que el cliente vea "recibidos"
    function syncShips(){
      if(!canWrite())return;
      quotes.forEach(q=>{
        const op=q.track&&opinions[q.track];
        if(op&&q.opinion!==op.estrellas){updateDoc(qDoc(q.id),{opinion:op.estrellas||0}).catch(()=>{});pushTrack({...q,opinion:op.estrellas||0});}
        const s=q.track&&ships[q.track];
        if(s&&(q.envioOk!==true||(q.envioAgencia||'')!==(s.agencia||''))){
          updateDoc(qDoc(q.id),{envioOk:true,envioAgencia:s.agencia||''}).catch(()=>{});
          pushTrack({...q,envioOk:true});
        }
      });
    }
    // Pedidos que entraron por la tienda web (los trae el servidor cada 5 minutos)
    function webShip(q){
      const e=q.origen==='web'&&q.web?.entrega;
      return e&&e.tipo==='nacional'&&e.agencia?{agencia:e.agencia,direccion:e.direccion,ciudad:[e.ciudad,e.estado].filter(Boolean).join(', '),nombre:e.nombre,cedula:e.cedula,telefono:e.telefono,web:true}:null;
    }
    function webHTML(q){
      const w=q.web||{},e=w.entrega||{},link=/^https:\/\//.test(w.comprobante||'')?w.comprobante:'';
      const pago=w.metodo?`Dice que pagó por <strong>${esc(w.metodo)}</strong>${w.referencia?' · ref. '+esc(w.referencia):''}${link?` · <a href="${esc(link)}" target="_blank" rel="noopener">Ver comprobante</a>`:''}. Revísalo antes de confirmar.`:'Todavía no indicó el pago.';
      const ent=e.tipo==='nacional'?'':` Entrega en persona${e.ciudad?' en '+esc(e.ciudad):''}.`;
      const sinCosto=!(q.costoUnit>0)&&!(isMulti(q)?q.items.some(i=>i.costoUnit>0):false);
      return `<div class="ord-note ord-note--web"><i class="fa-solid fa-cart-shopping"></i> <strong>Pedido de la tienda web</strong>${w.codigo?' · '+esc(w.codigo):''} · total $${fmt(Number(w.total)||0)}<br>${pago}${ent}${sinCosto?'<br><em>Sin costo cargado: toca Editar y pon los gramos para saber tu ganancia real.</em>':''}</div>`;
    }
    function shipHTML(q){
      const s=(q.track&&ships[q.track])||webShip(q);
      if(s?.agencia==='Retiro')return `<div class="ord-note ord-note--warn"><i class="fa-solid fa-person-walking"></i> <strong>El cliente prefiere pasarlo buscando.</strong> Lo pidió desde su enlace.${canWrite()&&q.status!=='entregada'?`<div class="order-actions"><button class="ord-btn ord-btn--main" onclick="toggleEnvio('${q.id}',null,true)"><i class="fa-solid fa-check"></i> Cambiar a retiro en persona</button></div>`:''}</div>`;
      if(!s)return `<div class="ord-note"><i class="fa-solid fa-truck-fast"></i> <strong>Envío nacional.</strong> ${isWon(q)?'El cliente todavía no llena sus datos de envío en el enlace.':'Cuando confirmes el pedido, el cliente llena sus datos de envío en el enlace.'}</div>`;
      const dir=[s.agencia,s.direccion,s.ciudad,'Venezuela'].filter(Boolean).join(', ');
      return `<div class="ord-note ord-note--ok"><i class="fa-solid fa-truck-fast"></i> <strong>Envío por ${esc(s.agencia||'')}</strong>${q.guia?' · guía '+esc(q.guia):''}
        <div class="ship-data">${esc(s.nombre||'')} · C.I. ${esc(s.cedula||'')} · Tel. ${esc(s.telefono||'')}<br>${esc(s.direccion||'')}${s.ciudad?' — '+esc(s.ciudad):''}<br><em>${s.web?'Datos que el cliente dejó al comprar en la tienda.':s.confirmado?'El cliente eligió la agencia de la lista o la confirmó en Google Maps.':'El cliente no confirmó la agencia en el mapa.'}</em></div>
        <div class="order-actions"><a class="ord-btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dir)}"><i class="fa-solid fa-map-location-dot"></i> Ver en Google Maps</a><button class="ord-btn" onclick="copyShip('${q.id}')"><i class="fa-solid fa-copy"></i> Copiar datos</button></div></div>`;
    }
    window.copyShip=async id=>{
      const q=findQ(id),s=q&&q.track&&ships[q.track];if(!s)return;
      const t=`Envío ${q.num} — ${s.agencia}\n${s.nombre}\nC.I. ${s.cedula}\nTel. ${s.telefono}\n${s.direccion}${s.ciudad?'\n'+s.ciudad:''}`;
      try{await navigator.clipboard.writeText(t);showToast('Datos de envío copiados ✓');}
      catch(_){showToast('No se pudo copiar','err');}
    };
    const quiereRetiro=q=>!!(q.envio&&q.track&&ships[q.track]?.agencia==='Retiro'&&q.status!=='entregada'&&q.status!=='rechazada');
    window.toggleEnvio=async(id,el,directo)=>{
      const q=findQ(id);if(!q)return;
      const back=()=>{if(el)el.checked=!!q.envio;};
      if(q.envio&&!directo&&!confirm('¿Quitar el envío nacional de '+q.num+'? Pasa a entrega personal.')){back();return;}
      const patch={envio:!q.envio};
      // también en el borrador guardado, para que al Editar no vuelva al valor anterior
      if(q.draft&&Object.keys(q.draft).length)patch.draft={...q.draft,'q-entrega':!q.envio};
      if(await qUpdate(id,patch,q.num+(q.envio?': entrega personal':': envío nacional'))){if(q.track)pushTrack({...q,envio:!q.envio});}
      else back();
    };
    // El cliente tocó "Aprobar cotización" en su enlace. No confirma nada por sí solo: tú decides con el botón Aprobar.
    const clientApproved=q=>!!(q&&q.status==='enviada'&&q.track&&clientOks[q.track]&&(clientOks[q.track].creadoEn||0)>(q.reopenedAt||0));
    const okPhoto=s=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(s||''));
    function proofHTML(p,q){
      return `<div class="ord-note ord-note--ok"><i class="fa-solid fa-receipt"></i> <strong>Pago reportado por el cliente:</strong> ${p.moneda==='Bs'?'Bs. ':'$'}${fmt(Number(p.monto)||0)} · ${esc(p.metodo||'')} · ref. ${esc(p.ref||'—')} · ${fmtD(p.creadoEn||Date.now())}
        ${canWrite()?`<div class="order-actions">${okPhoto(p.foto)?`<button class="ord-btn" onclick="viewProof('${p.id}')"><i class="fa-solid fa-image"></i> Ver foto</button>`:''}${isWon(q)?`<button class="ord-btn ord-btn--main" onclick="payQuote('${q.id}','${p.id}')"><i class="fa-solid fa-dollar-sign"></i> Registrar pago</button>`:''}<button class="ord-btn" onclick="dropProof('${p.id}')"><i class="fa-solid fa-xmark"></i> Descartar</button></div>${isWon(q)?'':'<div style="margin-top:6px">Confirma el pedido para poder registrar este pago.</div>'}`:''}</div>`;
    }
    window.viewProof=id=>{
      const p=proofs.find(x=>x.id===id);if(!p||!okPhoto(p.foto))return;
      openModal('Comprobante · ref. '+(p.ref||''),`<img class="proof-img" src="${p.foto}" alt="Comprobante de pago"/>`,closeModal,'Cerrar');
    };
    window.dropProof=async id=>{
      if(!canWrite()||!confirm('¿Descartar este comprobante? Úsalo si está repetido o no corresponde.'))return;
      try{await updateDoc(doc(db,'comprobantes',id),{estado:'descartado',revisadoPor:currentUser.email||''});showToast('Comprobante descartado');}
      catch(_){showToast('No se pudo descartar','err');}
    };
    function tallerSettingsHTML(){
      const f=(id,lbl,v,ph,type='text',max=80)=>`<div class="form-group"><label for="${id}">${lbl}</label><input type="${type}" id="${id}" maxlength="${max}" value="${esc(v||'')}" placeholder="${esc(ph)}" autocomplete="off"/></div>`;
      const lg=okLogo(taller.logo);
      return `<div class="settings-section" id="taller-sec">
        <div class="settings-label"><i class="fa-solid fa-store"></i> Datos del taller</div>
        <div class="settings-desc">Tu marca: sale en la app, en el PDF, en los mensajes de WhatsApp y en el enlace que ve tu cliente.</div>
        <div class="taller-logo">
          <img id="tl-prev" src="${lg||window.LOGO_3DP_ICON}" alt="Logo"/>
          <div><button type="button" class="btn-ghost" onclick="document.getElementById('tl-file').click()"><i class="fa-solid fa-image"></i> Cambiar logo</button>
          ${lg?`<button type="button" class="btn-ghost" onclick="tallerLogoQuitar()">Quitar</button>`:''}
          <div class="settings-desc" style="margin:6px 0 0">PNG o JPG, de preferencia cuadrado.</div></div>
          <input type="file" id="tl-file" accept="image/png,image/jpeg,image/webp" hidden onchange="tallerLogo(this.files[0]);this.value=''"/>
        </div>
        ${f('tl-nombre','Nombre',taller.nombre,'Ej: Mi Taller 3D',  'text',40)}
        ${f('tl-lema','Lema (sale en el PDF)',taller.lema,'Ej: Impresión 3D a tu medida','text',80)}
        <div class="two-col">${f('tl-wa','WhatsApp del negocio',taller.whatsapp,'0412-1234567','tel',20)}${f('tl-ig','Instagram',taller.instagram,'@mitaller','text',40)}</div>
        ${f('tl-correo','Correo',taller.correo,'mitaller@gmail.com','email',80)}
        ${f('tl-tienda','Catálogo o tienda en línea (opcional)',taller.tienda,'https://…','url',200)}
        <div class="form-group"><label for="tl-desc">Qué hacen (para la página de invitados)</label><input type="text" id="tl-desc" maxlength="200" value="${esc(taller.descripcion||'')}" placeholder="hacemos llaveros, figuras y repuestos a tu medida"/></div>
        <div class="form-group"><label for="tl-color">Color de la marca</label><div class="taller-color"><input type="color" id="tl-color" value="${okColor(taller.color)}"/><span>Botones, tarjetas y PDF</span></div>
          <button type="button" class="btn-ghost" style="margin-top:8px" onclick="colorOriginal()"><i class="color-pt" style="background:${TALLER_DEF.color}"></i> Volver al verde original</button></div>
        <button class="btn-action" onclick="saveTaller()"><i class="fa-solid fa-floppy-disk"></i> Guardar datos del taller</button>
        <button class="btn-ghost" style="margin-top:8px;width:100%" onclick="openVersiones()"><i class="fa-solid fa-rotate-left"></i> Deshacer: volver a como estaba</button>
        <button class="btn-ghost" style="margin-top:8px;width:100%" onclick="openOnboarding()"><i class="fa-solid fa-wand-magic-sparkles"></i> Asistente: impresora, costos y ganancia</button>
      </div>`;
    }
    // Logo: se reduce en el teléfono (256 px para la app y el PDF, 96 px para el enlace del cliente)
    function shrinkLogo(file,size){
      return new Promise((ok,no)=>{
        const fr=new FileReader();fr.onerror=no;fr.onload=()=>{const im=new Image();im.onerror=no;im.onload=()=>{
          const s=Math.min(1,size/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*s)),h=Math.max(1,Math.round(im.height*s));
          const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);ok(c.toDataURL('image/png'));
        };im.src=fr.result;};fr.readAsDataURL(file);
      });
    }
    let tallerLogoNuevo=null;
    window.tallerLogo=async file=>{
      if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type)){showToast('Usa una imagen PNG o JPG','err');return;}
      try{
        const logo=await shrinkLogo(file,256),logoMini=await shrinkLogo(file,96);
        if(logo.length>300000){showToast('El logo es muy pesado aun reducido','err');return;}
        tallerLogoNuevo={logo,logoMini};
        const p=document.getElementById('tl-prev');if(p)p.src=logo;
        showToast('Logo listo: toca Guardar datos del taller');
      }catch(_){showToast('No se pudo leer la imagen','err');}
    };
    window.tallerLogoQuitar=()=>{tallerLogoNuevo={logo:'',logoMini:''};const p=document.getElementById('tl-prev');if(p)p.src=LOGO_BASE.icon;showToast('Toca Guardar para quitar el logo');};
    // Versiones anteriores de la marca: cada cambio guarda cómo estaba, para poder echar para atrás
    const MARCA=['nombre','lema','whatsapp','instagram','correo','tienda','descripcion','color','logo','logoMini'];
    const marcaDe=x=>Object.fromEntries(MARCA.map(k=>[k,String(x[k]||'')]));
    const mismaMarca=(a,b)=>MARCA.every(k=>String(a[k]||'')===String(b[k]||''));
    const refAntes=()=>doc(db,'users',ws,'settings','taller-antes');
    async function versionesTaller(){
      try{const s=await getDoc(refAntes());if(s.exists())return (s.data().versiones||[]).filter(x=>x&&x.nombre);}catch(_){}
      try{return JSON.parse(localStorage.getItem('3dp-taller-antes-'+ws)||'[]');}catch(_){return [];}
    }
    let colaAntes=Promise.resolve(); // en fila: dos cambios seguidos no se pisan
    const guardarAntes=antes=>colaAntes=colaAntes.then(()=>anotarAntes(antes)).catch(()=>{});
    async function anotarAntes(antes){
      const w=ws,ref=refAntes();
      let l=(await versionesTaller()).filter(x=>!mismaMarca(x,antes));
      if(w!==ws)return;
      l=[{...antes,fecha:Date.now()},...l].slice(0,8);
      while(l.length>1&&JSON.stringify(l).length>800000)l.pop();
      try{localStorage.setItem('3dp-taller-antes-'+w,JSON.stringify(l));}catch(_){}
      setDoc(ref,{versiones:l}).catch(()=>{}); // sin esperar: sin internet no termina
    }
    function cambiarMarca(nuevo,msg){
      const antes=marcaDe(taller);
      taller={...taller,...nuevo,ws};tallerLogoNuevo=null;
      if(!mismaMarca(antes,taller))guardarAntes(antes);
      try{localStorage.setItem('3dp-taller',JSON.stringify(taller));}catch(_){}
      applyTaller();
      planNombreSync();
      setDoc(doc(db,'users',ws,'settings','taller'),{...taller,ws:null}).then(()=>showToast(msg)).catch(()=>showToast('Guardado solo en este dispositivo','err'));
    }
    // Solo toca el color: lo demás que esté escrito sin guardar se queda en pantalla
    window.colorOriginal=()=>{
      if(!isAdmin())return;
      const logoPend=tallerLogoNuevo;
      cambiarMarca({color:TALLER_DEF.color},'Color original de vuelta ✓');
      tallerLogoNuevo=logoPend;
      const c=document.getElementById('tl-color');if(c)c.value=TALLER_DEF.color;
    };
    let versionesVistas=[];
    window.openVersiones=async()=>{
      if(!isAdmin())return;
      await colaAntes;
      versionesVistas=(await versionesTaller()).filter(x=>!mismaMarca(x,taller));
      if(es3dp()&&(taller.color.toLowerCase()!==TALLER_DEF.color.toLowerCase()||okLogo(taller.logo)))versionesVistas.push({...marcaDe(taller),color:TALLER_DEF.color,logo:'',logoMini:'',original:1});
      const f=x=>new Date(x.fecha).toLocaleString('es-VE',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
      const cambios=x=>[['color','color'],['logo','logo'],['nombre','nombre'],['whatsapp','WhatsApp'],['instagram','Instagram'],['correo','correo'],['lema','lema'],['tienda','catálogo'],['descripcion','descripción']].filter(([k])=>String(x[k]||'')!==String(taller[k]||'')).map(k=>k[1]).join(', ');
      openModal('Volver a como estaba',versionesVistas.length?`<p class="settings-desc">Toca la versión que quieres recuperar. La de ahora también queda guardada, por si cambias de idea.</p>`+versionesVistas.map((x,i)=>`<button type="button" class="ver-marca" onclick="volverMarca(${i})">
          <span class="ver-pt" style="background:${okColor(x.color)}">${okLogo(x.logo)?`<img src="${okLogo(x.logo)}" alt=""/>`:''}</span>
          <span><b>${x.original?'Logo y color originales':esc(x.nombre)}</b><small>${x.original?'Los de 3dproject al principio':'Antes del '+f(x)}${cambios(x)?' · cambia: '+cambios(x):''}</small></span></button>`).join('')
        :'<p class="settings-desc">Todavía no hay versiones anteriores. Desde ahora, cada vez que guardes un cambio aquí quedará la de antes.</p>',closeModal,'Cerrar');
    };
    window.volverMarca=i=>{
      const x=versionesVistas[i];if(!x||!isAdmin())return;
      cambiarMarca(marcaDe(x),'Listo, volvió a como estaba ✓');
      closeModal();renderSettings();
    };
    window.saveTaller=()=>{
      if(!isAdmin())return;
      const v=id=>String(document.getElementById(id)?.value||'').trim();
      const nombre=v('tl-nombre');
      if(nombre.length<2){showToast('Escribe el nombre del taller','err');return;}
      if(nombreAjeno(nombre)){showToast('Ese nombre es de otro negocio: usa el de tu taller','err');return;}
      const tienda=v('tl-tienda');
      if(tienda&&!/^https:\/\/[^\s"'<>]+$/.test(tienda)){showToast('El catálogo debe empezar con https://','err');return;}
      if(v('tl-wa')&&!waPhone(v('tl-wa'))){showToast('Revisa el WhatsApp del negocio','err');return;}
      cambiarMarca({nombre:nombre.slice(0,40),lema:v('tl-lema').slice(0,80),whatsapp:v('tl-wa').slice(0,20),instagram:v('tl-ig').slice(0,40),
        correo:v('tl-correo').slice(0,80),tienda:tienda.slice(0,200),descripcion:v('tl-desc').slice(0,200),color:okColor(v('tl-color')),...(tallerLogoNuevo||{})},'Datos del taller guardados ✓');
      renderSettings();
    };
    // ═════════ ASISTENTE PARA EMPEZAR: marca, impresora y costos en 4 pasos ═════════
    // Potencia promedio imprimiendo (W) y precio de referencia (USD): aproximados, el taller los corrige.
    // Solo modelos a la venta (revisado en diciembre de 2026). Los anteriores se escriben con "Otra".
    const IMPRESORAS=[
      ['Bambu Lab A1 mini',80,219],['Bambu Lab A1',95,299],['Bambu Lab A2L',145,469],['Bambu Lab P2S',200,549],['Bambu Lab P3C',200,1149],['Bambu Lab X2D',250,649],['Bambu Lab H2S',200,1199],['Bambu Lab H2D',197,1549],['Bambu Lab H2C',200,1999],['Bambu Lab H3C',220,2499],
      ['Anycubic Kobra X',120,299],['Anycubic Kobra 4',120,279],['Anycubic Kobra S1 Max',200,699],['Anycubic Kobra 3 Max V2',200,459],
      ['Creality K3',200,849],['Creality K2',170,399],['Creality K2 Pro',200,799],['Creality K2 Plus',249,899],['Creality SPARKX i7',120,359],['Creality Ender-3 V4',120,349],
      ['Elegoo Centauri 2',120,279],['Elegoo Centauri Carbon 2',160,349],
      ['Prusa MK4S',90,999],['Prusa CORE One+',120,1299],['Prusa CORE One L+',200,1999],
      ['Flashforge AD5X',115,359],['Flashforge Creator 5',170,599],['Flashforge Creator 5 Pro',180,749],['Qidi Q2',170,449],['Qidi Plus5',200,699],['Qidi Max4',220,1049],['Snapmaker U1',150,699],['Sovol SV08 Max',250,1099],
      ['Otra',120,400]];
    // El menú de modelos, agrupado por marca
    const MARCAS_IMP=['Bambu Lab','Creality','Elegoo','Anycubic','Prusa'];
    function opcionesImp(sel){
      const g={};IMPRESORAS.slice(0,-1).forEach(([m])=>{const k=MARCAS_IMP.find(b=>m.startsWith(b))||'Otras marcas';(g[k]||(g[k]=[])).push(m);});
      const op=m=>`<option ${m===sel?'selected':''}>${esc(m)}</option>`;
      const vieja=sel&&!IMPRESORAS.some(x=>x[0]===sel)?op(sel):''; // un modelo que ya no está en la lista se conserva
      return vieja+Object.entries(g).map(([k,l])=>`<optgroup label="${k}">${l.map(op).join('')}</optgroup>`).join('')+op('Otra');
    }
    const VIDA_H=4000; // horas de uso para pagar la impresora (repuestos incluidos)
    let ob=null;
    const horaMaq=(precio,watts,kwh)=>Math.round((precio/VIDA_H+watts/1000*kwh+0.02)*1000)/1000;
    function obAmort(){const p=ob.imp;return horaMaq(p.precio,p.watts,ob.kwh);}
    function obPaso(){
      const n=ob.paso,num=`<div class="ob-pasos">${[1,2,3,4].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</div>`;
      const f=(id,lbl,v,extra='')=>`<div class="form-group"><label for="${id}">${lbl}</label><input type="text" inputmode="decimal" id="${id}" value="${esc(String(v))}" ${extra}/></div>`;
      let html='',titulo='',btn='Siguiente';
      if(n===1){titulo='Bienvenido: tu taller';html=`${num}<div class="settings-desc">Esto sale en tus cotizaciones en PDF, en los mensajes de WhatsApp y en el enlace que ve tu cliente. Lo puedes cambiar cuando quieras en Ajustes.</div>
        <div class="form-group"><label for="ob-nombre">Nombre del taller</label><input type="text" id="ob-nombre" maxlength="40" value="${esc(ob.nombre)}" placeholder="Ej: Impresiones Caracas 3D"/></div>
        <div class="form-group"><label for="ob-wa">WhatsApp del negocio</label><input type="tel" id="ob-wa" maxlength="20" value="${esc(ob.wa)}" placeholder="0412-1234567"/></div>
        <div class="form-group"><label for="ob-color">Color de tu marca</label><div class="taller-color"><input type="color" id="ob-color" value="${ob.color}"/><span>Puedes subir tu logo después en Ajustes</span></div></div>`;}
      if(n===2){titulo='Tu impresora';html=`${num}<div class="settings-desc">Con esto se calcula cuánto te cuesta cada hora de máquina: lo que vale la impresora repartido en ${VIDA_H.toLocaleString('es-VE')} horas de uso, más la luz.</div>
        <div class="form-group"><label for="ob-imp">Modelo</label><select id="ob-imp" onchange="obImp(this.value)">${opcionesImp(ob.imp.modelo)}</select></div>
        <div class="form-group"><label for="ob-impn">¿Cómo la llamas? (opcional)</label><input type="text" id="ob-impn" maxlength="30" value="${esc(ob.imp.nombre||'')}" placeholder="Ej: La Negra, Impresora 1…"/></div>
        <div class="two-col">${f('ob-precio','Lo que te costó ($)',ob.imp.precio)}${f('ob-watts','Consumo imprimiendo (W)',ob.imp.watts)}</div>
        <div class="settings-desc">Los valores son aproximados: cámbialos por los tuyos. Si tienes más impresoras, las agregas después en Ajustes → Mis impresoras.</div>`;}
      if(n===3){titulo='Tus costos';html=`${num}
        ${f('ob-fil','Filamento PLA: lo que pagas por kilo ($)',ob.fil)}
        ${f('ob-kwh','Luz: costo por kWh ($)',ob.kwh)}<div class="settings-desc" style="margin-top:-6px">En Venezuela la luz suele ser muy barata; si imprimes con planta eléctrica, súbelo.</div>
        <div class="two-col">${f('ob-mano','Tu mano de obra ($ por hora)',ob.mano)}${f('ob-emp','Empaque por pedido ($)',ob.emp)}</div>`;}
      if(n===4){titulo='Tu ganancia';const am=obAmort();html=`${num}
        <div class="settings-desc">Cuánto quieres ganar sobre tu costo. Muchos talleres cobran entre 80 % y 150 %.</div>
        <div class="form-group"><label>Ganancia: <b id="ob-gan-v">${ob.gan}</b> %</label><input type="range" id="ob-gan" min="20" max="300" step="5" value="${ob.gan}" style="width:100%;accent-color:var(--brand,#2F5145)" oninput="document.getElementById('ob-gan-v').textContent=this.value"/></div>
        <div class="form-group"><label>Colchón por fallas: <b id="ob-err-v">${ob.err}</b> %</label><input type="range" id="ob-err" min="0" max="30" step="1" value="${ob.err}" style="width:100%;accent-color:var(--brand,#2F5145)" oninput="document.getElementById('ob-err-v').textContent=this.value"/></div>
        <div class="ob-res"><div><span>Filamento</span><b>$${fmt(ob.fil)}/kg</b></div><div><span>Hora de máquina</span><b>$${am.toFixed(3)}</b></div><div><span>Mano de obra</span><b>$${fmt(ob.mano)}/h</b></div></div>
        <div class="settings-desc">Al terminar, todo queda en el cotizador y lo puedes ajustar ahí.</div>`;btn='Terminar';}
      openModal(titulo,html+'<div style="height:6px"></div>',obNext,btn);
      const m=document.getElementById('g-modal');if(m)m.classList.add('ob-modal');
    }
    window.obImp=m=>{const p=IMPRESORAS.find(x=>x[0]===m)||IMPRESORAS.at(-1);ob.imp={modelo:p[0],watts:p[1],precio:p[2],nombre:String(document.getElementById('ob-impn')?.value||'').trim().slice(0,30)};
      const s=(id,v)=>{const e=document.getElementById(id);if(e)e.value=v;};s('ob-precio',p[2]);s('ob-watts',p[1]);};
    function obLeer(){
      const v=id=>document.getElementById(id)?.value,n=(id,d)=>{const x=pn(v(id));return isNaN(x)||x<0?d:x;};
      if(ob.paso===1){ob.nombre=String(v('ob-nombre')||'').trim().slice(0,40);ob.wa=String(v('ob-wa')||'').trim().slice(0,20);ob.color=okColor(v('ob-color'));}
      if(ob.paso===2){ob.imp={...ob.imp,nombre:String(v('ob-impn')||'').trim().slice(0,30),precio:n('ob-precio',ob.imp.precio),watts:n('ob-watts',ob.imp.watts)};}
      if(ob.paso===3){ob.fil=n('ob-fil',ob.fil);ob.kwh=n('ob-kwh',ob.kwh);ob.mano=n('ob-mano',ob.mano);ob.emp=n('ob-emp',ob.emp);}
      if(ob.paso===4){ob.gan=Math.round(n('ob-gan',ob.gan));ob.err=Math.round(n('ob-err',ob.err));}
    }
    function obNext(){
      obLeer();
      if(ob.paso===1&&ob.nombre.length<2){showToast('Escribe el nombre de tu taller','err');return;}
      if(ob.paso===1&&nombreAjeno(ob.nombre)){showToast('Ese nombre es de otro negocio: usa el de tu taller','err');return;}
      if(ob.paso===1&&ob.wa&&!waPhone(ob.wa)){showToast('Revisa el número de WhatsApp','err');return;}
      if(ob.paso===3&&!(ob.fil>0)){showToast('Escribe lo que pagas por el filamento','err');return;}
      if(ob.paso<4){ob.paso++;obPaso();return;}
      // Guardar todo
      const amort=obAmort();
      if(taller.configurado||es3dp())guardarAntes(marcaDe(taller));
      taller={...taller,nombre:ob.nombre,whatsapp:ob.wa,color:ob.color,ws,impresora:{...ob.imp,kwh:ob.kwh,vidaH:VIDA_H},configurado:Date.now()};
      cotizCfg={...cotizCfg,costoMat:ob.fil,amort,mano:ob.mano,empCosto:ob.emp,ganancia:ob.gan,error:ob.err,matPrices:{...(cotizCfg.matPrices||{}),PLA:ob.fil}};
      // la cotización en curso deja de pisar los costos nuevos
      if(quoteDraft){['q-costoMat','q-amort','q-mano','q-emp-costo','q-ganancia','q-error'].forEach(k=>delete quoteDraft[k]);try{localStorage.setItem('3dp-draft',JSON.stringify(quoteDraft));}catch(_){}}
      try{localStorage.setItem('3dp-taller',JSON.stringify(taller));localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      applyTaller();planNombreSync();
      Promise.all([setDoc(doc(db,'users',ws,'settings','taller'),{...taller,ws:null}),setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg)])
        .then(()=>showToast('¡Listo! Tu taller está configurado ✓')).catch(()=>showToast('Guardado en este dispositivo; se subirá al tener conexión','err'));
      const m=document.getElementById('g-modal');if(m)m.classList.remove('ob-modal');
      closeModal();ob=null;goTab('cotizador');
    }
    window.openOnboarding=()=>{
      if(!isAdmin())return;
      const imp=taller.impresora||{};const p=IMPRESORAS.find(x=>x[0]===imp.modelo)||IMPRESORAS[0];
      ob={paso:1,nombre:taller.nombre==='Mi taller'?'':taller.nombre,wa:taller.whatsapp||'',color:okColor(taller.color),
        imp:{modelo:imp.modelo||p[0],nombre:imp.nombre||'',watts:imp.watts??p[1],precio:imp.precio??p[2]},kwh:imp.kwh??0.05,
        fil:Number(cotizCfg.matPrices?.PLA??cotizCfg.costoMat)||20,mano:Number(cotizCfg.mano)||2,emp:Number(cotizCfg.empCosto)||0.3,
        gan:Number(cotizCfg.ganancia)||100,err:Number(cotizCfg.error)||10};
      obPaso();
    };
    window.savePagoInfo=()=>{
      if(!isAdmin())return;
      cotizCfg={...cotizCfg,pagoInfo:String(document.getElementById('pago-info')?.value||'').trim().slice(0,800)};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).then(()=>showToast('Datos de pago guardados ✓')).catch(()=>showToast('Guardado solo en este dispositivo','err'));
    };

