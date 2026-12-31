
    // ═════════ DINERO REAL: contar lo que hay, explicar la diferencia y anotar compras sin escribir ═════════
    const CUENTAS=[{id:'banco',n:'Banco',mon:'Bs'},{id:'binance',n:'Binance',mon:'USD'},{id:'zelle',n:'Zelle',mon:'USD'},{id:'efusd',n:'Efectivo en dólares',mon:'USD'},{id:'efbs',n:'Efectivo en bolívares',mon:'Bs'}];
    const nomCuenta=c=>c.id==='banco'&&es3dp()?'Mercantil':c.n;
    const CUADRA=1; // menos de un dólar es redondeo de la tasa
    let dinero=null,unsubDin=null,conteo=null,conteoVuelve=false,movExtra=null;
    function miraDinero(){
      if(unsubDin){unsubDin();unsubDin=null;}
      dinero=null;conteo=null;const w=ws;
      unsubDin=onSnapshot(doc(db,'users',ws,'settings','dinero'),s=>{if(w!==ws)return;dinero=s.exists()?s.data():{};if(activeTab==='dashboard')render();},()=>{});
    }
    const ultConteo=()=>(dinero?.conteos||[])[0]||null;
    // Lo que la app cree que hay: la suma de las cajas o, sin cajas, todo lo que entró menos lo que salió
    function dineroApp(){
      if(cajasOn())return cajasCalc().total;
      return r2(allTxs.reduce((s,t)=>s+(t.type==='Ingreso'||t.type==='Ajuste'?1:t.type==='Egreso'?-1:0)*(Number(t.amount)||0),0));
    }
    const sumaCuentas=v=>r2(CUENTAS.reduce((s,c)=>{const m=Number(v[c.id])||0;return s+(c.mon==='Bs'?(bcvRate>0?m/bcvRate:0):m);},0));
    const hace=t=>{const d=daysSince(t);return d<=0?'hoy':d===1?'ayer':'hace '+d+' días';};
    function dineroHTML(){
      const u=ultConteo();if(!isAdmin())return '';
      return `<button type="button" class="din-real" onclick="abrirConteo()"><span><small>${u?'Tienes de verdad, contado '+hace(u.t):'¿Coincide con lo que tienes?'}</small><b>${u?'$'+fmt(u.total):'Cuenta tu dinero'}</b></span><em>Contar</em></button>`;
    }
    window.abrirConteo=()=>{
      if(!isAdmin()){showToast('Solo un administrador puede contar el dinero','err');return;}
      if(!(bcvRate>0)){showToast('Falta la tasa BCV para pasar los bolívares a dólares. Revisa tu conexión.','err');return;}
      if(!allTxs){showToast('Todavía se están cargando tus movimientos','err');return;}
      conteo=null;const u=ultConteo();
      openModal('Contar mi dinero',`<div class="settings-desc">Abre cada cuenta y escribe lo que hay ahora. Deja vacío lo que no uses.</div>
        ${CUENTAS.map(c=>`<div class="din-c"><label for="din-${c.id}">${nomCuenta(c)}<small>${u?.v?.[c.id]?'La última vez: '+(c.mon==='Bs'?'Bs. ':'$')+fmt(u.v[c.id]):c.mon==='Bs'?'En bolívares':'En dólares'}</small></label><input type="text" inputmode="decimal" autocomplete="off" id="din-${c.id}" placeholder="0" oninput="sumaConteo()"/></div>`).join('')}
        <div class="din-t"><span>Tienes en total</span><b id="din-tot">$0,00</b></div>`,compararConteo,'Comparar con la app');
    };
    function leerConteo(){
      const v={};let mal='';
      CUENTAS.forEach(c=>{const x=document.getElementById('din-'+c.id)?.value.trim();if(!x)return;const n=pn(x);if(!(n>=0)||n>1e12)mal=nomCuenta(c);else v[c.id]=r2(n);});
      return {v,mal};
    }
    window.sumaConteo=()=>{const e=document.getElementById('din-tot');if(e)e.textContent='$'+fmt(sumaCuentas(leerConteo().v));};
    async function compararConteo(){
      const {v,mal}=leerConteo();
      if(mal){showToast('Revisa el monto de '+mal,'err');return;}
      if(!Object.keys(v).length){showToast('Escribe al menos una cuenta (pon 0 si está vacía)','err');return;}
      const total=sumaCuentas(v),app=dineroApp(),c={t:Date.now(),v,total,app,dif:r2(total-app),tasa:bcvRate};
      const conteos=[c,...(dinero?.conteos||[])].slice(0,30);
      try{await setDoc(doc(db,'users',ws,'settings','dinero'),{conteos});dinero={...dinero,conteos};}
      catch(_){showToast('No se pudo guardar el conteo. Revisa tu conexión.','err');return;}
      conteo=c;pintaConteo();
    }
    // Por qué falta o sobra. "caja" fija de qué caja sale; sin ella, sale de la que más tiene
    const FALTA=[['Filamento','fil'],['Materiales y empaques','Materiales'],['Publicidad','Publicidad'],['Gasto del taller','Gastos Operativos'],['Gasto mío','Pago a Socios'],['Subió el dólar','Diferencia de cambio'],['No me acuerdo','Sin identificar']];
    const SOBRA=[['Ya lo tenía de antes','Saldo inicial'],['Una venta sin anotar','venta'],['Puse dinero mío','Aporte mío'],['No me acuerdo','Sin identificar']];
    function pintaConteo(){
      if(!conteo)return;
      const app=dineroApp(),dif=r2(conteo.total-app),ab=Math.abs(dif),falta=dif<0;
      const cab=`<div class="din-r"><small>Tienes de verdad</small><b>$${fmt(conteo.total)}</b><small>La app calcula $${fmt(app)}</small></div>`;
      if(ab<CUADRA){
        openModal('Tu dinero cuadra',cab+'<div class="din-ok"><i class="fa-solid fa-circle-check"></i> La app y tu dinero real dicen lo mismo.</div>',()=>{conteo=null;closeModal();render();},'Listo');return;
      }
      openModal(falta?'Faltan $'+fmt(ab):'Sobran $'+fmt(ab),cab+`<div class="din-p">${falta?'¿En qué se fue?':'¿De dónde salió?'}</div>
        <div class="settings-desc">Elige una razón y cuánto fue. Si hubo varias, anótalas una por una.</div>
        <div class="din-ch" role="group" aria-label="Razones">${(falta?FALTA:SOBRA).map(([t,k])=>`<button type="button" aria-pressed="false" data-k="${k}" onclick="razonConteo(this)">${t}</button>`).join('')}</div>
        <div class="form-group"><label for="din-m">¿Cuánto? (en dólares)</label><input type="text" inputmode="decimal" autocomplete="off" id="din-m" value="${nv(ab)}"/></div>`,anotaConteo,'Anotar');
    }
    window.razonConteo=b=>{b.parentNode.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on);});};
    async function anotaConteo(){
      const b=document.querySelector('.din-ch .on'),m=r2(pn(document.getElementById('din-m').value));
      if(!conteo||!b){showToast('Elige una razón','err');return;}
      const dif=r2(conteo.total-dineroApp()),falta=dif<0,k=b.dataset.k;
      if(!(m>0)||m>Math.abs(dif)+0.005){showToast('Escribe un monto entre $0,01 y $'+fmt(Math.abs(dif)),'err');return;}
      if(k==='fil'||k==='venta'){
        conteoVuelve=true;closeModal();
        movQueue=[{tipo:falta?'Egreso':'Ingreso',concepto:falta?'Compra de filamento':'',monto:m,moneda:'USD',categoria:falta?'Filamento':'Ventas',metodo:'',fecha:today()}];nextMov();return;
      }
      const btn=document.getElementById('g-modal-save');btn.disabled=true;
      const tipo=falta?'Egreso':'Ajuste',c=falta&&cajasOn()?cajasCalc().saldo:null;
      const mayor=c&&Object.keys(c).sort((x,y)=>c[y]-c[x])[0],caja=!c?null:['Sin identificar','Diferencia de cambio'].includes(k)?mayor:cajaDe(k);
      try{
        await addDoc(collection(db,'users',ws,'transactions'),{concept:b.textContent+' (al contar el dinero)',amount:m,type:tipo,category:k,paymentMethod:'Varios',bcvRate,parRate,rateType:'BCV',rateUsed:bcvRate,
          currency:'USD',amountBs:r2(m*bcvRate),date:new Date(today()+'T12:00:00'),caja,conteo:conteo.t,createdAt:serverTimestamp(),by:currentUser.email||'',quoteId:null,proofId:null});
        showToast('Anotado ✓');setTimeout(pintaConteo,350);
      }catch(_){btn.disabled=false;showToast('No se pudo guardar. Revisa tu conexión.','err');}
    }
    function vuelveConteo(){if(conteoVuelve){conteoVuelve=false;setTimeout(pintaConteo,500);}}

    // ── Compras leídas de una captura o llegadas por WhatsApp ──
    const plano=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
    // La última compra al mismo proveedor dice qué se le suele comprar
    function compraAntes(benef){
      const b=plano(benef);if(b.length<4)return null;
      return allTxs.filter(t=>t.type==='Egreso'&&[t.beneficiario,t.filamento?.proveedor].some(x=>x&&plano(x)===b)).sort((x,y)=>txDate(y)-txDate(x))[0]||null;
    }
    const yaAnotada=c=>c.ref?allTxs.find(t=>t.refPago&&t.refPago===c.ref):null;
    function movDeCompra(c){
      const benef=String(c.beneficiario||'').slice(0,50),an=compraAntes(benef),txt=plano((c.concepto||'')+' '+benef);
      const cat=an?an.category:/filament|bobina|\bpla\b|\bpetg\b|\btpu\b/.test(txt)?'Filamento':/bolsa|caja|cinta|empaque|embalaje|papel/.test(txt)?'Materiales':'Otros gastos';
      const m=cleanMovs([{tipo:'Egreso',concepto:c.concepto||(an?an.concept:benef?'Pago a '+benef:'Compra'),monto:c.monto,moneda:c.moneda,categoria:cat,metodo:c.metodo||(c.moneda==='Bs'?'Pago Móvil':''),fecha:c.fecha}])[0];
      if(!m)return null;
      m.extra={beneficiario:benef,refPago:String(c.ref||'').slice(0,40)};
      if(cat==='Filamento')m.fil={...(an?.filamento||{}),proveedor:an?.filamento?.proveedor||benef,cant:c.cantidad>0?c.cantidad:1,...(c.material?{material:c.material}:{}),...(c.color?{color:c.color}:{})};
      return m;
    }
    // Lo llama nextMov: completa la bobina y guarda los datos que no se ven en el formulario
    function llenaExtra(m){
      movExtra={...(m.extra||{}),tarea:m.tarea||'',repone:m.repone||'',fijo:m.fijo||''};
      drawCajaPick();
      if(!m.fil)return;
      const p=(id,v)=>{const e=document.getElementById(id);if(!e||!v)return;if(e.tagName==='SELECT'&&![...e.options].some(o=>o.value===v))return;e.value=v;};
      const f=m.fil;p('fil-marca',f.marca);p('fil-mat',f.material);p('fil-color',f.color);p('fil-gramos',f.gramos);p('fil-cant',f.cant);p('fil-prov',f.proveedor);p('fil-contacto',f.contacto);filProv();
    }
    const datosExtra=()=>movExtra?Object.fromEntries(['beneficiario','refPago','fijo'].filter(k=>movExtra[k]).map(k=>[k,movExtra[k]])):{};
    // Al guardar: la compra de WhatsApp queda hecha y la bobina que faltaba deja de estar en negativo
    function cierraExtra(x,ids){
      if(!x)return;
      if(x.tarea)updateDoc(qDoc(x.tarea),{hecha:true,hechaEn:Date.now()}).catch(()=>{});
      const s=x.repone&&ids?.length&&spools.find(b=>b.id===x.repone);
      if(s&&(s.restante||0)<0){const g=s.restante;updateDoc(sDoc(ids[0]),{restante:increment(g)}).catch(()=>{});updateDoc(sDoc(s.id),{restante:0}).catch(()=>{});}
    }
    window.pideCaptura=()=>{
      if(!canWrite()){showToast(roMsg(),'err');return;}
      let i=document.getElementById('cap-file');
      if(!i){i=document.createElement('input');i.type='file';i.accept='image/*';i.id='cap-file';i.hidden=true;i.setAttribute('aria-label','Captura del pago');i.onchange=()=>{const f=i.files[0];i.value='';if(f)leerCaptura(f);};document.body.appendChild(i);}
      i.click();
    };
    window.leerCaptura=async f=>{
      showToast('Leyendo la captura…');
      const img=await shrinkImg(f);
      if(!img){showToast('No se pudo abrir esa imagen. Prueba con otra captura.','err');return;}
      let c=null;
      try{c=(await aiAsk({imagen:img,tipo:'compra'})).compra;}
      catch(e){showToast('No se pudo leer: '+aiReason(e)+'. Puedes anotarla a mano.','err');return;}
      const m=c&&movDeCompra(c);
      if(!m){showToast('No encontré el monto en esa imagen. Anótala a mano o prueba con otra.','err');return;}
      abreCompra(m,c);
    };
    function abreCompra(m,c){
      const ya=yaAnotada(c);
      if(ya&&!confirm('Esta compra ya está anotada: '+(ya.concept||'')+' · $'+fmt(ya.amount||0)+'.\n¿Anotarla otra vez?'))return;
      closeForm();closeModal();movQueue=[m];nextMov();
    }
    window.anotarCompra=id=>{
      const n=todos.find(x=>x.id===id),m=n?.compra&&movDeCompra(n.compra);
      if(!m){showToast('No se pudo leer esa compra','err');return;}
      m.tarea=id;abreCompra(m,n.compra);
    };
    window.reponeBobina=id=>{
      const s=spools.find(x=>x.id===id);if(!s)return;
      const an=filTxs().filter(t=>t.filamento.material===s.material&&(t.filamento.color||'')===(s.color||'')).sort((a,b)=>txDate(b)-txDate(a))[0];
      movQueue=[{tipo:'Egreso',concepto:'Filamento '+(s.name||s.material||''),monto:an?an.amount/(an.filamento.cant||1):s.costo||0,moneda:'USD',categoria:'Filamento',metodo:'',fecha:today(),repone:id,
        fil:{marca:s.marca,material:s.material,color:s.color,gramos:s.peso||1000,cant:1,proveedor:s.proveedor||an?.filamento.proveedor}}];
      nextMov();
    };

    // ── Gastos fijos del mes que todavía no se anotan ── (la publicidad no: se carga por día)
    function fijosFaltan(){
      const n=new Date();if(!cajasOn()||n.getDate()<5)return [];
      const mes=mesDe(n),del=allTxs.filter(t=>t.type==='Egreso'&&mesDe(txDate(t))===mes);
      return (cajasCfg().fijos||[]).filter(f=>f.n&&f.m>0&&!/publicidad|anuncio|\bads\b/i.test(f.n)&&!del.some(t=>t.fijo===f.n||plano(t.concept).includes(plano(f.n))));
    }
    window.abrirFijos=()=>{
      const l=fijosFaltan();
      openModal('Gastos fijos de este mes',`<div class="settings-desc">Toca el que ya pagaste: se abre lleno y solo eliges cómo lo pagaste.</div>${l.map((f,i)=>`<div class="act-row din-f"><div class="act-info"><strong>${esc(f.n)}</strong><span>$${fmt(f.m)}</span></div><button type="button" class="ord-btn ord-btn--main" onclick="pagarFijo(${i})">Ya lo pagué</button></div>`).join('')||'<div class="empty">Ya están todos anotados.</div>'}<div style="height:12px"></div>`,closeModal,'Cerrar');
    };
    window.pagarFijo=i=>{
      const f=fijosFaltan()[i];if(!f)return;closeModal();
      const an=allTxs.filter(t=>t.fijo===f.n).sort((a,b)=>txDate(b)-txDate(a))[0];
      movQueue=[{tipo:'Egreso',concepto:f.n,monto:f.m,moneda:'USD',categoria:'Gastos Operativos',metodo:an?.paymentMethod||'',fecha:today(),fijo:f.n}];nextMov();
    };
    // Filas de "Para hoy" sobre el dinero
    function dineroHoy(row){
      if(!canWrite())return [];
      const out=[],bt=(t,fn)=>`<button type="button" class="hoy-wa" onclick="event.stopPropagation();${fn}">${t}</button>`;
      todos.filter(n=>n.compra).slice(0,3).forEach(n=>out.push(row('fa-solid fa-receipt','c','¿Anoto esta compra?',(n.compra.moneda==='Bs'?'Bs. ':'$')+fmt(Number(n.compra.monto)||0)+(n.compra.beneficiario?' a '+esc(n.compra.beneficiario):n.compra.concepto?', '+esc(n.compra.concepto):''),bt('Revisar',`anotarCompra('${n.id}')`))));
      spools.filter(s=>(s.restante||0)<-20).slice(0,2).forEach(s=>out.push(row('fa-solid fa-circle-question','c','¿Compraste otra bobina?','Usaste '+Math.round(-s.restante)+' g más de '+esc(s.name||s.material||'filamento'),bt('Anotar',`reponeBobina('${s.id}')`))));
      if(isAdmin()&&dinero&&allTxs.length){const u=ultConteo(),d=u?daysSince(u.t):99;if(d>=7)out.push(row('fa-solid fa-wallet','r','Cuenta tu dinero',u?'La última vez fue '+hace(u.t):'Para que la app diga lo que tienes de verdad',bt('Contar','abrirConteo()')));}
      const f=fijosFaltan();if(f.length)out.push(row('fa-solid fa-calendar-check','r',f.length>1?f.length+' gastos fijos sin anotar':'¿Ya pagaste '+esc(f[0].n)+'?',f.length>1?esc(f.map(x=>x.n).join(', ')):'$'+fmt(f[0].m)+' este mes',bt('Ver','abrirFijos()')));
      return out;
    }
