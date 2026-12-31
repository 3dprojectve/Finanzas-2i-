    // ── Firestore ─────────────────────────────
    function subscribeData(){
      const q=query(collection(db,'users',ws,'transactions'),orderBy('date','desc'));
      unsubTxs=onSnapshot(q,snap=>{
        allTxs=snap.docs.map(d=>({id:d.id,...d.data()}));
        // Solo se redibujan las pestañas que muestran transacciones (no se toca el cotizador ni el conversor)
        if(activeTab==='dashboard'||activeTab==='history'||(activeTab==='orders'&&ordersView==='filamento'))render();
      },()=>{});
    }

    // Qué parte de un pedido (0 a 1) cubre un movimiento. Se calcula siempre con el dinero del pago y el precio
    // actual del pedido: así, si el pedido se edita, los pagos viejos siguen valiendo lo que son.
    let editingTx=null;
    const r4=n=>Math.round(n*1e4)/1e4;
    function fracFor(usd,currency,q){const tot=currency==='Bs'?qTotRef(q):qTotDiv(q);return tot>0?usd/tot:0;}
    function txFrac(tx,q){
      return tx.type==='Ingreso'?fracFor(tx.amount||0,tx.currency,q):0;
    }
    // Lo cobrado de un pedido sin contar un pago (el que se edita o se borra). El resto es lo que se marcó
    // como cobrado sin un movimiento que lo respalde; menos de 0,2 % es solo redondeo de la tasa.
    function pagosDe(q){return allTxs.filter(t=>t.quoteId===q.id);}
    function sinRespaldo(q){const r=(q.paidFrac||0)-Math.min(1,pagosDe(q).reduce((s,t)=>s+txFrac(t,q),0));return r>0.002?r:0;}
    function cobradoSin(q,txId){return pagosDe(q).filter(t=>t.id!==txId).reduce((s,t)=>s+txFrac(t,q),0)+sinRespaldo(q);}
    // Al cambiar el precio de un pedido: el mismo dinero, sobre el total nuevo
    function cobradoCon(prev,nuevo){
      const a=qTotRef(prev),b=qTotRef(nuevo);if(!(b>0))return prev.paidFrac||0;
      const f=r4(Math.min(1,pagosDe(prev).reduce((s,t)=>s+txFrac(t,nuevo),0)+sinRespaldo(prev)*a/b));
      return f>0.999?1:f;
    }
    function setPaid(q,paidFrac){
      if(paidFrac>0.999)paidFrac=1; // el redondeo de la tasa no deja centavos pendientes
      updateDoc(qDoc(q.id),{paidFrac,updatedAt:serverTimestamp()}).catch(()=>showToast('No se pudo actualizar lo cobrado de '+q.num,'err'));
      if(q.track)pushTrack({...q,paidFrac}); // el cliente ve su saldo al día
    }

    window.editTx=id=>{
      if(!isAdmin()){showToast('Solo un administrador puede editar','err');return;}
      const tx=allTxs.find(t=>t.id===id);if(!tx)return;
      if(tx.type==='Ajuste'){showToast('Los ajustes no se editan: elimínalo en Historial y cuenta tu dinero otra vez','err');return;}
      openForm();
      editingTx=tx;
      const el=i=>document.getElementById(i);
      el('f-type').value=tx.type;fillCats(tx.type);
      document.querySelectorAll('.type-btn').forEach(b=>{
        b.classList.remove('sel-in','sel-out','sel-cambio');
        if(b.dataset.v===tx.type)b.classList.add(tx.type==='Ingreso'?'sel-in':tx.type==='Cambio'?'sel-cambio':'sel-out');
      });
      const keep=(sel,v)=>{if(!v)return;if(![...sel.options].some(o=>o.value===v))sel.add(new Option(v,v));sel.value=v;};
      keep(el('f-cat'),tx.category);keep(el('f-method'),tx.paymentMethod);
      el('f-concept').value=tx.concept||'';
      el('f-date').value=today(txDate(tx));
      const cur=tx.currency||'USD';
      el('f-currency').value=cur;
      el('f-rate-type').value=tx.rateType||'BCV';
      const rate=tx.rateUsed||tx.bcvRate||0;
      el('f-par-rate').value=rate>0?nv(rate):'';
      el('f-amount').value=nv(cur==='Bs'?tx.amountBs:tx.amount);window.__usdLado=false;
      drawCajaPick();if(tx.caja&&el('f-caja'))el('f-caja').value=tx.caja;drawCajaPick(true);
      updateFormRate();
      el('modal-title').textContent='Editar movimiento';
      el('f-del').style.display=isAdmin()?'':'none';
      drawFil();
    };

    window.saveTx=async()=>{
      if(!canWrite()){showToast(roMsg(),'err');return;}
      const concept=document.getElementById('f-concept').value.trim();
      const amount=pn(document.getElementById('f-amount').value);
      const type=document.getElementById('f-type').value;
      const cat=document.getElementById('f-cat').value;
      const method=document.getElementById('f-method').value;
      const dateStr=document.getElementById('f-date').value;
      const currency=document.getElementById('f-currency')?.value||'USD';
      const rateType=document.getElementById('f-rate-type')?.value||'BCV';
      const rateUsed=pn(document.getElementById('f-par-rate').value)||rateForType(rateType);
      const old=editingTx;
      if(old&&!isAdmin()){showToast('Solo un administrador puede editar','err');return;}
      if(!concept||!(amount>0)||!dateStr){showToast('Completa todos los campos','err');return;}
      if(!method){showToast('Elige el método de pago','err');return;}
      const fil=!old&&type==='Egreso'&&cat==='Filamento'?leerFil():null;
      if(fil&&(!fil.color||!fil.proveedor)){showToast('Escribe el color y el proveedor de la bobina','err');return;}
      const caja=type==='Egreso'&&cajasOn()?(document.getElementById('f-caja')?.value||cajaDe(cat)):null;
      if(caja){
        const usd=currency==='Bs'&&rateUsed>0?amount/rateUsed:amount,c=cajasCalc(old?.id),sal=c.saldo[caja]||0;
        if(usd>sal+0.005&&!confirm('La caja '+CAJA_NOM[caja]+' tiene $'+fmt(Math.max(0,sal))+' y este gasto es de $'+fmt(usd)+'.\nRegla: si la caja no alcanza, no se compra.\n\n¿Registrarlo igual?'))return;
        if(usd>50&&!old&&!confirm('Regla de las 24 horas: las compras de más de $50 se piensan un día.\n¿Ya lo pensaste y quieres registrarlo?'))return;
      }
      if(currency==='Bs'&&!(rateUsed>0)){showToast('Indica la tasa para convertir los Bs.','err');return;}
      const amountUSD=currency==='Bs'?Math.round(amount/rateUsed*100)/100:amount;
      const parUsed=rateType==='Paralelo'?rateUsed:(old?.parRate||parRate);
      const bcvUsed=rateType==='BCV'?rateUsed:(old?.bcvRate||bcvRate);
      const btn=document.querySelector('.btn-save');
      if(btn)btn.disabled=true;
      const data={
        concept,amount:amountUSD,type,category:cat,paymentMethod:method,
        bcvRate:bcvUsed,parRate:parUsed,
        rateType,rateUsed:rateUsed||0,currency,amountBs:currency==='Bs'?amount:Math.round(amountUSD*(rateUsed||0)*100)/100,
        date:new Date(dateStr+'T12:00:00'),caja:caja||null
      };
      if(fil)data.filamento=fil;
      const extra=old?null:movExtra;let bobs=null;
      if(!old)Object.assign(data,datosExtra());
      // Pedido al que pertenece este pago (si es de uno) y cómo cambia lo cobrado
      const qid=old?old.quoteId:pendingPay?.id;
      const q=qid?findQ(qid):null;
      let paid=null;
      if(q){
        paid=r4(Math.min(1,cobradoSin(q,old?.id)+(type==='Ingreso'?fracFor(amountUSD,currency,q):0)));
      }
      try{
        if(old)await updateDoc(doc(db,'users',ws,'transactions',old.id),{...data,editedAt:serverTimestamp(),editedBy:currentUser.email||''});
        else{
          const nuevo=await addDoc(collection(db,'users',ws,'transactions'),{...data,createdAt:serverTimestamp(),by:currentUser.email||'',
            quoteId:pendingPay?.id||null,proofId:pendingPay?.proof||null});
          if(fil){
            // Una bobina por unidad comprada, con su costo real (incluye lo que se pagó en Bs. a la tasa usada)
            const nombre=[fil.material,fil.color,fil.marca].filter(Boolean).join(' '),costo=r2(amountUSD/fil.cant),ids=[];
            for(let i=0;i<fil.cant;i++){
              const r=await addDoc(collection(db,'users',ws,'spools'),{name:nombre,material:fil.material,color:fil.color,marca:fil.marca,proveedor:fil.proveedor,
                costo,peso:fil.gramos,restante:fil.gramos,compraTx:nuevo.id,createdAt:serverTimestamp()});
              ids.push(r.id);
            }
            updateDoc(nuevo,{bobinas:ids}).catch(()=>{});bobs=ids;
            showToast(fil.cant>1?fil.cant+' bobinas agregadas al inventario ✓':'Bobina agregada al inventario ✓');
          }
        }
      }catch(_){if(btn)btn.disabled=false;showToast('No se pudo guardar. Revisa tu conexión o tus permisos.','err');return;}
      if(btn)btn.disabled=false;
      if(q&&paid!==(q.paidFrac||0))setPaid(q,paid);
      cierraExtra(extra,bobs);
      // El comprobante del cliente queda marcado como ya registrado
      if(!old&&pendingPay?.proof)updateDoc(doc(db,'comprobantes',pendingPay.proof),{estado:'registrado',revisadoPor:currentUser.email||''}).catch(()=>{});
      document.getElementById('tx-form').reset();
      document.getElementById('fil-gramos').value='1000';document.getElementById('fil-cant').value='1';
      document.getElementById('f-date').value=today();
      const rest=movQueue;
      closeForm();
      if(rest.length){movQueue=rest;setTimeout(nextMov,500);}
      showToast(old?'Movimiento actualizado ✓':'Transacción guardada ✓');
    };

    window.deleteTx=async(id,desdeForm)=>{
      if(!isAdmin()){showToast('Solo un administrador puede eliminar','err');return;}
      const tx=allTxs.find(t=>t.id===id);if(!tx)return;
      const q=tx.quoteId?findQ(tx.quoteId):null;
      const sinUsar=(tx.bobinas||[]).map(b=>spools.find(s=>s.id===b)).filter(s=>s&&(s.restante||0)>=(s.peso||0)-0.5);
      if(!confirm('¿Eliminar este movimiento?\n'+(tx.concept||'')+' · $'+fmt(tx.amount||0)+(q?'\nTambién se descuenta de lo cobrado en '+q.num+'.':'')+(sinUsar.length?'\nTambién se quitan del inventario '+sinUsar.length+' bobina'+(sinUsar.length>1?'s':'')+' sin usar.':'')))return;
      const queda=q?r4(Math.min(1,cobradoSin(q,id))):0; // antes de borrarlo
      try{await deleteDoc(doc(db,'users',ws,'transactions',id));}
      catch(_){showToast('No se pudo eliminar','err');return;}
      if(desdeForm)closeForm();
      sinUsar.forEach(s=>deleteDoc(sDoc(s.id)).catch(()=>{}));
      if(q&&queda!==(q.paidFrac||0))setPaid(q,queda);
      // El comprobante del cliente vuelve a quedar pendiente de revisar
      if(tx.proofId)updateDoc(doc(db,'comprobantes',tx.proofId),{estado:'nuevo'}).catch(()=>{});
      showToast('Eliminado');
    };

    // ── Navigation ────────────────────────────
    window.goTab=tab=>{
      if(activeTab==='cotizador'&&tab!=='cotizador')autoSaveQuote(); // salir del cotizador no pierde nada
      if(tab==='cotizador'&&activeTab!=='cotizador')qPaso=1;
      if(tab==='settings')ajAbierto=ajPedido;ajPedido='';
      if(activeTab!==tab)document.getElementById('main-content').scrollTop=0; // cada pestaña empieza arriba
      activeTab=tab;
      document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.tab===(tab==='history'?'orders':tab==='converter'?'dashboard':tab)));
      render();
    };
    window.applyFilter=()=>{
      filterCat=document.getElementById('fil-cat')?.value||'';
      filterFrom=document.getElementById('fil-from')?.value||'';
      filterTo=document.getElementById('fil-to')?.value||'';
      filterType=document.getElementById('fil-type')?.value||'';
      render();
    };
    window.clearFilter=()=>{filterCat=filterFrom=filterTo=filterType='';render();};

    // Llena el selector de categoría según el tipo (Ingreso / Egreso)
    window.fillCats=type=>{
      const sel=document.getElementById('f-cat');if(!sel)return;
      const list=type==='Egreso'?CATS_OUT:type==='Cambio'?CATS_CAMBIO:CATS_IN;
      sel.innerHTML=list.map(c=>`<option>${c}</option>`).join('');
      drawCajaPick();
    };

    // Exporta el historial filtrado a CSV (abre en Excel / Google Sheets)
    window.exportCSV=()=>{
      const rows=[['Fecha','Tipo','Concepto','Categoria','Metodo de pago','Monto USD','Tasa BCV','Tasa Paralelo','Tasa usada','Valor tasa usada','Moneda','Monto Bs']];
      filteredTxs().forEach(tx=>{
        rows.push([today(txDate(tx)),tx.type,tx.concept,tx.category,tx.paymentMethod,
          (tx.amount||0).toFixed(2),tx.bcvRate?Number(tx.bcvRate).toFixed(2):'',tx.parRate?Number(tx.parRate).toFixed(2):'',
          tx.rateType||'',tx.rateUsed?Number(tx.rateUsed).toFixed(2):'',tx.currency||'USD',tx.amountBs?Number(tx.amountBs).toFixed(2):'']);
      });
      downloadCSV('Movimientos',rows);
    };
    // ── Respaldo y exportación ──
    // Fecha local AAAA-MM-DD (toISOString usa hora universal y de noche adelantaba un día)
    const today=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    window.bajarRespaldoNube=async()=>{
      try{
        showToast('Buscando tu respaldo…');
        const tk=await currentUser.getIdToken();
        const res=await fetch('https://cotizador-mcp.3dprojectve.workers.dev/respaldo',{method:'POST',headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'},body:'{}'});
        if(res.status===404){showToast('Todavía no hay respaldos: el primero se hace el domingo','err');return;}
        if(!res.ok){showToast(res.status===403?'Solo el dueño o un administrador puede descargarlo':'No se pudo descargar el respaldo','err');return;}
        const t=await res.text(),f=JSON.parse(t).fecha||today();
        downloadBlob('respaldo-automatico-'+slugTaller()+'-'+f+'.json',new Blob([t],{type:'application/json'}));
        showToast('Respaldo del '+f.split('-').reverse().join('/')+' descargado ✓');
      }catch(_){showToast('No se pudo descargar el respaldo','err');}
    };
    function downloadBlob(name,blob){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download=name;
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    }
    // CSV con punto y coma y marca UTF-8: Excel en español lo abre directo con acentos y columnas
    function downloadCSV(name,rows){
      const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
      downloadBlob(name+'_'+slugTaller()+'_'+today()+'.csv',new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));
      showToast(name+': archivo descargado');
    }
    const n2=v=>(Number(v)||0).toFixed(2).replace('.',',');
    window.exportAllTxs=()=>{
      const rows=[['Fecha','Tipo','Concepto','Categoria','Metodo de pago','Monto USD','Moneda','Monto Bs','Tasa usada','Valor tasa','Pedido','Registrado por']];
      allTxs.forEach(tx=>rows.push([today(txDate(tx)),tx.type,tx.concept,tx.category,tx.paymentMethod,n2(tx.amount),
        tx.currency||'USD',tx.amountBs?n2(tx.amountBs):'',tx.rateType||'',tx.rateUsed?n2(tx.rateUsed):'',(quotes.find(q=>q.id===tx.quoteId)||{}).num||'',tx.by||'']));
      downloadCSV('Movimientos',rows);
    };
    window.exportQuotes=()=>{
      const rows=[['Numero','Fecha','Estado','Cliente','WhatsApp','Piezas','Gramos','Minutos','Costo USD','Precio divisas USD','Precio ref. BCV USD','Cobrado %','Falta USD ref.','Valida hasta','Creada por']];
      quotes.forEach(q=>rows.push([q.num,today(qDate(q)),Q_STATUS[q.status]||q.status,q.cliente,q.telefono,qLabel(q),
        n2((q.gramos||0)*(q.cant||1)),Math.round((q.minutos||0)*(q.cant||1)),n2((q.costoUnit||0)*(q.cant||1)),n2(qTotDiv(q)),n2(qTotRef(q)),
        Math.round((q.paidFrac||0)*100),isWon(q)?n2(qPend(q)*qTotRef(q)):'',q.validUntil?today(new Date(q.validUntil)):'',q.by||'']));
      downloadCSV('Pedidos',rows);
    };
    window.exportSpools=()=>{
      const rows=[['Bobina','Material','Costo USD','Peso total g','Quedan g','USD por kg']];
      spools.forEach(s=>rows.push([s.name,s.material,n2(s.costo),Math.round(s.peso||0),Math.round(s.restante||0),n2(s.peso>0?s.costo/s.peso*1000:0)]));
      downloadCSV('Bobinas',rows);
    };
    // Copia completa de todo lo que guarda la app, en un solo archivo
    window.exportBackup=()=>{
      const data={app:'3dproject.ve Finanzas',version:APP_VERSION,fecha:new Date().toISOString(),
        movimientos:allTxs,pedidos:quotes,bobinas:spools,ajustes:{cobro:cobroCfg,cotizador:cotizCfg,impresoras:misImpresoras()}};
      downloadBlob('Respaldo_'+slugTaller()+'_'+today()+'.json',new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));
      try{localStorage.setItem('3dp-backup-at',new Date().toISOString());}catch(_){}
      showToast('Respaldo descargado ✓');
      if(activeTab==='settings')renderSettings();
    };

    // ── Versión: la app avisa cuando hay una más nueva publicada y se actualiza con un toque ──
    let newVersion='',versionCheckedAt=0;
    async function checkVersion(manual){
      if(!location.protocol.startsWith('http'))return;
      if(!manual&&Date.now()-versionCheckedAt<10*60*1000)return;
      versionCheckedAt=Date.now();
      try{
        // Pide solo el número de versión publicado (unos bytes), directo al servidor
        const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});
        const v=r.ok?String((await r.json()).v||''):'';
        if(v&&v!==APP_VERSION){newVersion=v;showUpdateBar();}
        else if(manual)showToast(v?'Ya tienes la última versión ('+APP_VERSION+') ✓':'No se pudo leer la versión publicada','ok');
      }catch(_){if(manual)showToast('Sin conexión: no se pudo buscar actualizaciones','err');}
    }
    function showUpdateBar(){
      let b=document.getElementById('update-bar');
      if(!b){b=document.createElement('div');b.id='update-bar';b.className='update-bar';document.body.appendChild(b);}
      b.innerHTML=`<span><i class="fa-solid fa-circle-up"></i> Hay una versión nueva (${esc(newVersion)})</span><button onclick="updateApp()">Actualizar</button>`;
      if(activeTab==='settings')renderSettings();
    }
    window.checkVersion=()=>checkVersion(true);
    // Borra la copia guardada en el teléfono y vuelve a descargar la app completa
    window.updateApp=async()=>{
      showToast('Actualizando…');
      try{
        if(window.caches){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));}
        const reg=await navigator.serviceWorker?.getRegistration();
        if(reg)await reg.update().catch(()=>{});
      }catch(_){}
      location.reload();
    };

    window.openForm=()=>{
      movQueue=[];movExtra=null;
      document.querySelector('#f-method option[value=""]')?.remove();
      const fd=document.getElementById('f-del');if(fd)fd.style.display='none';
      pendingPay=null;editingTx=null;
      if(!canWrite()){showToast(roMsg(),'err');return;}
      pendingPay=null;
      document.getElementById('tx-form').reset();
      document.getElementById('fil-gramos').value='1000';document.getElementById('fil-cant').value='1';
      document.getElementById('f-date').value=today();
      document.getElementById('f-type').value='Ingreso';
      fillCats('Ingreso');
      document.getElementById('f-rate-type').value='BCV';
      suggestCurrency();
      fillFormRate();
      document.querySelectorAll('.type-btn').forEach(b=>b.classList.remove('sel-in','sel-out','sel-cambio'));
      document.querySelector('.type-btn[data-v="Ingreso"]').classList.add('sel-in');
      document.getElementById('modal-title').textContent='Nueva transacción';
      document.getElementById('tx-modal').style.display='flex';
      setTimeout(()=>document.getElementById('f-concept')?.focus(),120);
    };
    // ── Tasa usada en la transacción ──
    function rateForType(t){return t==='BCV'?bcvRate:t==='Paralelo'?parRate:t==='Cobro'?cobroRate():0;}
    window.fillFormRate=()=>{
      const t=document.getElementById('f-rate-type')?.value||'BCV';
      const el=document.getElementById('f-par-rate');if(!el)return;
      const r=rateForType(t);
      el.value=r>0?r.toFixed(2):'';
      if(t==='Personalizada')setTimeout(()=>el.focus(),50);
      updateFormRate();
    };
    window.suggestCurrency=()=>{
      const m=document.getElementById('f-method')?.value;
      const c=document.getElementById('f-currency');
      if(c)c.value=m==='Pago Móvil'?'Bs':'USD';
      updateFormRate();
      quoteAmountFill();
    };
    window.updateFormRate=()=>{
      const cur=document.getElementById('f-currency')?.value||'USD';
      const lbl=document.getElementById('f-amount-label');
      if(lbl)lbl.textContent=cur==='Bs'?'Monto (Bs.)':'Monto (USD)';
      const r=pn(document.getElementById('f-par-rate')?.value)||0;
      const ub=document.getElementById('f-usdbox'),ui=document.getElementById('f-usd');
      if(ub)ub.style.display=cur==='Bs'?'':'none';
      if(cur==='Bs'&&ui&&window.__usdLado){const u=pn(ui.value)||0;if(u>0&&r>0)document.getElementById('f-amount').value=(Math.round(u*r*100)/100).toFixed(2);}
      if(cur==='Bs'&&ui&&!window.__usdLado){const a=pn(document.getElementById('f-amount')?.value)||0;ui.value=a>0&&r>0?(Math.round(a/r*100)/100).toFixed(2):'';}
      const amt=pn(document.getElementById('f-amount')?.value)||0;
      const ri=document.getElementById('form-rate-info');if(!ri)return;
      if(!r){ri.textContent='Escribe la tasa a la que se hizo la operación.';return;}
      if(cur==='Bs')ri.textContent=amt?`Bs. ${fmt(amt)} ÷ ${fmt(r)} = se registran $${fmt(amt/r)}`:`Se convertirá a USD con Bs. ${fmt(r)} por dólar`;
      else ri.textContent=amt?`$${fmt(amt)} × ${fmt(r)} = Bs. ${fmt(amt*r)}`:`BCV hoy: Bs.${fmt(bcvRate)} · Paralelo: Bs.${fmt(parRate)}`;
    };
    window.closeForm=()=>{document.getElementById('tx-modal').style.display='none';pendingPay=null;editingTx=null;movQueue=[];movExtra=null;vuelveConteo();};
    window.refetchRates=async()=>{showToast('Actualizando…');await fetchRates();render();showToast('Tasas actualizadas ✓');};

    // ── Toast ─────────────────────────────────
    function showToast(msg,type='ok'){
      const t=document.getElementById('toast');
      t.textContent=msg;t.className='toast show'+(type==='err'?' err':'');
      clearTimeout(t._fin);t._fin=setTimeout(()=>t.className='toast',msg.length>60?5500:3000); // los largos duran más
    }

