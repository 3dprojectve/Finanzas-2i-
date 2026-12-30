    // ═════════ MEJORAS: fecha prometida · producción · clientes · plantillas · buscador · fotos · opiniones · resumen · avisos ═════════
    const fmtFecha=s=>s?new Date(s+'T12:00:00').toLocaleDateString('es-VE',{weekday:'short',day:'numeric',month:'short'}):'';
    const isLate=q=>!!q.fechaEntrega&&isWon(q)&&q.status!=='entregada'&&q.fechaEntrega<today();
    const stars=n=>'★★★★★'.slice(0,n)+'☆☆☆☆☆'.slice(0,5-n);

    // ── Buscador de pedidos ──
    const matchSearch=q=>{const s=ordersSearch.trim().toLowerCase();return !s||[q.num,q.cliente,q.telefono,qLabel(q)].join(' ').toLowerCase().includes(s);};
    let searchT=null;
    window.setOrdersSearch=v=>{
      ordersSearch=v;clearTimeout(searchT);
      searchT=setTimeout(()=>{
        render();
        const el=document.getElementById('ord-search');
        if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length);}
      },280);
    };

    // ── Fecha de entrega prometida ──
    window.setFecha=id=>{
      const q=findQ(id);if(!q)return;
      openModal('Fecha de entrega · '+q.num,`<div class="form-group"><label>Fecha prometida al cliente</label><input type="date" id="fe-date" value="${esc(q.fechaEntrega||'')}"/><div class="rate-info">El cliente la ve en su enlace. Déjala vacía para quitarla.</div></div>`,
        async()=>{
          const v=document.getElementById('fe-date').value||'';
          if(await qUpdate(id,{fechaEntrega:v},q.num+(v?': entrega el '+fmtFecha(v):': sin fecha de entrega'))){closeModal();if(q.track)pushTrack({...q,fechaEntrega:v});}
        });
    };

    // ── Cola de producción: qué toca imprimir, en orden de fecha prometida ──
    function prodHTML(){
      const orden=(a,b)=>(a.fechaEntrega||'9999').localeCompare(b.fechaEntrega||'9999')||qDate(a)-qDate(b);
      const cola=quotes.filter(q=>IN_PROD.includes(q.status)).sort(orden);
      const listas=quotes.filter(q=>q.status==='lista').sort(orden);
      const mins=cola.filter(q=>q.status!=='empacando').reduce((s,q)=>s+(q.minutos||0)*(q.cant||1),0);
      const tarde=[...cola,...listas].filter(isLate).length;
      return `
        <div class="kpi-grid">
          <div class="kpi"><span>En cola</span><strong>${cola.length}</strong></div>
          <div class="kpi"><span>Por imprimir</span><strong>${mins?fmtMin(mins):'—'}</strong></div>
          <div class="kpi"><span>Atrasados</span><strong class="${tarde?'neg':''}">${tarde}</strong></div>
          <div class="kpi"><span>Listos por entregar</span><strong>${listas.length}</strong></div>
        </div>
        ${impProdHTML()}
        ${cola.length+listas.length===0?'<div class="empty"><i class="fa-solid fa-industry" style="font-size:28px;margin-bottom:10px;display:block"></i>No hay pedidos en producción.<br>Aparecen aquí cuando apruebas una cotización.</div>':''}
        ${cola.length?'<div class="section-label">Por producir · primero lo que vence antes</div>'+cola.map(orderCard).join(''):''}
        ${listas.length?'<div class="section-label" style="margin-top:14px">Listos: falta entregar o enviar</div>'+listas.map(orderCard).join(''):''}`;
    }

    // ── Clientes: se arman solos a partir de las cotizaciones guardadas ──
    function clientsMap(){
      const m={};
      [...quotes].reverse().forEach(q=>{
        const n=String(q.cliente||'').trim();
        if(!n||/^cliente particular$/i.test(n))return;
        const c=m[n.toLowerCase()]||(m[n.toLowerCase()]={nombre:n,telefono:'',n:0,total:0,pend:0,last:0});
        c.nombre=n;if(q.telefono)c.telefono=q.telefono;c.n++;
        if(isWon(q)){c.total+=qTotRef(q);c.pend+=qPend(q)*qTotRef(q);}
        c.last=Math.max(c.last,qDate(q).getTime());
      });
      return m;
    }
    function fillClients(){
      const dl=document.getElementById('clientes-dl');if(!dl)return;
      dl.innerHTML=Object.values(clientsMap()).map(c=>`<option value="${esc(c.nombre)}">${esc(c.telefono||'')}</option>`).join('');
    }
    // Al elegir un cliente conocido se completa su WhatsApp
    window.pickClient=()=>{
      const n=(document.getElementById('q-cliente')?.value||'').trim().toLowerCase(),tel=document.getElementById('q-telefono');
      const c=clientsMap()[n];
      if(c&&c.telefono&&tel&&!tel.value.trim()){tel.value=c.telefono;showToast('Cliente conocido: WhatsApp completado');}
      calcQuote();
    };
    window.seeClient=name=>{ordersSearch=name;ordersView='pedidos';ordersFilter='todos';render();};
    // ── Reportes: qué conviene imprimir, a quién escribirle y por qué se pierden ventas ──
    function reportesHTML(){
      const won=quotes.filter(isWon),lost=quotes.filter(q=>q.status==='rechazada');
      // 1) Ganancia por hora de impresora (en divisas, con lo que costó cada pieza)
      const g={};
      won.forEach(q=>{
        const parts=isMulti(q)&&q.items.every(i=>i.minutos>0&&i.precioUSD>0)?q.items:[{pieza:q.pieza,cant:q.cant||1,minutos:q.minutos,precioUSD:q.precioUSD,costoUnit:q.costoUnit}];
        parts.forEach(i=>{
          const min=(i.minutos||0)*(i.cant||1);if(!(min>0)||!(i.precioUSD>0))return;
          const nom=String(i.pieza||'Pieza').trim(),k=nom.toLowerCase();
          const x=g[k]||(g[k]={nombre:nom,n:0,gan:0,min:0});
          x.n++;x.gan+=((i.precioUSD||0)-(i.costoUnit||0))*(i.cant||1);x.min+=min;
        });
      });
      const prods=Object.values(g).map(x=>({...x,hora:x.gan/(x.min/60)})).sort((a,b)=>b.hora-a.hora);
      const gTot=prods.reduce((s,x)=>s+x.gan,0),hTot=prods.reduce((s,x)=>s+x.min,0)/60,prom=hTot>0?gTot/hTot:0;
      // 2) Clientes que no vuelven (compraron y llevan 30 días o más sin pedir)
      const idos=Object.values(clientsMap()).filter(c=>c.total>0&&daysSince(c.last)>=30).sort((a,b)=>b.total-a.total);
      const waVolver=c=>`https://wa.me/${waPhone(c.telefono)}?text=${encodeURIComponent('¡Hola '+String(c.nombre).split(' ')[0]+'! Te saluda '+BIZ.name+' 😊 Hace tiempo que no te vemos. ¿Tienes algún proyecto en mente? Te lo cotizamos sin compromiso.')}`;
      // 3) Cotizaciones perdidas
      const cerr=won.length+lost.length,cierre=cerr?Math.round(won.length/cerr*100):0;
      const vencidas=quotes.filter(isExpired);
      const motivos={};lost.forEach(q=>{const m=q.motivo||'Sin motivo anotado';motivos[m]=(motivos[m]||0)+1;});
      const avg=l=>l.length?l.reduce((s,q)=>s+qTotRef(q),0)/l.length:0;
      const aW=avg(won),aL=avg(lost);
      const sec=(icon,t,sub)=>`<div class="rep-head"><i class="fa-solid ${icon}"></i> ${t}${sub?`<small>${sub}</small>`:''}</div>`;
      return `
        ${sec('fa-stopwatch','Ganancia por hora de impresora','Lo que te deja cada producto por cada hora que la máquina trabaja')}
        ${prods.length?`<div class="kpi-grid">
          <div class="kpi"><span>Promedio por hora</span><strong>$${fmt(prom)}</strong></div>
          <div class="kpi"><span>Horas vendidas</span><strong>${Math.round(hTot)} h</strong></div>
        </div>
        ${prods.slice(0,8).map((x,i)=>`<div class="rep-row"><span class="rep-name">${i===0?'⭐ ':''}${esc(x.nombre)}</span><span class="rep-val ${x.hora>=prom?'pos':''}">$${fmt(x.hora)}/h</span><span class="rep-sub">${x.n} pedido${x.n!==1?'s':''} · ganaste $${fmt(x.gan)} en ${fmtMin(x.min)}</span></div>`).join('')}
        <div class="settings-desc" style="margin-top:8px">${prods.length>1&&prods[0].hora>prom*1.2?'Lo que más te deja por hora es <strong>'+esc(prods[0].nombre)+'</strong>: es buen candidato para la publicidad.':'Cuando tengas más pedidos verás qué productos te convienen más.'}</div>`
        :'<div class="empty">Aparece cuando confirmes pedidos con tiempo de impresión.</div>'}

        ${sec('fa-user-clock','Clientes que no vuelven','Compraron y llevan 30 días o más sin pedirte nada')}
        ${idos.length?idos.slice(0,10).map(c=>`<div class="rep-row"><span class="rep-name">${esc(c.nombre)}</span><span class="rep-val">${daysSince(c.last)} días</span><span class="rep-sub">Te ha comprado $${fmt(c.total)}${waPhone(c.telefono)?` · <a class="link-btn" target="_blank" rel="noopener" href="${waVolver(c)}"><i class="fa-brands fa-whatsapp"></i> Escribirle</a>`:''}</span></div>`).join('')
          :'<div class="empty">Todos tus clientes te han comprado en los últimos 30 días ✨</div>'}

        ${sec('fa-heart-crack','Cotizaciones perdidas','Para saber si es el precio, el tiempo o la falta de seguimiento')}
        <div class="kpi-grid">
          <div class="kpi"><span>Tasa de cierre</span><strong>${cerr?cierre+'%':'—'}</strong></div>
          <div class="kpi"><span>Perdidas</span><strong>${lost.length}</strong></div>
          <div class="kpi"><span>Valor perdido</span><strong>$${fmt(lost.reduce((s,q)=>s+qTotRef(q),0))}</strong></div>
          <div class="kpi"><span>Vencidas sin respuesta</span><strong>${vencidas.length}</strong></div>
        </div>
        ${Object.keys(motivos).length?Object.entries(motivos).sort((a,b)=>b[1]-a[1]).map(([m,n])=>`<div class="rep-row"><span class="rep-name">${esc(m)}</span><span class="rep-val">${n}</span></div>`).join(''):''}
        ${won.length&&lost.length?`<div class="settings-desc" style="margin-top:8px">Precio promedio de las que ganas: <strong>$${fmt(aW)}</strong> · de las que pierdes: <strong>$${fmt(aL)}</strong>.${aL>aW*1.3?' Pierdes más las cotizaciones grandes: ofrece pagar por partes o un anticipo menor.':''}</div>`
          :'<div class="settings-desc" style="margin-top:8px">Cuando una cotización no se cierre, márcala como perdida desde el pedido o desde los recordatorios, y anota el motivo.</div>'}`;
    }
    function clientsHTML(){
      const list=Object.values(clientsMap()).sort((a,b)=>b.total-a.total||b.last-a.last);
      const ops=Object.values(opinions),avg=ops.length?ops.reduce((s,o)=>s+(o.estrellas||0),0)/ops.length:0;
      if(!list.length)return '<div class="empty"><i class="fa-solid fa-address-book" style="font-size:28px;margin-bottom:10px;display:block"></i>Aquí aparecen tus clientes a medida que guardas cotizaciones con su nombre.</div>';
      return `
        <div class="kpi-grid">
          <div class="kpi"><span>Clientes</span><strong>${list.length}</strong></div>
          <div class="kpi"><span>Han vuelto a comprar</span><strong>${list.filter(c=>c.n>1).length}</strong></div>
          <div class="kpi"><span>Calificación</span><strong>${ops.length?'★ '+avg.toFixed(1):'—'}</strong></div>
          <div class="kpi"><span>Opiniones</span><strong>${ops.length}</strong></div>
        </div>
        ${list.map(c=>`<div class="order-card">
          <div class="order-top"><span class="order-title" style="margin:0">${esc(c.nombre)}</span>${c.pend>0.009?'<span class="st st-enviada">Debe</span>':c.n>1?'<span class="st st-aprobada">Recurrente</span>':''}</div>
          <div class="order-meta">${c.telefono?esc(c.telefono)+' · ':''}${c.n} cotizaci${c.n!==1?'ones':'ón'} · comprado $${fmt(c.total)}${c.pend>0.009?` · por cobrar <strong>$${fmt(c.pend)}</strong>`:''} · última ${fmtD(c.last)}</div>
          <div class="order-actions"><button class="ord-btn" onclick="seeClient(decodeURIComponent('${encodeURIComponent(c.nombre)}'))"><i class="fa-solid fa-clipboard-list"></i> Ver sus pedidos</button>${waPhone(c.telefono)?`<a class="ord-btn ord-btn--wa" target="_blank" rel="noopener" href="https://wa.me/${waPhone(c.telefono)}"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>`:''}</div>
        </div>`).join('')}`;
    }

    // ── Plantillas: productos que cotizas seguido, listos con un toque ──
    // Se guardan junto a las cotizaciones con estado "plantilla" (no aparecen en Pedidos ni cuentan en nada).
    function fillTemplates(){
      const sel=document.getElementById('tpl-select');if(!sel)return;
      sel.innerHTML='<option value="">Plantillas: elige un producto guardado…</option>'+templates.map(t=>`<option value="${t.id}">${esc(t.nombre||t.pieza||'Plantilla')}</option>`).join('');
    }
    const pieceDraft=()=>{const d={...(quoteDraft||{})};SHARED_FIELDS.forEach(k=>delete d[k]);return d;};
    window.useTemplate=id=>{
      const t=templates.find(x=>x.id===id);if(!t)return;
      setDraft({...(t.draft||{}),...sharedNow()});
      setDirty(true);renderCotizador();
      showToast('Plantilla cargada: '+(t.nombre||''));
    };
    window.saveTemplate=async()=>{
      if(!canWrite()){showToast(roMsg(),'err');return;}
      calcQuote();
      const c=currentItem();
      if(!c){showToast('Completa la pieza antes de guardarla como plantilla','err');return;}
      const nombre=(prompt('Nombre de la plantilla (ej: Llavero con NFC)',c.pieza)||'').trim();
      if(!nombre)return;
      try{
        await addDoc(collection(db,'users',ws,'quotes'),{status:'plantilla',nombre:nombre.slice(0,60),pieza:c.pieza,draft:pieceDraft(),createdAt:serverTimestamp(),by:currentUser.email||''});
        showToast('Plantilla guardada ✓');
      }catch(_){showToast('No se pudo guardar la plantilla','err');}
    };
    window.manageTemplates=()=>{
      openModal('Plantillas guardadas',templates.length
        ?templates.map(t=>`<div class="piece-row"><div class="piece-info"><strong>${esc(t.nombre||'')}</strong><span>${esc(t.pieza||'')}</span></div>${isAdmin()?`<button class="ord-btn" onclick="deleteTemplate('${t.id}')" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>`:''}</div>`).join('')+'<div style="height:12px"></div>'
        :'<div class="settings-desc">Aún no hay plantillas. Llena una pieza en el cotizador y toca el marcador para guardarla.</div>',closeModal,'Cerrar');
    };
    window.deleteTemplate=async id=>{
      if(!isAdmin()){showToast('Solo un administrador puede eliminar plantillas','err');return;}
      if(!confirm('¿Eliminar esta plantilla?'))return;
      try{await deleteDoc(qDoc(id));closeModal();showToast('Plantilla eliminada');}
      catch(_){showToast('No se pudo eliminar','err');}
    };

    // ── Foto de la pieza terminada: el cliente la ve en su enlace ──
    function shrinkImg(file){
      return new Promise(res=>{
        const img=new Image(),url=URL.createObjectURL(file);
        img.onload=()=>{
          let out='';
          [[1200,.7],[1000,.55],[800,.4]].some(([mx,ql])=>{
            const k=Math.min(1,mx/Math.max(img.width,img.height)),c=document.createElement('canvas');
            c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
            c.getContext('2d').drawImage(img,0,0,c.width,c.height);
            out=c.toDataURL('image/jpeg',ql);
            return out.length<650000;
          });
          URL.revokeObjectURL(url);res(out.length<650000?out:'');
        };
        img.onerror=()=>{URL.revokeObjectURL(url);res('');};
        img.src=url;
      });
    }
    window.uploadPhoto=async(id,file,nuevo)=>{
      const q=nuevo||bkBusca(id);if(!q||!file||!canWrite())return;
      // Hasta 3 fotos por pedido (por ejemplo: imprimiendo, terminada y empacada). La cuarta empieza de nuevo.
      const have=Math.min(3,q.nfotos||(q.foto?1:0));
      let slot=have+1;
      if(have>=3){if(!confirm((q.status==='trabajo'?q.pieza:q.num)+' ya tiene 3 fotos. ¿Empezar de nuevo? Esta foto reemplaza a las anteriores.'))return;slot=1;}
      showToast('Subiendo foto…');
      const foto=await shrinkImg(file);
      if(!foto){showToast('No se pudo leer esa imagen','err');return;}
      const track=q.track||newToken();
      const at=Date.now(),data={ws,num:q.num||'',foto,at};
      let ok=false,err=null;
      try{await setDoc(doc(db,'fotos',track+(slot===1?'':'-'+slot)),data);ok=true;}catch(e){err=e;}
      // Con reglas viejas "fotos" no tiene permiso: se guarda al lado de la ficha de seguimiento, que sí lo tiene
      if(!ok){try{await setDoc(doc(db,'seguimiento',track+'-foto'+(slot===1?'':slot)),data);ok=true;}catch(e){err=e;}}
      if(!ok){
        showToast(err?.code==='permission-denied'?'Firebase rechazó la foto por permisos. Ve a Ajustes y toca "Comprobar reglas".':'No se pudo subir la foto ('+(err?.code||err?.message||'error')+')','err');
        return;
      }
      try{
        const pf={foto:true,track,nfotos:slot,fotoAt:at,...(slot===1?{fotoIni:at}:{})};
        fotoMem.set(fotoKey({...q,...pf},slot),foto);
        await updateDoc(qDoc(id),pf);
        if(q.status==='trabajo'){showToast('Foto guardada en '+bkDe(q)+' ✓');return;}
        pushTrack({...q,...pf});
        showToast('Foto '+slot+' de 3: ya la ve el cliente y quedó en Trabajos ✓');
      }catch(e){showToast('La foto subió, pero no se pudo marcar en el pedido ('+(e?.code||'error')+')','err');}
    };
    // Dice si las reglas publicadas en Firebase ya tienen los permisos nuevos
    window.checkRules=async()=>{
      msg('rules-msg','Comprobando…','ok');
      try{await getDoc(doc(db,'fotos','prueba-de-reglas-0000'));if(aprobDenied)msg('rules-msg','Falta publicar las reglas NUEVAS: las fotos ya tienen permiso, pero el botón "Aprobar cotización" del cliente todavía no. Pega el archivo de reglas completo en Firebase y toca Publicar.');else msg('rules-msg','Reglas al día ✓ Las fotos, los reportes de pago y la aprobación del cliente tienen permiso.','ok');}
      catch(e){msg('rules-msg',e?.code==='permission-denied'?'Las reglas publicadas en Firebase son VIEJAS: falta pegar el bloque nuevo y tocar Publicar. Si al publicar salió un error en rojo, no se guardaron.':'No se pudo comprobar ('+(e?.code||'sin conexión')+'). Inténtalo de nuevo.');}
    };

    // ── Cambiar el estado de un pedido desde Inicio, sin entrar a Pedidos ──
    const stFlow=q=>{
      const st=q.status||'borrador';
      const f=isWon(q)?['aprobada','imprimiendo',...(q.noPack?[]:['empacando']),'lista','entregada']:['borrador','enviada','aprobada','rechazada'];
      return f.includes(st)?f:[st,...f];
    };
    window.changeStatus=(id,el)=>{
      const q=findQ(id);if(!q)return;
      const st=el.value,cur=q.status||'borrador';
      el.value=cur;                      // el selector cambia solo cuando el pedido de verdad cambió
      if(st===cur)return;
      if(st==='entregada')deliverQuote(id);else setQuoteStatus(id,st);
    };
    function activeOrdersHTML(){
      const act=['enviada','aprobada','imprimiendo','empacando','lista'];
      const list=quotes.filter(q=>act.includes(q.status)).sort((a,b)=>act.indexOf(b.status)-act.indexOf(a.status)||(a.fechaEntrega||'9999').localeCompare(b.fechaEntrega||'9999')||qDate(b)-qDate(a));
      if(!list.length)return '';
      const w=canWrite(),MAX=200;
      const row=q=>{
        const st=q.status||'borrador';
        return `<div class="act-row">
          <div class="act-info"><strong><span class="act-ic now">${stIcon(st,q.envio)}</span> ${esc(q.num||'')} · ${esc(q.cliente||'')}</strong><span>${esc(qLabel(q))}${q.fechaEntrega&&isWon(q)?' · '+(isLate(q)?'<b class="neg">atrasado</b> ':'')+'entrega '+fmtFecha(q.fechaEntrega):''}</span></div>
          ${w?`<select class="st-select st-${st}" aria-label="Estado de ${esc(q.num||'')}" onchange="changeStatus('${q.id}',this)">${stFlow(q).map(s=>`<option value="${s}" ${s===st?'selected':''}>${Q_STATUS[s]||s}</option>`).join('')}</select>`:`<span class="st st-${st}">${Q_STATUS[st]||st}</span>`}
        </div>`;
      };
      return `<div class="act-box"><div class="section-label">Pedidos en curso · elige el estado nuevo</div>${list.slice(0,MAX).map(row).join('')}${list.length>MAX?`<button class="btn-ghost act-more" onclick="goTab('orders')">Ver los ${list.length} en Pedidos</button>`:''}</div>`;
    }

    // ── Resumen por mes (inicio): ingresos, gastos y ganancia de los últimos 6 meses ──
    function monthlyHTML(){
      if(!allTxs.length)return '';
      const now=new Date(),ms=[];
      for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);ms.push({k:d.getFullYear()+'-'+d.getMonth(),label:d.toLocaleDateString('es-VE',{month:'short'}).replace('.',''),ing:0,egr:0});}
      const idx=Object.fromEntries(ms.map((m,i)=>[m.k,i]));
      allTxs.forEach(t=>{
        const d=txDate(t),i=idx[d.getFullYear()+'-'+d.getMonth()];if(i==null)return;
        if(t.type==='Ingreso')ms[i].ing+=t.amount||0;
        else if(t.type==='Egreso'&&!NON_OPEX.includes(t.category))ms[i].egr+=t.amount||0;
      });
      const max=Math.max(1,...ms.map(m=>Math.max(m.ing,m.egr))),cur=ms[5],gan=cur.ing-cur.egr;
      // Qué material deja más ganancia (estimada) en los pedidos confirmados
      const mat={};
      quotes.filter(isWon).forEach(q=>qPieces(q).forEach(i=>{
        const src=isMulti(q)?i:q,k=String(src.material||'Otro').toUpperCase();
        (mat[k]=mat[k]||{g:0,n:0}).g+=((src.precioUSD||0)-(src.costoUnit||0))*(src.cant||1);mat[k].n++;
      }));
      const best=Object.entries(mat).sort((a,b)=>b[1].g-a[1].g)[0];
      return `<details class="month-box">
        <summary><span><i class="fa-solid fa-chart-column"></i> Resumen por mes</span><span class="month-now ${gan>=0?'pos':'neg'}">${cur.label}: ${gan>=0?'+':'−'}$${fmt(Math.abs(gan))}</span></summary>
        <div class="month-rows">${ms.map(m=>{const g=m.ing-m.egr;return `<div class="month-row">
          <div class="month-label">${m.label}</div>
          <div class="month-bars"><div class="mbar mbar--in" style="width:${Math.max(m.ing?2:0,m.ing/max*100)}%"></div><div class="mbar mbar--out" style="width:${Math.max(m.egr?2:0,m.egr/max*100)}%"></div></div>
          <div class="month-num ${g>=0?'pos':'neg'}">${g>=0?'+':'−'}$${fmt(Math.abs(g))}</div>
        </div>`;}).join('')}</div>
        <div class="month-legend"><span><i class="mdot mdot--in"></i> Ingresos</span><span><i class="mdot mdot--out"></i> Gastos del negocio</span><span>A la derecha: ganancia</span></div>
        ${best&&best[1].g>0?`<div class="month-note"><i class="fa-solid fa-trophy"></i> El material que más te deja: <strong>${esc(best[0])}</strong>, con $${fmt(best[1].g)} de ganancia estimada en ${best[1].n} pieza${best[1].n!==1?'s':''} confirmada${best[1].n!==1?'s':''}.</div>`:''}
      </details>`;
    }

