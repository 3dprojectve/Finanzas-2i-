    import{initializeApp,deleteApp}from"https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
    import{initializeAuth,inMemoryPersistence,indexedDBLocalPersistence,browserLocalPersistence,browserSessionPersistence,browserPopupRedirectResolver,signInWithPopup,updateCurrentUser,GoogleAuthProvider,OAuthProvider,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,onAuthStateChanged,sendPasswordResetEmail,sendEmailVerification,updatePassword,updateProfile,reauthenticateWithCredential,EmailAuthProvider}from"https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
    import{getFirestore,initializeFirestore,persistentLocalCache,persistentMultipleTabManager,collection,addDoc,onSnapshot,query,orderBy,deleteDoc,doc,serverTimestamp,getDoc,getDocFromCache,getDocs,setDoc,updateDoc,where,increment,runTransaction,writeBatch}from"https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

    const FB_CONFIG={
      apiKey:"AIzaSyAfaZgFvqJSmJTv3F0szctki4Y-X9tZcsw",
      authDomain:"dprojectve.firebaseapp.com",
      projectId:"dprojectve",
      storageBucket:"dprojectve.firebasestorage.app",
      messagingSenderId:"512478778863",
      appId:"1:512478778863:web:98d700575349eef775121a",
      measurementId:"G-W7GN3SM6GP"
    };
    const app=initializeApp(FB_CONFIG);
    // Sin la ventana de Google aquí: así abrir la app no espera por ella (la usa solo la pantalla de entrada)
    const auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence,browserSessionPersistence]});
    // Copia local de los datos: las transacciones aparecen al instante y se sincronizan en segundo plano
    let db;
    try{db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});}
    catch(_){db=getFirestore(app);}

    // ── State ────────────────────────────────
    let currentUser=null,allTxs=[],unsubTxs=null;
    // ── Usuarios y roles ──
    // ws = espacio de trabajo (el uid del propietario): todos los miembros leen y escriben ahí.
    let ws=null,role='admin',rulesReady=false,unsubMember=null,unsubMembers=null,membersWs=null,members=[];
    const ROLES={admin:'Administrador',editor:'Editor',viewer:'Solo lectura'};
    const ROLE_DESC={admin:'Todo: registrar, borrar, cambiar tasas y gestionar usuarios',editor:'Registrar movimientos y cotizar; no borra ni cambia ajustes',viewer:'Solo ver y cotizar; no registra nada'};
    // Registro en curso (para no crear un espacio propio a quien se está uniendo), nombre de usuario propio y código de invitación
    let signingUp=false,myUsername='',miFicha='',inviteCode;
    const isAdmin=()=>role==='admin';
    let planInfo=null; // ficha del taller en /talleres (plan y vencimiento); 3dproject no tiene
    const planVencido=()=>!!(planInfo&&Number(planInfo.vence)>0&&Number(planInfo.vence)<Date.now());
    let porConfirmar=false,planListo=Promise.resolve(); // taller nuevo: la prueba empieza al confirmar el correo
    const canWrite=()=>(role==='admin'||role==='editor')&&!planVencido()&&!porConfirmar;
    const roMsg=()=>porConfirmar?'Primero confirma tu correo: el botón está en Inicio':planVencido()?'Tu plan venció: renuévalo para guardar cambios':'Tu usuario es de solo lectura';
    // ── Pedidos, bobinas y cotización en edición ──
    // ═════════ DATOS DEL TALLER: la marca de quien usa la app (nada de esto está fijo en el código) ═════════
    const TALLER_DEF={nombre:'3dproject.ve',lema:'Impresión 3D profesional · Manufactura aditiva',whatsapp:'0422-375-8016',
      correo:'3dproject.ve@gmail.com',instagram:'@3dproject.ve',tienda:'https://tienda.3dprojectve.workers.dev/catalogo',
      descripcion:'hacemos llaveros, letreros, figuras, repuestos y piezas a tu medida en impresión 3D',color:'#2F5145',logo:'',logoMini:''};
    const OWNER_WS='Rsj0XrkxkQRpabCqmHlRCYjC6QJ2'; // 3dproject.ve, el primer taller
    const TALLER_NUEVO={nombre:'Mi taller',lema:'',whatsapp:'',correo:'',instagram:'',tienda:'',
      descripcion:'hacemos piezas a tu medida en impresión 3D',color:'#2F5145',logo:'',logoMini:''};
    const es3dp=()=>!taller.ws||taller.ws===OWNER_WS;
    let taller={...TALLER_DEF};
    try{taller={...TALLER_DEF,...JSON.parse(localStorage.getItem('3dp-taller')||'{}')};}catch(_){}
    const okColor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:TALLER_DEF.color;
    // El nombre de 3dproject solo lo usa 3dproject (las reglas de Firebase rechazan los enlaces de otro taller con ese nombre)
    const nombreAjeno=n=>ws!==OWNER_WS&&/3\s*d[\s._-]*project/i.test(n||'');
    const okLogo=s=>/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s||'')?s:'';
    const brandHTML=n=>{const s=esc(n||'');const m=s.match(/^(.+?)(\.[a-z]{2,4})$/i);return m?`${m[1]}<span>${m[2]}</span>`:s;};
    const slugTaller=()=>String(taller.nombre||'taller').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,30)||'taller';
    const LOGO_BASE={full:window.LOGO_3DP,icon:window.LOGO_3DP_ICON};
    function iniciales(){
      const n=String(taller.nombre||'T').trim(),w=n.replace(/\.[a-z]{2,4}$/i,'').split(/[\s._-]+/).filter(Boolean);
      const txt=(w.length>1?w[0][0]+w[1][0]:n.slice(0,2)).toUpperCase();
      try{
        const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
        x.fillStyle=okColor(taller.color);x.beginPath();x.roundRect?x.roundRect(0,0,256,256,56):x.rect(0,0,256,256);x.fill();
        x.fillStyle='#f6f1e7';x.font='700 112px "Plus Jakarta Sans",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(txt,128,138);
        return c.toDataURL('image/png');
      }catch(_){return LOGO_BASE.icon;}
    }
    function applyTaller(){
      const lg=okLogo(taller.logo),base=es3dp()?null:iniciales();
      window.LOGO_3DP=lg||base||LOGO_BASE.full;window.LOGO_3DP_ICON=lg||base||LOGO_BASE.icon;
      const propio=!!(lg||base);
      document.documentElement.classList.toggle('logo-propio-on',propio);
      document.querySelectorAll('img[data-logo]').forEach(img=>{img.src=img.dataset.logo==='icon'?window.LOGO_3DP_ICON:window.LOGO_3DP;img.alt=taller.nombre;img.classList.toggle('logo-propio',propio);});
      const fav=document.getElementById('app-favicon');if(fav)fav.href=window.LOGO_3DP_ICON;
      document.querySelectorAll('.brand-text,.login-brand-name').forEach(e=>e.innerHTML=brandHTML(taller.nombre));
      const ls=document.getElementById('login-team');if(ls)ls.textContent='Acceso para el equipo de '+taller.nombre;
      document.title=taller.nombre+' — Finanzas';
      document.documentElement.style.setProperty('--brand',okColor(taller.color));window.lucesEntrada?.(okColor(taller.color));
    }
    async function loadTaller(){
      try{
        const wsAhora=ws,snap=await getDoc(doc(db,'users',ws,'settings','taller'));
        if(wsAhora!==ws)return;
        taller={...(ws===OWNER_WS?TALLER_DEF:TALLER_NUEVO),...(snap.exists()?snap.data():{}),ws};
        try{localStorage.setItem('3dp-taller',JSON.stringify(taller));}catch(_){}
        applyTaller();
        if(activeTab==='settings')renderSettings();
        // Taller nuevo sin configurar: el asistente para empezar
        if(ws!==OWNER_WS&&!snap.exists()&&isAdmin()){await planListo;if(wsAhora===ws&&!porConfirmar)setTimeout(()=>openOnboarding(),400);}
      }catch(_){}
    }
    // ── Plan del taller: prueba de 14 días al crearse; 3dproject lo extiende desde su panel ──
    const VENDEDOR_WA='584223758016'; // a quién se le compra el plan
    const DIA=864e5;
    async function loadPlan(){
      planInfo=null;porConfirmar=false;
      if(!ws||ws===OWNER_WS)return;
      const w=ws;
      try{
        const ref=doc(db,'talleres',ws),s=await getDoc(ref);
        if(w!==ws)return;
        if(s.exists())planInfo=s.data();
        else if(currentUser?.uid===ws&&!currentUser.emailVerified){
          porConfirmar=true;
          const k='3dp-verif-'+ws;let ya=false;try{ya=!!localStorage.getItem(k);}catch(_){}
          if(!ya)sendEmailVerification(currentUser).then(()=>{try{localStorage.setItem(k,'1');}catch(_){}}).catch(()=>{});
        }
        else if(currentUser?.uid===ws){
          const ahora=Date.now(),d={nombre:String(taller.nombre||'Mi taller').slice(0,60),correo:String(currentUser.email||'').slice(0,120),plan:'prueba',vence:ahora+14*DIA,creado:ahora};
          await setDoc(ref,d);if(w===ws)planInfo=d;
        }
      }catch(_){}
      if(w===ws)render();
    }
    const planNombre=p=>({prueba:'Prueba gratis',basico:'Básico',pro:'Pro',pausado:'Pausado'}[p]||p||'Prueba');
    function planWa(){
      return 'https://wa.me/'+VENDEDOR_WA+'?text='+encodeURIComponent('Hola, quiero activar el plan del cotizador para mi taller '+(taller.nombre||'')+(currentUser?.email?' ('+currentUser.email+')':'')+'.');
    }
    window.reenviarVerif=async()=>{
      try{await sendEmailVerification(currentUser);showToast('Correo enviado a '+currentUser.email+' ✓');}
      catch(e){showToast(authError(e),'err');}
    };
    window.yaConfirme=async()=>{
      try{
        await currentUser.reload();
        if(!currentUser.emailVerified){showToast('Todavía no aparece confirmado. Abre el enlace del correo y vuelve a tocar aquí.','err');return;}
        await currentUser.getIdToken(true);
        planListo=loadPlan();loadTaller();await planListo;
        if(planInfo)showToast('¡Listo! Empezó tu prueba gratis ✓');
      }catch(e){showToast(authError(e),'err');}
    };
    function planBannerHTML(){
      if(porConfirmar)return `<div class="plan-ban"><div><b>Confirma tu correo para empezar tu prueba gratis</b><span>Te mandamos un enlace a ${esc(currentUser?.email||'')}. Si no lo ves, revisa Spam.</span></div><button type="button" class="plan-btn" onclick="yaConfirme()">Ya lo confirmé</button><button type="button" class="link-btn" onclick="reenviarVerif()">Enviar otra vez</button></div>`;
      if(!planInfo)return '';
      const dias=Math.ceil((Number(planInfo.vence)-Date.now())/DIA),fecha=new Date(Number(planInfo.vence)).toLocaleDateString('es-VE',{day:'numeric',month:'long'});
      const btn=lbl=>isAdmin()?`<a class="plan-btn" href="${planWa()}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> ${lbl}</a>`:'';
      if(planVencido())return `<div class="plan-ban plan-ban--off"><div><b>Tu plan venció el ${esc(fecha)}</b><span>Puedes ver tus datos, pero no guardar cambios hasta renovarlo.</span></div>${btn('Renovar')}</div>`;
      if(planInfo.plan==='prueba')return `<div class="plan-ban"><div><b>Prueba gratis: te ${dias===1?'queda 1 día':'quedan '+dias+' días'}</b><span>Hasta el ${esc(fecha)}. Todo funciona completo.</span></div>${btn('Activar mi plan')}</div>`;
      if(dias<=5)return `<div class="plan-ban"><div><b>Tu plan ${esc(planNombre(planInfo.plan))} vence en ${dias} día${dias===1?'':'s'}</b><span>El ${esc(fecha)}.</span></div>${btn('Renovar')}</div>`;
      return '';
    }
    function planNombreSync(){
      if(planInfo&&ws!==OWNER_WS&&currentUser?.uid===ws&&planInfo.nombre!==taller.nombre){
        planInfo={...planInfo,nombre:String(taller.nombre||'').slice(0,60)};
        updateDoc(doc(db,'talleres',ws),{nombre:planInfo.nombre}).catch(()=>{});
      }
    }

    // ── Panel de talleres: solo para 3dproject ──
    const esVendedor=()=>currentUser?.uid===OWNER_WS;
    let talleresLista=[];
    window.openTalleres=async()=>{
      if(!esVendedor())return;
      openModal('Talleres que usan el cotizador','<div class="empty">Cargando…</div>',closeModal,'Cerrar');
      try{
        const s=await getDocs(collection(db,'talleres'));
        talleresLista=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.creado||0)-(a.creado||0));
      }catch(e){openModal('Talleres que usan el cotizador','<div class="login-msg err" style="margin:0 0 12px">No se pudieron leer los talleres. Revisa que publicaste las reglas nuevas de Firebase.</div>',closeModal,'Cerrar');return;}
      drawTalleres();
    };
    function drawTalleres(){
      const ahora=Date.now(),act=talleresLista.filter(x=>Number(x.vence)>ahora),pago=act.filter(x=>x.plan==='basico'||x.plan==='pro');
      const row=x=>{const d=Math.ceil((Number(x.vence)-ahora)/DIA),off=d<=0;
        return `<div class="tl-row ${off?'tl-row--off':''}">
          <div class="tl-info"><b>${esc(x.nombre||'Sin nombre')}</b><span>${esc(x.correo||'')} · desde ${new Date(Number(x.creado)||0).toLocaleDateString('es-VE')}</span>
          <span class="tl-plan">${esc(planNombre(x.plan))} · ${off?'venció hace '+Math.abs(d)+' día'+(Math.abs(d)===1?'':'s'):'quedan '+d+' día'+(d===1?'':'s')}</span></div>
          <div class="tl-acts">
            <button type="button" class="ord-btn" onclick="setPlanTaller('${esc(x.id)}','basico',30)">Básico +30</button>
            <button type="button" class="ord-btn" onclick="setPlanTaller('${esc(x.id)}','pro',30)">Pro +30</button>
            <button type="button" class="ord-btn" onclick="setPlanTaller('${esc(x.id)}','prueba',7)">Prueba +7</button>
            ${off?'':`<button type="button" class="ord-btn todo-del" onclick="setPlanTaller('${esc(x.id)}','pausado',0)">Pausar</button>`}
          </div></div>`;};
      openModal('Talleres que usan el cotizador',`
        <div class="kpi-grid" style="margin-bottom:12px"><div class="kpi"><span>Registrados</span><strong>${talleresLista.length}</strong></div><div class="kpi"><span>Activos</span><strong>${act.length}</strong></div><div class="kpi"><span>Pagando</span><strong>${pago.length}</strong></div></div>
        <div class="settings-desc">Cuando un taller te pague, toca su plan: suma 30 días desde hoy o desde su vencimiento, lo que sea más tarde.</div>
        ${talleresLista.length?talleresLista.map(row).join(''):'<div class="empty">Todavía no se ha registrado ningún taller.</div>'}`,closeModal,'Cerrar');
    }
    window.setPlanTaller=async(id,plan,dias)=>{
      if(!esVendedor())return;
      const x=talleresLista.find(t=>t.id===id);if(!x)return;
      const base=Math.max(Date.now(),Number(x.vence)||0),vence=plan==='pausado'?Date.now()-1000:base+dias*DIA;
      try{await updateDoc(doc(db,'talleres',id),{plan,vence});x.plan=plan;x.vence=vence;showToast(plan==='pausado'?'Taller pausado':'Plan '+planNombre(plan)+' hasta el '+new Date(vence).toLocaleDateString('es-VE')+' ✓');drawTalleres();}
      catch(_){showToast('No se pudo cambiar el plan','err');}
    };

    // Lo que ve el cliente en su enlace (sin datos internos)
    const tallerPub=()=>({n:String(taller.nombre||'').slice(0,60),lema:String(taller.lema||'').slice(0,80),wa:waPhone(taller.whatsapp)||'',
      t:/^https:\/\//.test(taller.tienda||'')?String(taller.tienda).slice(0,200):'',d:String(taller.descripcion||'').slice(0,200),c:okColor(taller.color),l:okLogo(taller.logoMini),b:ws===OWNER_WS&&!okLogo(taller.logoMini)?1:0});

    let vivo=null,unsubVivo=null; // estado en vivo que manda el monitor de la PC
    let impresoras=null,unsubImp=null; // null = todavía no se ha guardado ninguna lista
    let quotes=[],spools=[],unsubQuotes=null,unsubSpools=null,editingQuote=null,pendingPay=null,ordersView='pedidos',ordersFilter='activos';
    try{editingQuote=JSON.parse(localStorage.getItem('3dp-editing')||'null');}catch(_){}
    // Piezas ya agregadas a la cotización en curso (la que está en el formulario se suma aparte)
    // Lo que llega desde el enlace del cliente: comprobantes de pago por revisar y cotizaciones que aprobó
    let proofs=[],ships={},unsubProofs=null,unsubShips=null;
    // Plantillas de productos, opiniones de clientes y texto del buscador de pedidos
    let trabajos=[]; // trabajos del banco que no vienen de un pedido
    let templates=[],opinions={},unsubOps=null,ordersSearch='';
    let todos=[]; // notas "por cotizar" dictadas o escritas
    let clientOks={},unsubAprob=null,aprobDenied=false; // cotizaciones que el cliente aprobó desde su enlace
    // ¿Hay cambios en el cotizador que todavía no están guardados en Pedidos?
    let quoteDirty=false;
    try{quoteDirty=localStorage.getItem('3dp-dirty')==='1';}catch(_){}
    function setDirty(v){quoteDirty=!!v;try{v?localStorage.setItem('3dp-dirty','1'):localStorage.removeItem('3dp-dirty');}catch(_){}}
    let quoteItems=[];
    try{quoteItems=JSON.parse(localStorage.getItem('3dp-items')||'[]')||[];}catch(_){}
    const APP_VERSION=document.querySelector('meta[name="app-version"]')?.content||'';
    let bcvRate=0,parRate=0;
    let bcvUpdated='',parUpdated='';
    // Últimas tasas guardadas: se muestran de inmediato mientras llegan las del día
    let ratesSavedAt='';
    try{const r=JSON.parse(localStorage.getItem('3dp-rates')||'null');
      if(r){bcvRate=+r.bcv||0;parRate=+r.par||0;bcvUpdated=r.bcvUpdated||'';parUpdated=r.parUpdated||'';ratesSavedAt=r.at||'';}}catch(_){}
    // Tasa de cobro protegida: paralelo API + colchón %, o tasa manual si es mayor
    const COBRO_DEFAULT={colchon:5,manual:0,manualAt:''};
    let cobroCfg={...COBRO_DEFAULT};
    try{const ls=JSON.parse(localStorage.getItem('3dp-cobro')||'null');if(ls)cobroCfg={...COBRO_DEFAULT,...ls};}catch(_){}
    function cobroAuto(){return parRate>0?parRate*(1+(parseFloat(cobroCfg.colchon)||0)/100):0;}
    function cobroRate(){return Math.max(cobroAuto(),parseFloat(cobroCfg.manual)||0);}
    function cobroSource(){return (parseFloat(cobroCfg.manual)||0)>cobroAuto()?'manual':'auto';}
    let activeTab='dashboard',filterCat='',filterFrom='',filterTo='',filterType='';

    // Categorías: se conservan las originales (compatibilidad con registros existentes) y se agregan nuevas
    const CATS_IN=['Ventas','Servicios','Venta de equipos','Otros ingresos'];
    const CATS_OUT=['Materiales','Filamento','Repuestos','Publicidad','Pago a Proveedores','Gastos Operativos','Inversión','Pago a Socios','Pago de deuda','Diferencia de cambio','Sin identificar','Otros gastos'];
    const CATS=[...CATS_IN,...CATS_OUT];
    // Egresos que NO restan a la utilidad operativa (son reparto o capital)
    const NON_OPEX=['Inversión','Pago a Socios','Pago de deuda'];
    // Cambiar bolívares por dólares (o al revés) no es ingreso ni gasto: el dinero no sale del negocio
    const CATS_CAMBIO=['Compra de dólares','Venta de dólares'];
    const txDate=tx=>tx.date?.seconds?new Date(tx.date.seconds*1000):new Date(tx.date);
    const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    applyTaller(); // marca del taller guardada en este teléfono
    // Lee un monto escrito con puntos y comas, como se escribe en Venezuela o en formato americano:
    //   1.250,50 → 1250.5 · 1,250.50 → 1250.5 · 12,5 → 12.5 · 12.5 → 12.5 · 1.250 → 1250 · 1.250.000 → 1250000
    function pn(v){
      if(typeof v==='number')return v;
      let s=String(v??'').trim().replace(/[^\d.,-]/g,'');
      if(!s)return NaN;
      const lc=s.lastIndexOf(','),ld=s.lastIndexOf('.');
      if(lc>=0&&ld>=0){                       // hay puntos y comas: el último es el decimal
        const dec=lc>ld?',':'.',mil=dec===','?'.':',';
        s=s.split(mil).join('').replace(dec,'.');
      }else if(lc>=0){                        // solo comas: una = decimal, varias = miles
        s=s.split(',').length>2?s.split(',').join(''):s.replace(',','.');
      }else if(ld>=0){                        // solo puntos
        const p=s.split('.'),ent=p[0].replace('-','');
        if(p.length>2)s=p.join('');           // 1.250.000
        else if(p[1].length===3&&ent.length>=1&&ent.length<=3&&ent!=='0')s=p.join(''); // 1.250 = mil doscientos cincuenta
      }
      return parseFloat(s);
    }
    // Número → texto para un campo de monto, con coma decimal (así al releerlo nunca se confunde con miles)
    const nv=x=>(x==null||x===''||isNaN(+x))?'':String(Math.round(+x*1e4)/1e4).replace('.',',');
    const METHODS=['Pago Móvil','Zelle','Binance','PayPal','Efectivo'];
    const MICONS={'Pago Móvil':'fa-mobile-screen','Zelle':'fa-building-columns','Binance':'fa-bitcoin-sign','PayPal':'fa-paypal','Efectivo':'fa-money-bill-wave'};

    const fmt=v=>new Intl.NumberFormat('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
    const fmtD=d=>{const dt=d?.seconds?new Date(d.seconds*1000):new Date(d);return dt.toLocaleDateString('es-VE',{day:'2-digit',month:'short',year:'numeric'});};

    function show(id){document.getElementById(id).style.display='flex';if(id==='app-shell')document.documentElement.classList.add('en-app');}
    function hide(id){document.getElementById(id).style.display='none';if(id==='app-shell')document.documentElement.classList.remove('en-app');}
    // iPhone: al escribir en un campo, Safari desplaza la página completa y al cerrar el teclado no siempre la regresa.
    // La app no debe desplazarse nunca (solo su contenido), así que se devuelve a su lugar.
    // iPhone: la lente de cristal se desliza hasta la pestaña activa
    if(document.documentElement.classList.contains('vidrio')){
      const b=document.querySelector('.bottomnav'),lente=()=>{const a=b.querySelector('.nav-item.active');b.style.setProperty('--lo',a?1:0);if(a?.offsetWidth){b.style.setProperty('--lx',a.offsetLeft+'px');b.style.setProperty('--lw',a.offsetWidth+'px');}};
      new MutationObserver(lente).observe(b,{subtree:true,attributes:true,attributeFilter:['class']});new ResizeObserver(lente).observe(b);
    }
    const volverArriba=()=>{if(document.documentElement.classList.contains('en-app')&&(window.scrollY||document.documentElement.scrollTop))window.scrollTo(0,0);};
    document.addEventListener('focusout',()=>setTimeout(volverArriba,60));
    // Alto que de verdad se ve: con el teclado abierto las ventanas se encogen y se pueden desplazar
    const altoVisible=()=>{const v=window.visualViewport;if(v)document.documentElement.style.setProperty('--alto',Math.round(v.height)+'px');};
    altoVisible();window.visualViewport?.addEventListener('resize',()=>{altoVisible();setTimeout(volverArriba,60);});
    // "Atrás" del teléfono cierra la ventana abierta en vez de salirse de la app
    const VENTANAS=['#imp-cam','.asst','.g-modal','#tx-modal','.hoja-fondo'];
    const ventanaArriba=()=>{for(const v of VENTANAS)for(const e of [...document.querySelectorAll(v)].reverse())if(getComputedStyle(e).display!=='none')return e;return null;};
    const cierraVentana=e=>{if(e.id==='imp-cam')window.cerrarCamara?.();else [...e.querySelectorAll('.modal-x,.hoja-x')].find(b=>!b.classList.contains('wa'))?.click();};
    let marcaAtras=false;
    const anotaAtras=()=>{if(!marcaAtras&&ventanaArriba()){marcaAtras=true;history.pushState({ventana:1},'');}};
    new MutationObserver(anotaAtras).observe(document.body,{childList:true});
    new MutationObserver(l=>{if(!marcaAtras&&l.some(m=>m.target.matches(VENTANAS.join())))anotaAtras();}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['style']});
    window.addEventListener('popstate',()=>{
      marcaAtras=false;const e=ventanaArriba();if(!e)return;
      cierraVentana(e);setTimeout(anotaAtras,50);
    });
    window.addEventListener('scroll',()=>{if(!document.activeElement||!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))volverArriba();},{passive:true});

    // ── BCV API ───────────────────────────────
    async function fetchRates(){
      try{
        const data=await(await fetch('https://ve.dolarapi.com/v1/dolares')).json();
        const bcv=data.find(d=>d.fuente?.toLowerCase()==='oficial'||d.nombre?.toLowerCase().includes('oficial'));
        const par=data.find(d=>d.fuente?.toLowerCase()==='paralelo'||d.nombre?.toLowerCase().includes('paralelo'));
        if(bcv){bcvRate=parseFloat(bcv.promedio??bcv.venta??0);bcvUpdated=bcv.fechaActualizacion||'';}
        if(par){parRate=parseFloat(par.promedio??par.venta??0);parUpdated=par.fechaActualizacion||'';}
        ratesSavedAt=new Date().toISOString();
        try{localStorage.setItem('3dp-rates',JSON.stringify({bcv:bcvRate,par:parRate,bcvUpdated,parUpdated,at:ratesSavedAt}));}catch(_){}
      }catch(_){
        // Sin conexión: se avisa que las tasas en pantalla son las guardadas, no las del día
        if(bcvRate>0)showToast('Sin conexión: usando tasas guardadas'+(ratesSavedAt?' del '+new Date(ratesSavedAt).toLocaleDateString('es-VE'):''),'err');
      }
      updateRatePills();
      if(activeTab==='cotizador'&&window.calcQuote)calcQuote();
      if(activeTab==='settings')renderSettings();
      updateConverter();
    }
    function updateRatePills(){
      const b=document.getElementById('bcv-pill');
      const p=document.getElementById('par-pill');
      const c=document.getElementById('cobro-pill');
      if(b)b.textContent=bcvRate>0?`BCV Bs.${fmt(bcvRate)}`:'BCV —';
      if(p)p.textContent=parRate>0?`Par Bs.${fmt(parRate)}`:'Par —';
      if(c)c.textContent=cobroRate()>0?`Cobro Bs.${fmt(cobroRate())}`:'Cobro —';
    }

    // ── Tasa de cobro: guardar / cargar (Firebase + respaldo local) ──
    async function loadCobroCfg(){
      try{
        const snap=await getDoc(doc(db,'users',ws,'settings','cobro'));
        if(snap.exists())cobroCfg={...COBRO_DEFAULT,...snap.data()};
        try{localStorage.setItem('3dp-cobro',JSON.stringify(cobroCfg));}catch(_){}
      }catch(_){}
      updateRatePills();
      if(activeTab==='cotizador'&&window.calcQuote)calcQuote();
      if(activeTab==='settings')renderSettings();
    }
    window.saveCobroCfg=async()=>{
      if(!isAdmin()){showToast('Solo un administrador puede cambiar la tasa de cobro','err');return;}
      const col=pn(document.getElementById('cobro-colchon')?.value);
      const man=pn(document.getElementById('cobro-manual')?.value);
      cobroCfg={colchon:isNaN(col)?COBRO_DEFAULT.colchon:Math.max(0,col),manual:isNaN(man)?0:Math.max(0,man),manualAt:isNaN(man)||!man?'':new Date().toISOString()};
      try{localStorage.setItem('3dp-cobro',JSON.stringify(cobroCfg));}catch(_){}
      let cloud=true;
      try{await setDoc(doc(db,'users',ws,'settings','cobro'),cobroCfg);}catch(_){cloud=false;}
      updateRatePills();renderSettings();
      showToast(cloud?'Tasa de cobro guardada ✓':'Guardada solo en este dispositivo',cloud?'ok':'err');
    };
    // ── Costos de accesorios del cotizador (editables y guardados) ──
    const COTIZ_DEFAULT={argolla:0.30,nfc:0.60,pintura:2.00,argollaM:30,nfcM:30,pinturaM:30,
      costoMat:25,amort:0.15,error:10,postmin:10,mano:2,ganancia:100,empCosto:0.50,empMargen:20,validez:3,matPrices:{}};
    let cotizCfg={...COTIZ_DEFAULT};
    try{const ls=JSON.parse(localStorage.getItem('3dp-cotiz')||'null');if(ls)cotizCfg={...COTIZ_DEFAULT,...ls};}catch(_){}
    let cotizSaveT=null;
    window.saveCotizCfg=()=>{
      const v=(id,d)=>{const n=pn(document.getElementById(id)?.value);return isNaN(n)?d:n;};
      if(!document.getElementById('q-costoMat'))return; // el cotizador no está en pantalla
      const mat=document.getElementById('q-material')?.value||'PLA';
      const cm=v('q-costoMat',cotizCfg.costoMat);
      cotizCfg={...cotizCfg,
        costoMat:cm,matPrices:{...(cotizCfg.matPrices||{}),[mat]:cm},
        amort:v('q-amort',cotizCfg.amort),error:v('q-error',cotizCfg.error),postmin:v('q-postmin',cotizCfg.postmin),
        mano:v('q-mano',cotizCfg.mano),ganancia:v('q-ganancia',cotizCfg.ganancia),
        empCosto:v('q-emp-costo',cotizCfg.empCosto),empMargen:v('q-emp-margen',cotizCfg.empMargen),
        validez:Math.max(1,v('q-validez',cotizCfg.validez)),
        argolla:v('x-argolla-precio',cotizCfg.argolla),nfc:v('x-nfc-precio',cotizCfg.nfc),pintura:v('x-pintura-costo',cotizCfg.pintura),
        argollaM:v('x-argolla-margen',cotizCfg.argollaM),nfcM:v('x-nfc-margen',cotizCfg.nfcM),pinturaM:v('x-pintura-margen',cotizCfg.pinturaM)};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      clearTimeout(cotizSaveT);
      cotizSaveT=setTimeout(()=>{if(isAdmin()&&ws)setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).catch(()=>{});},800);
    };
    function applyCotizCfg(){
      const set=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
      set('x-argolla-precio',Number(cotizCfg.argolla).toFixed(2));set('x-nfc-precio',Number(cotizCfg.nfc).toFixed(2));set('x-pintura-costo',Number(cotizCfg.pintura).toFixed(2));
      set('x-argolla-margen',cotizCfg.argollaM);set('x-nfc-margen',cotizCfg.nfcM);set('x-pintura-margen',cotizCfg.pinturaM);
      // Parámetros del negocio (se recuerdan entre cotizaciones)
      const mat=document.getElementById('q-material')?.value||'PLA';
      const pm=cotizCfg.matPrices?.[mat];
      set('q-costoMat',Number(pm??cotizCfg.costoMat).toFixed(2));
      set('q-amort',nv(cotizCfg.amort));set('q-error',cotizCfg.error);set('q-postmin',cotizCfg.postmin);
      set('q-mano',Number(cotizCfg.mano).toFixed(2));set('q-ganancia',cotizCfg.ganancia);
      set('q-emp-costo',Number(cotizCfg.empCosto).toFixed(2));set('q-emp-margen',cotizCfg.empMargen);
      set('q-validez',cotizCfg.validez||3);
      syncCotizLabels();
    }
    function syncCotizLabels(){
      [['q-ganancia','q-ganancia-val'],['q-emp-margen','q-emp-margen-val']].forEach(([i,l])=>{
        const a=document.getElementById(i),b=document.getElementById(l);if(a&&b)b.textContent=a.value;
      });
    }
    // Al cambiar de material se carga el precio por kg guardado para ese material
    window.toggleDivisas=()=>{
      const on=!!document.getElementById('q-divisas')?.checked,t=document.getElementById('q-manual-tipo');
      if(t)t.value=on?'div':'ref';
      calcQuote();
    };
    window.changeMaterial=()=>{
      const mat=document.getElementById('q-material')?.value||'PLA';
      const el=document.getElementById('q-costoMat');
      const pm=cotizCfg.matPrices?.[mat];
      if(el&&pm!=null)el.value=Number(pm).toFixed(2);
      saveCotizCfg();calcQuote();
    };
    // ── Borrador de la cotización en curso: sobrevive a redibujados, cambio de pestaña y recarga ──
    let quoteDraft=null;
    try{quoteDraft=JSON.parse(localStorage.getItem('3dp-draft')||'null');}catch(_){}
    function saveQuoteDraft(){
      if(!document.getElementById('q-horas'))return;
      const d={};
      document.querySelectorAll('#main-content [id^="q-"],#main-content [id^="x-"]').forEach(el=>{
        if(!['INPUT','SELECT','TEXTAREA'].includes(el.tagName))return;
        d[el.id]=el.type==='checkbox'?el.checked:el.value;
      });
      quoteDraft=d;
      try{localStorage.setItem('3dp-draft',JSON.stringify(d));}catch(_){}
    }
    function restoreQuoteDraft(){
      if(!quoteDraft)return;
      for(const [id,v] of Object.entries(quoteDraft)){
        const el=document.getElementById(id);if(!el)continue;
        if(el.type==='checkbox')el.checked=!!v;
        else{
          if(['q-material','q-spool','q-impresora'].includes(id)&&v&&![...el.options].some(o=>o.value===v))el.add(new Option(v,v));
          el.value=v;
        }
      }
    }
    window.resetQuote=()=>{
      if(!confirm('¿Empezar una cotización nueva? La actual queda guardada en Pedidos como borrador si ya tiene cliente o nombre de pieza.'))return;
      autoSaveQuote();
      quoteDraft=null;try{localStorage.removeItem('3dp-draft');}catch(_){}
      setItems([]);
      setEditing(null);
      setDirty(false);
      renderCotizador();
    };
    // ── Varias piezas en una misma cotización ──
    // Datos que son de toda la cotización (no de una pieza): se conservan al cambiar de pieza
    const SHARED_FIELDS=['q-cliente','q-telefono','q-modo','q-validez','q-noempaque','q-entrega','q-fecha','q-divisas','q-ads','q-detalle'];
    function setItems(a){setDirty(true);quoteItems=a||[];try{localStorage.setItem('3dp-items',JSON.stringify(quoteItems));}catch(_){}}
    function setDraft(d){quoteDraft=d;try{d?localStorage.setItem('3dp-draft',JSON.stringify(d)):localStorage.removeItem('3dp-draft');}catch(_){}}
    const sharedNow=()=>{const o={};SHARED_FIELDS.forEach(k=>{if(quoteDraft&&k in quoteDraft)o[k]=quoteDraft[k];});return o;};
    // La pieza que está ahora en el formulario, ya calculada
    function currentItem(){
      const L=window.lastQuote;if(!L||!(L.precioUSD>0))return null;
      const g=id=>(document.getElementById(id)?.value||'').trim();
      return {pieza:g('q-pieza')||'Pieza',cant:L.cant,material:g('q-material')||'PLA',gramos:L.g,minutos:Math.round(L.totalHrs*60),
        costoUnit:r2(L.costoTotal),precioUSD:r2(L.precioUSD),refFix:L.refFix||0,errPct:L.errPct,amort:L.amort,costMat:L.costMat,
        colchon:r2(L.colchon*L.cant),dims:L.dims||'',spoolId:g('q-spool'),impresoraId:g('q-impresora'),extras:L.extras||[],draft:{...(quoteDraft||{})}};
    }
    const allPieces=()=>{const c=currentItem();return c?[...quoteItems,c]:[...quoteItems];};
    window.addPiece=()=>{
      const c=currentItem();
      if(!c){showToast('Completa esta pieza antes de agregar otra','err');return;}
      setItems([...quoteItems,c]);
      setDraft(sharedNow());   // formulario limpio para la pieza siguiente; cliente y condiciones se quedan
      renderCotizador();
      document.getElementById('q-pieza')?.focus();
      showToast('Pieza agregada. Llena la siguiente.');
    };
    window.editPiece=i=>{
      const it=quoteItems[i];if(!it)return;
      const c=currentItem(),rest=quoteItems.filter((_,k)=>k!==i);
      if(c)rest.splice(i,0,c);   // la pieza que estaba en el formulario ocupa su lugar en la lista
      setItems(rest);
      setDraft({...it.draft,...sharedNow()});
      renderCotizador();
    };
    window.removePiece=i=>{
      if(!confirm('¿Quitar esta pieza de la cotización?'))return;
      setItems(quoteItems.filter((_,k)=>k!==i));
      renderCotizador();
    };
    window.dropCurrentPiece=()=>{
      if(!quoteItems.length||!confirm('¿Quitar la pieza que estás llenando?'))return;
      const last=quoteItems[quoteItems.length-1];
      setItems(quoteItems.slice(0,-1));
      setDraft({...last.draft,...sharedNow()});
      renderCotizador();
    };
    function piecesHTML(){
      if(!quoteItems.length)return '';
      return `<div class="pieces-box">
        <div class="pieces-title"><i class="fa-solid fa-cubes"></i> Piezas ya agregadas (${quoteItems.length})</div>
        ${quoteItems.map((it,i)=>`<div class="piece-row">
          <div class="piece-info"><strong>${esc(it.pieza)} × ${it.cant}</strong><span>${esc(it.material)} · ${it.gramos} g${it.dims?' · '+esc(it.dims):''} · ${fmtMin(it.minutos)} · $${fmt(itemRef(it)*it.cant)} ref. BCV${it.refFix?' · a mano':''}</span></div>
          <button class="ord-btn" onclick="editPiece(${i})" title="Editar"><i class="fa-solid fa-pen"></i></button>
          <button class="ord-btn" onclick="removePiece(${i})" title="Quitar"><i class="fa-solid fa-trash-can"></i></button>
        </div>`).join('')}
        <div class="pieces-foot">Abajo estás llenando la pieza ${quoteItems.length+1}. <a href="#" onclick="dropCurrentPiece();return false">Quitarla</a></div>
      </div>`;
    }
    async function loadCotizCfg(){
      try{
        const snap=await getDoc(doc(db,'users',ws,'settings','cotizador'));
        if(snap.exists()){cotizCfg={...COTIZ_DEFAULT,...snap.data()};try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}}
        cotizLoaded=true;fidSync();cliSyncPronto();
      }catch(_){}
      if(activeTab==='cotizador'){applyCotizCfg();calcQuote();}
    }
    window.clearManualRate=()=>{const el=document.getElementById('cobro-manual');if(el)el.value='';saveCobroCfg();};
    window.previewCobro=()=>{
      const col=pn(document.getElementById('cobro-colchon')?.value)||0;
      const man=pn(document.getElementById('cobro-manual')?.value)||0;
      const auto=parRate>0?parRate*(1+col/100):0;
      const el=document.getElementById('cobro-preview');
      if(el)el.textContent=Math.max(auto,man)>0?`Bs. ${fmt(Math.max(auto,man))}`:'—';
    };

    // ── Converter (triple) ────────────────────
    window.updateConverter=()=>{
      const val=pn(document.getElementById('conv-input')?.value)||0;
      const mode=document.getElementById('conv-mode')?.value||'usd';
      const pv=pn(document.getElementById('par-rate-input')?.value)||parRate;
      let usd=0,bsBcv=0,bsPar=0;
      if(mode==='usd'){usd=val;bsBcv=val*bcvRate;bsPar=val*pv;}
      else if(mode==='bs_bcv'){bsBcv=val;usd=bcvRate>0?val/bcvRate:0;bsPar=usd*pv;}
      else{bsPar=val;usd=pv>0?val/pv:0;bsBcv=usd*bcvRate;}
      const e1=document.getElementById('res-usd');
      const e2=document.getElementById('res-bcv');
      const e3=document.getElementById('res-par');
      const eg=document.getElementById('res-gain');
      const gr=document.getElementById('gain-row');
      if(e1)e1.textContent=`$${fmt(usd)}`;
      if(e2)e2.textContent=`Bs. ${fmt(bsBcv)}`;
      if(e3)e3.textContent=`Bs. ${fmt(bsPar)}`;
      if(eg&&gr){
        if(mode==='bs_bcv'&&pv>0&&bcvRate>0&&val>0){
          const usdReal=val/pv;const diff=usd-usdReal;
          const pct=usd>0?((diff/usd)*100).toFixed(1):0;
          eg.textContent=`Si cobraste en Bs. a tasa BCV, tu valor real es $${fmt(usdReal)} — pierdes $${fmt(Math.abs(diff))} (${Math.abs(pct)}%) vs paralelo`;
          gr.style.display='flex';
        }else{gr.style.display='none';}
      }
    };
    window.syncPrefix=()=>{
      const m=document.getElementById('conv-mode')?.value||'usd';
      const l=document.getElementById('conv-prefix-label');
      if(l)l.textContent=m==='usd'?'$':'Bs.';
    };

