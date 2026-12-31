    // ── Render ────────────────────────────────
    // Última pantalla de Inicio guardada en el teléfono: al abrir se ve al instante, mientras se confirma la sesión y llegan los datos.
    // Se borra al cerrar sesión.
    const FOTO='3dp-foto';let fotoT=0;
    const borrarFoto=()=>{clearTimeout(fotoT);try{localStorage.removeItem(FOTO);localStorage.removeItem('3dp-taller-foto');}catch(_){}};
    function guardarFoto(){
      clearTimeout(fotoT);
      fotoT=setTimeout(()=>{
        const m=document.getElementById('main-content');
        if(!currentUser||activeTab!=='dashboard'||!m||!(allTxs.length||quotes.length))return;
        const f=mtFoto();let h=m.innerHTML; // el dibujo del taller se guarda como imagen
        if(f)h=h.replace(/<img class="mt-pre"[^>]*>/,'').replace(/class="mt ya"/,'class="mt"').replace('<div class="mt-e"',()=>`<img class="mt-pre" src="${f}" alt=""><div class="mt-e"`);
        try{h.length<900000?localStorage.setItem(FOTO,h):localStorage.removeItem(FOTO);}catch(_){}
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
      const lista=allTxs.filter(t=>t.id!==sinId&&txDate(t).getTime()>=t0&&['Ingreso','Egreso','Ajuste'].includes(t.type))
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
        ${dineroHTML()}
        ${canWrite()?`<div class="gz-acc"><button type="button" class="btn-ghost" onclick="abrirMov('Egreso')">Anotar gasto</button><button type="button" class="btn-ghost" onclick="abrirMov('Cambio')">Cambiar moneda</button></div>`:''}
        ${metas?`<div class="home-sec"><h3>Metas</h3></div>${metas}`:''}
        <div class="home-sec"><h3>Guardado</h3></div>
        ${orden.filter(k=>k!=='sueldo'&&!enMeta.includes(k)).map(k=>`<div class="gz-f"><span><i class="ck-${k}"></i><b>${CAJA_NOM[k]}</b><u${neg(c.saldo[k])}>${mon(c.saldo[k])}</u></span><small>${CAJA_USO[k]}</small></div>`).join('')}
        ${ad.gasto>0||ad.n?`<div class="caja-ads ${ad.gan>=ad.gasto*2?'ok':''}">Publicidad este mes: gastaste $${fmt(ad.gasto)} y llegaron ${ad.n} pedido${ad.n!==1?'s':''} por anuncios, con $${fmt(ad.gan)} de ganancia. ${ad.gasto>0?(ad.gan>=ad.gasto*2?'Se paga sola: puedes subir el presupuesto.':'Aún no deja el doble: revisa el producto o la foto antes de subir.'):''}</div>`:''}
        <div class="caja-tip">Los bolívares que no vayas a usar esta semana, pásalos a dólares.</div>`;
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
    // ── El taller en miniatura: cada pedido está en su sitio y las impresoras muestran lo que hacen de verdad ──
    // El lienzo se reutiliza en cada redibujo
    let mod3d=null,mtL=null,mtV=null,mtCarga=false;
    const carga3d=()=>mod3d||=import('./taller3d.js?v='+APP_VERSION).catch(e=>{mod3d=null;throw e;});
    const sinMov=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
    const cargaImg=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;});
    const tallerHTML=()=>`<div class="mt${mtCarga==='no'?' sin':''}${mtV?.listo()?' ya':''}" id="mt" role="group" aria-label="Tu taller ahora">${mtFoto()&&!mtV?.listo()?`<img class="mt-pre" src="${mtFoto()}" alt=""/>`:''}<div class="mt-e" id="mt-e"></div></div>`;
    // Lo que se está imprimiendo, listo para dibujarlo en 3D
    function imp3d(i,fino){
      const r=(n,k)=>n===undefined?0:Math.round(n/k)*k,vis=['apagada','sinsenal'].includes(i.e);
      return {id:i.id,e:i.e,cubo:esCubo(i.modelo),pct:i.e==='libre'?0:fino?i.pct||0:r(i.pct||0,5),tb:vis?0:r(i.v?.tb,10),tc:vis?0:r(i.v?.tc,5),colores:impColores(i).map(c=>({c:c.c,on:!!c.on}))};
    }
    const mtImps=()=>impTodas().map((i,k)=>[i,k]).sort((a,b)=>impTrabaja(b[0])-impTrabaja(a[0])||a[1]-b[1]).map(x=>x[0]).slice(0,3);
    function mtEstado(){
      const n=s=>quotes.filter(q=>q.status===s).length;
      return {color:okColor(taller.color),nombre:String(taller.nombre||'Mi taller').slice(0,24),listos:Math.min(6,n('lista')),empaque:n('empacando')?1:0,cobrar:Math.min(4,orderAlerts().nCobrar),imps:mtImps().map(i=>imp3d(i))};
    }
    function mtEtiquetas(){
      const e=document.getElementById('mt-e'),p=mtV?.puntos();if(!e||!p)return;
      const n=s=>quotes.filter(q=>q.status===s).length,li=n('lista'),em=n('empacando'),co=orderAlerts().nCobrar,l=mtImps(),uno=l.length===1;
      const et=(q,txt,fn,cl='')=>`<button type="button" class="mt-b ${cl}" style="left:${Math.max(13,Math.min(q[0],cl[0]==='i'?70:87)).toFixed(1)}%;top:${Math.max(6,q[1]).toFixed(1)}%" onclick="${fn}">${txt}</button>`;
      // Cada impresora se toca directamente; la etiqueta dice lo que pasa con todas
      const zona=(i,k)=>p.imps[k]?`<button type="button" class="mt-z" style="left:${p.imps[k].centro[0].toFixed(1)}%;top:${p.imps[k].centro[1].toFixed(1)}%" data-id="${esc(i.id)}" onclick="gjElige('${esc(i.id)}')" aria-label="Elegir ${esc(i.nombre)}"></button>`:'';
      const imp=()=>{
        if(!l.length)return '';
        const t=l.filter(impTrabaja),mal=l.filter(i=>['apagada','sinsenal','detenida'].includes(i.e)),i=t[0]||mal[0]||l[0],total=impTodas().filter(impTrabaja).length;
        const txt=total>1?total+' imprimiendo':t.length?esc((firstName(i.q?.cliente)||i.pieza||i.nombre).slice(0,16))+(i.pct!==undefined?` ${i.pct} %`:''):mal.length?(uno?'':esc(i.nombre.slice(0,14))+': ')+impEst(i).toLowerCase():uno?impEst(i):'Impresoras libres';
        return et(p.letrero,(t.length?'<i class="mt-on"></i>':'')+txt,uno||total<2&&(t.length||mal.length)?`abrirImp('${esc(i.id)}')`:"setOrdersView('impresoras')",'i'+(t.length?' on':mal.length?' mal':''));
      };
      e.innerHTML=l.map(zona).join('')+imp()+(li?et(p.repisa,li===1?'1 listo':li+' listos',"setOrdersView('estados')"):'')+(em?et(p.empaque,em+' en empaque',"setOrdersView('estados')",'ab'):'')+(co?et(p.mostrador,co+' por cobrar',"setOrdersFilter('cobrar');setOrdersView('pedidos')",'ab on'):'');
      gjMarca();
    }
    const mtFuera=()=>{mtCarga=navigator.onLine?'no':false;mtV?.destruir();mtL?.remove();mtL=mtV=null;document.getElementById('mt')?.classList.add('sin');};
    // La última imagen del taller se guarda en este teléfono: al abrir se ve enseguida, mientras se dibuja la de ahora
    const MT_FOTO='3dp-taller-foto',mtFoto=()=>{try{const f=localStorage.getItem(MT_FOTO)||'';return /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(f)?f:'';}catch(_){return '';}};
    let mtGuardada='';
    function mtGuarda(){
      if(!mtL||!mtV?.listo()||mtGuardada===mtClave())return;
      try{const f=mtL.toDataURL('image/webp',.82);if(f.length<4e5){localStorage.setItem(MT_FOTO,f);mtGuardada=mtClave();guardarFoto();}}catch(_){}
    }
    const mtClave=()=>JSON.stringify(mtEstado());
    function montaTaller(){
      gjPone();
      const caja=document.getElementById('mt');if(!caja)return;
      if(mtCarga==='no'){caja.classList.add('sin');return;}
      if(mtL){caja.prepend(mtL);mtV.poner(mtEstado());mtEtiquetas();return;}
      if(mtCarga)return;mtCarga=true;
      carga3d().then(async m=>{
        await document.fonts?.load?.('800 40px "Plus Jakarta Sans"').catch(()=>{});
        mtCarga=false;const c=document.getElementById('mt');if(!c||mtL)return;
        const l=document.createElement('canvas');l.className='mt-l';l.setAttribute('aria-hidden','true');c.prepend(l);
        const v=m.montarTaller(l,{quieta:sinMov(),alListo(){l.classList.add('ya');document.getElementById('mt')?.classList.add('ya');clearTimeout(mtT);mtT=setTimeout(mtGuarda,1500);},alFallar(){if(mtV===v){v.destruir();l.remove();mtL=mtV=null;}}});
        if(!v)throw 0;
        mtL=l;mtV=v;v.alMedir=mtEtiquetas;v.poner(mtEstado());mtEtiquetas();
      }).catch(mtFuera);
    }
    let mtT=0;
    window.abrirMov=t=>{openForm();document.querySelector(`#tx-modal .type-btn[data-v="${t}"]`)?.click();};
    function metaHTML(){
      const v=ventasMes(),m=metaVentas(),p=m>0?Math.round(v/m*100):0;
      if(!m)return isAdmin()?'<button type="button" class="hero-meta" onclick="editMeta()">Pon una meta de ventas para el mes</button>':'';
      return `<button type="button" class="hero-meta" onclick="editMeta()" aria-label="Meta de ventas del mes: ${p} %. Tocar para cambiarla"><span class="hero-ml"><span>Ventas del mes: $${fmt(v)} de $${fmt(m)}</span><b>${p} %</b></span><span class="hero-bar"><i style="width:${Math.min(100,p)}%"></i></span></button>`;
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
    // ── La semana: cada día dice cuántas entregas tiene; al tocarlo se ven ──
    let diaSel='';
    const entregas=d=>quotes.filter(q=>q.fechaEntrega===d&&isWon(q)&&q.status!=='entregada');
    const enDias=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return d;};
    function semanaHTML(){
      const on=diaSel||today();
      return `<div class="sem" role="tablist" aria-label="Tu semana">${[0,1,2,3,4,5,6].map(n=>{const d=enDias(n),k=today(d),c=entregas(k).length;return `<button type="button" role="tab" data-d="${k}" aria-selected="${k===on}" class="${k===on?'on':''}" onclick="verDia('${k}')" aria-label="${esc(d.toLocaleDateString('es-VE',{weekday:'long',day:'numeric'}))}, ${c===1?'1 entrega':c+' entregas'}"><small>${n?d.toLocaleDateString('es-VE',{weekday:'short'}).replace('.','').slice(0,3):'Hoy'}</small><b>${d.getDate()}</b><i class="${c?'hay':''}"></i></button>`;}).join('')}</div>`;
    }
    const entregaRow=q=>{const p=qPend(q)*qTotRef(q);return `<div class="hoy-it" role="button" tabindex="0" onclick="openPedido('${q.id}')"><div class="hoy-av hoy-av--e"><i class="fa-solid fa-box"></i></div><div class="hoy-tx"><b>Entregar a ${esc(firstName(q.cliente||'')||q.cliente||'el cliente')}</b><small>${esc(qLabel(q))}, ${stName(q.status,q.envio).toLowerCase()}${p>0.009?', faltan $'+fmt(p):', pagado'}</small></div><i class="fa-solid fa-chevron-right hoy-go"></i></div>`;};
    function diaHTML(){
      if(!diaSel||diaSel===today()||![1,2,3,4,5,6].some(n=>today(enDias(n))===diaSel)){diaSel='';return paraHoyHTML();}
      const l=entregas(diaSel),t=new Date(diaSel+'T12:00:00').toLocaleDateString('es-VE',{weekday:'long',day:'numeric',month:'long'});
      return `<div class="home-sec"><h3 class="may">${esc(t)}</h3></div><div class="hoy-list">${l.length?l.map(entregaRow).join(''):'<div class="hoy-it"><div class="hoy-av"><i class="fa-regular fa-calendar"></i></div><div class="hoy-tx"><b>Sin entregas</b><small>Ponle fecha a un pedido y aparece aquí</small></div></div>'}</div>`;
    }
    window.verDia=d=>{diaSel=d;const e=document.getElementById('dia');if(!e)return;e.innerHTML=diaHTML();document.querySelectorAll('.sem button').forEach(b=>{const on=b.dataset.d===(diaSel||today());b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});};
    function enTallerHTML(){
      const l=quotes.filter(q=>IN_PROD.includes(q.status)).sort((a,b)=>(a.fechaEntrega||'9999').localeCompare(b.fechaEntrega||'9999'));
      if(!l.length)return '';
      return `<div class="home-sec"><h3>En el taller</h3><button type="button" onclick="setOrdersView('estados')">Ver todo</button></div>
        <div class="rail">${l.slice(0,6).map(q=>`<button type="button" onclick="openPedido('${q.id}')">${capasHTML(q)}<b>${esc(qLabel(q))}</b><small>${stName(q.status,q.envio)}${q.fechaEntrega?', '+(isLate(q)?'atrasado':'para el '+diaCorto(q.fechaEntrega)):''}</small></button>`).join('')}</div>`;
    }

    let ganAbierta=false;
    window.ganToggle=v=>{ganAbierta=v;};
    // ── Inicio "Garaje": la impresora en grande con lo que hace ahora; se desliza para ver las demás ──
    let gjSel='';
    const gjOrden=()=>impTodas().map((i,k)=>[i,k]).sort((a,b)=>impTrabaja(b[0])-impTrabaja(a[0])||a[1]-b[1]).map(x=>x[0]).slice(0,12);
    const gjTit=i=>{
      const c=i.q&&firstName(i.q.cliente),s=i.v?.o;
      return `<b>${esc(i.nombre)}</b><small>${impEst(i)}${impTrabaja(i)&&(c||i.pieza)?', '+esc(c?'lo de '+c:i.pieza):i.e==='apagada'&&s?.t?' desde '+horaCorta(s.t):''}</small>`;
    };
    function gjPie(i){
      const v=i.v,ok=v&&!['apagada','sinsenal','nube'].includes(i.e),con=i.pct!==undefined&&i.e!=='libre';
      const t=[ok&&v.tb!==undefined?`<span>Boquilla <b>${v.tb}°</b></span>`:'',ok&&v.tc!==undefined?`<span>Cama <b>${v.tc}°</b></span>`:''].join(''),cs=impColores(i);
      return `${t||cs.length?`<span class="gj-d">${t}${cs.length?`<span class="ip-cs">${cs.map(f=>`<i class="${f.on?'on':''}" style="background:${f.c}" title="${esc(f.t)}"></i>`).join('')}</span>`:''}</span>`:''}
        ${con?`<span class="gj-n"><b>${i.pct} %</b><small>${i.e==='imprimiendo'&&i.fin>Date.now()?'Termina '+horaFin(i.fin)+(v?'':' (estimado)'):i.e==='terminada'?'Retira la pieza':i.falta?'Falta '+fmtMin(i.falta):impEst(i)}</small></span><span class="gj-b"><i style="width:${i.pct}%"></i></span>`
          :`<span class="gj-n"><small>${i.e==='libre'?'Lista para imprimir'+(i.cola.length?', '+i.cola.length+' en cola':''):i.e==='sinsenal'?'Revisa el programa de la PC':i.e==='nube'?'La marca no está enviando datos':i.e==='detenida'?'La impresión no terminó':'Toca para ver los detalles'}</small></span>`}`;
    }
    function gjAcc(i){
      const id=i&&esc(i.id),l=[['calculator','Cotizar',"goTab('cotizador')"],['hand-holding-dollar','Cobrar',"setOrdersFilter('cobrar');setOrdersView('pedidos')"]];
      if(i&&conCamara(i))l.push(['video','Cámara',`verCamara('${id}')`]);
      if(i)for(const q of ['pausar','reanudar'])if(conOrden(i,q))l.push([ORD[q][1],ORD[q][0],`abrirImp('${id}');ordenar('${id}','${q}')`]);
      l.push(['arrows-rotate','Convertir',"goTab('converter')"],['clock-rotate-left','Historial',"goTab('history')"],['chart-simple','Reportes',"setOrdersView('reportes')"]);
      return l.map(([ic,t,fn])=>`<button type="button" onclick="${fn}"><i class="fa-solid fa-${ic}"></i>${t}</button>`).join('');
    }
    const gjUna=l=>l.find(i=>i.id===gjSel)||l[0];
    function garajeHTML(){
      const l=gjOrden(),s=gjUna(l);
      if(!s)return `<div class="gj-mt">${tallerHTML()}</div>${isAdmin()?`<button type="button" class="gj-pon" onclick="irAjuste('Mis impresoras')">Agrega tu impresora para verla aquí</button>`:''}<div class="gj-acc" id="gj-acc">${gjAcc()}</div>`;
      return `<section class="gj" id="gj" aria-label="Tus impresoras">${tallerHTML()}
        <div class="gj-r" id="gj-r" onscroll="gjMueve()">${l.map(i=>`<button type="button" class="gj-s ip--${i.e}" data-id="${esc(i.id)}" onclick="abrirImp(this.dataset.id)"><span class="gj-t">${gjTit(i)}</span><span class="gj-p">${gjPie(i)}</span></button>`).join('')}</div>
        ${l.length>1?`<div class="gj-pts" id="gj-pts" aria-hidden="true">${l.map(i=>`<i class="${i===s?'on':''}"></i>`).join('')}</div>`:''}</section>
        <div class="gj-acc" id="gj-acc">${gjAcc(s)}</div>`;
    }
    // Tocar una impresora en el taller la elige; tocarla otra vez abre su detalle
    window.gjElige=id=>{
      const r=document.getElementById('gj-r'),k=r?[...r.children].findIndex(e=>e.dataset.id===id):-1;
      if(k<0||r.children.length<2||id===(gjSel||r.children[0].dataset.id)){abrirImp(id);return;}
      r.scrollTo({left:r.children[k].offsetLeft-r.children[0].offsetLeft,behavior:sinMov()?'auto':'smooth'});
    };
    const gjMarca=()=>{const l=gjOrden(),s=gjUna(l);document.querySelectorAll('.mt-z').forEach(z=>z.classList.toggle('on',l.length>1&&z.dataset.id===s?.id));};
    // Deja a la vista la impresora que se estaba mirando
    function gjPone(){const r=document.getElementById('gj-r'),k=r?[...r.children].findIndex(e=>e.dataset.id===gjSel):-1;if(k>0)r.scrollLeft=r.children[k].offsetLeft-r.children[0].offsetLeft;}
    window.gjMueve=()=>{
      const r=document.getElementById('gj-r');if(!r?.clientWidth||r.children.length<2)return;
      const k=Math.max(0,Math.min(r.children.length-1,Math.round(r.scrollLeft/(r.children[1].offsetLeft-r.children[0].offsetLeft)))),id=r.children[k].dataset.id;
      if(id===(gjSel||r.children[0].dataset.id))return;
      gjSel=id;[...document.getElementById('gj-pts').children].forEach((p,n)=>p.classList.toggle('on',n===k));
      document.getElementById('gj-acc').innerHTML=gjAcc(gjOrden().find(i=>i.id===id));gjMarca();
    };
    // Datos nuevos de la impresora: solo cambian los textos, para no cortar el deslizamiento ni parpadear la foto
    function gjVivo(){
      const r=document.getElementById('gj-r'),l=gjOrden();
      if(!r||l.length!==r.children.length||l.some(i=>![...r.children].some(e=>e.dataset.id===i.id)))return !!document.getElementById('gj-acc')&&(r||l.length)?render():0;
      for(const e of r.children){const i=l.find(x=>x.id===e.dataset.id);e.className='gj-s ip--'+i.e;e.querySelector('.gj-t').innerHTML=gjTit(i);e.querySelector('.gj-p').innerHTML=gjPie(i);}
      document.getElementById('gj-acc').innerHTML=gjAcc(gjUna(l));
    }
    const gjMini=()=>gjOrden().map(i=>`<button type="button" class="ip--${i.e}" onclick="abrirImp('${esc(i.id)}')">${impEscena(i)}<span><b>${esc(i.nombre)}</b><em>${impTrabaja(i)&&i.pct!==undefined?i.pct+' %':impEst(i)}</em></span><span class="gj-b"><i style="width:${impTrabaja(i)?i.pct||0:0}%"></i></span></button>`).join('');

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
      allTxs.forEach(t=>{if(t.type==='Cambio')return;byMethod[t.paymentMethod]=(byMethod[t.paymentMethod]||0)+(t.type!=='Egreso'?t.amount:-t.amount);});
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

      const a=orderAlerts();
      const perTxt={todo:'Todo el historial',mes:'Este mes',anterior:'Mes pasado',ano:'Este año'}[dashPeriod];
      const nTx=allTxs.length;
      document.getElementById('main-content').innerHTML=`
        ${saludoHTML()}
        ${planBannerHTML()}
        ${vistaSeg()}
        ${garajeHTML()}
        <div id="imp-ahora">${impAhoraHTML()}</div>
        <div class="gf">
          <details id="gf-gan" ${ganAbierta?'open':''} ontoggle="ganToggle(this.open)">
            <summary><span>Ganancia${dashPeriod==='mes'?' de '+esc(now.toLocaleDateString('es-VE',{month:'long'})):dashPeriod==='todo'?' total':', '+esc(perTxt.toLowerCase())}</span><b>${utilidad<0?'−':''}$${fmt(Math.abs(utilidad))}</b><i class="fa-solid fa-chevron-right"></i></summary>
            <div class="gf-c">
              <label class="hero-per"><select onchange="setPeriod(this.value)" aria-label="Período del resumen">
                ${Object.entries(PERIODS).map(([k,v])=>`<option value="${k}" ${k===dashPeriod?'selected':''}>${v}</option>`).join('')}
              </select><i class="fa-solid fa-chevron-down"></i></label>
              <div class="hero-bs">Bs. ${fmt(utilidad*bcvRate)} a tasa BCV, sin inversión ni pago a socios</div>
              <div class="gf-2"><span>Entró<b>$${fmt(income)}</b></span><span>Salió<b>$${fmt(expense)}</b></span></div>
              ${barrasMesHTML()}
            </div>
          </details>
          ${metaHTML()}
          <button type="button" onclick="setOrdersFilter('cobrar');setOrdersView('pedidos')"><span>Te deben</span><b>$${fmt(a.porCobrar)}</b><i class="fa-solid fa-chevron-right"></i></button>
        </div>
        ${semanaHTML()}
        <div id="dia">${diaHTML()}</div>
        ${misImpresoras().length?`<div class="ag" id="ag-home">${agendaHTML()}</div>`:''}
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
      montaTaller();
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
      rows.push(...dineroHoy(row));
      const pl=(n,u,v)=>n+' '+(n!==1?v:u),sinC=todos.filter(n=>!n.compra).length,vis=new Set(rl.slice(0,3).map(r=>r.q.id));
      entregas(today()).filter(q=>!vis.has(q.id)).forEach(q=>rows.push(entregaRow(q)));
      if(sinC)rows.push(row('fa-solid fa-microphone-lines','r',pl(sinC,'tarea pendiente','tareas pendientes'),'Dictadas, de la web o de WhatsApp',null,`goTab('tasks')`));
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
        ['fa-solid fa-camera','Compra con captura','Elige la foto del pago y se llena sola',"closeModal();pideCaptura()",canWrite()],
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

