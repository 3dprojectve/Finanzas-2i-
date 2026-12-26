    // ── Render ────────────────────────────────
    // Última pantalla de Inicio guardada en el teléfono: al abrir se ve al instante, mientras se confirma la sesión y llegan los datos.
    // Se borra al cerrar sesión.
    const FOTO='3dp-foto';let fotoT=0;
    const borrarFoto=()=>{clearTimeout(fotoT);try{localStorage.removeItem(FOTO);}catch(_){}};
    function guardarFoto(){
      clearTimeout(fotoT);
      fotoT=setTimeout(()=>{
        const m=document.getElementById('main-content');
        if(!currentUser||activeTab!=='dashboard'||!m||!(allTxs.length||quotes.length))return;
        const h=m.innerHTML;try{h.length<400000?localStorage.setItem(FOTO,h):localStorage.removeItem(FOTO);}catch(_){}
      },1200);
    }
    function render(){
      const mc=document.getElementById('main-content');
      if(window.__foto){
        // Todavía sin datos: se deja la última pantalla en vez de mostrar ceros
        if(activeTab==='dashboard'&&!allTxs.length&&!quotes.length&&performance.now()<window.__foto){clearTimeout(fotoT);fotoT=setTimeout(render,Math.max(50,window.__foto-performance.now()+20));return;}
        window.__foto=0;mc.inert=false;
      }
      document.body.dataset.tab=activeTab;
      if(activeTab!=='orders')closePedido(); // el detalle solo vive en Pedidos
      if(activeTab==='dashboard')renderDashboard();
      else if(activeTab==='converter')renderConverter();
      else if(activeTab==='cotizador')renderCotizador();
      else if(activeTab==='tasks')renderTasks();
      else if(activeTab==='history')renderHistory();
      else if(activeTab==='orders')renderOrders();
      else if(activeTab==='settings')renderSettings();
      linkLabels(mc);verFotos(mc);
      if(activeTab==='dashboard')guardarFoto();
    }
    // Une cada nombre con su campo: al tocar el nombre se enfoca el campo, y los lectores de pantalla lo leen
    function linkLabels(r){r?.querySelectorAll('.form-group>label:not([for]),.extra-qty-wrap>label:not([for])').forEach(l=>{const c=l.parentElement.querySelector('input:not([type=checkbox]):not([type=hidden]),select,textarea');if(c&&!l.contains(c)&&!l.querySelector('input')){c.id=c.id||'c'+Math.random().toString(36).slice(2,8);l.htmlFor=c.id;}});}
    // Los "?" de ayuda también funcionan al tocar (antes solo con el ratón)
    document.addEventListener('click',e=>{const t=e.target.closest?.('.cotiz-tip');if(!t)return;e.preventDefault();openModal('¿Qué es esto?','<div class="settings-desc" style="font-size:14px;margin-bottom:14px">'+esc(t.title||t.dataset.t||'')+'</div>',closeModal,'Entendido');});

    function filteredTxs(){
      return allTxs.filter(tx=>{
        if(filterType&&tx.type!==filterType)return false;
        if(filterCat&&tx.category!==filterCat)return false;
        const d=tx.date?.seconds?new Date(tx.date.seconds*1000):new Date(tx.date);
        if(filterFrom&&d<new Date(filterFrom))return false;
        if(filterTo&&d>new Date(filterTo+'T23:59:59'))return false;
        return true;
      });
    }

    // ── Dashboard ─────────────────────────────
    const PERIODS={todo:'Todo el historial',mes:'Este mes',anterior:'Mes pasado',ano:'Este año'};
    let dashPeriod='mes';
    try{const v=localStorage.getItem('3dp-periodo');if(PERIODS[v])dashPeriod=v;}catch(_){}
    window.setPeriod=v=>{dashPeriod=v;try{localStorage.setItem('3dp-periodo',v);}catch(_){}render();};
    function inPeriod(t){
      if(dashPeriod==='todo')return true;
      const d=txDate(t),n=new Date();
      if(dashPeriod==='ano')return d.getFullYear()===n.getFullYear();
      const m=new Date(n.getFullYear(),n.getMonth()-(dashPeriod==='anterior'?1:0),1);
      return d.getFullYear()===m.getFullYear()&&d.getMonth()===m.getMonth();
    }
    // Bolívares de cada movimiento a la tasa del día en que se registró (no a la de hoy)
    const txBs=t=>t.amountBs||(t.amount||0)*(t.rateUsed||t.bcvRate||bcvRate);

    // ═════════ CAJAS DEL DINERO ═════════
    // Cada pago se reparte: primero el costo de la pieza (Reposición), luego los gastos fijos del mes (Operación)
    // y lo que queda (la ganancia) en porcentajes. Se calcula siempre desde los movimientos: no se guarda nada a mano.
    const CAJA_NOM={rep:'Reposición',op:'Operación',deuda:'Deuda',reg:'Registro de la empresa',res:'Reserva',sueldo:'Tu sueldo',crec:'Crecimiento'};
    const CAJA_USO={rep:'Filamento, materiales y repuestos',op:'Gastos fijos y publicidad',deuda:'Pagar lo que debe el negocio',reg:'Registrar la empresa',res:'Emergencias, en dólares',sueldo:'Lo que te llevas',crec:'Impresoras y herramientas'};
    const CAJAS_DEFAULT={on:true,desde:'2026-12-18',repPct:40,deuda:410,meta:700,
      fijos:[{n:'Internet',m:15},{n:'Claude',m:20},{n:'Planta eléctrica',m:10},{n:'Publicidad en Meta',m:90}],
      conDeuda:{deuda:30,reg:20,res:10,sueldo:40},sinDeuda:{reg:35,res:15,sueldo:40,crec:10}};
    // Talleres nuevos: las cajas empiezan apagadas y sin las deudas ni gastos de 3dproject
    const CAJAS_NUEVO={...CAJAS_DEFAULT,on:false,deuda:0,meta:0,fijos:[]};
    const cajasCfg=()=>{const c={...(es3dp()?CAJAS_DEFAULT:CAJAS_NUEVO),...(cotizCfg.cajas||{})};c.conDeuda={...CAJAS_DEFAULT.conDeuda,...c.conDeuda};c.sinDeuda={...CAJAS_DEFAULT.sinDeuda,...c.sinDeuda};return c;};
    const cajasOn=()=>!!cajasCfg().on;
    const fijosTotal=c=>r2((c.fijos||[]).reduce((a,f)=>a+(Number(f.m)||0),0));
    function cajaDe(cat){
      if(['Filamento','Materiales','Repuestos'].includes(cat))return 'rep';
      if(cat==='Inversión')return 'crec';
      if(cat==='Pago a Socios')return 'sueldo';
      if(cat==='Pago de deuda')return 'deuda';
      return 'op';
    }
    const mesDe=d=>d.getFullYear()+'-'+(d.getMonth()+1);
    function cajasCalc(sinId){
      const c=cajasCfg(),t0=new Date(c.desde+'T00:00:00').getTime(),fij=fijosTotal(c);
      const ent={rep:0,op:0,deuda:0,reg:0,res:0,sueldo:0,crec:0},sal={...ent},opMes={};
      const lista=allTxs.filter(t=>t.id!==sinId&&txDate(t).getTime()>=t0&&(t.type==='Ingreso'||t.type==='Egreso'))
        .sort((a,b)=>txDate(a)-txDate(b)||((a.createdAt?.seconds||0)-(b.createdAt?.seconds||0)));
      lista.forEach(t=>{
        const amt=Number(t.amount)||0;
        if(t.type==='Egreso'){const k=t.caja||cajaDe(t.category);sal[k]=(sal[k]||0)+amt;return;}
        let g=amt;
        // Venta de impresoras u otros equipos: primero salda la deuda con la que se compraron
        if(t.category==='Venta de equipos'){const x=Math.min(g,Math.max(0,c.deuda-ent.deuda));ent.deuda+=x;g-=x;}
        else{
          const q=t.quoteId&&findQ(t.quoteId);
          const tot=q?(t.currency==='Bs'?qTotRef(q):qTotDiv(q)):0;
          const costo=q&&tot>0?Math.min(1,((q.costoUnit||0)*(q.cant||1))/tot):(Number(c.repPct)||0)/100;
          ent.rep+=g*costo;g-=g*costo;
        }
        const m=mesDe(txDate(t)),y=Math.min(g,Math.max(0,fij-(opMes[m]||0)));
        opMes[m]=(opMes[m]||0)+y;ent.op+=y;g-=y;
        if(g<=0)return;
        const conDeuda=ent.deuda<c.deuda-0.005,pct=conDeuda?c.conDeuda:c.sinDeuda,suma=Object.values(pct).reduce((a,b)=>a+(Number(b)||0),0)||100;
        Object.entries(pct).forEach(([k,p])=>{
          let v=g*(Number(p)||0)/suma;
          if(k==='deuda'){const x=Math.min(v,Math.max(0,c.deuda-ent.deuda));ent.deuda+=x;v-=x;k='reg';}
          if(k==='reg'&&ent.reg>=c.meta-0.005)k='crec';
          if(k==='reg'){const x=Math.min(v,Math.max(0,c.meta-ent.reg));ent.reg+=x;v-=x;k='crec';}
          ent[k]+=v;
        });
      });
      const saldo={};Object.keys(ent).forEach(k=>saldo[k]=r2(ent[k]-(sal[k]||0)));
      const hoy=mesDe(new Date());
      return {cfg:c,fij,ent,sal,saldo,opMes:r2(opMes[hoy]||0),total:r2(Object.values(saldo).reduce((a,b)=>a+b,0))};
    }
    // ── Compra de filamento: crea las bobinas y recuerda los proveedores ──
    const filTxs=()=>allTxs.filter(t=>t.filamento&&t.type==='Egreso');
    function proveedores(){
      const m={};
      filTxs().forEach(t=>{
        const f=t.filamento,k=String(f.proveedor||'').trim();if(!k)return;
        const p=m[k.toLowerCase()]||(m[k.toLowerCase()]={nombre:k,compras:0,bobinas:0,total:0,kg:0,ultima:0,contacto:'',mats:new Set()});
        p.compras++;p.bobinas+=Number(f.cant)||1;p.total+=t.amount||0;p.kg+=(Number(f.gramos)||0)*(Number(f.cant)||1)/1000;
        const d=txDate(t).getTime();if(d>=p.ultima){p.ultima=d;if(f.contacto)p.contacto=f.contacto;p.nombre=k;}
        if(f.material)p.mats.add(f.material);
      });
      return Object.values(m).sort((a,b)=>b.compras-a.compras||b.ultima-a.ultima);
    }
    function drawFil(){
      const box=document.getElementById('f-fil');if(!box)return;
      const on=document.getElementById('f-type')?.value==='Egreso'&&document.getElementById('f-cat')?.value==='Filamento'&&!editingTx&&canWrite();
      box.style.display=on?'':'none';
      if(!on)return;
      const uniq=a=>[...new Set(a.filter(Boolean))].slice(0,30),ops=a=>a.map(x=>`<option value="${esc(x)}">`).join('');
      const fs=filTxs().map(t=>t.filamento);
      document.getElementById('dl-marcas').innerHTML=ops(uniq([...fs.map(f=>f.marca),...spools.map(s=>s.marca)]));
      document.getElementById('dl-colores').innerHTML=ops(uniq([...fs.map(f=>f.color),...spools.map(s=>s.color),'Negro','Blanco','Gris','Rojo','Azul','Verde']));
      document.getElementById('dl-provs').innerHTML=ops(proveedores().map(p=>p.nombre));
    }
    window.filProv=()=>{
      const v=(document.getElementById('fil-prov')?.value||'').trim().toLowerCase(),p=proveedores().find(x=>x.nombre.toLowerCase()===v);
      const c=document.getElementById('fil-contacto'),inf=document.getElementById('fil-info');
      if(p&&c&&!c.value)c.value=p.contacto||'';
      if(inf)inf.textContent=p?`Le has comprado ${p.compras} ${p.compras>1?'veces':'vez'} · $${fmt(p.kg>0?p.total/p.kg:0)} por kg en promedio`:'';
    };
    function leerFil(){
      const v=i=>(document.getElementById(i)?.value||'').trim();
      return {marca:v('fil-marca').slice(0,40),material:v('fil-mat')||'PLA',color:v('fil-color').slice(0,30),gramos:Math.max(1,Math.round(pn(v('fil-gramos'))||1000)),
        cant:Math.min(50,Math.max(1,parseInt(v('fil-cant'))||1)),proveedor:v('fil-prov').slice(0,50),contacto:v('fil-contacto').slice(0,80)};
    }
    window.drawCajaPick=keep=>{
      const box=document.getElementById('f-caja-box'),sel=document.getElementById('f-caja');if(!box||!sel)return;
      const tipo=document.getElementById('f-type')?.value,on=tipo==='Egreso'&&cajasOn()&&canWrite();
      drawFil();
      box.style.display=on?'':'none';
      if(!on)return;
      const c=cajasCalc(editingTx?.id),antes=sel.value;
      sel.innerHTML=Object.keys(CAJA_NOM).map(k=>`<option value="${k}">${CAJA_NOM[k]} · $${fmt(c.saldo[k])}</option>`).join('');
      sel.value=keep&&antes?antes:cajaDe(document.getElementById('f-cat')?.value);
      const inf=document.getElementById('f-caja-info');if(inf)inf.textContent=CAJA_USO[sel.value]+'.';
    };
    // Pedidos que llegaron por publicidad este mes y lo gastado en anuncios
    function adsMes(){
      const n=new Date(),en=d=>d.getMonth()===n.getMonth()&&d.getFullYear()===n.getFullYear();
      const ps=quotes.filter(q=>q.ads&&isWon(q)&&en(new Date(q.approvedAt||qDate(q))));
      const ventas=r2(ps.reduce((a,q)=>a+qTotDiv(q),0)),gan=r2(ps.reduce((a,q)=>a+qTotDiv(q)-(q.costoUnit||0)*(q.cant||1),0));
      const gasto=r2(allTxs.filter(t=>t.type==='Egreso'&&t.category==='Publicidad'&&en(txDate(t))).reduce((a,t)=>a+(t.amount||0),0));
      return {n:ps.length,ventas,gan,gasto};
    }
    let cajasSnapKey='';
    function cajasHTML(){
      if(!cajasOn()||!allTxs)return '';
      const c=cajasCalc(),cf=c.cfg,ad=adsMes();
      // Resumen para que Claude (MCP del cotizador) lo pueda leer
      const snap={actualizado:Date.now(),saldos:c.saldo,deuda:{apartado:r2(c.ent.deuda),pagado:r2(c.sal.deuda||0),meta:cf.deuda},registro:{apartado:r2(c.ent.reg),meta:cf.meta},
        operacionMes:{apartado:c.opMes,necesario:c.fij},publicidadMes:ad,desde:cf.desde,porcentajes:c.ent.deuda<cf.deuda-0.005?cf.conDeuda:cf.sinDeuda};
      const key=JSON.stringify({...snap,actualizado:0});
      if(key!==cajasSnapKey&&isAdmin()&&ws){cajasSnapKey=key;setDoc(doc(db,'users',ws,'settings','cajas'),snap).catch(()=>{});}
      const mon=v=>(v<-0.005?'−':'')+'$'+fmt(Math.abs(v)),pct=(v,m)=>m>0?Math.max(0,Math.min(100,Math.round(v/m*100))):0,neg=v=>v<-0.005?' class="neg"':'';
      const orden=['sueldo','op','deuda','reg','rep','res','crec'].filter(k=>!(k==='deuda'&&cf.deuda<=0&&!c.saldo.deuda)),pos=orden.filter(k=>c.saldo[k]>0.005);
      const meta=(k,v,m,txt)=>`<div class="gz-f"><span><i class="ck-${k}"></i><b>${CAJA_NOM[k]}</b><u${neg(c.saldo[k])}>${mon(c.saldo[k])}</u></span><div class="gz-b" role="img" aria-label="${pct(v,m)} %"><i class="ck-${k}" style="width:${pct(v,m)}%"></i></div><small>${txt}</small></div>`;
      const metas=[c.fij>0?meta('op',c.opMes,c.fij,`Gastos fijos del mes: apartado $${fmt(c.opMes)} de $${fmt(c.fij)}`):'',
        cf.deuda>0?meta('deuda',c.ent.deuda,cf.deuda,`Apartado $${fmt(c.ent.deuda)} de $${fmt(cf.deuda)}${c.sal.deuda?`, pagado $${fmt(c.sal.deuda)}`:''}`):'',
        cf.meta>0?meta('reg',c.ent.reg,cf.meta,`Apartado $${fmt(c.ent.reg)} de $${fmt(cf.meta)}, vas por el ${pct(c.ent.reg,cf.meta)} %`):''].join('');
      const enMeta=[c.fij>0&&'op',cf.deuda>0&&'deuda',cf.meta>0&&'reg'];
      return `<div class="gz"><small>Puedes gastar en ti</small><b${neg(c.saldo.sueldo)}>${mon(c.saldo.sueldo)}</b><small>${c.total<-0.005?`En total las cajas van en ${mon(c.total)}: salió más de lo que entró.`:`De ${mon(c.total)} que deberías tener en total`}</small></div>
        ${pos.length>1?`<div class="gz-pila" aria-hidden="true">${pos.map(k=>`<i class="ck-${k}" style="flex:${c.saldo[k]}"></i>`).join('')}</div>`:''}
        ${canWrite()?`<div class="gz-acc"><button type="button" class="btn-ghost" onclick="abrirMov('Egreso')">Anotar gasto</button><button type="button" class="btn-ghost" onclick="abrirMov('Cambio')">Cambiar moneda</button></div>`:''}
        ${metas?`<div class="home-sec"><h3>Metas</h3></div>${metas}`:''}
        <div class="home-sec"><h3>Guardado</h3></div>
        ${orden.filter(k=>k!=='sueldo'&&!enMeta.includes(k)).map(k=>`<div class="gz-f"><span><i class="ck-${k}"></i><b>${CAJA_NOM[k]}</b><u${neg(c.saldo[k])}>${mon(c.saldo[k])}</u></span><small>${CAJA_USO[k]}</small></div>`).join('')}
        ${ad.gasto>0||ad.n?`<div class="caja-ads ${ad.gan>=ad.gasto*2?'ok':''}">Publicidad este mes: gastaste $${fmt(ad.gasto)} y llegaron ${ad.n} pedido${ad.n!==1?'s':''} por anuncios, con $${fmt(ad.gan)} de ganancia. ${ad.gasto>0?(ad.gan>=ad.gasto*2?'Se paga sola: puedes subir el presupuesto.':'Aún no deja el doble: revisa el producto o la foto antes de subir.'):''}</div>`:''}
        <div class="caja-tip">Cada domingo compara el total con tu dinero real (bancos, Binance y efectivo). Los bolívares que no vayas a usar esta semana, pásalos a dólares.</div>`;
    }

    let dashVista='resumen';
    try{if(localStorage.getItem('3dp-vista-inicio')==='cajas')dashVista='cajas';}catch(_){}
    window.setDashVista=v=>{dashVista=v;try{localStorage.setItem('3dp-vista-inicio',v);}catch(_){}render();window.scrollTo(0,0);};
    function vistaSeg(){
      if(!cajasOn())return '';
      return `<div class="seg vista-seg">${[['resumen','Resumen','fa-chart-pie'],['cajas','Cajas del dinero','fa-piggy-bank']].map(([k,l,i])=>
        `<button class="seg-btn ${dashVista===k?'on':''}" onclick="setDashVista('${k}')"><i class="fa-solid ${i}"></i> ${l}</button>`).join('')}</div>`;
    }
    function renderCajasView(){
      document.getElementById('main-content').innerHTML=`
        ${vistaSeg()}
        ${cajasHTML()}
        <div class="caja-tip">Cuentas desde el ${fmtFecha(cajasCfg().desde)}</div>
        <div class="btn-wrap"><button class="btn-ghost" onclick="irAjuste('Cajas del dinero')"><i class="fa-solid fa-sliders"></i> Ajustar porcentajes y gastos fijos</button></div>`;
    }

    // Meta de ventas del mes: lo confirmado en Pedidos contra lo que quieres vender
    const metaVentas=()=>Number(cotizCfg.metaVentas??(es3dp()?900:0))||0;
    const ventasMes=()=>{const n=new Date(),en=d=>d.getMonth()===n.getMonth()&&d.getFullYear()===n.getFullYear();return r2(quotes.filter(q=>isWon(q)&&en(q.approvedAt?new Date(q.approvedAt):qDate(q))).reduce((s,q)=>s+qTotRef(q),0));};
    // La pieza del mes: una lámpara 3D impresa hasta donde va la meta; al cumplirla se completa y se enciende.
    // Se descarga cuando la pantalla ya está lista, y se reutiliza el mismo lienzo cada vez que Inicio se redibuja.
    let lzLienzo=null,lzCtl=null,lzCarga=false;
    function lamparaHTML(){const m=metaVentas();return `<div class="lz" id="lz" data-k="${m>0?Math.max(.08,Math.min(1.2,ventasMes()/m>=1?1.2:ventasMes()/m)).toFixed(3):'1.2'}" aria-hidden="true"></div>`;}
    function montaLampara(){
      const caja=document.getElementById('lz');if(!caja)return;
      if(lzCarga==='no'){caja.classList.add('sin');return;}
      if(lzLienzo){caja.appendChild(lzLienzo);lzCtl.poner(Number(caja.dataset.k));return;}
      if(lzCarga)return;lzCarga=true;
      const va=async()=>{
        try{
          const m=await import('./pieza.js?v='+APP_VERSION),l=document.createElement('canvas'),c=document.getElementById('lz');
          lzCarga=false;if(!c)return;
          c.appendChild(l);
          const ctl=m.montarPieza(l,{forma:2,tope:Number(c.dataset.k),quieta:matchMedia('(prefers-reduced-motion:reduce)').matches,alCambiar(){},alListo(){l.classList.add('ya');}});
          if(!ctl)throw 0;
          lzLienzo=l;lzCtl=ctl;
          l.addEventListener('webglcontextlost',()=>{ctl.destruir();l.remove();if(lzLienzo===l)lzLienzo=lzCtl=null;});
        }catch(_){lzCarga=navigator.onLine?'no':false;const c=document.getElementById('lz');if(c){c.innerHTML='';c.classList.add('sin');}}
      };
      window.requestIdleCallback?requestIdleCallback(va,{timeout:1500}):setTimeout(va,300);
    }
    window.abrirMov=t=>{openForm();document.querySelector(`#tx-modal .type-btn[data-v="${t}"]`)?.click();};
    function metaHTML(){
      const v=ventasMes(),m=metaVentas(),p=m>0?Math.round(v/m*100):0;
      if(!m)return isAdmin()?'<button type="button" class="hero-meta" onclick="editMeta()">Pon una meta de ventas para el mes</button>':'';
      return `<button type="button" class="hero-meta" onclick="editMeta()" aria-label="Meta de ventas del mes: ${p} %. Tocar para cambiarla"><span class="hero-bar"><i style="width:${Math.min(100,p)}%"></i></span><span class="hero-ml"><span>Ventas del mes: $${fmt(v)} de $${fmt(m)}</span><b>${p} %</b></span></button>`;
    }
    window.editMeta=()=>{
      if(!isAdmin())return;
      openModal('Meta de ventas del mes',`<div class="settings-desc">Se compara con el total de los pedidos confirmados este mes. Déjala en 0 para no mostrarla.</div><div class="form-group"><label for="meta-v">Meta en dólares (ref. BCV)</label><input type="text" inputmode="decimal" id="meta-v" value="${metaVentas()||''}" placeholder="900"/></div>`,()=>{
        const v=pn(document.getElementById('meta-v').value);
        cotizCfg={...cotizCfg,metaVentas:isNaN(v)?0:Math.max(0,Math.min(1e6,v))};
        try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
        setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).catch(()=>showToast('Guardada solo en este dispositivo','err'));
        closeModal();render();
      },'Guardar meta');
    };
    // Ganancia de los últimos seis meses, en barras
    function barrasMesHTML(){
      const n=new Date(),ms=[];
      for(let i=5;i>=0;i--){const d=new Date(n.getFullYear(),n.getMonth()-i,1);ms.push({k:d.getFullYear()+'-'+d.getMonth(),l:d.toLocaleDateString('es-VE',{month:'short'}).replace('.',''),g:0});}
      const ix=Object.fromEntries(ms.map(m=>[m.k,m]));
      allTxs.forEach(t=>{const d=txDate(t),m=ix[d.getFullYear()+'-'+d.getMonth()];if(!m)return;if(t.type==='Ingreso')m.g+=t.amount||0;else if(t.type==='Egreso'&&!NON_OPEX.includes(t.category))m.g-=t.amount||0;});
      if(ms.filter(m=>m.g).length<2)return '';
      const max=Math.max(1,...ms.map(m=>Math.abs(m.g)));
      return `<div class="hero-barras" role="img" aria-label="Ganancia por mes: ${ms.map(m=>m.l+' $'+fmt(m.g)).join(', ')}">${ms.map(m=>`<span class="${m.g<0?'neg':''}"><i style="height:${Math.max(4,Math.round(Math.abs(m.g)/max*34))}px"></i>${m.l}</span>`).join('')}</div>`;
    }
    function enTallerHTML(){
      const l=quotes.filter(q=>IN_PROD.includes(q.status)).sort((a,b)=>(a.fechaEntrega||'9999').localeCompare(b.fechaEntrega||'9999'));
      if(!l.length)return '';
      return `<div class="home-sec"><h3>En el taller</h3><button type="button" onclick="setOrdersView('estados')">Ver todo</button></div>
        <div class="rail">${l.slice(0,6).map(q=>`<button type="button" onclick="openPedido('${q.id}')">${capasHTML(q)}<b>${esc(qLabel(q))}</b><small>${stName(q.status,q.envio)}${q.fechaEntrega?', '+(isLate(q)?'atrasado':'para el '+diaCorto(q.fechaEntrega)):''}</small></button>`).join('')}</div>`;
    }

    function renderDashboard(){
      if(dashVista==='cajas'&&cajasOn()){renderCajasView();return;}
      if(cajasOn())cajasHTML(); // mantiene al día el resumen que lee Claude
      const txs=allTxs.filter(inPeriod);
      const income=txs.filter(t=>t.type==='Ingreso').reduce((s,t)=>s+t.amount,0);
      const expense=txs.filter(t=>t.type==='Egreso').reduce((s,t)=>s+t.amount,0);
      const incomeBs=txs.filter(t=>t.type==='Ingreso').reduce((s,t)=>s+txBs(t),0);
      const expenseBs=txs.filter(t=>t.type==='Egreso').reduce((s,t)=>s+txBs(t),0);
      const net=income-expense;
      const byMethod={};METHODS.forEach(m=>byMethod[m]=0);
      allTxs.forEach(t=>{if(t.type==='Cambio')return;byMethod[t.paymentMethod]=(byMethod[t.paymentMethod]||0)+(t.type==='Ingreso'?t.amount:-t.amount);});
      const pct=income+expense>0?Math.round((income/(income+expense))*100):0;

      // Utilidad estimada: ingresos − egresos operativos (no resta inversión ni pago a socios)
      const opex=txs.filter(t=>t.type==='Egreso'&&!NON_OPEX.includes(t.category)).reduce((s,t)=>s+t.amount,0);
      const utilidad=income-opex;
      // Mes en curso
      const now=new Date();
      const inMonth=t=>{const d=txDate(t);return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();};
      const mIn=allTxs.filter(t=>t.type==='Ingreso'&&inMonth(t)).reduce((s,t)=>s+t.amount,0);
      const mOut=allTxs.filter(t=>t.type==='Egreso'&&inMonth(t)).reduce((s,t)=>s+t.amount,0);
      const mOpex=allTxs.filter(t=>t.type==='Egreso'&&inMonth(t)&&!NON_OPEX.includes(t.category)).reduce((s,t)=>s+t.amount,0);
      const monthName=(m=>m.charAt(0).toUpperCase()+m.slice(1))(now.toLocaleDateString('es-VE',{month:'long',year:'numeric'}));
      // Egresos por categoría
      const byCat={};txs.filter(t=>t.type==='Egreso').forEach(t=>{byCat[t.category]=(byCat[t.category]||0)+t.amount;});
      const catRows=Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
      const catMax=catRows.length?catRows[0][1]:0;

      const a=orderAlerts(),hr=now.getHours();
      const saludo=hr<12?'Buenos días':hr<19?'Buenas tardes':'Buenas noches';
      const hoyTxt=now.toLocaleDateString('es-VE',{weekday:'long',day:'numeric',month:'short'}).replace('.','');
      const perTxt={todo:'Todo el historial',mes:'Este mes',anterior:'Mes pasado',ano:'Este año'}[dashPeriod];
      const nTx=allTxs.length;
      document.getElementById('main-content').innerHTML=`
        <div class="home-hello">${saludo} · <b>${esc(hoyTxt)}</b></div>
        ${planBannerHTML()}
        ${vistaSeg()}
        <div class="hero">
          <div class="hero-top">
            <span>Ganancia${dashPeriod==='mes'?' de '+esc(now.toLocaleDateString('es-VE',{month:'long'})):dashPeriod==='todo'?' total':''}</span>
            <label class="hero-per"><select onchange="setPeriod(this.value)" aria-label="Período del resumen">
              ${Object.entries(PERIODS).map(([k,v])=>`<option value="${k}" ${k===dashPeriod?'selected':''}>${v}</option>`).join('')}
            </select><i class="fa-solid fa-chevron-down"></i></label>
          </div>
          ${lamparaHTML()}
          <div class="hero-big">${utilidad<0?'−':''}$${fmt(Math.abs(utilidad))}</div>
          <div class="hero-bs">Bs. ${fmt(utilidad*bcvRate)} a tasa BCV, sin inversión ni pago a socios</div>
          ${metaHTML()}
          ${barrasMesHTML()}
        </div>
        <div class="tres">
          <div><small>Entró</small><b>$${fmt(income)}</b></div>
          <div><small>Salió</small><b>$${fmt(expense)}</b></div>
          <button type="button" onclick="setOrdersFilter('cobrar');setOrdersView('pedidos')"><small>Te deben</small><b>$${fmt(a.porCobrar)}</b></button>
        </div>
        <div class="rap">
          <button type="button" onclick="goTab('cotizador')">Cotizar</button>
          <button type="button" onclick="goTab('converter')">Convertir</button>
          <button type="button" onclick="goTab('history')">Historial</button>
          <button type="button" onclick="setOrdersView('reportes')">Reportes</button>
        </div>
        ${paraHoyHTML()}
        ${enTallerHTML()}
        <div class="home-sec"><h3>Últimos movimientos</h3>${nTx?`<button type="button" onclick="goTab('history')">Historial</button>`:''}</div>
        <div class="tx-list">
          ${nTx===0
            ?`<div class="empty"><i class="fa-regular fa-folder-open" style="font-size:28px;margin-bottom:10px;display:block"></i>Aún no hay movimientos.<br>Toca <strong>+</strong> para registrar el primero.</div>`
            :allTxs.slice(0,5).map(tx=>txRow(tx,false)).join('')}
        </div>
        ${monthlyHTML()}
        <details class="home-more">
          <summary><span><i class="fa-solid fa-chart-pie"></i> Egresos por categoría y saldos</span><i class="fa-solid fa-chevron-down"></i></summary>
          <div class="section-label" style="margin-top:12px">Egresos por categoría · ${esc(perTxt)}</div>
          ${catRows.length===0?'<div class="empty empty--sm">Sin egresos registrados</div>':
            catRows.map(([c,v])=>`<div class="cat-row">
              <div class="cat-row-top"><span>${esc(c)}</span><strong>$${fmt(v)}</strong></div>
              <div class="cat-bar"><div class="cat-bar-fill" style="width:${catMax>0?Math.max(4,Math.round(v/catMax*100)):0}%"></div></div>
            </div>`).join('')}
          <div class="section-label" style="margin-top:16px">Saldo por método de pago · todo el historial</div>
          <div class="methods-grid">
            ${METHODS.map(m=>{const v=byMethod[m]||0;return`<div class="method-card">
              <div class="method-top"><i class="fa-solid ${MICONS[m]} method-icon"></i><span class="method-name">${m}</span></div>
              <div class="method-usd ${v>=0?'pos':'neg'}">$${fmt(v)}</div>
              <div class="method-ves">Bs. ${fmt(v*bcvRate)}</div>
            </div>`;}).join('')}
          </div>
          <div class="section-label" style="margin-top:16px">Este mes · <span class="cap">${monthName}</span></div>
          <div class="month-rows">
            <div class="month-row"><span>Ingresos</span><strong class="pos">$${fmt(mIn)}</strong></div>
            <div class="month-row"><span>Egresos</span><strong class="neg">$${fmt(mOut)}</strong></div>
            <div class="month-row month-row--hl"><span>Utilidad estimada</span><strong class="${mIn-mOpex>=0?'pos':'neg'}">$${fmt(mIn-mOpex)}</strong></div>
          </div>
        </details>`;
      montaLampara();
    }

    // ── "Para hoy" en Inicio: lo que toca hacer, cada uno con su botón ──
    const firstName=s=>String(s||'').trim().split(/\s+/)[0]||'';
    function paraHoyHTML(){
      const a=orderAlerts(),rl=canWrite()?reminderList():[],rows=[];
      const row=(ico,cls,t,s,act,go)=>`<div class="hoy-it"${go?` role="button" tabindex="0" onclick="${go}"`:''}><div class="hoy-av hoy-av--${cls}"><i class="${ico}"></i></div><div class="hoy-tx"><b>${t}</b><small>${s}</small></div>${act||(go?'<i class="fa-solid fa-chevron-right hoy-go"></i>':'')}</div>`;
      const wa=(lbl,fn)=>`<button type="button" class="hoy-wa" onclick="event.stopPropagation();${fn}"><i class="fa-brands fa-whatsapp"></i>${lbl}</button>`;
      rl.slice(0,3).forEach(({q,kind,txt})=>{
        const c=esc(firstName(q.cliente||'')||q.cliente||'el cliente'),n=esc(q.num||'');
        if(kind==='cobrar')rows.push(row('fa-solid fa-hand-holding-dollar','c','Cobrar a '+c,n+' · '+esc(txt.replace(/^Saldo por cobrar: \$[\d.,]+ · /,'')),wa('$'+fmt(qPend(q)*qTotRef(q)),`remindOne('${q.id}','cobrar',this)`)));
        else if(kind==='web')rows.push(row('fa-solid fa-globe','w','Pedido de la tienda web',n+' · por confirmar',null,`goTab('orders')`));
        else if(kind==='auto')rows.push(row('fa-solid fa-paper-plane','r','Aviso para '+c,n+' · '+esc(txt),wa('Enviar',`sendPend('${q.id}',this)`)));
        else if(kind==='recordar')rows.push(row('fa-regular fa-clock','r',c+' no responde',n+' · '+esc(txt),wa('Recordar',`remindOne('${q.id}','recordar',this)`)));
        else rows.push(row('fa-solid fa-file-invoice-dollar','r','Enviar cotización a '+c,n+' · '+esc(txt),wa('Enviar',`remindOne('${q.id}','enviar',this)`)));
      });
      const pl=(n,u,v)=>n+' '+(n!==1?v:u);
      if(todos.length)rows.push(row('fa-solid fa-microphone-lines','r',pl(todos.length,'tarea pendiente','tareas pendientes'),'Dictadas, de la web o de WhatsApp',null,`goTab('tasks')`));
      if(a.pagos)rows.push(row('fa-solid fa-receipt','c',pl(a.pagos,'pago reportado','pagos reportados'),'Revísalo y regístralo',null,`goTab('orders')`));
      if(a.aprobadas)rows.push(row('fa-solid fa-circle-check','r',pl(a.aprobadas,'cotización aprobada','cotizaciones aprobadas'),'Falta que la confirmes',null,`goTab('orders')`));
      if(a.atrasados)rows.push(row('fa-solid fa-calendar-xmark','n',pl(a.atrasados,'pedido atrasado','pedidos atrasados'),'Pasó la fecha prometida',null,`goTab('orders')`));
      if(a.vencidas)rows.push(row('fa-solid fa-calendar-xmark','c',pl(a.vencidas,'cotización vencida','cotizaciones vencidas'),'Revísala antes de aprobar',null,`goTab('orders')`));
      if(a.bajas)rows.push(row('fa-solid fa-triangle-exclamation','c',pl(a.bajas,'bobina casi vacía','bobinas casi vacías'),'Menos de '+LOW_STOCK+' g',null,`setOrdersView('filamento')`));
      if(isAdmin()&&allTxs.length+quotes.length>=10){
        let at='';try{at=localStorage.getItem('3dp-backup-at')||'';}catch(_){}
        const dias=at?Math.floor((Date.now()-new Date(at).getTime())/864e5):-1;
        if(dias<0||dias>=30)rows.push(row('fa-solid fa-box-archive','r','Guarda un respaldo',dias<0?'Aún no lo has hecho en este dispositivo':'El último tiene '+dias+' días',null,`irAjuste('Respaldo y exportación')`));
      }
      const more=rl.length>3?`<button type="button" onclick="openReminders()">Ver ${rl.length}</button>`:'';
      return `<div class="home-sec"><h3>Para hoy</h3>${more}</div>
        <div class="hoy-list">${rows.length?rows.join(''):row('fa-solid fa-check','r','Todo al día','No hay cobros, recordatorios ni avisos pendientes')}</div>`;
    }

    // ── Botón + de la barra: crear lo que sea desde cualquier pestaña ──
    window.openCreate=()=>{
      const op=[
        ['fa-solid fa-arrow-right-arrow-left','Movimiento','Ingreso, gasto o cambio de moneda',"closeModal();openForm()",canWrite()],
        ['fa-solid fa-file-invoice-dollar','Cotización','Calcula el precio y guárdala en Pedidos',"closeModal();goTab('cotizador')",true],
        ['fa-solid fa-microphone','Tarea','Díctala y se separa sola en tareas',"closeModal();goTab('tasks');if(window.talkTasks)talkTasks()",canWrite()],
        ['fa-solid fa-wave-square','Hablar con el asistente','Cotiza, anota o registra por voz o texto',"closeModal();openAssistant()",canWrite()]
      ].filter(o=>o[4]);
      openModal('¿Qué quieres hacer?',`<div class="create-list">${op.map(([i,t,s,f])=>`<button type="button" class="create-it" onclick="${f}"><span class="create-ico"><i class="${i}"></i></span><span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div>`,closeModal,'Cerrar');
    };

    // ── Converter ─────────────────────────────
    function renderConverter(){
      document.getElementById('main-content').innerHTML=`
        <button class="btn-ghost" onclick="goTab('dashboard')"><i class="fa-solid fa-arrow-left"></i> Inicio</button>
        <div class="page-title">Conversor</div>
        <div class="converter-card">
          <div class="conv-row-top">
            <label class="conv-mode-label">Ingresando en</label>
            <select id="conv-mode" onchange="updateConverter();syncPrefix()" class="conv-mode-select">
              <option value="usd">Dólares (USD)</option>
              <option value="bs_bcv">Bolívares a tasa BCV</option>
              <option value="bs_par">Bolívares a tasa Paralelo</option>
            </select>
          </div>
          <div class="conv-input-wrap">
            <span class="conv-prefix" id="conv-prefix-label">$</span>
            <input id="conv-input" type="text" inputmode="decimal" step="0.01" min="0" placeholder="0.00" oninput="updateConverter()" autocomplete="off"/>
          </div>
        </div>
        <div class="triple-grid">
          <div class="triple-card triple-usd">
            <div class="triple-header"><i class="fa-solid fa-dollar-sign"></i> USD</div>
            <div class="triple-value" id="res-usd">$0,00</div>
          </div>
          <div class="triple-card triple-bcv">
            <div class="triple-header"><i class="fa-solid fa-landmark"></i> Bolívares (BCV)</div>
            <div class="triple-value" id="res-bcv">Bs. 0,00</div>
            <div class="triple-rate">Tasa: Bs.${bcvRate>0?fmt(bcvRate):'—'}</div>
          </div>
          <div class="triple-card triple-par">
            <div class="triple-header"><i class="fa-solid fa-chart-line"></i> Bolívares (Paralelo)</div>
            <div class="triple-value" id="res-par">Bs. 0,00</div>
            <div class="triple-rate-edit">
              <span>Tasa Bs.</span>
              <input id="par-rate-input" type="text" inputmode="decimal" step="0.01"
                value="${parRate>0?parRate.toFixed(2):''}"
                placeholder="${parRate>0?fmt(parRate):'editar'}"
                oninput="updateConverter()"/>
              <i class="fa-solid fa-pen-to-square" style="color:var(--text3);font-size:10px"></i>
            </div>
          </div>
        </div>
        <div class="gain-row" id="gain-row" style="display:none">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span id="res-gain"></span>
        </div>
        <div class="conv-hint">
          <i class="fa-solid fa-circle-info"></i>
          Selecciona <strong>"Bolívares a tasa BCV"</strong> para ver cuánto vale realmente en USD de mercado lo que cobraste en Bs.
        </div>`;
      setTimeout(updateConverter,30);
    }

