
    // ═════════ BANCO DE TRABAJOS: todo lo hecho, por categoría, con las fotos que sube el taller ═════════
    // Sale solo de los pedidos confirmados; los trabajos sin pedido se guardan junto a ellos con estado "trabajo".
    let bkCat='';const bkSel=new Set();
    // La primera que coincide gana, por eso el orden importa
    const BK_CATS=[
      ['Llaveros',/llavero|abrelata|chapita/],
      ['NFC y tarjetas',/\bnfc\b|tarjeta|magnetic/],
      ['Toppers y fiestas',/topper|torta|pastel|cumple|bautizo/],
      ['Hogar y cocina',/vaso|servillet|\btaza|jarron|florero|matera|dispensador|lampara|cocina|bandeja/],
      ['Soportes y organizadores',/soporte|\bbase\b|\brack\b|stand|organizador|\bporta|gancho|exhibidor|medallero|colgador|repisa/],
      ['Letreros y logos',/letrero|logo|\bsello|aviso|\bnombres?\b|rotulo|placa/],
      ['Maquetas',/maqueta|mobiliario|escala|arquitect/],
      ['Repuestos',/repuesto|\btapa|engranaj|carcasa|adaptador|\bbuje|\bcase\b|funda|pieza tecnica|cubierta/],
      ['Figuras',/figura|funko|estatua|munec|busto|personaje|anime/],
      ['Navidad',/navid|pesebre|\badorno/],
      ['Juegos y música',/ocarina|juego|juguete|rompecabeza|ajedrez/]
    ],BK_OTROS='Otros';
    const bkCats=()=>[...BK_CATS.map(c=>c[0]),BK_OTROS];
    const bkNombre=q=>q.status==='trabajo'||!isMulti(q)?String(q.pieza||'Pieza'):q.items.map(i=>i.pieza).join(' y ');
    function bkDe(q){
      if(bkCats().includes(q.catTrabajo))return q.catTrabajo;
      const t=bkNombre(q).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      return BK_CATS.find(c=>c[1].test(t))?.[0]||BK_OTROS;
    }
    const bkLista=()=>[...trabajos,...quotes.filter(isWon)].sort((a,b)=>qDate(b)-qDate(a));
    const bkBusca=id=>findQ(id)||trabajos.find(t=>t.id===id);
    const nFotos=q=>q.foto&&q.track?Math.min(3,q.nfotos||1):0;
    const bkPrecio=q=>{
      if(q.status==='trabajo')return q.precioRef>0?'$'+fmt(q.precioRef):'';
      const n=isMulti(q)?1:q.cant||1,t=qTotRef(q);return t>0?(n>1?n+' a $'+fmt(t/n)+' c/u':'$'+fmt(t)):'';
    };

    // ── Fotos: se leen de Firebase una vez y después salen de la memoria del teléfono ──
    const fotoMem=new Map(),fotoKey=(q,k)=>[q.track,k,q.fotoAt||0].join('|');
    async function leerFoto(q,k){
      const key=fotoKey(q,k);if(fotoMem.has(key))return fotoMem.get(key);
      const p=(async()=>{
        const refs=[doc(db,'fotos',q.track+(k===1?'':'-'+k)),doc(db,'seguimiento',q.track+'-foto'+(k===1?'':k))];
        const min=(k===nFotos(q)?q.fotoAt:q.fotoIni)||0,vale=(s,m)=>s.exists()&&okPhoto(s.data().foto)&&(s.data().at||0)>=m-12e4?s.data().foto:'';
        for(const r of refs){try{const f=vale(await getDocFromCache(r),min);if(f)return f;}catch(_){}}
        for(const r of refs){try{const f=vale(await getDoc(r),0);if(f)return f;}catch(_){}}
        return '';
      })();
      fotoMem.set(key,p);
      const f=await p;f?fotoMem.set(key,f):fotoMem.delete(key);return f;
    }
    const fotoLista=(q,k=1)=>{const f=nFotos(q)>=k&&fotoMem.get(fotoKey(q,k));return typeof f==='string'?f:'';};
    // Hueco de una foto: si ya está en memoria sale de una vez; si no, se busca cuando se acerca a la pantalla
    function fotoHTML(q,k,mientras=''){
      const f=fotoLista(q,k);
      return `<span class="bf" ${f?'':`data-foto="${q.id}|${k}"`}>${f?`<img src="${f}" alt="${esc(bkNombre(q))}"/>`:mientras}</span>`;
    }
    const fotoOjo=new IntersectionObserver(es=>es.forEach(async e=>{
      if(!e.isIntersecting)return;const el=e.target;fotoOjo.unobserve(el);
      const [id,k]=(el.dataset.foto||'').split('|'),q=bkBusca(id);if(!q)return;
      const f=await leerFoto(q,Number(k));if(!f||!el.isConnected)return;
      const i=new Image();i.src=f;i.alt=bkNombre(q);el.replaceChildren(i);el.removeAttribute('data-foto');
    }),{rootMargin:'300px'});
    const verFotos=r=>r?.querySelectorAll('[data-foto]').forEach(e=>fotoOjo.observe(e));

    function bancoHTML(){
      const l=bkLista(),w=canWrite(),con=l.filter(nFotos).length;
      const por=bkCats().map(c=>[c,l.filter(q=>bkDe(q)===c)]).filter(x=>x[1].length);
      if(!por.some(x=>x[0]===bkCat))bkCat='';
      [...bkSel].forEach(id=>{const q=bkBusca(id);if(!q||!nFotos(q))bkSel.delete(id);});
      const tile=q=>`<div class="bk-t ${bkSel.has(q.id)?'on':''}" data-id="${q.id}"><button type="button" class="bk-ver" onclick="verTrabajo('${q.id}')">${fotoHTML(q,1)}<b>${esc(bkNombre(q))}</b><small>${bkPrecio(q)}</small></button><button type="button" class="bk-ok" aria-pressed="${bkSel.has(q.id)}" aria-label="Elegir ${esc(bkNombre(q))} para enviar" onclick="elegirTrabajo('${q.id}')"><i class="fa-solid fa-check"></i></button></div>`;
      const fila=q=>`<div class="bk-f"><button type="button" class="ped-ver" onclick="verTrabajo('${q.id}')"><span class="ped-t"><b>${esc(bkNombre(q))}</b><small>${[bkPrecio(q),fmtD(qDate(q))].filter(Boolean).join(', ')}</small></span></button>${w?`<button type="button" class="bk-cam" onclick="pedirFoto('${q.id}')" aria-label="Subir foto de ${esc(bkNombre(q))}"><i class="fa-solid fa-camera"></i> Subir foto</button>`:''}</div>`;
      const sec=([c,x])=>{
        const f=x.filter(nFotos),s=x.filter(q=>!nFotos(q)),corta=!bkCat,vf=corta?f.slice(0,4):f,vs=corta?s.slice(0,3):s,faltan=x.length-vf.length-vs.length;
        return `<div class="ped-h"><span>${c}<em>${x.length}</em></span>${faltan>0?`<button type="button" onclick="verCategoria('${c}')">Ver todo</button>`:''}</div>${vf.length?`<div class="bk-g">${vf.map(tile).join('')}</div>`:''}${vs.map(fila).join('')}`;
      };
      return `<div class="page-head--row" style="margin-bottom:12px"><div class="page-sub">${l.length?`${l.length} trabajo${l.length!==1?'s':''}, ${con} con foto. Elige fotos y envíalas como referencia.`:'Aquí se guarda solo todo lo que haces.'}</div>${w?`<button class="btn-ghost" onclick="nuevoTrabajo()"><i class="fa-solid fa-plus"></i> Agregar</button>`:''}</div>
        ${por.length>1?`<div class="subtabs"><button type="button" class="${bkCat?'':'on'}" onclick="verCategoria('')">Todas</button>${por.map(([c,x])=>`<button type="button" class="${bkCat===c?'on':''}" onclick="verCategoria('${c}')">${c} ${x.length}</button>`).join('')}</div>`:''}
        ${por.length?por.filter(x=>!bkCat||x[0]===bkCat).map(sec).join(''):'<div class="empty">Cuando confirmes un pedido aparece aquí, en su categoría. Las fotos las subes tú.</div>'}
        <input type="file" accept="image/*" hidden id="bk-file" onchange="uploadPhoto(this.dataset.id,this.files[0]);this.value=''"/>
        <div class="bk-bar" id="bk-bar" ${bkSel.size?'':'hidden'}><button type="button" onclick="soltarTrabajos()">Quitar</button><button type="button" class="main" onclick="enviarTrabajos()"><i class="fa-solid fa-paper-plane"></i> <span>${bkBoton()}</span></button></div>`;
    }
    const bkBoton=()=>'Enviar '+(bkSel.size===1?'la foto':bkSel.size+' fotos');
    window.verCategoria=c=>{bkCat=c;render();document.getElementById('main-content').scrollTop=0;};
    window.pedirFoto=id=>{const f=document.getElementById('bk-file')||document.getElementById('ph-'+id);if(f){f.dataset.id=id;f.click();}};
    window.elegirTrabajo=id=>{
      if(bkSel.has(id))bkSel.delete(id);else if(bkSel.size>=10){showToast('Hasta 10 fotos por envío','err');return;}else{bkSel.add(id);leerFoto(bkBusca(id),1);}
      const t=document.querySelector(`.bk-t[data-id="${id}"]`),on=bkSel.has(id);t?.classList.toggle('on',on);t?.querySelector('.bk-ok').setAttribute('aria-pressed',on);
      const b=document.getElementById('bk-bar');if(b){b.hidden=!bkSel.size;b.querySelector('span').textContent=bkBoton();}
    };
    window.soltarTrabajos=()=>{bkSel.clear();render();};
    const bkArchivo=(f,q,n)=>{const b=atob(f.split(',')[1]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new File([u],'trabajo-'+n+'.jpg',{type:f.slice(5,f.indexOf(';'))});};
    // Comparte las fotos de verdad (WhatsApp, Instagram…): sin nombre del cliente ni enlaces de otros pedidos
    async function mandarFotos(pares){
      const fs=(await Promise.all(pares.map(([q,k])=>fotoLista(q,k)||leerFoto(q,k)))).map((f,i)=>f&&bkArchivo(f,pares[i][0],i+1)).filter(Boolean);
      if(!fs.length){showToast('No se pudieron leer las fotos. Revisa tu internet.','err');return false;}
      let puede=false;try{puede=!!navigator.canShare?.({files:fs});}catch(_){}
      if(puede){
        try{await navigator.share({files:fs,text:'Mira algunos trabajos que hemos hecho en '+BIZ.name});return true;}
        catch(e){if(e.name!=='AbortError')showToast('Las fotos ya están listas. Toca Enviar otra vez.');return false;}
      }
      fs.forEach(f=>{const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2e4);});
      showToast('Se descargaron '+fs.length+' foto'+(fs.length>1?'s':'')+' para que las adjuntes');return true;
    }
    window.enviarTrabajos=async()=>{if(await mandarFotos([...bkSel].map(id=>[bkBusca(id),1]).filter(p=>p[0]))){bkSel.clear();render();}};

    window.verTrabajo=id=>{
      const q=bkBusca(id);if(!q)return;const n=nFotos(q),w=canWrite(),suelto=q.status==='trabajo';
      const dato=(a,b)=>b?`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`:'';
      openModal(bkNombre(q),`${n?`<div class="bk-fotos">${[1,2,3].slice(0,n).map(k=>fotoHTML(q,k)).join('')}</div>`:''}
        <dl class="bk-d">${dato('Precio',bkPrecio(q))}${dato('Material',q.material)}${dato('Medidas',q.dims)}${dato('Fecha',fmtD(qDate(q)))}${suelto?'':dato('Cliente',q.cliente)}</dl>
        <div class="form-group"><label for="bk-cat">Categoría</label><select id="bk-cat" ${w?'':'disabled'} onchange="cambiarCategoria('${id}',this.value)">${bkCats().map(c=>`<option ${c===bkDe(q)?'selected':''}>${c}</option>`).join('')}</select></div>
        <div class="bk-acc">${w&&n?`<button type="button" class="btn-ghost" onclick="closeModal();pedirFoto('${id}')">${n>=3?'Cambiar fotos':'Agregar foto'}</button>`:''}${suelto?(isAdmin()?`<button type="button" class="btn-ghost" onclick="borrarTrabajo('${id}')">Eliminar</button>`:''):`<button type="button" class="btn-ghost" onclick="closeModal();openPedido('${id}')">Ver pedido</button>`}</div>`,
        n?()=>mandarFotos([1,2,3].slice(0,n).map(k=>[q,k])):w?()=>{closeModal();pedirFoto(id);}:closeModal,'x');
      document.getElementById('g-modal-save').innerHTML=n?`<i class="fa-solid fa-paper-plane"></i> Enviar ${n>1?'las fotos':'la foto'}`:w?'<i class="fa-solid fa-camera"></i> Subir foto':'Cerrar';
      verFotos(document.getElementById('g-modal'));
    };
    window.cambiarCategoria=async(id,c)=>{
      if(!canWrite()||!bkCats().includes(c))return;
      try{await updateDoc(qDoc(id),{catTrabajo:c});showToast('Guardado en '+c);}catch(_){showToast('No se pudo cambiar','err');}
    };
    // Trabajos de antes, o hechos sin cotización
    window.nuevoTrabajo=()=>{
      if(!canWrite())return;
      openModal('Agregar un trabajo',`<div class="form-group"><label for="bk-n">Qué hiciste</label><input type="text" id="bk-n" maxlength="80" placeholder="Medallero para corredor"/></div>
        <div class="form-group"><label for="bk-c">Categoría</label><select id="bk-c"><option value="">Que la elija la app</option>${bkCats().map(c=>`<option>${c}</option>`).join('')}</select></div>
        <div class="form-group"><label for="bk-p">Precio en $ (opcional)</label><input type="text" inputmode="decimal" id="bk-p"/></div>
        <div class="form-group"><label for="bk-i">Foto (opcional)</label><input type="file" accept="image/*" id="bk-i"/></div>`,async()=>{
        const v=i=>document.getElementById(i).value.trim(),pieza=v('bk-n'),file=document.getElementById('bk-i').files[0];
        if(!pieza){showToast('Escribe qué hiciste','err');return;}
        const precio=Number(v('bk-p').replace(',','.'))||0,b=document.getElementById('g-modal-save');b.disabled=true;
        try{
          const t={status:'trabajo',num:'Trabajo',pieza,precioRef:precio>0?precio:0,catTrabajo:v('bk-c'),track:newToken(),createdAt:serverTimestamp(),by:currentUser.email||''};
          const r=await addDoc(collection(db,'users',ws,'quotes'),t);
          closeModal();showToast('Trabajo guardado');
          if(file)await uploadPhoto(r.id,file,{id:r.id,...t});
        }catch(_){b.disabled=false;showToast('No se pudo guardar','err');}
      },'Guardar trabajo');
    };
    window.borrarTrabajo=async id=>{
      const q=trabajos.find(t=>t.id===id);if(!q||!isAdmin()||!confirm('¿Eliminar "'+q.pieza+'" y sus fotos del banco?'))return;
      try{await deleteDoc(qDoc(id));}catch(_){showToast('No se pudo eliminar','err');return;}
      [1,2,3].slice(0,nFotos(q)).forEach(k=>deleteDoc(doc(db,'fotos',q.track+(k===1?'':'-'+k))).catch(()=>{}));
      closeModal();showToast('Eliminado');
    };

    // ═════════ MIS IMPRESORAS: modelo, nombre propio y costo por hora de cada máquina del taller ═════════
    // Se guardan en settings/impresoras. Quien ya eligió la suya en el asistente la ve aquí sin volver a escribirla.
    function misImpresoras(){
      if(impresoras)return impresoras;
      const i=taller.impresora;
      return i?.modelo?[{id:'imp1',nombre:i.nombre||i.modelo,modelo:i.modelo,watts:i.watts,precio:i.precio,hora:horaMaq(Number(i.precio)||0,Number(i.watts)||0,Number(i.kwh)||0.05)}]:[];
    }
    // Foto real del modelo (archivos .webp junto a la app) o la que suba el taller. Créditos en CREDITOS-FOTOS.txt
    const IMP_FOTOS=new Set('anycubickobra2max anycubickobra2neo anycubickobra2pro anycubickobra3 anycubickobra3max anycubickobra3maxv2 anycubickobra3v2 anycubickobras1 anycubickobras1max anycubickobrax bambulaba1 bambulaba1mini bambulaba2l bambulabh2c bambulabh2d bambulabh2dpro bambulabh2s bambulabh3c bambulabp1p bambulabp1s bambulabp2s bambulabp3c bambulabx1 bambulabx1carbon bambulabx1e bambulabx2d crealityender3v3 crealityender3v3ke crealityender3v3se crealityender3v4 crealityk1 crealityk1c crealityk1max crealityk2 crealityk2plus crealityk2pro crealitysparkxi7 elegoocentauri elegoocentauri2 elegoocentauricarbon elegoocentauricarbon2 elegooneptune4pro flashforgead5x flashforgecreator5 flashforgecreator5pro prusamk4s qidiq2 snapmakeru1 sovolsv08max'.split(' '));
    function fotoModelo(m){
      const k=String(m||'').toLowerCase().replace(/\+/g,'plus').replace(/[^a-z0-9]/g,'');
      const f=k&&['','bambulab','anycubic','creality'].map(x=>x+k).find(x=>IMP_FOTOS.has(x));
      return f?f+'.webp?v=3':'';
    }
    // Si una foto no carga (no se subió o no hay señal), queda el dibujo en vez de una imagen rota
    document.addEventListener('error',e=>{const c=e.target.tagName==='IMG'&&e.target.closest('.ip-esc');if(c)c.innerHTML=impDibujo({modelo:'',v:null});},true);
    const okFotoImp=f=>/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,60000}$/.test(f||'')?f:'';
    function impEscena(i){
      const p=okFotoImp(i.foto),f=p||fotoModelo(i.modelo);
      return `<span class="ip-esc${p?' ip-esc--propia':''}">${f?`<img src="${f}" alt="" loading="lazy" decoding="async"/>`:impDibujo({...i,pct:i.pct,v:i.v||null})}</span>`;
    }
    const impDe=id=>id?misImpresoras().find(p=>p.id===id):null;
    function subscribeImpresoras(){
      subscribeVivo();miraDinero();
      if(unsubImp)unsubImp();
      impresoras=null;
      unsubImp=onSnapshot(doc(db,'users',ws,'settings','impresoras'),s=>{
        impresoras=s.exists()?(s.data().lista||[]).filter(p=>p&&/^[a-z0-9]{3,20}$/.test(p.id||'')):null;
        if(activeTab==='cotizador')fillImpSelect();
        else if(activeTab==='orders'||activeTab==='dashboard')render();
        else if(activeTab==='settings'&&document.getElementById('imp-lista'))document.getElementById('imp-lista').innerHTML=impListaHTML();
      },()=>{});
    }
    async function guardarImpresoras(lista,msj){
      impresoras=lista;
      const el=document.getElementById('imp-lista');if(el)el.innerHTML=impListaHTML();
      try{await setDoc(doc(db,'users',ws,'settings','impresoras'),{lista});showToast(msj);}
      catch(_){showToast('No se pudo guardar. Revisa tu conexión o tus permisos.','err');}
    }
    function impListaHTML(){
      const l=misImpresoras();
      return l.length?`<div class="hoy-list">${l.map(p=>`<div class="hoy-it"><span class="hoy-av imp-av">${impEscena(p)}</span><span class="hoy-tx"><b>${esc(p.nombre)}</b><small>${p.modelo&&p.modelo!==p.nombre?esc(p.modelo)+' · ':''}$${(Number(p.hora)||0).toFixed(3).replace('.',',')} por hora</small></span>${isAdmin()?`<button type="button" class="icon-btn" onclick="editImpresora('${esc(p.id)}')" aria-label="Editar ${esc(p.nombre)}"><i class="fa-solid fa-pen"></i></button>`:''}</div>`).join('')}</div>`
        :'<div class="empty empty--sm">Todavía no has agregado ninguna.</div>';
    }
    function impSettingsHTML(){
      return `<div class="settings-section">
        <div class="settings-label"><i class="fa-solid fa-print"></i> Mis impresoras</div>
        <div class="settings-desc">Elige el modelo de cada una y ponle el nombre que quieras. Al cotizar eliges en cuál se imprime y se usa su costo por hora; en Pedidos → Taller → Impresoras las ves todas.</div>
        <div id="imp-lista">${impListaHTML()}</div>
        ${isAdmin()?'<button class="btn-action" style="margin-top:12px" onclick="editImpresora()"><i class="fa-solid fa-plus"></i> Agregar impresora</button>':'<div class="settings-desc" style="margin:10px 0 0">Solo un administrador puede cambiarlas.</div>'}
        ${monHTML()}
      </div>`;
    }
    window.editImpresora=id=>{
      if(!canWrite()||!isAdmin()){showToast(roMsg(),'err');return;}
      const p=impDe(id),lista=misImpresoras();
      if(!p&&lista.length>=40){showToast('Llegaste al máximo de 40 impresoras','err');return;}
      const conocida=p&&IMPRESORAS.some(x=>x[0]===p.modelo),base=IMPRESORAS[0],m=p?(conocida?p.modelo:'Otra'):base[0];
      const f=(i,lbl,v)=>`<div class="form-group"><label for="${i}">${lbl}</label><input type="text" inputmode="decimal" id="${i}" value="${esc(nv(v))}" oninput="impHora(this.id)"/></div>`;
      impFotoNueva=okFotoImp(p?.foto);
      const precio=p?.precio??base[2],watts=p?.watts??base[1];
      openModal(p?'Editar impresora':'Agregar impresora',`
        <div class="form-group"><label for="im-modelo">Modelo</label><select id="im-modelo" onchange="impModelo(this.value)">${opcionesImp(m)}</select></div>
        <div class="form-group" id="im-otro-box" style="${m==='Otra'?'':'display:none'}"><label for="im-otro">¿Cuál es?</label><input type="text" id="im-otro" maxlength="40" value="${esc(m==='Otra'?p?.modelo||'':'')}" placeholder="Marca y modelo"/></div>
        <div class="form-group"><label for="im-nombre">Nombre</label><input type="text" id="im-nombre" maxlength="30" value="${esc(p?.nombre||'')}" placeholder="Ej: La Negra, Impresora 1…"/></div>
        <div class="form-group im-foto"><span id="im-foto-ver">${impEscena({foto:p?.foto,modelo:m==='Otra'?p?.modelo:m})}</span><span><button type="button" class="btn-ghost" onclick="document.getElementById('im-foto-f').click()"><i class="fa-solid fa-camera"></i> Usar foto de la mía</button><button type="button" class="btn-ghost" id="im-foto-x" ${okFotoImp(p?.foto)?'':'hidden'} onclick="impFotoQuitar()">Volver a la del modelo</button><input type="file" id="im-foto-f" accept="image/*" hidden onchange="impFotoElegir(this.files[0]);this.value=''"/></span></div>
        <div class="two-col">${f('im-precio','Lo que te costó ($)',precio)}${f('im-watts','Consumo imprimiendo (W)',watts)}</div>
        ${vivos().length?`<div class="form-group"><label for="im-vivo">Impresora conectada</label><select id="im-vivo"><option value="">Reconocer por el modelo</option>${vivos().map(v=>`<option value="${v.id}" ${p?.vivo===v.id?'selected':''}>${esc(v.n||v.m)}</option>`).join('')}</select></div>`:''}
        ${f('im-hora','Costo por hora de máquina ($)',p?.hora??horaMaq(precio,watts,impKwh()))}
        <div class="settings-desc" style="margin-top:-4px">Sale del precio repartido en ${VIDA_H.toLocaleString('es-VE')} horas, más la luz. Precio y consumo son aproximados: pon los tuyos, o escribe directo el costo por hora.</div>
        ${p?`<button type="button" class="btn-ghost" style="width:100%;margin-bottom:10px" onclick="borrarImpresora('${esc(p.id)}')"><i class="fa-solid fa-trash-can"></i> Quitar esta impresora</button>`:''}`,()=>{
        const v=i=>String(document.getElementById(i).value||'').trim(),n=i=>{const x=pn(v(i));return isNaN(x)||x<0?0:x;};
        const modelo=v('im-modelo')==='Otra'?v('im-otro').slice(0,40):v('im-modelo');
        if(!modelo){showToast('Escribe la marca y el modelo','err');return;}
        let nombre=v('im-nombre').slice(0,30)||modelo.slice(0,30);
        const otros=lista.filter(x=>x.id!==p?.id).map(x=>x.nombre.toLowerCase());
        if(otros.includes(nombre.toLowerCase())){
          if(v('im-nombre')){showToast('Ya tienes una impresora con ese nombre','err');return;}
          let k=2;while(otros.includes((nombre+' '+k).toLowerCase()))k++;nombre+=' '+k;
        }
        const nueva={id:p?.id||newToken().slice(0,10),nombre,modelo,precio:n('im-precio'),watts:n('im-watts'),hora:n('im-hora')},conVivo=document.getElementById('im-vivo')?v('im-vivo'):p?.vivo;
        if(conVivo)nueva.vivo=conVivo;
        if(impFotoNueva)nueva.foto=impFotoNueva;
        if(JSON.stringify([...lista,nueva]).length>900000){showToast('Ya no caben más fotos propias. Quita la de alguna impresora.','err');return;}
        closeModal();
        guardarImpresoras(p?lista.map(x=>x.id===p.id?nueva:x):[...lista,nueva],nombre+(p?' actualizada ✓':' agregada ✓'));
      },p?'Guardar':'Agregar');
    };
    let impFotoNueva='';
    const impFotoVer=()=>{const m=document.getElementById('im-modelo').value;document.getElementById('im-foto-ver').innerHTML=impEscena({foto:impFotoNueva,modelo:m==='Otra'?document.getElementById('im-otro').value:m});document.getElementById('im-foto-x').hidden=!impFotoNueva;};
    window.impFotoQuitar=()=>{impFotoNueva='';impFotoVer();};
    window.impFotoElegir=async file=>{
      if(!file)return;const url=URL.createObjectURL(file);
      try{
        const im=await cargaImg(url),e=Math.min(1,480/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*e);c.height=Math.round(im.height*e);
        const x=c.getContext('2d');x.fillStyle='#f3ead6';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
        let d='';for(const q of [.8,.65,.5,.35]){d=c.toDataURL('image/jpeg',q);if(d.length<45000)break;}
        if(!okFotoImp(d))throw 0;impFotoNueva=d;impFotoVer();
      }catch(_){showToast('No se pudo leer esa foto','err');}
      finally{URL.revokeObjectURL(url);}
    };
    const impKwh=()=>Number(taller.impresora?.kwh)||0.05;
    window.impModelo=m=>{
      const p=IMPRESORAS.find(x=>x[0]===m)||IMPRESORAS.at(-1);
      document.getElementById('im-otro-box').style.display=m==='Otra'?'':'none';
      document.getElementById('im-precio').value=nv(p[2]);document.getElementById('im-watts').value=nv(p[1]);impHora();impFotoVer();
    };
    window.impHora=de=>{
      if(de==='im-hora')return; // lo escribió a mano
      const n=i=>pn(document.getElementById(i).value)||0;
      document.getElementById('im-hora').value=nv(horaMaq(n('im-precio'),n('im-watts'),impKwh()));
    };
    window.borrarImpresora=id=>{
      const p=impDe(id);if(!p||!isAdmin()||!confirm('¿Quitar '+p.nombre+'? Los pedidos que ya se hicieron en ella no cambian.'))return;
      closeModal();guardarImpresoras(misImpresoras().filter(x=>x.id!==id),p.nombre+' quitada');
    };

    // ── En el cotizador: elegir impresora pone su costo por hora ──
    function fillImpSelect(){
      const sel=document.getElementById('q-impresora');if(!sel)return;
      const l=misImpresoras(),cur=sel.value||quoteDraft?.['q-impresora']||'';
      document.getElementById('q-imp-box').style.display=l.length?'':'none';
      sel.innerHTML='<option value="">Sin elegir (costo general)</option>'+l.map(p=>`<option value="${esc(p.id)}">${esc(p.nombre)}${p.modelo&&p.modelo!==p.nombre?' · '+esc(p.modelo):''}</option>`).join('');
      if(l.some(p=>p.id===cur))sel.value=cur;
      impInfo();
    }
    function impInfo(){
      const el=document.getElementById('q-imp-info'),p=impDe(document.getElementById('q-impresora')?.value);
      pintaCuando();
      const fo=document.getElementById('q-imp-foto');if(fo)fo.innerHTML=p?impEscena(p):'<span class="ip-esc"><i class="fa-solid fa-print"></i></span>';
      if(el)el.textContent=p?'Se cobra a $'+(Number(p.hora)||0).toFixed(3).replace('.',',')+' por hora de máquina.':'Elige una para usar su costo por hora.';
    }
    window.changeImpresora=()=>{
      const p=impDe(document.getElementById('q-impresora')?.value),el=document.getElementById('q-amort');
      if(el)el.value=nv(p?p.hora:cotizCfg.amort);
      impInfo();calcQuote();
    };

    // ── En cada pedido: en qué impresora va ──
    function impPedidoHTML(q){
      const l=misImpresoras();if(!l.length)return '';
      return `<label class="check-line ord-check">Impresora&nbsp;<select onchange="ponerImpresora('${q.id}',this.value)" aria-label="Impresora de ${esc(q.num||'este pedido')}"><option value="">Sin elegir</option>${l.map(p=>`<option value="${esc(p.id)}" ${p.id===q.impresoraId?'selected':''}>${esc(p.nombre)}</option>`).join('')}</select></label>`;
    }
    window.ponerImpresora=(id,v)=>{const p=impDe(v);return qUpdate(id,{impresoraId:p?p.id:''},p?'Va en '+p.nombre+' ✓':'Sin impresora elegida');};

    // Al empezar a imprimir se elige la máquina: así la app sabe cuándo termina y cuánto tardó de verdad
    function elegirImp(q){
      const l=impTodas().filter(i=>misImpresoras().some(p=>p.id===i.id));
      openModal('¿En qué impresora va?',`<div class="settings-desc">${esc(q.num||'')} · ${esc(qLabel(q))}</div><div class="create-list imp-elige">${l.map(i=>`<button type="button" class="create-it" onclick="closeModal();setQuoteStatus('${q.id}','imprimiendo',{impresoraId:'${esc(i.id)}'})"><span class="imp-av">${impEscena(i)}</span><span><b>${esc(i.nombre)}</b><small>${impTrabaja(i)?impEst(i)+(i.pieza?': '+esc(i.pieza):'')+(i.falta?', falta '+fmtMin(i.falta):''):impEst(i)}</small></span></button>`).join('')}</div>`,
        ()=>{closeModal();setQuoteStatus(q.id,'imprimiendo',{impresoraId:''});},'Seguir sin elegir');
      document.querySelector('#g-modal-save i')?.remove();
    }
    // ¿La impresora de este pedido ya terminó? En vivo se sabe; sin conexión se estima con el tiempo cotizado
    function impTermino(q){
      const p=q.status==='imprimiendo'&&impDe(q.impresoraId);if(!p)return null;
      const v=vivoDe(p),ini=Number(q.steps?.imprimiendo)||0,ya=Number(q.impReal?.fin)||0;if(!ini)return null;
      if(v){
        const u=v.u;if(!u||u.fin<=Math.max(ini,ya))return null;
        // Si iban varios pedidos en la misma tanda, no se sabe cuánto tardó cada uno
        const n=quotes.filter(x=>x.impresoraId===p.id&&(Number(x.steps?.imprimiendo)||Infinity)<u.fin&&(x.status==='imprimiendo'||x.impReal?.fin===u.fin)).length;
        return {p,fin:u.fin,min:n===1?u.min:0,a:u.a};
      }
      const f=impEstado(p).fin,d=Date.now()-f;
      return f&&d>0&&d<3*864e5&&f>ya?{p,fin:Date.now(),min:0,a:'',est:true}:null;
    }
    // Suma el tiempo medido. Si una tanda no se pudo medir queda "parcial" y al entregar se propone lo cotizado
    const impSuma=(q,t)=>({fin:t.fin,min:(q.impReal?.min||0)+t.min,parcial:!!q.impReal?.parcial||!t.min});
    window.impFin=(id,op)=>{
      const q=findQ(id),t=q&&impTermino(q);if(!t)return;
      if(op==='si')return setQuoteStatus(id,q.noPack?'lista':'empacando');
      return qUpdate(id,{impReal:op==='no'?{min:0,parcial:false,...(q.impReal||{}),fin:t.fin}:impSuma(q,t)},op==='no'?'Listo, no se anotó en '+q.num:q.num+' sigue imprimiendo ✓');
    };
    function impFinHTML(q,enPedido){
      const t=impTermino(q);if(!t||!canWrite())return '';
      return `<div class="imp-fin">${enPedido?'':`<span class="imp-av">${impEscena(t.p)}</span>`}<div class="imp-fin-t"><b>${esc(t.p.nombre)} ${t.est?'ya debería haber terminado':'terminó de imprimir'}</b><small>${enPedido?'':esc(q.num||'')+' · '+esc(qLabel(q))}${t.min?(enPedido?'Tardó ':' · tardó ')+fmtMin(t.min):t.est?(enPedido?'Según el tiempo que cotizaste':' · según lo cotizado'):''}${t.a?`<br>Archivo: ${esc(t.a)}`:''}</small></div>
        <div class="imp-fin-b"><button type="button" class="ord-btn ord-btn--main" onclick="impFin('${q.id}','si')">${q.noPack?'Ya está lista':'Pasar a empaque'}</button><button type="button" class="ord-btn" onclick="impFin('${q.id}','mas')">Falta imprimir más</button>${enPedido&&!t.est?`<button type="button" class="ord-btn" onclick="impFin('${q.id}','no')">No era este pedido</button>`:''}</div></div>`;
    }
    const impFinTodos=max=>quotes.filter(q=>q.status==='imprimiendo').map(q=>impFinHTML(q)).filter(Boolean).slice(0,max).join('');

    // ── En Producción: qué tiene cada impresora y cuándo debería terminar (según el tiempo cotizado) ──
    function impEstado(p,ahora=Date.now()){
      const minutos=q=>(q.minutos||0)*(q.cant||1);
      const act=quotes.filter(q=>q.status==='imprimiendo'&&q.impresoraId===p.id),cola=quotes.filter(q=>q.status==='aprobada'&&q.impresoraId===p.id);
      const ini=Math.min(...act.map(q=>Number(q.steps?.imprimiendo)||Infinity)),tot=act.reduce((s,q)=>s+minutos(q),0);
      const fin=isFinite(ini)&&tot>0?ini+tot*6e4:0;
      return {act,cola,fin,pct:fin?Math.max(0,Math.min(100,Math.round((ahora-ini)/(fin-ini)*100))):0};
    }
    const horaFin=t=>{const d=new Date(t),h=d.toLocaleTimeString('es-VE',{hour:'numeric',minute:'2-digit'}).replace(/\s/g,'\u00a0');return today(d)===today()?'hoy a las '+h:fmtFecha(today(d))+' a las '+h;};
    function impProdHTML(){return `<div id="imp-prod">${impProdDentro()}</div>`;}
    function impProdDentro(){
      const l=misImpresoras(),sueltas=vivos().filter(v=>!l.some(p=>vivoDe(p)===v));
      if(!l.length&&!sueltas.length)return '';
      const barra=p=>`<span class="pay-bar" style="display:block;margin-top:6px"><span class="pay-bar-fill" style="display:block;width:${p}%"></span></span>`;
      const fila=(p,v)=>{
        const e=p?impEstado(p):{act:[],cola:[],fin:0},pas=e.fin&&e.fin<Date.now(),en=v&&vivoFresco();
        const ped=e.act.map(q=>esc(q.num)+' · '+esc(qLabel(q))).join('<br>');
        const lin=en?[vivoTexto(v),ped]:[ped||(v?'':'Libre'),!e.act.length?'':e.fin?(pas?'Ya debería haber terminado':'Termina aprox. '+horaFin(e.fin)):'Sin tiempo cotizado',v?'Sin señal de la PC':''];
        if(e.cola.length)lin.push('Después: '+e.cola.map(q=>esc(q.num)).join(', '));
        const pct=en?(typeof v.p==='number'&&v.e!=='libre'?v.p:null):e.fin?e.pct:null;
        return `<div class="hoy-it imp-it" ${e.act[0]?`role="button" onclick="openPedido('${e.act[0].id}')"`:''}><span class="hoy-av"><i class="fa-solid fa-print"></i></span><span class="hoy-tx"><b>${esc(p?p.nombre:v.n||v.m)}${en?` <em class="imp-vivo imp-vivo--${v.e}">En vivo</em>`:''}</b><small>${lin.filter(Boolean).join('<br>')}</small>${pct===null?'':barra(pct)}</span></div>`;
      };
      const est=l.some(p=>!vivoDe(p)||!vivoFresco()),sin=l.length?quotes.filter(q=>q.status==='imprimiendo'&&!impDe(q.impresoraId)).length:0;
      return `<div class="section-label">Tus impresoras</div><div class="hoy-list" style="margin-bottom:8px">${l.map(p=>fila(p,vivoDe(p))).join('')}${sueltas.map(v=>fila(null,v)).join('')}</div>
        <div class="settings-desc" style="margin-bottom:16px">${est?'Donde no dice "En vivo", es un estimado con el tiempo que cotizaste.':'Se actualiza solo, cada minuto más o menos.'}${sin?` Hay ${sin} pedido${sin>1?'s':''} imprimiendo sin impresora elegida: ábrelo${sin>1?'s':''} y elígela en "Editar y cambiar etapa".`:''}</div>`;
    }

    // ═════════ MONITOREO EN VIVO: lo manda un programa en la PC del taller (solo lectura, sin modo LAN) ═════════
    // Por ahora es una prueba de 3dproject. Todo lo que llega se trata como texto ajeno: se valida y se escapa.
    const VIVO_E={imprimiendo:'Imprimiendo',pausada:'En pausa',preparando:'Preparando',ocupada:'Ocupada',libre:'Libre',terminada:'Terminó',apagada:'Apagada o sin internet',detenida:'Se detuvo',nube:'Sin datos de la marca'};
    const vivos=()=>vivo?.lista||[];
    const vivoFresco=()=>!!vivo&&Date.now()-vivo.at<8*6e4;
    // La última impresión que terminó: [segundo en que acabó, minutos que duró o 0 si no se sabe, archivo]
    const leerUltima=u=>Array.isArray(u)&&u[0]>17e8&&u[0]<4e9?{fin:Math.round(u[0])*1000,min:u[1]>0&&u[1]<60000?Math.round(u[1]):0,a:String(u[2]||'').slice(0,60)}:null;
    const leerSeg=t=>t>17e8&&t<4e9?Math.round(t)*1000:0;
    const leerEv=l=>(Array.isArray(l)?l:[]).filter(x=>Array.isArray(x)&&leerSeg(x[0])&&['ini','fin','det','pau','off','on'].includes(x[1])).slice(-8).map(x=>({t:leerSeg(x[0]),q:x[1],n:Math.max(-1,Math.min(99999,Math.round(Number(x[2])||0))),x:String(x[3]||'').slice(0,60)}));
    const leerTemps=l=>(Array.isArray(l)?l:[]).filter(x=>Array.isArray(x)&&x.length===3&&x.every(n=>typeof n==='number'&&isFinite(n)&&n>=0)).slice(-40).map(x=>[x[0],Math.min(500,x[1]),Math.min(200,x[2])]);
    function leerVivo(clave,d){
      let l=[];try{l=JSON.parse(d.datos||'[]');}catch(_){}
      const n=(v,max)=>typeof v==='number'&&isFinite(v)?Math.max(0,Math.min(max,Math.round(v))):undefined;
      l=(Array.isArray(l)?l:[]).filter(v=>v&&/^[a-f0-9]{12}$/.test(v.id)&&VIVO_E[v.e]).slice(0,20)
        .map(v=>({id:v.id,n:String(v.n||'').slice(0,40),m:String(v.m||'').slice(0,40),e:v.e,a:String(v.a||'').slice(0,60),p:n(v.p,100),r:n(v.r,60000),tb:n(v.tb,500),tc:n(v.tc,200),tbo:n(v.tbo,500),tco:n(v.tco,200),tt:n(v.tt,200),c:n(v.c,99999),ct:n(v.ct,99999),v:n(v.v,4),
          u:leerUltima(v.u),vt:n(v.vt,100),cs:leerSeg(v.cs),ev:leerEv(v.ev),h:leerTemps(v.h),o:Array.isArray(v.o)?{t:leerSeg(v.o[0]),p:v.o[1]>=0&&v.o[1]<=100?Math.round(v.o[1]):-1,a:String(v.o[2]||'').slice(0,60)}:null,s:typeof v.s==='number'&&v.s<0&&v.s>-120?Math.round(v.s):undefined,x:/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(v.x)?v.x:'',
          f:(Array.isArray(v.f)?v.f:[]).filter(f=>Array.isArray(f)&&/^[0-9A-F]{6}$/.test(f[0])).slice(0,16).map(f=>({c:'#'+f[0],t:String(f[1]||'').slice(0,12),r:n(f[2],100),on:f[3]===1}))}));
      return {clave,at:Number(d.at)||0,lista:l};
    }
    // La impresora elegida a mano manda; si no, se reconoce por el modelo cuando solo hay una de ese modelo
    function vivoDe(p){
      const l=vivos();if(p.vivo)return l.find(v=>v.id===p.vivo);
      const k=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^anycubic/,''),igual=l.filter(v=>k(p.modelo)&&k(v.m)===k(p.modelo));
      return igual.length===1&&misImpresoras().filter(x=>k(x.modelo)===k(p.modelo)).length===1&&!misImpresoras().some(x=>x.vivo===igual[0].id)?igual[0]:undefined;
    }
    function vivoTexto(v){
      const t=[VIVO_E[v.e]+(v.p!==undefined&&v.e!=='libre'?' '+v.p+' %':'')+(v.a?' · '+esc(v.a):'')];
      if(v.r&&v.e==='imprimiendo')t.push('Faltan '+fmtMin(v.r)+' · termina '+horaFin(vivo.at+v.r*6e4));
      if(v.tb||v.tc)t.push([v.tb?'Boquilla '+v.tb+' °C':'',v.tc?'cama '+v.tc+' °C':''].filter(Boolean).join(' · '));
      return t.join('<br>');
    }
    function pintarVivo(){
      const a=document.getElementById('imp-prod');if(a)a.innerHTML=impProdDentro();
      const c=document.getElementById('imp-panel');if(c)c.innerHTML=impPanelDentro();
      const h=document.getElementById('imp-ahora');if(h){h.innerHTML=impAhoraHTML();const g=document.getElementById('ag-home');if(g)g.innerHTML=agendaHTML();gjVivo();if(document.getElementById('mt'))montaTaller();}
      const m=document.getElementById('gj-mini');if(m){const x=m.scrollLeft;m.innerHTML=gjMini();m.scrollLeft=x;}
      dibujarImp();
      const b=document.getElementById('imp-mon');if(b)b.innerHTML=monDentro();
    }
    let pcAvisada=0;
    setInterval(()=>{
      if(!vivo)return;
      // La PC dejó de mandar datos con algo imprimiendo: se avisa una sola vez
      if(vivo.at&&!vivoFresco()&&pcAvisada!==vivo.at&&Date.now()-vivo.at<36e5&&vivos().some(v=>v.e==='imprimiendo')){pcAvisada=vivo.at;notify('Se perdió la señal del taller','La PC del monitor dejó de enviar datos: puede ser la luz, el internet o que se cerró el programa.','imp-pc');}
      if(!document.hidden)pintarVivo();
    },6e4);
    function subscribeVivo(){
      if(unsubVivo)unsubVivo();
      vivo=null;unsubVivo=null;
      if(ws!==OWNER_WS)return;
      ordenes=[];const w=ws,noOrd=onSnapshot(doc(db,'users',ws,'settings','ordenes'),s=>{if(w===ws){ordenes=leerOrdenes(s.data()?.lista);dibujarImp();}},()=>{});
      const noVivo=onSnapshot(query(collection(db,'monitor'),where('ws','==',ws)),s=>{
        const antes=vivo,d=s.docs.find(x=>!x.id.startsWith('camara'));vivo=d?leerVivo(d.id,d.data()):null;
        // Avisa cuando una impresora que estaba trabajando termina
        if(antes&&vivo)vivos().forEach(v=>{const x=antes.lista.find(o=>o.id===v.id);const p=misImpresoras().find(o=>vivoDe(o)===v),nom=p?p.nombre:v.n||v.m;if(!x||x.e===v.e)return;
          if(v.e==='terminada')notify(nom+' terminó de imprimir',v.a||'Ya puedes retirar la pieza.','imp-'+v.id);
          else if(v.e==='apagada'&&v.o?.p>=0)notify(nom+' se desconectó mientras imprimía','Iba por el '+v.o.p+' %. Puede ser la luz o el internet.','imp-'+v.id);
          else if(x.e==='apagada'&&x.o?.p>=0&&v.e!=='nube')notify(nom+' volvió a conectarse',evTexto(v.ev.filter(o=>o.q==='on').slice(-1)[0])[1]||'Revisa cómo quedó la pieza.','imp-'+v.id);
          else if(v.e==='detenida'||v.e==='pausada')notify(nom+(v.e==='pausada'?' está en pausa':' se detuvo'),v.x?'Código '+v.x+'. Revísala.':v.a||'Revísala.','imp-'+v.id);});
        pintarVivo();
      },()=>{});
      unsubVivo=()=>{noVivo();noOrd();};
    }
    const monHTML=()=>ws===OWNER_WS&&isAdmin()?`<div id="imp-mon" style="margin-top:18px">${monDentro()}</div>`:'';
    function monDentro(){
      const t='<div class="settings-label"><i class="fa-solid fa-tower-broadcast"></i> Monitoreo en vivo (prueba)</div>';
      if(!vivo)return t+'<div class="settings-desc">Muestra aquí el avance real de tus Anycubic, Bambu Lab y Elegoo Centauri, sin modo LAN. Necesita el programa "Monitor de impresoras" abierto en una PC.</div><button class="btn-ghost" style="width:100%" onclick="conectarVivo()"><i class="fa-solid fa-link"></i> Conectar monitoreo</button>';
      return t+`<div class="settings-desc">${!vivo.at?'Esperando al programa de la PC. Pega allí este código:':vivoFresco()?'Conectado: '+vivos().map(v=>esc(v.n||v.m)+' ('+VIVO_E[v.e].toLowerCase()+')').join(', ')+'.':'Sin señal de la PC. Revisa que el programa siga abierto.'}</div>
        <button class="btn-ghost" style="width:100%" onclick="copiarVivo()"><i class="fa-solid fa-copy"></i> Copiar código</button>
        <button class="btn-ghost" style="width:100%;margin-top:8px" onclick="desconectarVivo()"><i class="fa-solid fa-link-slash"></i> Desconectar</button>`;
    }
    window.conectarVivo=async()=>{
      if(ws!==OWNER_WS||!isAdmin()||vivo)return;
      const clave=newToken()+newToken();
      try{await setDoc(doc(db,'monitor',clave),{ws,datos:'[]',at:0});}
      catch(e){showToast(e?.code==='permission-denied'?'Primero publica las reglas nuevas en Firebase':'No se pudo conectar. Revisa tu internet.','err');return;}
      vivo={clave,at:0,lista:[]};pintarVivo();copiarVivo();
    };
    window.copiarVivo=async()=>{
      if(!vivo)return;
      try{await navigator.clipboard.writeText(vivo.clave);showToast('Código copiado: pégalo en el programa de la PC ✓');}
      catch(_){prompt('Copia este código:',vivo.clave);}
    };
    window.desconectarVivo=async()=>{
      if(!vivo||!isAdmin()||!confirm('¿Desconectar el monitoreo? El programa de la PC dejará de enviar datos.'))return;
      try{await deleteDoc(doc(db,'monitor',vivo.clave));vivo=null;pintarVivo();showToast('Monitoreo desconectado');}
      catch(_){showToast('No se pudo desconectar','err');}
    };

    // ═════════ PANEL DE IMPRESORAS: todas a la vez, y el detalle de cada una al tocarla ═════════
    const VEL=['','Silencioso','Normal','Rápido','Máximo'];
    let impAbierta=null;
    // Un solo objeto por máquina, venga de la conexión en vivo o del tiempo cotizado
    function impTodas(){
      const l=misImpresoras(),de=(p,v)=>{
        const s=p?impEstado(p):{act:[],cola:[],fin:0,pct:0},en=!!v&&vivoFresco(),q=s.act[0]||null;
        const e=en?v.e:v?'sinsenal':q?'imprimiendo':'libre',pct=en?(v.e==='terminada'?100:v.p):q&&s.fin&&!v?s.pct:undefined;
        return {id:p?p.id:'v'+v.id,foto:p?.foto,nombre:p?p.nombre:v.n||v.m,modelo:p?p.modelo:v.m,v:en?v:null,ult:v||null,e,q,cola:s.cola,pct,
          pieza:en?(v.a||(q&&v.e!=='libre'?qLabel(q):'')):q?qLabel(q):'',
          fin:en?(v.r&&v.e==='imprimiendo'?vivo.at+v.r*6e4:0):!v&&s.fin||0,falta:en?(v.r||0):!v&&s.fin?Math.max(0,Math.round((s.fin-Date.now())/6e4)):0};
      };
      return [...l.map(p=>de(p,vivoDe(p))),...vivos().filter(v=>!l.some(p=>vivoDe(p)===v)).map(v=>de(null,v))];
    }
    const impEst=i=>i.e==='sinsenal'?'Sin señal':i.e==='apagada'?'Desconectada':i.e==='nube'?'Sin datos':VIVO_E[i.e];
    const impTrabaja=i=>['imprimiendo','pausada','preparando','ocupada'].includes(i.e);
    const impGrupo=i=>impTrabaja(i)?'trabajando':['apagada','sinsenal','nube'].includes(i.e)?'apagadas':'libres';
    const esCubo=m=>/x1|x2|p1|p2|h2|k1|k2|kobra s|centauri|core|q1|q2|plus4|adventurer|guider/i.test(m||'');
    // Colores cargados: los que manda la impresora o, si no está conectada, el de la bobina elegida en el pedido
    const COLORES=[['blanc','#f4f1ea'],['negr','#1d1f20'],['gris','#8b9094'],['plat','#b9bec2'],['roj','#cf2f2b'],['vino','#7c2338'],['naranj','#ee7a24'],['amarill','#f2c62f'],['dorad','#c79a3b'],['verde','#2f8f4e'],['turques','#25a7a5'],['celest','#6bb7e6'],['azul','#2458c4'],['morad','#6b3fa0'],['lila','#a98bd1'],['violet','#6b3fa0'],['rosa','#ee8fb0'],['fucsia','#d6267e'],['marr','#6d4527'],['beige','#dcc6a0'],['piel','#e6b997'],['crema','#f0e3c4']];
    function impColores(i){
      if(i.v?.f.length)return i.v.f;
      const s=i.q?.spoolId&&spools.find(x=>x.id===i.q.spoolId),n=String(s?.name||'').toLowerCase(),c=COLORES.find(c=>n.includes(c[0]));
      return c?[{c:c[1],t:s.name,on:1}]:[];
    }
    // Dibujo de la máquina: la pieza crece con el avance
    function impDibujo(i){
      const cubo=esCubo(i.modelo),p=i.pct===undefined?0:i.pct,alto=Math.round(34*p/100),y=78-alto,c=i.v?.f.find(f=>f.on)?.c||'var(--pieza)';
      return `<svg class="ip-dib" viewBox="0 0 100 100" aria-hidden="true">
        ${cubo?'<rect x="10" y="8" width="80" height="84" rx="9" class="ip-c"/><rect x="18" y="20" width="64" height="62" rx="5" class="ip-h"/>':'<rect x="12" y="84" width="76" height="9" rx="4" class="ip-c"/><path d="M20 86V14h60v72" class="ip-l"/>'}
        <path d="M22 ${Math.max(24,y-13)}h56" class="ip-l ip-l2"/><path d="M45 ${Math.max(18,y-19)}h10v11l-5 6-5-6z" class="ip-b"/>
        <rect x="26" y="78" width="48" height="4" rx="2" class="ip-l ip-m"/>${alto?`<rect x="37" y="${y}" width="26" height="${alto}" rx="2" style="fill:${c}" class="ip-z"/>`:''}</svg>`;
    }
    const impTemp=(ic,n,a,b)=>a===undefined?'':`<span title="${n}"><i class="fa-solid ${ic}" aria-label="${n}"></i> ${a}${b?'/'+b:''} °C</span>`;
    const impNum=i=>i.pct!==undefined&&i.e!=='libre'?`<span class="ip-num"><strong>${i.pct}%</strong>${i.falta?`<small>Falta ${fmtMin(i.falta)}</small>`:''}</span><span class="ip-bar"><i style="width:${i.pct}%"></i></span>`:'';
    function impCarta(i,grande){
      const v=i.v;
      return `<button type="button" class="ip ip--${i.e}${grande?' ip-gde':''}" onclick="abrirImp('${esc(i.id)}')">${impEscena(i)}
        <span class="ip-cu"><span class="ip-top"><b>${esc(i.nombre)}</b><em>${impEst(i)}</em></span>
          <span class="ip-pz">${esc(i.pieza||(i.e==='sinsenal'?'Revisa el programa de la PC':i.e==='apagada'?(i.v?.o?.t?'Sin conexión desde '+horaCorta(i.v.o.t):'Sin conexión')+(i.v?.o?.p>=0?', iba por '+i.v.o.p+' %':''):i.e==='nube'?'La marca no está enviando datos':i.e==='detenida'?'La impresión no terminó':i.e==='ocupada'||i.e==='preparando'?'Trabajando':i.e==='terminada'?'Retira la pieza':'Lista para imprimir'))}</span>
          ${impNum(i)}
          <small class="ip-sub">${[v?.c&&v.ct?`Capa ${v.c}/${v.ct}`:'',i.fin&&i.fin>Date.now()?'Termina '+horaFin(i.fin):'',!v&&i.q?'Estimado':'',v?.x?'Revísala: '+v.x:''].filter(Boolean).join(' · ')}</small>
          ${v&&(v.tb!==undefined||v.f.length)?`<span class="ip-pie">${impTemp('fa-temperature-half','Boquilla',v.tb,v.tbo)}${impTemp('fa-square','Cama',v.tc,v.tco)}<span class="ip-cs">${v.f.map(f=>`<i class="${f.on?'on':''}" style="background:${f.c}" title="${esc(f.t)}"></i>`).join('')}</span></span>`:''}
        </span></button>`;
    }
    // ── Las horas de cada impresora: lo que imprime, lo que sigue y, si se está cotizando, dónde cabe la pieza nueva (min) ──
    function agendaImps(){
      const ya=Date.now(),dur=q=>(q.minutos||0)*(q.cant||1)*6e4;
      return impTodas().map(i=>{
        const b=[];let t=ya,sabe=true;
        if(impTrabaja(i)){if(i.fin>ya){t=i.fin;b.push({a:ya,z:t,k:'ya',n:i.pieza||i.nombre,q:i.q});}else{sabe=false;b.push({a:ya,z:0,k:'ya',n:i.pieza||i.nombre,q:i.q});}}
        for(const q of [...i.cola].filter(q=>q.id!==editingQuote?.id&&dur(q)>0).sort((a,c)=>(a.fechaEntrega||'9999').localeCompare(c.fechaEntrega||'9999'))){if(sabe)b.push({a:t,z:t+dur(q),k:'cola',n:qLabel(q),q});t+=dur(q);}
        return {i,b,libre:t,sabe};
      });
    }
    function agendaHTML(min=0,elegida=''){
      const ya=Date.now(),l=agendaImps();if(!l.length)return '';
      let frase='';
      if(min){
        const fuera=x=>['apagada','sinsenal','detenida','nube'].includes(x.i.e)?1:0,op=l.filter(x=>x.sabe);
        const m=elegida?op.find(x=>x.i.id===elegida):[...op].sort((a,b)=>fuera(a)-fuera(b)||a.libre-b.libre)[0];
        if(m){const z=m.libre+min*6e4;m.b.push({a:m.libre,z,k:'nueva',n:'Esta pieza'});frase=`${m.libre>ya?'Después de lo que tiene, sale':'Si la pones ya, sale'} de ${esc(m.i.nombre)} <b>${horaFin(z)}</b>`;}
        else frase='Esa impresora está ocupada y no dice a qué hora termina.';
      }
      const H=36e5,max=Math.max(ya+8*H,...l.flatMap(x=>x.b.map(b=>b.z))),n=[8,12,24,48,96,168].find(h=>ya+h*H>=max)||Math.ceil((max-ya)/864e5)*24,fin=ya+n*H,x=t=>Math.max(0,Math.min(100,(t-ya)/(fin-ya)*100));
      const et=k=>{const d=new Date(ya+k*n*H/4);return k?n>24?d.toLocaleDateString('es-VE',{weekday:'short',day:'numeric'}).replace(/[.,]/g,''):d.toLocaleTimeString('es-VE',{hour:'numeric'}).replace(/\s/g,' ').replace(/a\. m\./,'am').replace(/p\. m\./,'pm'):'Ahora';};
      const vis=l.sort((a,b)=>b.b.some(q=>q.k==='nueva')-a.b.some(q=>q.k==='nueva')).slice(0,6);
      return `<div class="ag-h"><b>${min?'¿Cuándo la imprimes?':'Tus impresoras por horas'}</b>${min?'':`<button type="button" onclick="setOrdersView('produccion')">Ver cola</button>`}</div><div class="ag-g"><span></span><span class="ag-t">${[0,1,2,3].map(k=>`<i>${et(k)}</i>`).join('')}</span>${vis.map(r=>`<span class="ag-n">${esc(r.i.nombre)}</span><span class="ag-b">${r.b.map(b=>{const w=b.z?x(b.z)-x(b.a):26,s=`left:${x(b.a).toFixed(1)}%;width:${Math.max(w,2).toFixed(1)}%`,d=esc(b.n)+(b.z?', hasta '+horaFin(b.z):'');return b.q?`<button type="button" class="ag-${b.k}${b.z?'':' sin'}" style="${s}" title="${d}" aria-label="${d}" onclick="${min?'void 0':`openPedido('${b.q.id}')`}">${w>24?esc(firstName(b.q.cliente||'')||b.n):''}</button>`:`<span class="ag-${b.k}${b.z?'':' sin'}" style="${s}" title="${d}">${w>24?b.k==='nueva'?'Esta':esc(b.n):''}</span>`;}).join('')||'<em>Libre</em>'}</span>`).join('')}</div>${frase?`<p>${frase}</p>`:''}`;
    }
    // En Inicio: cortes de luz y piezas que ya terminaron (lo que imprime se ve en grande arriba)
    const impAhoraHTML=()=>impCortesHTML()+impFinTodos(3);
    function impPanelHTML(){return `<div id="imp-panel">${impPanelDentro()}</div>`;}
    function impPanelDentro(){
      const l=impTodas(),ord={trabajando:0,libres:1,apagadas:2},n=g=>l.filter(i=>impGrupo(i)===g).length;
      if(!l.length)return '<div class="empty"><i class="fa-solid fa-print" style="font-size:28px;margin-bottom:10px;display:block"></i>Todavía no has agregado impresoras.</div>'+(isAdmin()?'<button class="btn-action" onclick="editImpresora()"><i class="fa-solid fa-plus"></i> Agregar impresora</button>':'');
      const est=l.some(i=>!i.v&&i.q);
      return `<div class="ip-res"><span><b>${n('trabajando')}</b> trabajando</span><span><b>${n('libres')}</b> libres</span><span><b>${n('apagadas')}</b> sin conexión</span></div>
        ${impFinTodos(20)}
        <div class="ip-grid">${l.map((i,k)=>[i,k]).sort((a,b)=>ord[impGrupo(a[0])]-ord[impGrupo(b[0])]||(a[0].falta||1e9)-(b[0].falta||1e9)||a[1]-b[1]).map((x,k)=>impCarta(x[0],k===0&&impTrabaja(x[0]))).join('')}</div>
        <div class="settings-desc" style="margin:12px 0">${vivo?.at?'Último dato: '+(Date.now()-vivo.at<9e4?'hace un momento':'hace '+fmtMin(Math.round((Date.now()-vivo.at)/6e4)))+'.':''}${est?' Donde dice "Estimado" se usa el tiempo que cotizaste, no la máquina.':''}</div>
        ${isAdmin()?`<button class="btn-ghost" style="width:100%" onclick="irAjuste('Mis impresoras')"><i class="fa-solid fa-gear"></i> Agregar o conectar impresoras</button>`:''}`;
    }
    // ── Conexión, temperaturas e historial de cada máquina ──
    const horaCorta=t=>{const d=new Date(t);return (today(d)===today()?'las ':fmtFecha(today(d)).replace(/\.$/,'')+' a las ')+d.toLocaleTimeString('es-VE',{hour:'numeric',minute:'2-digit'}).replace(/\s/g,'\u00a0');};
    // Desde lejos, sin luz y sin internet se ven igual. Se deduce comparando con las demás y con cómo volvió
    function impCon(i){
      const v=i.v;
      if(!v)return i.e==='sinsenal'
        ?{c:'mal',ic:'plug-circle-xmark',t:'Sin señal desde '+(vivo?.at?horaCorta(vivo.at):'hace rato'),s:'La PC del monitor dejó de enviar datos: está apagada, sin luz, sin internet o se cerró el programa.'+(i.ult&&i.ult.e!=='libre'?' Lo último que se vio: '+VIVO_E[i.ult.e].toLowerCase()+(i.ult.p!==undefined?' '+i.ult.p+' %':'')+'.':'')}
        :{c:'gris',ic:'link-slash',t:'Sin monitoreo en vivo',s:'El avance es un estimado con el tiempo que cotizaste.'};
      if(v.e==='nube'&&/elegoo/i.test(v.m))return {c:'med',ic:'wifi',t:'La PC no llega a la impresora',s:'Casi siempre es el VPN de esa PC: apágalo o permite "conexiones LAN" en sus ajustes.'};
      if(v.e==='nube')return {c:'med',ic:'cloud',t:(/bambu/i.test(v.m)?'Bambu Lab':'Anycubic')+' no responde',s:'La nube de la marca no está entregando datos. La impresora puede estar trabajando normal.'};
      if(v.e==='apagada'){
        const o=v.o||{t:0,p:-1,a:''},otras=vivos().filter(x=>x!==v&&x.e!=='nube'),juntas=otras.length&&otras.every(x=>x.e==='apagada'&&x.o?.t&&o.t&&Math.abs(x.o.t-o.t)<6*6e4);
        return {c:'mal',ic:'plug-circle-xmark',t:o.t?'Desconectada desde '+horaCorta(o.t):'Desconectada',
          s:(o.p>=0?'Iba por el '+o.p+' %'+(o.a?' de '+o.a:'')+'. ':'')+(juntas?'Se desconectaron todas casi a la vez: lo más probable es que se fue la luz o el internet del taller.':otras.some(x=>x.e!=='apagada')?'Las demás siguen conectadas, así que es solo esta: está apagada o perdió el wifi.':'Puede estar apagada, sin luz o sin internet.')};
      }
      return {c:'bien',ic:'wifi',t:'Conectada',s:[Date.now()-vivo.at<9e4?'Datos de hace un momento':'Datos de hace '+fmtMin(Math.round((Date.now()-vivo.at)/6e4)),v.cs?'conectada desde '+horaCorta(v.cs):''].filter(Boolean).join(', ')};
    }
    const conHTML=i=>{const c=impCon(i);return `<div class="ip-con ip-con--${c.c}"><i class="fa-solid fa-${c.ic}"></i><span><b>${esc(c.t)}</b><small>${esc(c.s)}</small></span></div>`;};
    function impCortesHTML(){
      return impTodas().filter(i=>(i.v?.e==='apagada'&&i.v.o?.p>=0&&Date.now()-i.v.o.t<864e5)||(i.e==='sinsenal'&&i.ult?.e==='imprimiendo'&&Date.now()-vivo.at<864e5)).slice(0,3)
        .map(i=>`<div class="ip-corte" role="button" tabindex="0" onclick="setOrdersView('impresoras');abrirImp('${esc(i.id)}')"><b>${esc(i.nombre)}</b>${conHTML(i)}</div>`).join('');
    }
    // Reloj de temperatura: arco con lo actual y una marca donde debe llegar
    function impReloj(n,a,b,max){
      if(a===undefined)return '';
      const L=172.8,f=x=>Math.max(0,Math.min(1,x/max)),ang=(150+240*f(b||0))*Math.PI/180;
      const e=b?(a<b-5?'Calentando':a>b+8?'Bajando':'En su punto'):a>50?'Enfriando':'Fría';
      return `<div class="ip-rel ip-rel--${b?(a<b-5?'sube':'ok'):a>50?'baja':'fria'}"><svg viewBox="0 0 100 84" aria-hidden="true"><path d="M14.3 70.6A41.25 41.25 0 1 1 85.7 70.6" class="r0"/><path d="M14.3 70.6A41.25 41.25 0 1 1 85.7 70.6" class="r1" style="stroke-dasharray:${(L*f(a)).toFixed(1)} 400"/>${b?`<circle cx="${(50+41.25*Math.cos(ang)).toFixed(1)}" cy="${(50+41.25*Math.sin(ang)).toFixed(1)}" r="3.6" class="r2"/>`:''}</svg><b>${a}°</b><small>${n}</small><em>${e}${b?' · '+b+'°':''}</em></div>`;
    }
    function impGrafica(h){
      if(h.length<3)return '';
      const x0=h[0][0],x1=h[h.length-1][0],mx=Math.max(60,...h.map(p=>Math.max(p[1],p[2])))*1.08;if(x1<=x0)return '';
      const l=k=>h.map(p=>((p[0]-x0)/(x1-x0)*300).toFixed(1)+','+(88-p[k]/mx*82).toFixed(1)).join(' '),hr=m=>new Date(m*6e4).toLocaleTimeString('es-VE',{hour:'numeric',minute:'2-digit'});
      return `<div class="section-label">Temperatura de la última hora</div><div class="ip-gra"><svg viewBox="0 0 300 92" preserveAspectRatio="none" role="img" aria-label="Boquilla y cama en la última hora"><path d="M0 88H300M0 47H300M0 6H300" class="g0"/><polyline points="${l(1)}" class="g1"/><polyline points="${l(2)}" class="g2"/></svg><div class="ip-gra-p"><span>${hr(x0)}</span><span class="k1">Boquilla</span><span class="k2">Cama</span><span>${hr(x1)}</span></div></div>`;
    }
    // [icono, texto] de cada cosa que pasó
    const evTexto=e=>{
      const de=e?.x&&!['red','luz'].includes(e.x)?' '+e.x:'';
      return !e?['','']:{ini:['play','Empezó'+(de||' una impresión')],fin:['check','Terminó'+(de||' de imprimir')+(e.n>0?', tardó '+fmtMin(e.n):'')],det:['circle-stop','Se detuvo'+de+(e.n>0?' en '+e.n+' %':'')],pau:['pause','En pausa'+(e.n>0?' en '+e.n+' %':'')],
        off:['plug-circle-xmark','Se desconectó'+(e.n>=0?' mientras imprimía, en '+e.n+' %':'')],
        on:['plug-circle-check','Volvió'+(e.n>0?' después de '+fmtMin(e.n):'')+(e.x==='red'?'. Solo falló el internet: siguió imprimiendo':e.x==='luz'?'. Perdió la impresión: probablemente se apagó':'')]}[e.q];
    };
    const impHistoria=v=>v?.ev?.length?`<div class="section-label">Lo que ha pasado</div><div class="ip-his">${[...v.ev].sort((a,b)=>b.t-a.t).map(e=>{const [ic,t]=evTexto(e);return `<div class="ip-his--${e.q}"><i class="fa-solid fa-${ic}"></i><span>${esc(t)}</span><small>${esc(horaCorta(e.t).replace(/^las /,''))}</small></div>`;}).join('')}</div>`:'';
    // ── Render digital: la impresora por dentro, con su calor y sus colores ──
    let rdL=null,rdV=null,rdCarga=false,impTab='';
    function rdEtiquetas(i){
      const e=document.getElementById('rd-e'),p=rdV?.puntos(),v=i.v;if(!e||!p)return;
      const et=(q,izq,n,a)=>a===undefined?'':`<i class="rd-l" style="top:${q[1].toFixed(1)}%;${izq?`left:60px;right:${(100-q[0]).toFixed(1)}%`:`left:${q[0].toFixed(1)}%;right:60px`}"></i><span class="rd-t ${izq?'iz':'de'}" style="top:${q[1].toFixed(1)}%"><b>${a}°</b><small>${n}</small></span>`;
      e.innerHTML=v&&!['apagada','nube'].includes(v.e)?et(p.boquilla,true,'Boquilla',v.tb)+et(p.cama,false,'Cama',v.tc):'';
    }
    function montaRender(i){
      const c=document.getElementById('rd-c');if(!c||rdCarga==='no')return;
      const e={color:okColor(taller.color),...imp3d(i,true)};
      if(rdL){c.prepend(rdL);c.classList.add('ya');rdV.poner(e);rdEtiquetas(i);return;}
      if(rdCarga)return;rdCarga=true;
      carga3d().then(m=>{
        rdCarga=false;const c=document.getElementById('rd-c'),i=impTodas().find(x=>x.id===impAbierta);if(!c||!i||rdL)return;
        const l=document.createElement('canvas');l.className='rd-cv';l.setAttribute('aria-hidden','true');c.prepend(l);
        const v=m.montarImpresora(l,{quieta:sinMov(),alListo(){document.getElementById('rd-c')?.classList.add('ya');},alFallar(){if(rdV===v)rdFuera();}});
        if(!v){l.remove();rdCarga='no';return;}
        rdL=l;rdV=v;v.alMedir=()=>{const x=impTodas().find(x=>x.id===impAbierta);if(x)rdEtiquetas(x);};
        v.poner({color:okColor(taller.color),...imp3d(i,true)});rdEtiquetas(i);
      }).catch(()=>{rdCarga=false;});
    }
    function rdFuera(){rdV?.destruir();rdL?.remove();rdL=rdV=null;document.getElementById('rd-c')?.classList.remove('ya');}
    const rdColores=i=>{const l=impColores(i);return l.length?`<div class="rd-cs">${l.map(f=>`<div class="${f.on?'on':''}"><i style="--c:${f.c}"></i><b>${esc(f.t)}</b><small>${f.on?'En uso':f.r!==undefined?'Queda '+f.r+' %':''}</small></div>`).join('')}</div>`:`<p class="rd-nc">${i.v?'Esta impresora no está enviando los colores cargados.':'Elige la bobina en el pedido para ver aquí su color.'}</p>`;};
    window.abrirImp=id=>{if(impAbierta!==id)rdFuera();impTab=activeTab;impAbierta=id;dibujarImp();document.querySelector('#imp-hoja .hoja-x')?.focus();};
    // ── Cámara en vivo. Anycubic: la PC consigue un permiso corto y este teléfono se conecta directo a la impresora.
    // Elegoo: su video solo existe en el wifi del taller. La PC manda fotos mientras abre un túnel directo de video; si la red no lo deja, siguen las fotos ──
    const CAM_SDK=['https://cdn.jsdelivr.net/npm/agora-rtc-sdk-ng@4.24.10/AgoraRTC_N-production.js','sha384-Fryxcc/iPzIxW4hBocNoKhgrAirY/sADbjunHrckZ2n33q76zjpXZz6tv0qy9Jsc'];
    let cam=null;
    const conCamara=i=>!!i.v&&isAdmin()&&/anycubic|kobra|elegoo/i.test(i.v.m)&&!['apagada','nube'].includes(i.v.e);
    const camSDK=()=>window.AgoraRTC?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');[s.src,s.integrity]=CAM_SDK;s.crossOrigin='anonymous';s.onload=ok;s.onerror=()=>{s.remove();no(new Error('sdk'));};document.head.appendChild(s);});
    const camFicha=async (id,que='camara')=>'camara'+[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(vivo.clave+que+id)))].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,30);
    const camDice=(t,error)=>{const e=document.querySelector('#imp-cam .cam-dice');if(!e)return;e.hidden=!t;e.innerHTML=t?(error?'<i class="fa-solid fa-video-slash"></i>':'<span class="cam-gira"></span>')+`<b>${esc(t)}</b>`+(error?'<button type="button" class="btn-ghost" onclick="verCamara()">Reintentar</button>':''):'';};
    async function camApaga(c){
      if(!c||c.fin)return;c.fin=true;clearTimeout(c.reloj);c.suelta?.();
      if(c.ref)deleteDoc(c.ref).catch(()=>{});c.suelta2?.();(c.refs||[]).forEach(r=>deleteDoc(r).catch(()=>{}));try{c.pc?.close();}catch(_){}
      try{await c.cli?.leave();}catch(_){}
    }
    const CAM_STUN=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}];
    // Video directo entre la PC y este teléfono, cifrado. Por la base de datos solo pasa el saludo, en fichas que se borran
    async function camTunel(c,i,sigue,error){
      if(!window.RTCPeerConnection)return;
      const g=doc(db,'monitor',await camFicha(i.v.id,'video'));c.refs=[g];
      await deleteDoc(g).catch(()=>{});if(!sigue())return;
      await setDoc(g,{ws,datos:'[]',at:0});
      c.suelta2=onSnapshot(g,async s=>{
        let d;try{d=JSON.parse(s.data()?.datos||'[]');}catch(_){return;}
        if(d.e!=='oferta'||c.pc||!sigue()||!/^[a-f0-9]{24}$/.test(d.n)||typeof d.s!=='string')return;
        try{
          const pc=c.pc=new RTCPeerConnection({iceServers:CAM_STUN});
          pc.ontrack=e=>{
            const v=document.createElement('video'),z=document.getElementById('cam-video');if(!z||!sigue())return;
            v.muted=true;v.autoplay=true;v.playsInline=true;v.style.cssText='position:absolute;inset:0;opacity:0';v.srcObject=new MediaStream([e.track]);z.appendChild(v);
            v.onplaying=()=>{
              if(!sigue()||c.video)return;c.video=true;clearTimeout(c.reloj);v.style.cssText='';
              z.innerHTML='';z.appendChild(v);v.play().catch(()=>{});z.insertAdjacentHTML('beforeend','<small class="cam-hora">Video en vivo</small>');camDice('');
              [c.ref,...c.refs].forEach(r=>r&&deleteDoc(r).catch(()=>{}));
            };
            v.play().catch(()=>{});
          };
          const corto=()=>{if(c.video&&sigue())error('Se cortó el video. Toca Reintentar para seguir viendo.');};
          pc.ondatachannel=e=>{e.channel.onclose=corto;};
          pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))corto();};
          await pc.setRemoteDescription({type:'offer',sdp:d.s});
          await pc.setLocalDescription(await pc.createAnswer());
          await Promise.race([new Promise(r=>setTimeout(r,4e3)),new Promise(r=>{const m=()=>pc.iceGatheringState==='complete'&&r();pc.onicegatheringstatechange=m;m();})]);
          if(!sigue())return;
          const h=doc(db,'monitor',await camFicha(i.v.id+d.n,'resp'));c.refs.push(h);
          await setDoc(h,{ws,datos:'[]',at:0});if(!sigue()){deleteDoc(h).catch(()=>{});return;}
          await updateDoc(h,{datos:JSON.stringify({s:pc.localDescription.sdp}),at:Date.now()});
        }catch(_){}
      },()=>{});
    }
    window.cerrarCamara=()=>{const c=cam;cam=null;document.getElementById('imp-cam')?.remove();camApaga(c);};
    window.verCamara=async id=>{
      id=id||cam?.id;const i=impTodas().find(x=>x.id===id);
      if(!i||!vivo||!conCamara(i)){cerrarCamara();showToast('La impresora no está conectada en este momento','err');return;}
      cerrarCamara();
      const c=cam={id,fin:false},sigue=()=>cam===c&&!c.fin,error=t=>{if(sigue()){camDice(t,true);camApaga(c);}};
      const h=document.createElement('div');h.id='imp-cam';h.setAttribute('role','dialog');h.setAttribute('aria-modal','true');h.setAttribute('aria-label','Cámara de '+i.nombre);
      h.innerHTML=`<div class="cam-h"><span><b>${esc(i.nombre)}</b><small>${esc(i.pieza||impEst(i).replace(/<[^>]+>/g,''))}</small></span><button type="button" class="hoja-x" onclick="cerrarCamara()" aria-label="Cerrar cámara"><i class="fa-solid fa-xmark"></i></button></div><div class="cam-v"><div id="cam-video"></div><div class="cam-dice" role="status"></div></div>`;
      document.body.appendChild(h);camDice('Encendiendo la cámara…');
      // Aparte de pedir permiso, si nadie contesta es que la PC tiene el programa cerrado o la versión anterior
      const espera=(t,s)=>{clearTimeout(c.reloj);c.reloj=setTimeout(()=>error(t),s*1e3);};let paso='pc';
      espera('La PC del monitor no respondió. En esa PC, cierra la ventana ABRIR MONITOR y ábrela de nuevo.',35);
      try{
        c.ref=doc(db,'monitor',await camFicha(i.v.id));
        await deleteDoc(c.ref).catch(()=>{});if(!sigue())return;
        if(/elegoo/i.test(i.v.m))await camTunel(c,i,sigue,error).catch(()=>{});
        if(!sigue())return;
        await setDoc(c.ref,{ws,datos:'[]',at:0});
        if(/elegoo/i.test(i.v.m)){
          const quita=c.suelta=onSnapshot(c.ref,s=>{
            if(!sigue())return quita?.();if(c.video)return;
            let d;try{d=JSON.parse(s.data()?.datos||'[]');}catch(_){return;}
            if(d.e==='buscando'){camDice('La PC respondió. Pidiendo la imagen a la impresora…');espera('La impresora no mandó imagen. Reintenta en un momento.',40);}
            else if(d.e==='foto'&&/^[A-Za-z0-9+/=]{100,30000}$/.test(d.j||'')){
              const v=document.getElementById('cam-video');if(!v)return;
              if(v.firstElementChild?.tagName!=='IMG')v.insertAdjacentHTML('afterbegin',`<img alt="Cámara de ${esc(i.nombre)}"/><small class="cam-hora"></small>`);
              v.firstElementChild.src='data:image/jpeg;base64,'+d.j;v.children[1].textContent='Foto de las '+new Date().toLocaleTimeString('es-VE');
              camDice('');espera('Dejaron de llegar fotos. Puede ser el internet del taller o que se cerró el programa de la PC.',25);
            }
            else if(d.e==='fin')error('La cámara se apaga sola a los 3 minutos para no gastar internet.');
            else if(d.e==='no')error('La impresora dice que no tiene cámara conectada.');
            else if(d.e==='fallo')error('La impresora no dio la imagen. Cierra su cámara en otros programas y reintenta.');
          },()=>error('No se pudo abrir la cámara. Revisa tu internet.'));
          return;
        }
        const [p]=await Promise.all([new Promise((ok,no)=>{c.suelta=onSnapshot(c.ref,s=>{let d;try{d=JSON.parse(s.data()?.datos||'[]');}catch(_){return;}if(d.e==='buscando'&&paso==='pc'){paso='nube';camDice('La PC respondió. Pidiendo el video a Anycubic…');espera('Anycubic tardó demasiado en dar el video. Reintenta en un momento.',45);}else if(d.e==='ok')ok(d);else if(d.e==='no')no(new Error('no'));else if(d.e==='fallo')no(new Error('fallo'));},no);}),camSDK()]);
        c.suelta();deleteDoc(c.ref).catch(()=>{});
        if(!sigue())return;
        paso='video';camDice('Conectando con la impresora…');espera('Anycubic dio el permiso, pero la impresora no mandó video. Mira si su cámara está activada en la app de Anycubic.',30);
        AgoraRTC.setLogLevel(4);
        const cli=c.cli=AgoraRTC.createClient({mode:'live',codec:'h264',role:'audience'});
        if(p.clave)cli.setEncryptionConfig(p.modo||'aes-128-gcm2',p.clave,Uint8Array.from(atob(p.sal),x=>x.charCodeAt(0)));
        cli.on('user-published',async(u,m)=>{
          if(m!=='video')return;
          try{await cli.subscribe(u,m);if(!sigue())return;clearTimeout(c.reloj);u.videoTrack.play('cam-video',{fit:'contain'});camDice('');}catch(_){error('No se pudo abrir el video.');}
        });
        cli.on('user-unpublished',(u,m)=>{if(m==='video'&&sigue())error('La impresora dejó de enviar video.');});
        await cli.join(p.app,p.canal,p.pase,p.uid);
      }catch(e){error(e?.message==='no'?'Esta impresora no entrega video por la nube de Anycubic.':e?.message==='sdk'?'No se pudo cargar el video. Revisa tu internet.':e?.code==='permission-denied'?'Tu cuenta no puede abrir la cámara.':paso==='video'?'El servidor de video no dejó entrar'+(e?.code?' ('+e.code+')':'')+'. Mándale una captura de esto a quien te ayuda con la app.':'Anycubic no abrió la cámara. Cierra su app si la tienes abierta y reintenta.');}
    };
    // ── Órdenes (Anycubic): pausar, reanudar y cancelar. Solo valen en el momento: la PC contesta con un número de un solo uso ──
    const ORD={pausar:['Pausar','pause',['imprimiendo'],'quedó en pausa','¿Pausar la impresión?'],
      reanudar:['Reanudar','play',['pausada'],'sigue imprimiendo','¿Reanudar la impresión? Revisa por la cámara que la pieza esté bien pegada.'],
      cancelar:['Cancelar impresión','stop',['imprimiendo','pausada','preparando'],'canceló la impresión','¿Cancelar la impresión? La pieza se pierde y no se puede continuar después.']};
    let orden=null,ordenes=[];
    const conOrden=(i,q)=>!!i?.v&&isAdmin()&&vivoFresco()&&/anycubic|kobra/i.test(i.v.m)&&ORD[q][2].includes(i.v.e);
    function ordHTML(i){
      const o=orden?.id===i.id?orden:null;
      if(o&&!o.fin)return `<div class="rd-o"><p role="status"><span class="cam-gira"></span>${esc(o.txt)}</p></div>`;
      const b=Object.keys(ORD).filter(q=>conOrden(i,q)).map(q=>`<button type="button" class="rd-o--${q}" onclick="ordenar('${esc(i.id)}','${q}')"${orden&&!orden.fin?' disabled':''}><i class="fa-solid fa-${ORD[q][1]}"></i> ${ORD[q][0]}</button>`).join('');
      return o||b?`<div class="rd-o">${o?`<p role="status" class="${o.ok?'':'mal'}">${esc(o.txt)}</p>`:''}${b}</div>`:'';
    }
    const ordHistoria=i=>{const l=ordenes.filter(o=>o.imp===i.v?.id).slice(0,6);return l.length?`<div class="section-label">Órdenes desde la app</div><div class="ip-his">${l.map(o=>`<div><i class="fa-solid fa-${ORD[o.q][1]}"></i><span>${esc(ORD[o.q][0]+(o.a?' '+o.a:'')+' · '+o.quien+(o.r==='hecho'?'':o.r==='no'?' (no se hizo)':' (sin confirmar)'))}</span><small>${esc(horaCorta(o.t).replace(/^las /,''))}</small></div>`).join('')}</div>`:'';};
    const leerOrdenes=l=>(Array.isArray(l)?l:[]).filter(o=>o&&Object.hasOwn(ORD,o.q)&&o.t>17e11).slice(0,40).map(o=>({t:Number(o.t),q:o.q,imp:String(o.imp||''),a:String(o.a||'').slice(0,60),quien:String(o.quien||'').slice(0,60),r:String(o.r||'')}));
    window.ordenar=async(id,q)=>{
      const i=impTodas().find(x=>x.id===id);
      if(!Object.hasOwn(ORD,q)||!vivo||(orden&&!orden.fin))return;
      if(!conOrden(i,q)){showToast('La impresora ya no está en ese estado','err');return;}
      if(!confirm(`${ORD[q][4]}\n\n${i.nombre}${i.v.a?' · '+i.v.a:''}`))return;
      const v=i.v,o=orden={id,q,fin:false,txt:'Hablando con la PC del monitor…'},refs=[];let reloj,suelta=()=>{},mandada=false;
      const dice=t=>{o.txt=t;dibujarImp();};
      // Pone una ficha y espera a que la PC conteste algo que sirva
      const pedir=(nombre,seg,lee)=>new Promise((ok,no)=>{
        const ref=doc(db,'monitor',nombre);refs.push(ref);
        const plazo=s=>{clearTimeout(reloj);reloj=setTimeout(()=>no(new Error('tarde')),s*1e3);};plazo(seg);
        (async()=>{
          await deleteDoc(ref).catch(()=>{});if(o.tarde)return;
          await setDoc(ref,{ws,datos:'[]',at:0});
          suelta();suelta=onSnapshot(ref,s=>{let d;try{d=JSON.parse(s.data()?.datos||'[]');}catch(_){return;}const r=lee(d,plazo);if(r)ok(r);},no);
        })().catch(no);
      });
      let r='',t='';
      try{
        const p=await pedir(await camFicha(v.id,'orden'),40,d=>['lista','fallo'].includes(d.e)&&d);
        if(p.e==='fallo'){r='no';t='Anycubic no respondió. No se hizo nada; reintenta en un momento.';}
        else if(!/^[a-f0-9]{24}$/.test(p.n)||!ORD[q][2].includes(p.s)||String(p.a||'')!==v.a){r='no';t='La impresora cambió desde el último dato. No se hizo nada; revisa cómo está.';}
        else{
          dice('Mandando la orden a la impresora…');mandada=true;
          const f=await pedir(await camFicha(v.id+p.n,q),30,(d,plazo)=>{if(d.e==='recibida'){o.recibida=true;plazo(75);dice('La PC la recibió. Esperando a la impresora…');}return ['hecho','enviada','cambio','no','duda'].includes(d.e)&&d;});
          r=f.e==='cambio'?'no':f.e;
          t={hecho:`Listo: ${i.nombre} ${ORD[q][3]}.`,enviada:'Anycubic aceptó la orden, pero la impresora no la ha confirmado. Mírala por la cámara.',cambio:'La impresora cambió justo antes. No se hizo nada.',no:'Anycubic no aceptó la orden. No se hizo nada.',duda:'Se cortó la conexión y no se sabe si la orden llegó. Mira la impresora antes de repetirla.'}[f.e];
        }
      }catch(e){
        r=mandada?'duda':'no';
        t=e?.code==='permission-denied'?'Tu cuenta no puede dar órdenes a la impresora.':mandada?'No se sabe si la orden llegó. Mira la impresora antes de repetirla.':e?.message==='tarde'?'La PC del monitor no respondió y no se hizo nada. En esa PC, cierra ABRIR MONITOR y ábrelo de nuevo.':'No se pudo mandar la orden. Revisa tu internet.';
      }
      o.tarde=true;clearTimeout(reloj);suelta();refs.forEach(x=>deleteDoc(x).catch(()=>{}));
      Object.assign(o,{fin:true,ok:r==='hecho',txt:t});dibujarImp();if(impAbierta!==id)showToast(t,o.ok?undefined:'err');
      if(mandada){ordenes=[{t:Date.now(),q,imp:v.id,a:v.a,quien:miNombre()||currentUser?.email||'Alguien del equipo',r},...ordenes].slice(0,40);setDoc(doc(db,'users',ws,'settings','ordenes'),{lista:ordenes}).catch(()=>{});dibujarImp();}
      setTimeout(()=>{if(orden===o){orden=null;dibujarImp();}},3e4);
    };
    // Al salir de la app se corta, para no gastar tus datos
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&cam)cerrarCamara();});
    window.cerrarImp=()=>{impAbierta=null;rdFuera();document.getElementById('imp-hoja')?.remove();};
    document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(cam)cerrarCamara();else if(impAbierta)cerrarImp();});
    function dibujarImp(){
      if(!impAbierta)return;
      const i=impTodas().find(x=>x.id===impAbierta);let h=document.getElementById('imp-hoja');
      if(!i||activeTab!==impTab){cerrarImp();return;}
      if(!h){h=document.createElement('div');h.id='imp-hoja';h.className='hoja-fondo';h.addEventListener('click',e=>{if(e.target===h)cerrarImp();});document.body.appendChild(h);}
      const v=i.v,y=h.firstElementChild?.scrollTop||0,d=(n,t)=>t?`<div><small>${n}</small><b>${t}</b></div>`:'',rel=v?impReloj('Boquilla',v.tb,v.tbo,300)+impReloj('Cama',v.tc,v.tco,120)+impReloj('Cámara',v.tt,0,70):'';
      const datos=[d('Capa',v?.c&&v.ct?v.c+' de '+v.ct:''),d('Velocidad',v?.v?VEL[v.v]:''),d('Ventilador',v?.vt?v.vt+' %':''),d('Señal wifi',v?.s?(v.s>-60?'Buena':v.s>-75?'Regular':'Débil'):'')].join('');
      h.innerHTML=`<div class="hoja" role="dialog" aria-modal="true" aria-label="${esc(i.nombre)}">
        <div class="hoja-h"><span class="imp-av rd-foto">${impEscena(i)}</span><div class="ped-t" style="flex:1;min-width:0"><b>${esc(i.nombre)}</b><small style="display:block;color:var(--text2)">${esc(i.modelo||'')}</small></div><button type="button" class="hoja-x" onclick="cerrarImp()" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button></div>
        <div class="rd rd--${i.e}">
          <div class="rd-h"><em>${impEst(i)}</em>${conCamara(i)?`<button type="button" class="ip-ver" onclick="verCamara('${esc(i.id)}')"><i class="fa-solid fa-video"></i> Ver cámara</button>`:''}</div>
          <div class="rd-c" id="rd-c"><div class="rd-e" id="rd-e"></div></div>
          <div class="rd-b"><b>${esc(i.pieza||(impTrabaja(i)?'Pieza en curso':'Sin trabajo'))}</b>${impNum(i)}
          ${i.fin&&i.fin>Date.now()?`<small>Termina ${horaFin(i.fin)}${v?'':' (estimado)'}</small>`:''}${v?.x?`<small>Código de aviso ${v.x}: míralo en la pantalla de la impresora.</small>`:''}</div>
          ${ordHTML(i)}
          ${rdColores(i)}
        </div>
        ${conHTML(i)}
        ${rel?`<div class="section-label">Temperatura ahora</div><div class="ip-rels">${rel}</div>`:''}${v?impGrafica(v.h):''}
        ${datos?`<div class="section-label">Estado</div><div class="hoja-dos">${datos}</div>`:''}
        ${i.q||i.cola.length?`<div class="section-label">Pedidos en esta impresora</div><div class="hoy-list">${[i.q,...i.cola].filter(Boolean).map((q,k)=>`<div class="hoy-it" role="button" tabindex="0" onclick="cerrarImp();openPedido('${q.id}')"><span class="hoy-tx"><b>${esc(q.num)} · ${esc(q.cliente||'')}</b><small>${k===0&&i.q?'Imprimiendo':'Después'} · ${esc(qLabel(q))}</small></span></div>`).join('')}</div>`:''}
        ${ordHistoria(i)}${impHistoria(v||i.ult)}
      </div>`;
      h.firstElementChild.scrollTop=y;
      montaRender(i);
    }
