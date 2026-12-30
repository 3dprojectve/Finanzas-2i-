    // ── Auth ──────────────────────────────────
    onAuthStateChanged(auth,user=>{
      if(signingUp)return; // la cuenta recién creada no entra: queda pendiente de aprobación
      currentUser=user;
      try{user?localStorage.setItem('3dp-auth','1'):localStorage.removeItem('3dp-auth');}catch(_){}
      if(user){
        hide('login-screen');show('app-shell');
        fetchRates();
        startSession(user);
      }else{
        borrarFoto();window.__foto=0;{const m=document.getElementById('main-content');m.innerHTML='';m.inert=false;} // no queda nada a la vista de otra persona
        show('login-screen');hide('app-shell');prepararEntrada();
        resetLoginUI(); // el botón vuelve a estar listo después de cerrar sesión
        stopSession();
      }
    });

    // ── Sesión: averigua a qué espacio pertenece el usuario y con qué rol ──
    function setRole(r){role=r;document.body.dataset.role=r;}
    function stopSession(){
      [unsubTxs,unsubMember,unsubMembers].forEach(u=>{if(u)u();});
      stopOrders();unsubTxs=unsubMember=unsubMembers=null;membersWs=null;ws=null;allTxs=[];members=[];rulesReady=false;setRole('admin');myUsername=miFicha='';inviteCode=undefined;
    }
    let tabInicial=(()=>{try{const t=new URLSearchParams(location.search).get('tab');return ['orders','tasks','cotizador','settings'].includes(t)?t:'';}catch(_){return '';}})();
    function enterWorkspace(newWs,newRole){
      if(tabInicial){const t=tabInicial;tabInicial='';setTimeout(()=>goTab(t),0);}
      const wsChanged=newWs!==ws,roleChanged=newRole!==role;
      ws=newWs;setRole(newRole);
      if(wsChanged){
        if(unsubTxs){unsubTxs();unsubTxs=null;}
        allTxs=[];subscribeData();subscribeOrders();subscribeClient();loadCobroCfg();loadCotizCfg();planListo=loadPlan();loadTaller();
      }
      syncMembersSub();
      if(wsChanged||roleChanged)render();
      if(wsChanged)setTimeout(()=>syncPush(),4000);
    }
    function startSession(user){
      const key='3dp-ws-'+user.uid;
      let cached=null;try{cached=JSON.parse(localStorage.getItem(key)||'null');}catch(_){}
      // Arranca de una vez con lo último conocido (o con el espacio propio) y luego confirma con el servidor
      enterWorkspace(cached?.workspace||user.uid,cached?.role||'admin');
      unsubMember=onSnapshot(doc(db,'members',user.uid),{includeMetadataChanges:true},snap=>{
        if(!snap.exists()){
          if(snap.metadata.fromCache)return; // esperar la respuesta real del servidor
          rulesReady=true;
          // Primera vez: esta cuenta es propietaria de su propio espacio
          setDoc(doc(db,'members',user.uid),{workspace:user.uid,role:'admin',owner:true,active:true,email:user.email||'',name:'',createdAt:serverTimestamp()}).catch(()=>{rulesReady=false;});
          enterWorkspace(user.uid,'admin');
          return;
        }
        const m=snap.data();
        if(!snap.metadata.fromCache)rulesReady=true;
        if(m.active===false&&m.workspace!==user.uid){
          try{localStorage.removeItem(key);}catch(_){}
          signOut(auth).then(()=>msg('l-err',m.pending?'Tu cuenta está creada, pero un administrador todavía no la aprueba.':'Tu cuenta fue desactivada. Contacta al administrador.'));
          return;
        }
        const r=m.workspace===user.uid?'admin':(ROLES[m.role]?m.role:'viewer');
        try{localStorage.setItem(key,JSON.stringify({workspace:m.workspace,role:r}));}catch(_){}
        const nom=String(m.name||''),otro=nom!==miFicha;miFicha=nom;
        enterWorkspace(m.workspace,r);
        if(otro&&activeTab==='dashboard')render();
        loadMyUsername();
        if(activeTab==='settings'&&!document.getElementById('members-list')&&isAdmin())renderSettings();
      },()=>{
        // Reglas de seguridad sin publicar o sin conexión: se sigue con lo último conocido
        rulesReady=false;
        if(activeTab==='settings')renderSettings();
      });
    }
    // Lista de usuarios del espacio (solo la ve el administrador)
    function syncMembersSub(){
      if(unsubMembers&&(!isAdmin()||membersWs!==ws)){unsubMembers();unsubMembers=null;membersWs=null;members=[];}
      if(isAdmin()&&rulesReady&&!unsubMembers&&ws){
        membersWs=ws;
        unsubMembers=onSnapshot(query(collection(db,'members'),where('workspace','==',ws)),snap=>{
          members=snap.docs.map(d=>({id:d.id,...d.data()}));
          renderMembersList();
        },()=>{});
      }
    }
    function renderMembersList(){
      const box=document.getElementById('members-list');if(!box)return;
      const rows=[...members].sort((a,b)=>(b.id===ws)-(a.id===ws)||(!!b.pending)-(!!a.pending)||String(a.email).localeCompare(String(b.email)));
      box.innerHTML=rows.length===0?(rulesReady?'<div class="empty empty--sm">Cargando usuarios…</div>':''):rows.map(m=>{
        const owner=m.id===ws,me=m.id===currentUser?.uid,locked=owner||me;
        return `<div class="member-row${m.active===false?' member-row--off':''}">
          <div class="user-initial">${esc((m.name||m.email||'?')[0].toUpperCase())}</div>
          <div class="member-info">
            <div class="member-name">${esc(m.name||m.email||'')}${me?' <span class="member-tag">tú</span>':''}${owner?' <span class="member-tag">propietario</span>':''}${m.pending?' <span class="member-tag member-tag--wait">por aprobar</span>':m.active===false?' <span class="member-tag member-tag--off">desactivado</span>':''}</div>
            <div class="member-mail">${m.username?'@'+esc(m.username)+' · ':''}${esc(m.email||'')}</div>
          </div>
          <div class="member-actions">
            <select ${locked?'disabled':''} ${m.pending?'':`onchange="updateMember('${m.id}',{role:this.value})"`} aria-label="Rol">
              ${Object.entries(ROLES).map(([k,v])=>`<option value="${k}" ${(owner?'admin':m.role)===k?'selected':''}>${v}</option>`).join('')}
            </select>
            ${locked?'':m.pending
              ?`<button class="btn-action" onclick="approveMember('${m.id}',this)">Aprobar</button><button class="btn-ghost" onclick="updateMember('${m.id}',{pending:false})">Rechazar</button>`
              :`<button class="btn-ghost" onclick="updateMember('${m.id}',{active:${m.active===false}})">${m.active===false?'Reactivar':'Desactivar'}</button>`}
          </div>
        </div>`;
      }).join('');
    }
    window.updateMember=async(id,patch)=>{
      if(!isAdmin())return;
      if(patch.active===false&&!confirm('¿Desactivar este usuario? No podrá entrar hasta que lo reactives.')){renderMembersList();return;}
      try{await updateDoc(doc(db,'members',id),patch);showToast('Usuario actualizado ✓');}
      catch(_){showToast('No se pudo actualizar el usuario','err');renderMembersList();}
    };
    // Aprobar a quien se registró con el código: entra con el rol elegido en la lista
    window.approveMember=(id,btn)=>{
      const r=btn.closest('.member-actions')?.querySelector('select')?.value||'viewer';
      updateMember(id,{active:true,pending:false,role:ROLES[r]?r:'viewer'});
    };

    // ── Nombre propio, para el saludo: vive en el perfil de cada cuenta (no toca las reglas de Firebase) ──
    const miNombre=()=>String(currentUser?.displayName||miFicha||'').trim().slice(0,40);
    window.editNombre=()=>openModal('¿Cómo te llamas?',`<div class="settings-desc">Así te saluda la app al entrar. Cada persona de tu equipo tiene el suyo.</div><div class="form-group"><label for="mi-nom">Tu nombre</label><input type="text" id="mi-nom" value="${esc(miNombre())}" placeholder="Ej: María" maxlength="40" autocomplete="given-name" autocapitalize="words"/></div>`,async()=>{
      const n=document.getElementById('mi-nom').value.replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,40);
      if(!n){showToast('Escribe tu nombre','err');return;}
      try{await updateProfile(currentUser,{displayName:n});}catch(_){showToast('No se pudo guardar. Revisa tu internet.','err');return;}
      closeModal();render();showToast('Listo, '+firstName(n)+' ✓');
    },'Guardar');
    function saludoHTML(){
      const h=new Date().getHours(),s=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches',n=firstName(miNombre());
      return `<div class="home-hello"><h1>${s}${n?`, <button type="button" onclick="editNombre()" aria-label="${esc(n)}, cambiar mi nombre">${esc(n)}</button>`:''}</h1><p>${esc(new Date().toLocaleDateString('es-VE',{weekday:'long',day:'numeric',month:'long'}))}${n?'':' <button type="button" class="hello-n" onclick="editNombre()">Dinos tu nombre</button>'}</p></div>`;
    }

    // ── Nombre de usuario: /usernames/{usuario} → correo, para poder entrar sin escribir el correo ──
    const validUser=u=>/^[a-z0-9._-]{3,20}$/.test(u);
    const cleanUser=u=>String(u||'').trim().toLowerCase().replace(/^@/,'');
    async function loadMyUsername(){
      if(!currentUser)return;
      try{
        const s=await getDocs(query(collection(db,'usernames'),where('uid','==',currentUser.uid)));
        myUsername=s.docs[0]?.id||'';
        const el=document.getElementById('un-input');if(el&&!el.value)el.value=myUsername;
      }catch(_){}
    }
    window.saveUsername=async()=>{
      const u=cleanUser(document.getElementById('un-input')?.value);
      if(!validUser(u)){msg('un-msg','Usa de 3 a 20 letras minúsculas, números, punto, guion o guion bajo. Sin espacios.');return;}
      if(u===myUsername){msg('un-msg','Ese ya es tu usuario.','ok');return;}
      try{
        const ex=await getDoc(doc(db,'usernames',u));
        if(ex.exists()){msg('un-msg','Ese nombre de usuario ya está en uso. Prueba otro.');return;}
        await setDoc(doc(db,'usernames',u),{uid:currentUser.uid,email:(currentUser.email||'').toLowerCase()});
        if(myUsername)deleteDoc(doc(db,'usernames',myUsername)).catch(()=>{});
        myUsername=u;
        msg('un-msg','Listo: ya puedes entrar escribiendo "'+u+'" en vez de tu correo.','ok');
      }catch(_){msg('un-msg','No se pudo guardar. Revisa que las reglas nuevas estén publicadas en Firebase (archivo firestore.rules).');}
    };

    // ── Código de invitación: quien lo tenga puede crear su cuenta, y queda en espera hasta que un administrador la apruebe ──
    async function loadInvite(){
      if(!isAdmin()||!ws)return;
      try{const s=await getDoc(doc(db,'users',ws,'settings','invite'));inviteCode=s.exists()?(s.data().code||''):'';}
      catch(_){inviteCode='';}
      const el=document.getElementById('invite-box');if(el)el.innerHTML=inviteHTML();
    }
    function inviteHTML(){
      if(inviteCode===undefined)return '<div class="settings-desc" style="margin:0">Cargando…</div>';
      return inviteCode
        ?`<div class="invite-code">${esc(inviteCode)}</div>
           <div class="btn-wrap"><button class="btn-action" onclick="copyInvite()"><i class="fa-solid fa-copy"></i> Copiar código</button><button class="btn-ghost" onclick="newInvite()"><i class="fa-solid fa-rotate"></i> Cambiar código</button><button class="btn-ghost" onclick="newInvite(true)"><i class="fa-solid fa-ban"></i> Desactivar</button></div>`
        :`<button class="btn-action" onclick="newInvite()"><i class="fa-solid fa-ticket"></i> Crear código de invitación</button>`;
    }
    window.newInvite=async off=>{
      if(!isAdmin())return;
      if(inviteCode&&!confirm(off?'¿Desactivar el código? Nadie más podrá crear una cuenta hasta que generes otro.':'¿Cambiar el código? El anterior deja de servir.'))return;
      const a=new Uint8Array(8);crypto.getRandomValues(a);
      const code=off?'':[...a].map(b=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b%31]).join('');
      try{
        if(code)await setDoc(doc(db,'invites',code),{ws,createdAt:serverTimestamp()});
        await setDoc(doc(db,'users',ws,'settings','invite'),{code});
        if(inviteCode)deleteDoc(doc(db,'invites',inviteCode)).catch(()=>{});
        inviteCode=code;
        showToast(code?'Código de invitación listo ✓':'Código desactivado');
      }catch(_){showToast('No se pudo. Revisa que las reglas nuevas estén publicadas en Firebase.','err');}
      const el=document.getElementById('invite-box');if(el)el.innerHTML=inviteHTML();
    };
    window.copyInvite=async()=>{
      try{await navigator.clipboard.writeText(inviteCode);showToast('Código copiado ✓');}
      catch(_){showToast('No se pudo copiar: anótalo a mano','err');}
    };

    // ── Crear cuenta desde la pantalla de inicio (con código de invitación) ──
    const S_BTN='<i class="fa-solid fa-user-plus"></i> Crear cuenta';
    let signupMode='taller';
    window.signupModo=m=>{
      signupMode=m==='equipo'?'equipo':'taller';
      document.getElementById('sm-taller')?.classList.toggle('on',signupMode==='taller');
      document.getElementById('sm-equipo')?.classList.toggle('on',signupMode==='equipo');
      const box=document.getElementById('s-code-box');if(box)box.style.display=signupMode==='equipo'?'':'none';
      const sub=document.getElementById('s-sub');
      if(sub)sub.textContent=signupMode==='equipo'?'Necesitas el código de invitación que te da el administrador. Tu cuenta se activa cuando él la aprueba.':'Tu taller queda listo al instante y solo tú ves sus datos.';
    };
    window.doSignup=async()=>{
      const v=id=>document.getElementById(id).value;
      const name=v('s-name').trim(),user=cleanUser(v('s-user')),email=v('s-email').trim().toLowerCase(),p1=v('s-pass'),p2=v('s-pass2');
      const code=v('s-code').toUpperCase().replace(/[^A-Z0-9]/g,'');
      const btn=document.getElementById('s-btn');
      if(btn.disabled)return;
      if(!name){msg('s-msg','Escribe tu nombre.');return;}
      if(!validUser(user)){msg('s-msg','El usuario debe tener de 3 a 20 letras minúsculas, números, punto o guion. Sin espacios.');return;}
      if(!validEmail(email)){msg('s-msg','Escribe un correo válido.');return;}
      if(p1.length<8){msg('s-msg','La contraseña debe tener al menos 8 caracteres.');return;}
      if(p1!==p2){msg('s-msg','Las contraseñas no coinciden.');return;}
      const nuevoTaller=signupMode==='taller';
      if(!nuevoTaller&&code.length<6){msg('s-msg','Escribe el código de invitación que te dio el administrador.');return;}
      msg('s-msg','');btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Creando…';btn.disabled=true;
      const done=()=>{btn.innerHTML=S_BTN;btn.disabled=false;};
      let wsId='';
      try{
        if(!nuevoTaller){
          const inv=await getDoc(doc(db,'invites',code));
          if(!inv.exists()){msg('s-msg','Ese código de invitación no es válido. Pídele el código actual al administrador.');done();return;}
          wsId=inv.data().ws;
        }
        if((await getDoc(doc(db,'usernames',user))).exists()){msg('s-msg','Ese nombre de usuario ya está en uso. Prueba otro.');done();return;}
      }catch(_){msg('s-msg','No se pudo verificar el código. Revisa tu conexión; si sigue igual, avísale al administrador.');done();return;}
      signingUp=true;
      let created=null;
      try{
        created=(await createUserWithEmailAndPassword(auth,email,p1)).user;
        if(nuevoTaller){
          // Taller propio: es dueño de su espacio y entra de una vez; el asistente lo guía
          await setDoc(doc(db,'members',created.uid),{workspace:created.uid,role:'admin',owner:true,active:true,email,name,username:user,plan:'prueba',createdAt:serverTimestamp()});
          await setDoc(doc(db,'usernames',user),{uid:created.uid,email}).catch(()=>{});
          ['s-pass','s-pass2','s-code'].forEach(i=>{document.getElementById(i).value='';});
          try{localStorage.removeItem('3dp-taller');localStorage.removeItem('3dp-cotiz');localStorage.removeItem('3dp-draft');}catch(_){}
          taller={...TALLER_NUEVO,ws:created.uid};applyTaller();
          signingUp=false;currentUser=created;
          try{localStorage.setItem('3dp-auth','1');}catch(_){}
          hide('login-screen');show('app-shell');fetchRates();startSession(created);
          done();return;
        }
        await setDoc(doc(db,'members',created.uid),{workspace:wsId,role:'viewer',active:false,pending:true,invite:code,email,name,username:user,createdAt:serverTimestamp()});
        await setDoc(doc(db,'usernames',user),{uid:created.uid,email}).catch(()=>{});
        await signOut(auth);
        signingUp=false;
        ['s-pass','s-pass2','s-code'].forEach(i=>{document.getElementById(i).value='';});
        document.getElementById('l-email').value=user;
        window.loginView('login');
        msg('l-err','Cuenta creada. Podrás entrar cuando un administrador la apruebe.','ok');
      }catch(e){
        // Si la cuenta se creó pero no se pudo registrar en el equipo, se elimina para no dejarla a medias
        if(created){try{await created.delete();}catch(_){}try{await signOut(auth);}catch(_){}}
        signingUp=false;
        msg('s-msg',e?.code==='auth/email-already-in-use'?'Ese correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.'
          :e?.code==='permission-denied'?'No se pudo registrar la cuenta. Avísale al administrador que publique las reglas nuevas.'
          :authError(e));
      }
      done();
    };

    // Crea la cuenta sin cerrar la sesión del administrador y le envía al usuario un enlace para poner su contraseña
    window.createMember=async()=>{
      if(!isAdmin())return;
      const name=document.getElementById('mb-name').value.trim();
      const email=document.getElementById('mb-email').value.trim().toLowerCase();
      const r=document.getElementById('mb-role').value;
      const btn=document.getElementById('mb-btn');
      if(!rulesReady){msg('mb-msg','Primero publica las reglas de seguridad en Firebase (archivo firestore.rules).');return;}
      if(!name){msg('mb-msg','Escribe el nombre de la persona.');return;}
      if(!validEmail(email)){msg('mb-msg','Escribe un correo válido.');return;}
      if(!ROLES[r]){msg('mb-msg','Elige un rol.');return;}
      msg('mb-msg','');btn.disabled=true;
      let sec=null;
      try{
        sec=initializeApp(FB_CONFIG,'alta-'+Date.now());
        const sAuth=initializeAuth(sec,{persistence:inMemoryPersistence});
        // Contraseña temporal aleatoria que nadie ve: el usuario crea la suya con el enlace del correo
        const tmp=Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>b.toString(36)).join('')+'aA1!';
        const cred=await createUserWithEmailAndPassword(sAuth,email,tmp);
        try{
          await setDoc(doc(db,'members',cred.user.uid),{workspace:ws,role:r,active:true,email,name,createdAt:serverTimestamp(),createdBy:currentUser.email||''});
        }catch(e2){
          // No se pudo registrar en el equipo: se borra la cuenta recién creada para poder reintentar con el mismo correo
          try{await cred.user.delete();}catch(_){}
          throw e2;
        }
        await signOut(sAuth).catch(()=>{});
        document.getElementById('mb-name').value='';document.getElementById('mb-email').value='';
        try{
          await sendPasswordResetEmail(auth,email);
          msg('mb-msg','Usuario creado. Le llegó un correo a '+email+' con el enlace para crear su contraseña.','ok');
        }catch(e3){
          msg('mb-msg','El usuario quedó creado, pero no se pudo enviar el correo ('+(e3?.code||'error')+'). Dile que en la pantalla de inicio toque "¿Olvidaste tu contraseña?" y escriba '+email+' para crear su contraseña.','ok');
        }
      }catch(e){
        msg('mb-msg',e?.code==='auth/email-already-in-use'
          ?'Ese correo ya tiene una cuenta en Firebase. Usa otro correo, o elimina esa cuenta en Firebase Console → Authentication y vuelve a crearla aquí.'
          :e?.code==='permission-denied'?'Firebase rechazó el registro. Revisa que las reglas de seguridad estén publicadas.'
          :authError(e));
      }
      if(sec)deleteApp(sec).catch(()=>{});
      btn.disabled=false;
    };

    auth.languageCode='es'; // los correos de recuperación llegan en español
    const L_BTN='<i class="fa-solid fa-right-to-bracket"></i> Ingresar';
    const R_BTN='<i class="fa-solid fa-paper-plane"></i> Enviar enlace';
    const validEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
    const msg=(id,text,kind)=>{const el=document.getElementById(id);if(!el)return;el.textContent=text;el.className='login-msg'+(text?' '+(kind||'err'):'');};
    const authError=e=>({
      'auth/invalid-credential':'Usuario, correo o contraseña incorrectos.',
      'auth/wrong-password':'Usuario, correo o contraseña incorrectos.',
      'auth/user-not-found':'Usuario, correo o contraseña incorrectos.',
      'auth/invalid-email':'El correo no tiene un formato válido.',
      'auth/user-disabled':'Esta cuenta fue desactivada. Contacta al administrador.',
      'auth/too-many-requests':'Demasiados intentos. Espera unos minutos o restablece tu contraseña.',
      'auth/network-request-failed':'Sin conexión a internet. Revisa tu señal e inténtalo de nuevo.',
      'auth/weak-password':'La contraseña nueva es muy débil (mínimo 6 caracteres).',
      'auth/requires-recent-login':'Por seguridad, cierra sesión, vuelve a entrar e inténtalo de nuevo.',
      'auth/email-already-in-use':'Ese correo ya tiene una cuenta.',
      'auth/popup-blocked':'El teléfono no dejó abrir la ventana para entrar. Toca el botón otra vez.',
      'auth/unauthorized-domain':'Falta autorizar esta dirección en Firebase Console → Authentication → Settings → Authorized domains.',
      'auth/account-exists-with-different-credential':'Ese correo ya tiene una cuenta con contraseña. Entra con tu correo y tu contraseña.',
      'auth/operation-not-allowed':'En Firebase está apagado el ingreso con correo y contraseña. Actívalo en Firebase Console → Authentication → Sign-in method.',
      'auth/admin-restricted-operation':'En Firebase está apagada la creación de cuentas nuevas. Actívala en Firebase Console → Authentication → Settings → User actions → "Enable create (sign-up)".',
      'auth/password-does-not-meet-requirements':'La contraseña no cumple la política configurada en Firebase (Authentication → Settings → Password policy).',
      'auth/quota-exceeded':'Firebase llegó al límite de correos o registros por hoy. Inténtalo más tarde.',
      'permission-denied':'Firebase rechazó la operación. Revisa que las reglas de seguridad publicadas sean las del archivo firestore.rules.',
      'unavailable':'Sin conexión con Firebase. Revisa tu internet e inténtalo de nuevo.'
    }[e?.code]||(/referer|referrer/i.test(String(e?.code)+String(e?.message))
      ?'Firebase no permite iniciar sesión desde esta dirección. Abre la app desde su dirección oficial.'
      :'No se pudo completar. Motivo que dio Firebase: '+(e?.code||String(e?.message||e||'desconocido').slice(0,120))+'.'));
    function resetLoginUI(){
      const b=document.getElementById('l-btn');if(b){b.innerHTML=L_BTN;b.disabled=false;}
      const p=document.getElementById('l-pass');if(p)p.value='';
    }

    window.doLogin=async()=>{
      const typed=document.getElementById('l-email').value.trim();
      let email=typed;
      const pass=document.getElementById('l-pass').value;
      const btn=document.getElementById('l-btn');
      if(btn.disabled)return;
      const byUser=!typed.includes('@');
      if(byUser?!validUser(cleanUser(typed)):!validEmail(typed)){msg('l-err','Escribe tu usuario o tu correo.');document.getElementById('l-email').focus();return;}
      if(!pass){msg('l-err','Escribe tu contraseña.');document.getElementById('l-pass').focus();return;}
      msg('l-err','');btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Ingresando…';btn.disabled=true;
      try{
        if(byUser){
          // Busca a qué correo pertenece ese nombre de usuario
          let s=null;
          try{s=await getDoc(doc(db,'usernames',cleanUser(typed)));}
          catch(_){msg('l-err','No se pudo buscar ese usuario. Entra con tu correo.');btn.innerHTML=L_BTN;btn.disabled=false;return;}
          if(!s.exists()){msg('l-err','Usuario, correo o contraseña incorrectos.');btn.innerHTML=L_BTN;btn.disabled=false;return;}
          email=s.data().email;
        }
        await signInWithEmailAndPassword(auth,email,pass);
        try{document.getElementById('l-remember')?.checked?localStorage.setItem('3dp-email',typed):localStorage.removeItem('3dp-email');}catch(_){}
      }catch(e){
        msg('l-err',authError(e));
        btn.innerHTML=L_BTN;btn.disabled=false;
      }
    };
    // Recuperar contraseña: Firebase envía un enlace al correo
    window.doReset=async()=>{
      const email=document.getElementById('r-email').value.trim();
      const btn=document.getElementById('r-btn');
      if(btn.disabled)return;
      if(!validEmail(email)){msg('r-msg','Escribe un correo válido.');return;}
      msg('r-msg','');btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Enviando…';btn.disabled=true;
      try{
        await sendPasswordResetEmail(auth,email);
        msg('r-msg','Si ese correo tiene una cuenta, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.','ok');
      }catch(e){
        // No se revela si el correo existe o no
        msg('r-msg',e?.code==='auth/user-not-found'?'Si ese correo tiene una cuenta, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.':authError(e),e?.code==='auth/user-not-found'?'ok':'err');
      }
      btn.innerHTML=R_BTN;btn.disabled=false;
    };
    // ── Continuar con Google o Apple ──
    // Se entra primero en una sesión aparte: si la persona es nueva, elige entre crear su taller o unirse a un equipo antes de pasar a la app.
    const CON_APPLE=false; // requiere cuenta de Apple Developer y activar Apple en Firebase
    let entra=null,nuevo=null;
    function prepararEntrada(){
      document.querySelectorAll('.ent-a').forEach(b=>{b.hidden=!CON_APPLE;});
      if(entra)return entra;
      try{const a=initializeApp(FB_CONFIG,'entrada');entra={auth:initializeAuth(a,{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver}),db:getFirestore(a)};}catch(_){}
      return entra;
    }
    const botonesEntrada=(sel,off)=>document.querySelectorAll(sel).forEach(b=>{b.disabled=off;});
    window.entrarCon=async con=>{
      const e=prepararEntrada(),donde=document.getElementById('lv-signup').style.display==='none'?'l-err':'s-msg';if(!e)return;
      const p=con==='apple'?new OAuthProvider('apple.com'):new GoogleAuthProvider();
      if(con==='apple'){p.addScope('email');p.addScope('name');}else p.setCustomParameters({prompt:'select_account'});
      msg(donde,'');botonesEntrada('.ent-b',true);
      try{
        const u=(await signInWithPopup(e.auth,p)).user;
        if((await getDoc(doc(e.db,'members',u.uid))).exists()){await updateCurrentUser(auth,u);await signOut(e.auth).catch(()=>{});return;}
        nuevo=u;const n=firstName(String(u.displayName||'').trim());
        window.loginView('nuevo');document.getElementById('n-hola').textContent=n?'Hola, '+n:'Ya casi';
        const c=document.getElementById('s-code').value;if(c)document.getElementById('n-code').value=c;
      }catch(x){
        if(!['auth/popup-closed-by-user','auth/cancelled-popup-request','auth/user-cancelled'].includes(x?.code))msg(donde,authError(x));
      }finally{botonesEntrada('.ent-b',false);}
    };
    const fichaNueva=u=>({email:String(u.email||'').toLowerCase(),name:String(u.displayName||'').replace(/[<>]/g,'').trim().slice(0,80),createdAt:serverTimestamp()});
    window.nuevoTaller=async()=>{
      const u=nuevo,e=entra;if(!u)return;
      msg('n-msg','');botonesEntrada('#lv-nuevo button',true);
      try{
        await setDoc(doc(e.db,'members',u.uid),{workspace:u.uid,role:'admin',owner:true,active:true,plan:'prueba',...fichaNueva(u)});
        try{['3dp-taller','3dp-cotiz','3dp-draft'].forEach(k=>localStorage.removeItem(k));}catch(_){}
        taller={...TALLER_NUEVO,ws:u.uid};applyTaller();
        await updateCurrentUser(auth,u);
        nuevo=null;window.loginView('login');await signOut(e.auth).catch(()=>{});
      }catch(x){msg('n-msg',authError(x));}
      finally{botonesEntrada('#lv-nuevo button',false);}
    };
    window.nuevoEquipo=async()=>{
      const u=nuevo,e=entra,code=document.getElementById('n-code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(!u)return;
      if(code.length<6){msg('n-msg','Escribe el código de invitación que te dio el administrador.');return;}
      msg('n-msg','');botonesEntrada('#lv-nuevo button',true);
      try{
        const inv=await getDoc(doc(e.db,'invites',code));
        if(!inv.exists()){msg('n-msg','Ese código de invitación no es válido. Pídele el código actual al administrador.');return;}
        await setDoc(doc(e.db,'members',u.uid),{workspace:inv.data().ws,role:'viewer',active:false,pending:true,invite:code,...fichaNueva(u)});
        nuevo=null;await signOut(e.auth).catch(()=>{});
        window.loginView('login');msg('l-err','Listo. Podrás entrar cuando un administrador te apruebe.','ok');
      }catch(x){msg('n-msg',authError(x));}
      finally{botonesEntrada('#lv-nuevo button',false);}
    };
    window.nuevoVolver=()=>{nuevo=null;if(entra)signOut(entra.auth).catch(()=>{});window.loginView('login');};
    const conClave=()=>!currentUser?.providerData?.length||currentUser.providerData.some(p=>p.providerId==='password');
    // Cambiar contraseña desde Ajustes (pide la actual para confirmar que eres tú)
    window.changePassword=async()=>{
      const cur=document.getElementById('pw-cur')?.value||'';
      const n1=document.getElementById('pw-new')?.value||'';
      const n2=document.getElementById('pw-new2')?.value||'';
      if(!cur||!n1){msg('pw-msg','Completa todos los campos.');return;}
      if(n1.length<8){msg('pw-msg','La contraseña nueva debe tener al menos 8 caracteres.');return;}
      if(n1!==n2){msg('pw-msg','Las contraseñas nuevas no coinciden.');return;}
      if(n1===cur){msg('pw-msg','La contraseña nueva debe ser distinta a la actual.');return;}
      try{
        await reauthenticateWithCredential(currentUser,EmailAuthProvider.credential(currentUser.email,cur));
        await updatePassword(currentUser,n1);
        ['pw-cur','pw-new','pw-new2'].forEach(i=>{const el=document.getElementById(i);if(el)el.value='';});
        msg('pw-msg','Contraseña actualizada ✓','ok');
      }catch(e){
        msg('pw-msg',['auth/invalid-credential','auth/wrong-password'].includes(e?.code)?'La contraseña actual no es correcta.':authError(e));
      }
    };
    window.sendResetSelf=async()=>{
      try{await sendPasswordResetEmail(auth,currentUser.email);showToast('Enlace enviado a tu correo ✓');}
      catch(e){showToast(authError(e),'err');}
    };
    window.doLogout=()=>{if(confirm('¿Cerrar sesión en este dispositivo?'))signOut(auth);};

