    // ── Settings ──────────────────────────────
    // Ajustes es un menú: cada tema se abre solo. ajAbierto = título de la sección a la vista ('' = menú)
    let ajAbierto='',ajPedido='';
    window.irAjuste=t=>{ajPedido=t;goTab('settings');};
    window.abrirAjuste=t=>{ajAbierto=t;ajustesMenu();document.getElementById('main-content').scrollTop=0;};
    const AJ_GRUPOS=[['Mi negocio',['Datos del taller','Mis impresoras','Tasa de cobro (para no perder)','Tasas del día','Datos de pago para el cliente']],['Dinero y clientes',['Cajas del dinero','Tarjeta de fidelidad','Seguimiento automático por WhatsApp','Tu plan','Talleres que usan el cotizador']],['Aplicación',['Apariencia','Avisos en este dispositivo','Asistente con IA','Usuarios y permisos','Cuenta','Respaldo y exportación','Instalar como app','Versión','Firebase']]];
    const AJ_SUB={'Mis impresoras':()=>{const l=misImpresoras();return l.length?l.map(p=>p.nombre).join(', '):'Agrega las de tu taller';},'Datos del taller':()=>taller.nombre,'Tasa de cobro (para no perder)':()=>cobroRate()>0?'Bs. '+fmt(cobroRate())+' por dólar':'','Tasas del día':()=>bcvRate>0?'BCV Bs. '+fmt(bcvRate):'Sin conexión','Datos de pago para el cliente':()=>cotizCfg.pagoInfo?'Es lo que ve el cliente en su enlace':'Falta escribirlos',
      'Cajas del dinero':()=>cajasOn()?'$'+fmt(fijosTotal(cajasCfg()))+' de gastos fijos al mes':'Apagadas','Tarjeta de fidelidad':()=>fidCfg().on?fidCfg().n+' sellos, '+fidCfg().pct+' % de descuento':'Apagada','Seguimiento automático por WhatsApp':()=>autoWAOn()?'Encendido':'Apagado',
      'Apariencia':()=>document.documentElement.getAttribute('data-theme')==='light'?'Claro':'Oscuro','Asistente con IA':()=>'Cotiza, anota y registra por voz','Usuarios y permisos':()=>'Quién entra y qué puede hacer','Cuenta':()=>currentUser?.email||'','Respaldo y exportación':()=>'Se guarda solo cada domingo','Versión':()=>APP_VERSION,'Avisos en este dispositivo':()=>'Pagos, pedidos y tareas','Talleres que usan el cotizador':()=>'Planes y vencimientos','Instalar como app':()=>'Para abrirla desde tu pantalla de inicio','Firebase':()=>'Conexión con tus datos'};
    function ajustesMenu(){
      const mc=document.getElementById('main-content'),S=[...mc.querySelectorAll('.settings-section')].map(e=>({e,l:e.querySelector('.settings-label'),t:(e.querySelector('.settings-label')?.textContent||'').trim()}));
      const cual=S.find(s=>s.t===ajAbierto);if(!cual)ajAbierto='';
      S.forEach(s=>s.e.style.display=s===cual?'':'none');
      let m=document.getElementById('aj-menu');if(!m){m=document.createElement('div');m.id='aj-menu';mc.querySelector('.page-title').after(m);}
      mc.querySelector('.page-title').style.display=cual?'none':'';
      if(cual){m.innerHTML='<button type="button" class="aj-volver" onclick="abrirAjuste(\'\')"><i class="fa-solid fa-arrow-left"></i> Ajustes</button>';return;}
      const usado=new Set(),fila=s=>{usado.add(s);const ic=s.l.querySelector('i,svg')?.outerHTML||'',sub=AJ_SUB[s.t]?.()||'';return `<button type="button" class="hoy-it aj-it" data-t="${esc(s.t)}" onclick="abrirAjuste(this.dataset.t)"><span class="hoy-av">${ic}</span><span class="hoy-tx"><b>${esc(s.t.replace(' (para no perder)','').replace('Seguimiento automático por WhatsApp','WhatsApp automático').replace(' para el cliente',''))}</b><small>${esc(sub)}</small></span><i class="fa-solid fa-chevron-right hoy-go"></i></button>`;};
      const G=AJ_GRUPOS.map(([n,ts])=>[n,ts.map(t=>S.find(s=>s.t===t)).filter(Boolean).map(fila).join('')]);
      const otros=S.filter(s=>!usado.has(s)).map(fila).join('');if(otros)G[2][1]+=otros;
      m.innerHTML=G.filter(g=>g[1]).map(([n,h])=>`<div class="ped-h"><span>${n}</span></div><div class="hoy-list">${h}</div>`).join('');
    }
    function renderSettings(){
      setTimeout(()=>drawPush(),0);
      document.getElementById('main-content').innerHTML=`
        <div class="page-title">Ajustes</div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-circle-half-stroke"></i> Apariencia</div>
          <div class="settings-desc">El fondo oscuro es el predeterminado. Tu elección se guarda en este dispositivo.</div>
          <div class="theme-toggle">
            <button type="button" class="theme-btn ${document.documentElement.getAttribute('data-theme')!=='light'?'on':''}" onclick="setTheme('dark')"><i class="fa-solid fa-moon"></i> Oscuro</button>
            <button type="button" class="theme-btn ${document.documentElement.getAttribute('data-theme')==='light'?'on':''}" onclick="setTheme('light')"><i class="fa-solid fa-sun"></i> Claro</button>
          </div>
        </div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-rotate"></i> Tasas del día</div>
          <div class="settings-desc">Obtenidas automáticamente de <strong>ve.dolarapi.com</strong>.</div>
          <div class="rates-summary">
            <div class="rate-summary-row">
              <span><i class="fa-solid fa-landmark" style="color:var(--green);margin-right:6px"></i>BCV Oficial</span>
              <strong class="pos">Bs. ${bcvRate>0?fmt(bcvRate):'—'}</strong>
            </div>
            <div class="rate-summary-row">
              <span><i class="fa-solid fa-chart-line" style="color:var(--amber);margin-right:6px"></i>Paralelo</span>
              <strong>Bs. ${parRate>0?fmt(parRate):'—'}</strong>
            </div>
          </div>
          <button class="btn-action" onclick="refetchRates()"><i class="fa-solid fa-arrows-rotate"></i> Actualizar tasas</button>
        </div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-shield-halved"></i> Tasa de cobro (para no perder)</div>
          <div class="settings-desc">El paralelo de la API es un <strong>promedio</strong> y se actualiza una vez al día, por eso suele quedar por debajo del real. La app cobra con el paralelo + un colchón, o con tu tasa manual si es mayor. Esta tasa solo se usa para calcular; nunca aparece en el PDF.</div>
          <div class="rates-summary">
            <div class="rate-summary-row"><span>Paralelo API (promedio)</span><strong>Bs. ${parRate>0?fmt(parRate):'—'}</strong></div>
            <div class="rate-summary-row"><span>Actualizado</span><span>${parUpdated?new Date(parUpdated).toLocaleString('es-VE',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—'}</span></div>
            <div class="rate-summary-row"><span>BCV actualizado</span><span>${bcvUpdated?new Date(bcvUpdated).toLocaleDateString('es-VE',{day:'2-digit',month:'short'}):'—'}</span></div>
          </div>
          <div class="cotiz-row-2">
            <div class="form-group"><label>Colchón sobre el paralelo (%)</label><input type="number" id="cobro-colchon" min="0" max="50" step="0.5" value="${cobroCfg.colchon}" oninput="previewCobro()" ${isAdmin()?'':'disabled'}/></div>
            <div class="form-group"><label>Tasa manual (opcional, Bs.)</label><input type="text" inputmode="decimal" autocomplete="off" id="cobro-manual" min="0" step="0.01" value="${nv(cobroCfg.manual||'')}" placeholder="Ej: la tasa a la que vendes hoy" oninput="previewCobro()" ${isAdmin()?'':'disabled'}/></div>
          </div>
          ${cobroCfg.manual?`<div class="settings-desc" style="margin-top:-4px">Tasa manual guardada el ${cobroCfg.manualAt?new Date(cobroCfg.manualAt).toLocaleString('es-VE',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—'}. ${isAdmin()?'<a href="#" onclick="clearManualRate();return false">Quitar</a>':''}</div>`:''}
          <div class="cobro-result"><span>Tasa de cobro que se usará</span><strong id="cobro-preview">${cobroRate()>0?'Bs. '+fmt(cobroRate()):'—'}</strong></div>
          ${isAdmin()?'<button class="btn-action" onclick="saveCobroCfg()"><i class="fa-solid fa-floppy-disk"></i> Guardar</button>':'<div class="settings-desc" style="margin:0">Solo un administrador puede cambiar esta tasa.</div>'}
        </div>
        ${isAdmin()?`<div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-users"></i> Usuarios y permisos</div>
          <div class="settings-desc">Todos los usuarios ven los mismos datos del negocio. El rol define qué puede hacer cada uno.</div>
          ${rulesReady?'':`<div class="login-msg err" style="margin:0 0 12px">Para activar los usuarios falta publicar las reglas de seguridad en Firebase Console → Firestore → Reglas (archivo <strong>firestore.rules</strong>). Mientras tanto la app sigue funcionando solo con tu cuenta.</div>`}
          <div id="members-list"></div>
          <div class="invite-wrap">
            <div class="settings-desc" style="margin-bottom:8px"><strong>Código de invitación.</strong> Quien lo tenga puede crear su cuenta en la pantalla de inicio. La cuenta queda en espera y no ve nada hasta que la apruebes aquí.</div>
            <div id="invite-box">${inviteHTML()}</div>
          </div>
          <details class="pw-box" style="margin-top:12px">
            <summary><i class="fa-solid fa-user-plus"></i> Agregar usuario</summary>
            <div class="cotiz-row-2">
              <div class="form-group"><label>Nombre</label><input type="text" id="mb-name" placeholder="Ej: María Pérez" autocomplete="off"/></div>
              <div class="form-group"><label>Correo</label><input type="email" id="mb-email" placeholder="persona@correo.com" autocomplete="off" autocapitalize="none"/></div>
            </div>
            <div class="form-group"><label>Rol</label>
              <select id="mb-role">${Object.entries(ROLES).map(([k,v])=>`<option value="${k}" ${k==='editor'?'selected':''}>${v} — ${ROLE_DESC[k]}</option>`).join('')}</select>
            </div>
            <button class="btn-action" id="mb-btn" onclick="createMember()"><i class="fa-solid fa-user-plus"></i> Crear usuario</button>
            <div class="settings-desc" style="margin:10px 0 0">La persona recibe un correo con un enlace para crear su propia contraseña. Tú nunca la ves.</div>
            <div id="mb-msg" class="login-msg" role="alert"></div>
          </details>
        </div>`:''}
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-user"></i> Cuenta</div>
          <div class="user-row">
            <div class="user-initial">${(currentUser?.email?.[0]||'').toUpperCase()}</div>
            <div><div class="user-email">${esc(currentUser?.email||'')}</div><div class="user-role">${ROLES[role]||''} · ${esc(BIZ.name)}</div>
              ${currentUser?.metadata?.lastSignInTime?`<div class="user-role">Último ingreso: ${new Date(currentUser.metadata.lastSignInTime).toLocaleString('es-VE',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</div>`:''}</div>
          </div>
          <button type="button" class="btn-ghost" style="width:100%;margin-bottom:10px" onclick="editNombre()"><i class="fa-solid fa-hand"></i> ${miNombre()?'Te saludamos como '+esc(firstName(miNombre())):'Dinos tu nombre para saludarte'}</button>
          <details class="pw-box">
            <summary><i class="fa-solid fa-at"></i> Nombre de usuario</summary>
            <div class="settings-desc">Con un nombre de usuario puedes entrar sin escribir tu correo completo.</div>
            <div class="form-group"><label>Usuario</label><input type="text" id="un-input" value="${esc(myUsername)}" placeholder="Ej: argenis" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="20"/></div>
            <button class="btn-action" onclick="saveUsername()"><i class="fa-solid fa-floppy-disk"></i> Guardar usuario</button>
            <div id="un-msg" class="login-msg" role="alert"></div>
          </details>
          <details class="pw-box">
            <summary><i class="fa-solid fa-key"></i> ${conClave()?'Cambiar contraseña':'Crear una contraseña'}</summary>
            ${conClave()?`            <div class="form-group"><label>Contraseña actual</label><input type="password" id="pw-cur" autocomplete="current-password"/></div>
            <div class="cotiz-row-2">
              <div class="form-group"><label>Nueva (mín. 8 caracteres)</label><input type="password" id="pw-new" autocomplete="new-password"/></div>
              <div class="form-group"><label>Repetir nueva</label><input type="password" id="pw-new2" autocomplete="new-password"/></div>
            </div>
            <button class="btn-action" onclick="changePassword()"><i class="fa-solid fa-floppy-disk"></i> Actualizar contraseña</button>
            <button class="login-link" style="margin-left:12px" onclick="sendResetSelf()">No recuerdo la actual: enviarme un enlace</button>`:`<div class="settings-desc">Entras con Google o Apple, así que no necesitas contraseña. Si también quieres entrar con tu correo, te enviamos un enlace para crear una.</div><button class="btn-action" onclick="sendResetSelf()"><i class="fa-solid fa-paper-plane"></i> Enviarme el enlace</button>`}
            <div id="pw-msg" class="login-msg" role="alert"></div>
          </details>
          <button class="btn-logout" onclick="doLogout()"><i class="fa-solid fa-right-from-bracket"></i> Cerrar sesión</button>
        </div>
        ${aiSettingsHTML()}
        <div class="settings-section">
          <div class="settings-label"><i class="fa-brands fa-whatsapp"></i> Seguimiento automático por WhatsApp</div>
          <div class="settings-desc">Los avisos salen solos desde tu número al confirmar, imprimir, empacar, tener lista, entregar o subir la guía. El servidor además recuerda una vez las cotizaciones sin respuesta (2 días), el saldo el día de entrega y pide la opinión 3 días después de entregar, de 8 a. m. a 7 p. m.<br><strong>Gratis:</strong> WhatsApp solo deja mandarlos si el cliente te escribió en las últimas 24 h. Si no, el mensaje queda listo en <strong>Para hoy</strong> y lo mandas con un toque.</div>
          <label class="check-line"><input type="checkbox" ${autoWAOn()?'checked':''} ${isAdmin()?'':'disabled'} onchange="setAutoWA(this.checked)"/> Mandar los avisos solos</label>
          ${autoWAOn()?'':`<label class="check-line"><input type="checkbox" ${autoMsgOn()?'checked':''} onchange="setAutoMsg(this.checked)"/> Si no, abrir WhatsApp con el aviso escrito al cambiar de etapa (en este dispositivo)</label>`}
        </div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-bell"></i> Avisos en este dispositivo</div>
          <div class="settings-desc">La app te avisa cuando un cliente reporta un pago, deja sus datos de envío o califica su pedido. Funciona con la app abierta o en segundo plano; en iPhone hace falta tenerla instalada en la pantalla de inicio.</div>
          ${notifState()==='granted'?'<div class="settings-desc" style="margin:0"><strong>Avisos activados en este dispositivo.</strong></div>'
            :notifState()==='denied'?'<div class="settings-desc" style="margin:0">Los avisos están bloqueados. Actívalos en los ajustes del teléfono, en la sección de esta app.</div>'
            :'<button class="btn-action" onclick="enableNotif()"><i class="fa-solid fa-bell"></i> Activar avisos</button>'}
          ${isAdmin()&&'PushManager' in window?`<div class="settings-desc" style="margin-top:14px"><strong>Con la app cerrada:</strong> pagos, aprobaciones, datos de envío, opiniones y tus tareas a las 9 a. m. y 5 p. m. Llegan hasta 5 minutos después.</div>
            <div class="btn-wrap" id="push-slot"><button class="btn-action" onclick="pushOn()"><i class="fa-solid fa-satellite-dish"></i> Avisarme con la app cerrada</button></div>`
            :isAdmin()?`<div class="settings-desc" style="margin-top:14px"><strong>Avisos con la app cerrada:</strong> este navegador no los permite. ${/iPhone|iPad/.test(navigator.userAgent)?'En iPhone, toca Compartir → "Agregar a inicio" y abre la app desde ese icono.':'Ábrela en Chrome y, si puedes, instálala desde el menú → "Instalar app".'}</div>`:''}
        </div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-mobile-screen"></i> Instalar como app</div>
          <div class="install-row"><strong>iPhone / Safari</strong> — Compartir → Agregar a inicio</div>
          <div class="install-row"><strong>Chrome / Edge</strong> — Ícono ⊕ en la barra de URL</div>
        </div>
        ${esVendedor()?`<div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-store"></i> Talleres que usan el cotizador</div>
          <div class="settings-desc">Solo tú ves esto: quién se registró, su plan y cuándo vence. Aquí activas los planes cuando te pagan.</div>
          <button class="btn-action" onclick="openTalleres()"><i class="fa-solid fa-list-ul"></i> Ver talleres</button>
        </div>`:''}
        ${planInfo?`<div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-id-card"></i> Tu plan</div>
          <div class="settings-desc">${esc(planNombre(planInfo.plan))} · ${planVencido()?'venció':'vence'} el ${new Date(Number(planInfo.vence)).toLocaleDateString('es-VE',{day:'numeric',month:'long',year:'numeric'})}</div>
          ${isAdmin()?`<a class="btn-action" style="display:flex;justify-content:center;text-decoration:none" href="${planWa()}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> ${planInfo.plan==='prueba'?'Activar mi plan':'Renovar'}</a>`:''}
        </div>`:''}
        ${isAdmin()?tallerSettingsHTML():''}
        ${impSettingsHTML()}
        ${isAdmin()?cajasSettingsHTML():''}
        ${isAdmin()?fidSettingsHTML():''}
        ${isAdmin()?`<div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-money-bill-transfer"></i> Datos de pago para el cliente</div>
          <div class="settings-desc">Esto es lo que ve el cliente en su enlace cuando le toca pagar: Pago Móvil, Zelle, Binance, etc. Escríbelo tal como quieres que lo lea.</div>
          <div class="form-group"><textarea id="pago-info" rows="6" maxlength="800" placeholder="Ej:&#10;Pago Móvil&#10;Banco: ...&#10;Teléfono: ...&#10;Cédula/RIF: ...&#10;&#10;Zelle: ...">${esc(cotizCfg.pagoInfo||'')}</textarea></div>
          <button class="btn-action" onclick="savePagoInfo()"><i class="fa-solid fa-floppy-disk"></i> Guardar datos de pago</button>
        </div>`:''}
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-cloud-arrow-down"></i> Respaldo y exportación</div>
          <div class="settings-desc">Descarga tus datos para abrirlos en Excel o para guardar una copia completa fuera de la app. ${(()=>{let at='';try{at=localStorage.getItem('3dp-backup-at')||'';}catch(_){}return at?'Último respaldo en este dispositivo: <strong>'+fmtD(at)+'</strong>.':'<strong>Aún no has hecho ningún respaldo en este dispositivo.</strong>';})()}</div>
          <div class="btn-wrap">
            <button class="btn-action" onclick="exportBackup()"><i class="fa-solid fa-box-archive"></i> Respaldo completo</button>
            <button class="btn-ghost" onclick="exportAllTxs()"><i class="fa-solid fa-file-excel"></i> Movimientos (${allTxs.length})</button>
            <button class="btn-ghost" onclick="exportQuotes()"><i class="fa-solid fa-file-excel"></i> Pedidos (${quotes.length})</button>
            <button class="btn-ghost" onclick="exportSpools()"><i class="fa-solid fa-file-excel"></i> Bobinas (${spools.length})</button>
          </div>
          ${isAdmin()?`<div class="settings-desc" style="margin-top:14px"><strong>Respaldo automático:</strong> cada domingo se guarda solo una copia de todo fuera de Firebase, con las últimas 8 semanas.</div>
          <div class="btn-wrap"><button class="btn-ghost" onclick="bajarRespaldoNube()"><i class="fa-solid fa-cloud-arrow-down"></i> Descargar el último respaldo automático</button></div>`:''}
        </div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-code-branch"></i> Versión</div>
          <div class="settings-desc">Versión abierta en este dispositivo: <strong>${esc(APP_VERSION||'—')}</strong>.${newVersion?` Hay una más nueva publicada: <strong>${esc(newVersion)}</strong>.`:''} Si subiste cambios y sigues viendo lo de antes, toca Buscar actualización.</div>
          <div class="btn-wrap">
            ${newVersion?'<button class="btn-action" onclick="updateApp()"><i class="fa-solid fa-circle-up"></i> Actualizar ahora</button>':'<button class="btn-action" onclick="checkVersion()"><i class="fa-solid fa-arrows-rotate"></i> Buscar actualización</button>'}
            <button class="btn-ghost" onclick="updateApp()"><i class="fa-solid fa-broom"></i> Volver a descargar la app</button>
            <button class="btn-ghost" onclick="checkRules()"><i class="fa-solid fa-shield-halved"></i> Comprobar reglas de Firebase</button>
          </div>
          <div class="login-msg" id="rules-msg"></div>
        </div>
        <div class="settings-section">
          <div class="settings-label"><i class="fa-solid fa-database"></i> Firebase</div>
          <div class="settings-desc">Proyecto <strong>dprojectve</strong> · ${allTxs.length} transaccion${allTxs.length!==1?'es':''} sincronizada${allTxs.length!==1?'s':''}.</div>
        </div>`;
      ajustesMenu();
      renderMembersList();
      if(isAdmin()&&inviteCode===undefined)loadInvite();
    }

    // ── Tema claro / oscuro ──
    window.setTheme=t=>{
      try{localStorage.setItem('3dp-theme',t);}catch(_){}
      window.applyTheme(t);
      if(activeTab==='settings')renderSettings();
    };

    function txRow(tx,full){
      const isInc=tx.type==='Ingreso'||tx.type==='Ajuste';
      const d=tx.date?.seconds?tx.date:{seconds:new Date(tx.date).getTime()/1000};
      return`<div class="tx-item ${isAdmin()?'tx-tap':''}" ${isAdmin()?`onclick="if(!event.target.closest('button'))editTx('${tx.id}')"`:''}>
        <div class="tx-dot ${isInc?'dot-in':tx.type==='Cambio'?'dot-cambio':'dot-out'}"></div>
        <div class="tx-body">
          <div class="tx-concept">${esc(tx.concept)}</div>
          <div class="tx-meta"><span class="tx-cat">${esc(tx.category)}</span>${full?` · ${esc(tx.paymentMethod)}`:''} · ${fmtD(d)}${full&&tx.by?` · por ${esc(String(tx.by).split('@')[0])}`:''}</div>
          ${full&&tx.rateType?`<div class="tx-rates">Tasa ${tx.rateType==='Cobro'?'de cobro':tx.rateType==='Personalizada'?'personalizada':tx.rateType} Bs.${fmt(tx.rateUsed||0)}${tx.currency==='Bs'?` · pagado Bs. ${fmt(tx.amountBs||0)}`:''}</div>`
            :full&&tx.bcvRate?`<div class="tx-rates">BCV Bs.${fmt(tx.bcvRate)}${tx.parRate?` · Par Bs.${fmt(tx.parRate)}`:''}</div>`:''}
        </div>
        <div class="tx-right">
          <div class="tx-amt ${isInc?'pos':'neg'}">${isInc?'+':'-'}$${fmt(tx.amount)}</div>
          ${full&&isAdmin()?`<div style="display:flex;gap:6px;justify-content:flex-end"><button class="icon-btn" onclick="editTx('${tx.id}')" title="Editar" aria-label="Editar"><i class="fa-solid fa-pen"></i></button> <button class="icon-btn del" onclick="deleteTx('${tx.id}')" title="Eliminar" aria-label="Eliminar"><i class="fa-solid fa-trash-can"></i></button></div>`:''}
        </div>
      </div>`;
    }

