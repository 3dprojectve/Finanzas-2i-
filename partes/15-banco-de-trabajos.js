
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
