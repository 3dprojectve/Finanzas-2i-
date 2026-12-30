    // ── 2) Guardar cotización y convertirla en pedido ──
    function setEditing(e){
      editingQuote=e;
      try{e?localStorage.setItem('3dp-editing',JSON.stringify(e)):localStorage.removeItem('3dp-editing');}catch(_){}
    }
    function editingBanner(){
      return editingQuote
        ?`<div class="edit-banner"><i class="fa-solid fa-pen"></i><span>Editando <strong>${esc(editingQuote.num)}</strong>. ${(()=>{const c=findQ(editingQuote.id);return c&&isWon(c)?'Es un pedido ya confirmado: los cambios se aplican cuando tocas Guardar.':'Los cambios se guardan sobre esa cotización.';})()}</span></div>`
        :'';
    }
    // Guardado automático: al salir del cotizador (otra pestaña, cerrar o minimizar la app) la cotización
    // en curso queda en Pedidos como borrador. Solo crea o actualiza borradores: una cotización ya enviada
    // o confirmada no se cambia sola, esa se guarda con el botón.
    function autoSaveQuote(){
      if(!quoteDirty||!ws||!currentUser||!canWrite()||!document.getElementById('q-horas'))return;
      if(editingQuote){
        const cur=findQ(editingQuote.id);
        if(!cur||isWon(cur))return;
      }else{
        // Para no llenar Pedidos de borradores vacíos, hace falta al menos el cliente o el nombre de la pieza
        const g=id=>(document.getElementById(id)?.value||'').trim();
        if(!quoteItems.length&&!g('q-cliente')&&(!g('q-pieza')||g('q-pieza')==='Pieza Personalizada'))return;
      }
      saveQuote(true);
    }
    let creandoCot=false;
    async function nuevoNumero(){
      const local=quotes.reduce((mx,q)=>Math.max(mx,parseInt(String(q.num||'').replace(/\D/g,''))||0),0);
      const ref=doc(db,'users',ws,'settings','contador');
      try{
        return await Promise.race([
          runTransaction(db,async t=>{const s=await t.get(ref);const n=Math.max(s.exists()?(Number(s.data().cot)||0):0,local)+1;t.set(ref,{cot:n},{merge:true});return n;}),
          new Promise((_,no)=>setTimeout(()=>no(new Error('sin respuesta')),5000))]);
      }catch(_){return local+1;}
    }
    window.saveQuote=async auto=>{
      auto=auto===true;
      if(!canWrite()){if(!auto)showToast(roMsg(),'err');return;}
      calcQuote();
      const L=window.lastQuote,P=allPieces();
      if(!L||!P.length||!(L.precioUSD>0)){if(!auto)showToast('Completa la cotización antes de guardarla','err');return;}
      const g=id=>(document.getElementById(id)?.value||'').trim();
      const sum=f=>P.reduce((s,i)=>s+f(i),0);
      const multi=P.length>1,c=P[P.length-1];
      const gTot=sum(i=>i.gramos*i.cant),mTot=sum(i=>i.minutos*i.cant);
      // Una sola pieza: se guarda igual que siempre. Varias: totales con cant = 1 y el detalle en items.
      const data={
        cliente:g('q-cliente')||'Cliente particular',telefono:g('q-telefono'),detalle:g('q-detalle').slice(0,400),
        pieza:multi?P.length+' piezas':c.pieza,cant:multi?1:c.cant,
        material:multi?[...new Set(P.map(i=>i.material))].join(' / '):c.material,
        gramos:multi?r2(gTot):c.gramos,minutos:multi?mTot:c.minutos,
        costoUnit:multi?r2(sum(i=>i.costoUnit*i.cant)):c.costoUnit,
        precioUSD:multi?r2(sum(i=>i.precioUSD*i.cant)):c.precioUSD,
        refUnit:L.div?(multi?r2(sum(i=>i.precioUSD*i.cant)):c.precioUSD):(multi?r2(sum(i=>itemRef(i)*i.cant)):itemRef(c)),refFix:multi?0:(c.refFix||0),div:!!L.div,ads:!!L.ads,
        bcvRate:bcvRate||0,cobroRate:cobroRate()||0,
        errPct:multi?(gTot>0?r2(sum(i=>i.errPct*i.gramos*i.cant)/gTot):0):c.errPct,
        amort:multi?(mTot>0?sum(i=>i.amort*i.minutos*i.cant)/mTot:0):c.amort,
        costMat:multi?(gTot>0?sum(i=>i.costMat*i.gramos*i.cant)/gTot:0):c.costMat,
        colchon:r2(sum(i=>i.colchon||0)),   // $ ya cobrados de más por fallas (material + máquina)
        spoolId:multi?'':c.spoolId,dims:multi?'':(c.dims||''),items:multi?P:[],
        impresoraId:P.every(i=>(i.impresoraId||'')===(c.impresoraId||''))?(c.impresoraId||''):'',
        noPack:!!L.noPack,envio:!!L.envio,fechaEntrega:L.fecha||'',validDays:L.validez,validUntil:Date.now()+L.validez*864e5,
        draft:quoteDraft||{},updatedAt:serverTimestamp()
      };
      // Editar un pedido YA CONFIRMADO: se conserva lo cobrado, el precio pactado si no cambió, y se ajusta el filamento
      const prev=editingQuote&&findQ(editingQuote.id);
      let spoolDelta=null;
      if(prev&&isWon(prev)){
        if(auto)return;
        if(!confirm(prev.num+' ya está confirmado. ¿Guardar los cambios?'+(prev.track?' El cliente verá el pedido actualizado en su enlace.':'')))return;
        // mismo precio y cantidad: se respeta el precio que se congeló al confirmar (no se recalcula con la tasa de hoy)
        if(data.cant===(prev.cant||1)&&r2(data.precioUSD)===r2(prev.precioUSD||0)&&prev.refUnit>0)data.refUnit=prev.refUnit;
        data.bcvRate=prev.bcvRate||data.bcvRate;
        // lo ya cobrado se mantiene en dinero; cambia solo el porcentaje
        data.paidFrac=cobradoCon(prev,{...prev,...data});
        // filamento: se devuelve lo descontado antes y se descuenta lo nuevo
        const use={};
        P.forEach(i=>{if(i.spoolId&&spools.some(s=>s.id===i.spoolId))use[i.spoolId]=r2((use[i.spoolId]||0)+(i.gramos||0)*(i.cant||1)*(1+(i.errPct||0)/100));});
        const old={};
        (prev.spoolUse||[]).forEach(u=>{old[u.id]=(old[u.id]||0)+u.g;});
        if(prev.spoolUsed&&prev.spoolId)old[prev.spoolId]=(old[prev.spoolId]||0)+prev.spoolUsed;
        spoolDelta={};
        new Set([...Object.keys(use),...Object.keys(old)]).forEach(id=>{const d=r2((old[id]||0)-(use[id]||0));if(d)spoolDelta[id]=d;});
        data.spoolUse=Object.entries(use).map(([id,g])=>({id,g}));data.spoolUsed=0;
      }
      const wasNew=!editingQuote;
      try{
        let p;
        if(editingQuote){
          p=updateDoc(qDoc(editingQuote.id),data);
        }else{
          // Mientras se pide el número, otro guardado no crea una segunda cotización
          if(creandoCot){if(!auto)showToast('Guardando…');return;}
          creandoCot=true;
          let n;try{n=await nuevoNumero();}finally{creandoCot=false;}
          if(editingQuote)return; // otro guardado ya la creó mientras tanto
          const num='COT-'+String(n).padStart(4,'0');
          const ref=doc(collection(db,'users',ws,'quotes'));
          setEditing({id:ref.id,num});
          p=setDoc(ref,{...data,num,status:'borrador',paidFrac:0,createdAt:serverTimestamp(),by:currentUser.email||''});
          const b=document.getElementById('edit-banner-slot');if(b)b.innerHTML=editingBanner();
        }
        setDirty(false);
        if(auto){
          // No se espera la respuesta: sin señal queda en cola y sube sola al volver la conexión
          p.catch(()=>{setDirty(true);if(wasNew)setEditing(null);});
          showToast(wasNew||(prev&&(prev.status||'borrador')==='borrador')?editingQuote.num+' guardada en borradores ✓':editingQuote.num+' actualizada ✓');
          return;
        }
        await p;
        if(spoolDelta)Object.entries(spoolDelta).forEach(([id,d])=>updateDoc(sDoc(id),{restante:increment(d)}).catch(()=>{}));
        if(!wasNew){
          const cur=findQ(editingQuote.id);
          if(cur?.track)pushTrack({...cur,...data});
        }
        showToast(wasNew?editingQuote.num+' guardada en Pedidos ✓':editingQuote.num+' actualizada ✓');
      }catch(_){
        setDirty(true);if(wasNew)setEditing(null);
        if(!auto)showToast('No se pudo guardar la cotización','err');
      }
    };
    window.pdfQuote=id=>{const q=findQ(id);if(q)generatePDF(true,q);};
    window.editQuote=id=>{
      const q=findQ(id);if(!q)return;
      // Con varias piezas: la última vuelve al formulario y las demás a la lista
      setItems(isMulti(q)?q.items.slice(0,-1):[]);
      setDraft(q.draft&&Object.keys(q.draft).length?q.draft:null);
      setEditing({id:q.id,num:q.num});
      setDirty(false);
      goTab('cotizador');
    };
    // Repetir: una cotización nueva con las mismas piezas y los costos de hoy. El pedido original no se toca
    window.repetirPedido=id=>{
      const q=findQ(id);if(!q)return;
      if(!canWrite()){showToast(roMsg(),'err');return;}
      const desc=!!(q.premio||q.referido);let aMano=false;
      const base=isMulti(q)?q.items:[q];
      const pon=i=>{
        const m=i.minutos||0,o=i.draft&&Object.keys(i.draft).length?{...i.draft}:{'q-pieza':i.pieza||'','q-cant':String(i.cant||1),'q-gramos':nv(i.gramos||0),'q-horas':String(Math.floor(m/60)),'q-minutos':String(Math.round(m%60)),'q-material':String(i.material||'PLA').split(' / ')[0]};
        SHARED_FIELDS.forEach(k=>delete o[k]);
        // Lo que cuesta hoy, no lo que costaba aquel día
        ['q-mano','q-emp-costo','q-error','x-argolla-precio','x-nfc-precio','x-pintura-costo'].forEach(k=>delete o[k]);
        const s=spools.find(x=>x.id===o['q-spool']),p=impDe(o['q-impresora']);
        if(!s)delete o['q-spool'];if(!p)delete o['q-impresora'];
        o['q-costoMat']=Number(s&&s.peso>0?s.costo/s.peso*1000:cotizCfg.matPrices?.[o['q-material']]??cotizCfg.costoMat).toFixed(2);
        o['q-amort']=nv(p?p.hora:cotizCfg.amort);
        // El premio o el descuento por recomendado era solo para aquel pedido
        if(desc)delete o['q-manual'];else if(pn(o['q-manual'])>0)aMano=true;
        return {...o,...com};
      };
      const com={};
      ['q-modo','q-noempaque','q-entrega','q-divisas','q-detalle'].forEach(k=>{if(q.draft&&k in q.draft)com[k]=q.draft[k];});
      Object.assign(com,{'q-cliente':/^cliente particular$/i.test(q.cliente||'')?'':q.cliente||'','q-telefono':q.telefono||'','q-detalle':q.detalle||'','q-entrega':!!q.envio,'q-noempaque':!!q.noPack,'q-divisas':!!q.div});
      setItems([]);setEditing(null);
      // Cada pieza pasa por el formulario para que su precio salga con las cuentas de hoy
      base.forEach((i,k)=>{
        setDraft(pon(i));
        if(k)renderCotizador();else goTab('cotizador');
        if(k<base.length-1)setItems([...quoteItems,currentItem()||i]);
      });
      if(base.length>1)renderCotizador();
      irPaso(1);setDirty(true);
      showToast('Copia de '+q.num+' con los costos de hoy. '+(aMano?'El precio lo habías puesto a mano: revísalo.':desc?'Sin el descuento de aquella vez.':'Revísala y guárdala.'));
    };
    // bobinas: {id: gramos que se suman o restan}. Se guardan junto con el pedido: o pasa todo o no pasa nada
    async function qUpdate(id,patch,okMsg,bobinas){
      if(!canWrite()){showToast(roMsg(),'err');return false;}
      try{
        const b=writeBatch(db);
        b.update(qDoc(id),{...patch,updatedAt:serverTimestamp()});
        Object.entries(bobinas||{}).forEach(([sid,g])=>{if(g&&spools.some(s=>s.id===sid))b.update(sDoc(sid),{restante:increment(g)});});
        await b.commit();if(okMsg)showToast(okMsg);return true;}
      catch(_){showToast('No se pudo actualizar el pedido','err');return false;}
    }
    const cambiando=new Set(); // pedidos cuyo cambio de etapa se está guardando
    window.setQuoteStatus=async(id,st,extra)=>{
      const q=findQ(id);if(!q)return;
      if(!canWrite()){showToast(roMsg(),'err');return;}
      if(cambiando.has(id))return; // segundo toque mientras se guarda el primero
      if(st==='imprimiendo'&&!extra&&!impDe(q.impresoraId)){
        const l=misImpresoras();
        if(l.length===1)extra={impresoraId:l[0].id};else if(l.length){elegirImp(q);return;}
      }
      const patch={status:st,...(extra||{})},bobinas={};
      // Al salir de impresión queda anotado cuánto tardó la máquina
      if(q.status==='imprimiendo'&&['empacando','lista'].includes(st)){
        const t=impTermino(q);
        if(t&&!t.est)patch.impReal=impSuma(q,t);else if(q.impReal)patch.impReal={...q.impReal,parcial:true};
      }
      if(st==='rechazada'){
        const m=prompt('¿Por qué se perdió '+q.num+'?\n1 · Precio alto\n2 · No respondió\n3 · Tiempo de entrega\n4 · Compró en otro lado\n5 · Otro\n\nEscribe el número o el motivo:','2');
        if(m===null)return;
        const M={'1':'Precio alto','2':'No respondió','3':'Tiempo de entrega','4':'Compró en otro lado','5':'Otro'};
        patch.motivo=M[m.trim()]||m.trim().slice(0,60)||'Otro';
      }
      const approving=st==='aprobada'&&!isWon(q);
      if(approving){
        if(isExpired(q)&&!confirm(q.num+' venció el '+fmtD(q.validUntil)+'. ¿Confirmarla igual con los precios de hoy?'))return;
        // Al aprobar se congela el precio y se descuenta el filamento de cada bobina usada
        patch.refUnit=qRef(q);patch.bcvRate=bcvRate||q.bcvRate||0;patch.approvedAt=Date.now();
        const use={};
        qPieces(q).forEach(i=>{if(i.spoolId&&spools.some(s=>s.id===i.spoolId))use[i.spoolId]=r2((use[i.spoolId]||0)+(i.gramos||0)*(i.cant||1)*(1+(i.errPct||0)/100));});
        // Aviso antes de aceptar un pedido que no alcanza a imprimirse con lo que queda en la bobina
        const cortas=Object.entries(use).map(([sid,grams])=>{const sp=spools.find(x=>x.id===sid);return sp&&(sp.restante||0)<grams?'• '+sp.name+': quedan '+Math.round(sp.restante||0)+' g y el pedido necesita '+Math.round(grams)+' g':'';}).filter(Boolean);
        if(cortas.length&&!confirm('No alcanza el filamento para '+q.num+':\n'+cortas.join('\n')+'\n\n¿Confirmar el pedido de todas formas?'))return;
        patch.spoolUse=Object.entries(use).map(([sid,grams])=>({id:sid,g:grams}));
        patch.spoolUsed=0;
        patch.spoolUse.forEach(u=>{bobinas[u.id]=-u.g;});
        if(!q.track)patch.track=newToken();
      }
      if(st==='rechazada'){
        // devuelve el filamento a las bobinas
        (q.spoolUse||[]).forEach(u=>{bobinas[u.id]=(bobinas[u.id]||0)+u.g;});
        if(q.spoolUsed&&q.spoolId)bobinas[q.spoolId]=(bobinas[q.spoolId]||0)+q.spoolUsed;
        patch.spoolUsed=0;patch.spoolUse=[];
      }
      if(st==='enviada'&&!q.sentAt)patch.sentAt=Date.now();
      if(st==='enviada'&&q.status==='rechazada')patch.reopenedAt=Date.now(); // una aprobación vieja del cliente ya no cuenta
      const after={...q,...patch,steps:{...(q.steps||{}),[st]:Date.now()}};
      if(WON.includes(st))patch['steps.'+st]=after.steps[st];
      // Confirmación: el mensaje con el enlace de seguimiento se abre en WhatsApp en este mismo toque
      const auto=segAuto(q),autoSend=approving&&!auto&&trackOk()&&waPhone(q.telefono);
      if(autoSend)window.open(waLink(after,'seguimiento'),'_blank','noopener');
      // Al avanzar de etapa se abre WhatsApp con el aviso ya escrito (en el mismo toque, para que el teléfono no lo bloquee)
      const STG={imprimiendo:'imprimiendo',empacando:'empacando',lista:'listo'};
      const stageMsg=!autoSend&&STG[st]&&isWon(q)&&WON.indexOf(st)>WON.indexOf(q.status)&&waPhone(q.telefono);
      if(stageMsg&&!auto&&autoMsgOn())window.open(waLink(after,STG[st]),'_blank','noopener');
      // Sin internet el guardado no termina hasta que vuelve la señal, pero el pedido ya cambió en el teléfono: basta un momento
      cambiando.add(id);setTimeout(()=>cambiando.delete(id),3000);
      const listo=await qUpdate(id,patch,q.num+': '+Q_STATUS[st],bobinas);
      cambiando.delete(id);
      if(!listo)return;
      if(stageMsg&&auto)autoWA(after,STG[st]);
      if(after.track){
        const ok=await pushTrack(after);
        if(approving&&auto)autoWA(after,'seguimiento');
        else if(approving&&!autoSend)trackDialog(after,ok);
      }
    };
    window.skipPack=id=>{
      if(confirm('¿Este pedido va sin empaque? Pasa directo a "Lista para entregar".'))setQuoteStatus(id,'lista',{noPack:true});
    };
    window.renewQuote=async id=>{
      const q=findQ(id);if(!q)return;
      const days=q.validDays||cotizCfg.validez||3;
      await qUpdate(id,{validUntil:Date.now()+days*864e5,refUnit:qRef(q),bcvRate:bcvRate||q.bcvRate||0},q.num+': vigente '+days+' días más ✓');
    };

    // ── Seguimiento público: el cliente ve cómo va su pedido en un enlace, sin iniciar sesión ──
    // Cada pedido confirmado tiene una ficha en /seguimiento/{clave} con lo mínimo: número, nombre de pila,
    // piezas y etapa. No lleva precios, teléfono ni datos del negocio. La clave es imposible de adivinar.
    const newToken=()=>{const a=new Uint8Array(15);crypto.getRandomValues(a);return [...a].map(b=>'abcdefghijkmnpqrstuvwxyz23456789'[b%32]).join('');};
    // Enlace único: todos los pedidos de un mismo WhatsApp comparten una clave (cli). Sin WhatsApp, o si la lista
    // del cliente todavía no se pudo publicar, se usa el enlace de ese pedido (?p=), que sigue funcionando siempre.
    const cliDe=q=>{const tel=waPhone(q?.telefono);if(!tel)return '';if(q.cli&&q.cliTel===tel)return q.cli;return quotes.find(x=>x.cli&&x.cliTel===tel)?.cli||'';};
    const trackUrl=q=>{const c=cliDe(q);return new URL('seguimiento.html?'+(c?'c='+c:'p='+q.track),location.href).href;};
    const cliHash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36)+s.length;};
    const cliVisto={};let cliT=0,cliEnCurso=false;
    // Lista pública de un cliente: solo lo que él ya sabe de sus pedidos (sin teléfono, costos ni borradores)
    function cliLista(suyos){
      const ms=v=>v?.seconds?v.seconds*1000:Number(v)||(typeof v==='string'?Date.parse(v)||0:0);
      const nom=String(suyos[0]?.cliente||'').trim();
      return {ws,tipo:'cliente',nombre:/^cliente/i.test(nom)?'':nom.split(/\s+/)[0].slice(0,30),taller:tallerPub(),
        pedidos:suyos.filter(q=>isWon(q)||(q.status==='enviada'&&q.track)).slice(0,60).map(q=>({t:q.track||'',num:q.num||'',n:qLabel(q).slice(0,90),st:q.status,env:!!q.envio,
          tot:r2(qTotRef(q)),pag:Math.min(1,q.paidFrac||0),ent:q.fechaEntrega||'',at:qDate(q).getTime(),mv:Math.max(qDate(q).getTime(),ms(q.sentAt),ms(q.approvedAt),...Object.values(q.steps||{}).map(ms))}))};
    }
    async function cliSync(){
      if(cliEnCurso||!quotesLive||!cotizLoaded||!canWrite()||!ws||!navigator.onLine)return;
      cliEnCurso=true;
      try{
        const g={};quotes.forEach(q=>{const t=waPhone(q.telefono);if(t.length>=10)(g[t]||(g[t]=[])).push(q);});
        for(const [tel,suyos] of Object.entries(g)){
          let c=cliDe(suyos[0]);
          if(!c&&suyos.every(q=>q.status==='rechazada'))continue;
          // Si solo se corrigió el teléfono, el cliente conserva su enlace
          const mudado=suyos.find(q=>q.cli&&q.cliTel!==tel&&!g[q.cliTel]);
          if(!c)c=mudado?.cli||newToken();
          else if(mudado&&mudado.cli!==c)setDoc(doc(db,'seguimiento',mudado.cli),{ws,tipo:'cliente',pedidos:[],updatedAt:Date.now()}).catch(()=>{});
          const data=cliLista(suyos),k=cliHash(JSON.stringify(data));
          let antes=cliVisto[c];if(!antes)try{antes=localStorage.getItem('3dp-cli-'+c);}catch(_){}
          if(antes!==k){
            await setDoc(doc(db,'seguimiento',c),{...data,updatedAt:Date.now()});
            cliVisto[c]=k;try{localStorage.setItem('3dp-cli-'+c,k);}catch(_){}
          }
          for(const q of suyos.filter(q=>q.cli!==c||q.cliTel!==tel)){
            await updateDoc(qDoc(q.id),{cli:c,cliTel:tel});
            // Los enlaces que el cliente ya tenía también le muestran todos sus pedidos
            if(q.track&&q.status!=='rechazada'&&q.status!=='borrador')await pushTrack({...q,cli:c,cliTel:tel});
          }
        }
      }catch(_){}
      cliEnCurso=false;
    }
    const cliSyncPronto=()=>{clearTimeout(cliT);cliT=setTimeout(cliSync,900);};
    const trackOk=()=>{try{return localStorage.getItem('3dp-track-ok')==='1';}catch(_){return false;}};
    async function pushTrack(q){
      if(!q.track||!ws)return false;
      const data={ws,cli:cliDe(q),num:q.num||'',cliente:/^cliente/i.test(q.cliente||'')?'':String(q.cliente||'').trim().split(/\s+/)[0].slice(0,30),
        items:qPieces(q).map(i=>({n:String(i.pieza||'Pieza').slice(0,60),c:i.cant||1})),
        status:q.status==='rechazada'?'cancelado':isWon(q)?q.status:'enviada',noPack:!!q.noPack,steps:q.steps||{},updatedAt:Date.now(),
        // Para que el cliente pueda aprobar y pagar desde su enlace: total, lo ya cobrado, tasa del día y datos de pago
        qid:q.id||'',url:trackUrl(q),total:r2(qTotRef(q)),paid:Math.min(1,q.paidFrac||0),bcv:bcvRate||0,
        entrega:q.fechaEntrega||'',foto:!!q.foto,nfotos:Math.min(3,q.nfotos||(q.foto?1:0)),fotoAt:q.fotoAt||0,opinion:q.opinion||0,envio:!!q.envio,envioOk:!!(q.envioOk||(ships[q.track]&&ships[q.track].agencia!=='Retiro')),retiro:ships[q.track]?.agencia==='Retiro',agencia:String((ships[q.track]?.agencia==='Retiro'?'':ships[q.track]?.agencia)||q.envioAgencia||'').slice(0,20),guia:String(q.guia||'').slice(0,40),guiaFoto:!!q.guiaFoto,fid:fidOf(q),div:!!q.div,
        validUntil:q.validUntil||0,taller:tallerPub(),pago:q.div?'':String(cotizCfg.pagoInfo||'').slice(0,800)} // en divisas los datos los envía el dueño por WhatsApp;
      try{
        // Si no hay conexión no se espera eternamente: el dato queda en cola y sube solo
        const r=await Promise.race([setDoc(doc(db,'seguimiento',q.track),data,{merge:true}).then(()=>'ok'),new Promise(res=>setTimeout(()=>res('cola'),6000))]);
        if(r==='ok'){try{localStorage.setItem('3dp-track-ok','1');}catch(_){}}
        return r==='ok';
      }catch(_){
        try{localStorage.removeItem('3dp-track-ok');}catch(_){}
        return false;
      }
    }
    function trackDialog(q,ok){
      const tel=waPhone(q.telefono);
      openModal(q.num+' confirmada',ok?`
        <div class="settings-desc">Este es el enlace del cliente: siempre es el mismo y ahí ve todos sus pedidos. Se actualiza solo cada vez que cambias la etapa.</div>
        <div class="track-link">${esc(trackUrl(q))}</div>
        ${tel?'':'<div class="settings-desc">Esta cotización no tiene WhatsApp del cliente: copia el enlace y envíaselo por donde prefieras.</div>'}
        <button type="button" class="btn-action" style="margin-bottom:10px" onclick="copyTrack('${q.id}')"><i class="fa-solid fa-copy"></i> Copiar enlace</button>`:`
        <div class="login-msg err" style="margin:0 0 12px">El pedido quedó confirmado, pero el enlace de seguimiento todavía no funciona: falta publicar las reglas nuevas en Firebase (archivo <strong>firestore.rules</strong>) o no hay conexión.</div>`,
        ()=>{if(ok&&tel)window.open(waLink(q,'seguimiento'),'_blank','noopener');closeModal();},ok&&tel?'Enviar por WhatsApp':'Entendido');
    }
    // Enlace de seguimiento de un pedido ya confirmado (lo crea si el pedido es anterior a esta función)
    window.sendTrack=async id=>{
      const q=findQ(id);if(!q||!isWon(q))return;
      if(q.track&&trackOk()&&waPhone(q.telefono)){window.open(waLink(q,'seguimiento'),'_blank','noopener');pushTrack(q);return;}
      const t=q.track||newToken();
      if(!q.track&&!await qUpdate(id,{track:t}))return;
      const after={...q,track:t};
      trackDialog(after,await pushTrack(after));
    };
    window.copyTrack=async id=>{
      const q=findQ(id);if(!q?.track)return;
      try{await navigator.clipboard.writeText(trackUrl(q));showToast('Enlace copiado ✓');}
      catch(_){showToast('No se pudo copiar. Mantén presionado el enlace para copiarlo.','err');}
    };
    window.deleteQuote=async id=>{
      const q=findQ(id);if(!q)return;
      if(!isAdmin()){showToast('Solo un administrador puede eliminar','err');return;}
      if(!confirm('¿Eliminar '+q.num+' definitivamente?'+((q.paidFrac||0)>0?'\nLos pagos ya registrados se quedan en el Historial; bórralos allí si también quieres quitarlos.':'')+(q.foto?'\nSus fotos también salen de Trabajos.':'')))return;
      // Filamento descontado al confirmar: si ya se empezó a imprimir, se pregunta si de verdad vuelve a la bobina
      const used=[...(q.spoolUse||[])];
      if(q.spoolUsed&&q.spoolId)used.push({id:q.spoolId,g:q.spoolUsed});
      const back=used.length&&(q.status==='aprobada'||confirm('¿Devolver a la bobina el filamento de '+q.num+'?\nAcepta solo si no se llegó a imprimir.'));
      try{await deleteDoc(qDoc(id));}
      catch(_){showToast('No se pudo eliminar','err');return;}
      if(back)used.forEach(u=>updateDoc(sDoc(u.id),{restante:increment(u.g)}).catch(()=>{}));
      if(q.track)deleteDoc(doc(db,'seguimiento',q.track)).catch(()=>{}); // el enlace de ese pedido deja de funcionar
      if(q.cli&&!quotes.some(x=>x.id!==id&&x.cli===q.cli))deleteDoc(doc(db,'seguimiento',q.cli)).catch(()=>{}); // era su único pedido
      if(editingQuote?.id===id)setEditing(null);
      showToast('Eliminada');
    };
    // Registrar un pago: abre el formulario de transacción ya lleno (70 % si es el primero; si no, el saldo)
    window.payQuote=(id,proofId)=>{
      const q=findQ(id);if(!q)return;
      if(!canWrite()){showToast(roMsg(),'err');return;}
      openForm();
      pendingPay={id};
      const first=(q.paidFrac||0)<0.001;
      document.getElementById('f-concept').value=`${q.num} · ${q.cliente} · ${first?'anticipo 70 %':'saldo'}`;
      document.getElementById('modal-title').textContent='Registrar pago de '+q.num;
      quoteAmountFill();
      // Si viene de un comprobante del cliente, el formulario se llena con lo que él reportó
      const p=proofId&&proofs.find(x=>x.id===proofId);
      if(p){
        pendingPay.proof=p.id;
        const m=document.getElementById('f-method');
        if([...m.options].some(o=>o.value===p.metodo))m.value=p.metodo;
        document.getElementById('f-currency').value=p.moneda==='Bs'?'Bs':'USD';
        if(p.moneda==='Bs'){document.getElementById('f-rate-type').value='BCV';fillFormRate();}
        document.getElementById('f-amount').value=(Number(p.monto)||0).toFixed(2);
        document.getElementById('f-concept').value+=p.ref?' · ref. '+p.ref:'';
        updateFormRate();
      }
    };
    // El cliente pagó todo de una vez: mismo formulario, pero con el 100 %
    window.payFull=id=>{
      payQuote(id);
      const q=findQ(id);if(!q||!pendingPay)return;
      pendingPay.full=true;
      document.getElementById('f-concept').value=`${q.num} · ${q.cliente} · pago completo 100 %`;
      quoteAmountFill();
    };
    window.quoteAmountFill=()=>{
      if(!pendingPay)return;
      const q=findQ(pendingPay.id);if(!q)return;
      const cur=document.getElementById('f-currency')?.value||'USD';
      const share=pendingPay.full||(q.paidFrac||0)>=0.001?qPend(q):0.7;
      const amt=document.getElementById('f-amount');
      if(cur==='Bs'){
        document.getElementById('f-rate-type').value='BCV';fillFormRate();
        amt.value=bcvRate>0?(share*qTotRef(q)*bcvRate).toFixed(2):'';
      }else amt.value=(share*qTotDiv(q)).toFixed(2);
      updateFormRate();
    };
    // Entrega: se piden los datos reales para que la app aprenda
    window.deliverQuote=id=>{
      const q=findQ(id);if(!q)return;
      const cot=(q.minutos||0)*(q.cant||1),med=q.impReal?.min>0&&!q.impReal.parcial?q.impReal.min:0,est=(q.real?.min)??(med||cot);
      openModal('Entregar '+q.num,`
        <div class="settings-desc">Con estos datos reales la app ajusta tus próximas cotizaciones.</div>
        <div class="form-group"><label>Tiempo real de impresión (minutos, todo el pedido)</label><input type="number" id="dl-min" min="0" value="${est}"/><div class="rate-info">${med?`Lo midió la impresora: ${fmtMin(med)}. `:''}Cotizado: ${fmtMin(cot)}</div></div>
        <div class="form-group"><label>Filamento perdido en fallas (gramos)</label><input type="number" id="dl-waste" min="0" value="0"/><div class="rate-info">Pon 0 si todo salió bien a la primera.</div></div>${q.envio?`<div class="form-group"><label>Número de guía (opcional)</label><input type="text" id="dl-guia" maxlength="40" value="${esc(q.guia||'')}"/><div class="rate-info">El cliente lo verá en su enlace de seguimiento.</div></div>`:''}`,
        async()=>{
          const min=Math.max(0,pn(document.getElementById('dl-min').value)||0);
          const waste=Math.max(0,pn(document.getElementById('dl-waste').value)||0);
          const at=Date.now();
          const guia=(document.getElementById('dl-guia')?.value??q.guia??'').trim().slice(0,40);
          const msg=q.status!=='entregada'&&waPhone(q.telefono);
          if(msg&&!segAuto(q)&&autoMsgOn())window.open(waLink({...q,guia},'entregado'),'_blank','noopener');
          if(await qUpdate(id,{status:'entregada',deliveredAt:at,'steps.entregada':at,real:{min,waste},guia},q.num+(q.envio?': enviada ✓':': entregada ✓'))){
            closeModal();
            if(msg&&segAuto(q))autoWA({...q,guia,status:'entregada',deliveredAt:at},'entregado');
            if(q.track)pushTrack({...q,status:'entregada',guia,steps:{...(q.steps||{}),entregada:at}});
          }
        },'Marcar como entregada');
    };

    // ── Guía de envío: foto → número → mensaje al cliente ──
    let guidePhoto='';
    window.guideDialog=id=>{
      const q=findQ(id);if(!q||!canWrite())return;
      guidePhoto='';
      openModal('Guía de envío · '+q.num,`
        <div class="settings-desc">Sube la foto de la guía. El número se lee solo; revísalo antes de guardar.</div>
        <div class="form-group"><label>Foto de la guía</label><input type="file" id="gd-file" accept="image/*" onchange="readGuide(this.files[0])"/><div class="rate-info" id="gd-info"></div></div>
        <div class="form-group"><label>Número de guía</label><input type="text" id="gd-num" maxlength="40" autocomplete="off" value="${esc(q.guia||'')}"/></div>
        ${q.status!=='entregada'?'<div class="form-group"><label><input type="checkbox" id="gd-sent" checked/> Marcar el pedido como enviado</label></div>':''}`,
        async()=>{
          const guia=document.getElementById('gd-num').value.trim().slice(0,40);
          if(!guia){showToast('Escribe el número de guía','err');return;}
          const sent=!!document.getElementById('gd-sent')?.checked,at=Date.now();
          const track=q.track||newToken();
          const after={...q,guia,track,envioAgencia:q.envioAgencia||ships[q.track]?.agencia||'',guiaFoto:!!(guidePhoto||q.guiaFoto),
            ...(sent?{status:'entregada',deliveredAt:at,steps:{...(q.steps||{}),entregada:at}}:{})};
          // WhatsApp se abre en este mismo toque para que el teléfono no lo bloquee
          if(waPhone(q.telefono)&&!segAuto(q))window.open(waLink(after,'guia'),'_blank','noopener');
          const patch={guia,track,guiaFoto:after.guiaFoto,...(sent?{status:'entregada',deliveredAt:at,'steps.entregada':at}:{})};
          if(!await qUpdate(id,patch,'Guía guardada ✓'))return;
          if(waPhone(q.telefono)&&segAuto(q))autoWA(after,'guia');
          if(guidePhoto){
            try{await setDoc(doc(db,'fotos',track+'-guia'),{ws,num:q.num||'',foto:guidePhoto,at});}
            catch(_){showToast('El número se guardó, pero la foto no se pudo subir','err');}
          }
          closeModal();pushTrack(after);
        },'Guardar y avisar al cliente');
    };
    window.readGuide=async file=>{
      if(!file)return;
      const info=t=>{const el=document.getElementById('gd-info');if(el)el.textContent=t;};
      const put=n=>{const el=document.getElementById('gd-num');if(el)el.value=n.slice(0,40);info('Leído de la foto: revisa que coincida.');};
      info('Leyendo la guía…');
      guidePhoto=await shrinkImg(file);
      if(!guidePhoto){info('No se pudo leer esa imagen.');return;}
      // 1) Con la IA (lee el número impreso)
      if(!aiOff){
        try{const n=(await aiAsk({imagen:guidePhoto})).guia;if(n){put(n);return;}}catch(_){}
      }
      // 2) Con el lector de códigos de barras del teléfono
      if('BarcodeDetector' in window){
        try{
          const codes=await new BarcodeDetector().detect(await createImageBitmap(file));
          const hit=codes.map(c=>c.rawValue).find(v=>/^[A-Za-z0-9-]{6,40}$/.test(v));
          if(hit){put(hit);return;}
        }catch(_){}
      }
      info('No pude leer el número. Escríbelo abajo; la foto igual se le muestra al cliente.');
    };

    // ── 5) Mensajes de WhatsApp ya escritos ──
    const waPhone=p=>{let d=String(p||'').replace(/\D/g,'');if(!d)return '';if(d.startsWith('00'))d=d.slice(2);if(d.startsWith('0'))d='58'+d.slice(1);else if(d.length===10&&d.startsWith('4'))d='58'+d;return d;};
    function waText(q,kind){
      const tot=qTotRef(q),pend=qPend(q)*tot;
      const bs=v=>bcvRate>0&&!q.div?` (Bs. ${fmt(v*bcvRate)} a tasa BCV de hoy)`:'',mon=monQ(q);
      const nombre=/^cliente/i.test(q.cliente||'')?'':' '+String(q.cliente||'').split(' ')[0];
      const item=qLabel(q);
      const link=q.track?`\n\nSigue tu pedido aquí (se actualiza solo):\n${trackUrl(q)}`:'';
      if(kind==='seguimiento')return `¡Hola${nombre}! Confirmamos tu pedido ${q.num} de ${BIZ.name} ✅\n\n• ${item}\n\nPuedes ver en qué etapa va en este enlace, se actualiza solo:\n${trackUrl(q)}\n\nTe avisamos apenas esté listo 🙌`;
      if(kind==='enviar')return `Hola${nombre} 👋, te comparto la cotización ${q.num} de ${BIZ.name}:\n\n• ${item}\n• Total: $${fmt(tot)} ${mon}${bs(tot)}\n\nPara iniciar la producción se requiere el 70 %.${q.div?' Precio para pago en dólares (efectivo, Zelle o USDT).':' Si el pago en Bs. se hace después de 24 h, el monto se recalcula a la tasa BCV del día.'}${q.validUntil?` Válida hasta el ${fmtD(q.validUntil)}.`:''}${q.track?`\n\nPuedes verla y aprobarla con un toque aquí:\n${trackUrl(q)}`:'\n\n¿Te la confirmo?'}`;
      if(kind==='recordar')return `Hola${nombre}, ¿pudiste revisar la cotización ${q.num} (${item})? Sigue disponible por $${fmt(tot)} ${mon}${bs(tot)}.${q.track?`\n\nPuedes verla y aprobarla aquí:\n${trackUrl(q)}`:''}\n\nCualquier duda me avisas 🙌`;
      if(kind==='listo')return `¡Hola${nombre}! Tu pedido ${q.num} (${item}) ya está listo 🎉.`+(pend>0.009?`\n\nSaldo pendiente: $${fmt(pend)} ${mon}${bs(pend)}.`:'')+`\n\n¿Cuándo te lo entregamos?`+link;
      if(kind==='imprimiendo')return `¡Hola${nombre}! Tu pedido ${q.num} (${item}) ya entró a impresión 🖨️.`+(q.fechaEntrega?` Entrega estimada: ${fmtFecha(q.fechaEntrega).replace(/\.$/,'')}.`:'')+link;
      if(kind==='empacando')return `¡Hola${nombre}! Tu pedido ${q.num} (${item}) ya está impreso y lo estamos empacando 📦.`+link;
      if(kind==='guia')return `¡Hola${nombre}! Tu pedido ${q.num} (${item}) ya tiene guía de envío${q.envioAgencia?' de '+q.envioAgencia:''} 🚚\n\nNúmero de guía: ${q.guia}\n\nAquí puedes ver la foto de la guía y el estado de tu pedido:\n${trackUrl(q)}`;
      if(kind==='pago'){
        const first=(q.paidFrac||0)<0.001;
        const cuanto=first
          ?`• Anticipo 70 % para empezar: $${fmt(tot*0.7)} ${mon}${bs(tot*0.7)}\n• O el total (100 %): $${fmt(tot)} ${mon}${bs(tot)}`
          :`• Saldo pendiente: $${fmt(pend)} ${mon}${bs(pend)}`;
        return `Hola${nombre} 👋, te paso los datos para pagar el pedido ${q.num} (${item}):\n\n${cuanto}\n\n${String(cotizCfg.pagoInfo||'').trim()}\n\nCuando pagues, envíame el comprobante por aquí${q.track?' o súbelo en tu enlace:\n'+trackUrl(q):''} 🙏`;
      }
      const fd=kind==='entregado'?fidOf({...q,status:'entregada',deliveredAt:Date.now()}):null;
      const sello=!fd||!fd.s?'':fd.listo?`\n\n🎁 ¡Completaste tu tarjeta! Tu próximo pedido tiene ${fd.pct} % de descuento.`:`\n\n🎁 Llevas ${fd.s} de ${fd.n} sellos para ganar ${fd.pct} % de descuento.`;
      if(kind==='entregado')return (q.envio
        ?`¡Hola${nombre}! Tu pedido ${q.num} (${item}) ya va en camino${q.envioAgencia?' por '+q.envioAgencia:''} 🚚.`+(q.guia?`\n\nNúmero de guía: ${q.guia}`:'')+link
        :`¡Hola${nombre}! Gracias por tu compra en ${BIZ.name} 🙌. Tu pedido ${q.num} quedó entregado.`+(q.track?`\n\n¿Nos cuentas qué te pareció? Puedes calificarlo aquí:\n${trackUrl(q)}`:''))+sello;
      return `Hola${nombre}, te escribo por el saldo del pedido ${q.num} (${item}): $${fmt(pend)} ${mon}${bs(pend)}. ¿Me confirmas cuando lo envíes? Gracias 🙏`;
    }
    const waLink=(q,kind)=>'https://wa.me/'+waPhone(q.telefono)+'?text='+encodeURIComponent(waText(q,kind));
    // ── Seguimiento automático: el servidor manda el aviso desde el número del negocio ──
    // WhatsApp solo lo deja gratis si el cliente escribió en las últimas 24 h; si no, queda en "Para hoy" para mandarlo con un toque.
    const WA_URL='https://cotizador-mcp.3dprojectve.workers.dev/whatsapp';
    const autoWAOn=()=>cotizCfg.autoWA===true;
    const segAuto=q=>autoWAOn()&&!q.noAuto&&!!waPhone(q.telefono);
    const AUTO_K={seguimiento:'Confirmación',imprimiendo:'En impresión',empacando:'Empacando',listo:'Lista',entregado:'Entregado',guia:'Guía de envío',recordar:'Recordatorio de cotización',cobrar:'Recordatorio de pago',opinion:'Pedir su opinión'};
    async function autoWA(q,kind){
      const texto=waText(q,kind),quien=String(q.cliente||'el cliente').split(' ')[0];
      let d={};
      try{
        const r=await fetch(WA_URL,{method:'POST',headers:{Authorization:'Bearer '+await currentUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({qid:q.id,kind,texto})});
        d=await r.json().catch(()=>({}));
      }catch(_){d={motivo:'red'};}
      if(d.ok){showToast('WhatsApp enviado solo a '+quien+' ✓');return;}
      // El servidor ya lo dejó pendiente si llegó a revisar el pedido; si no, lo guarda la app
      if(!['ventana','error','sin-conexion'].includes(d.motivo))qUpdate(q.id,{autoPend:{kind,texto,t:Date.now()}});
      showToast(d.motivo==='ventana'?quien+' no te escribe hace más de 24 h: WhatsApp no deja mandarlo solo. Quedó en "Para hoy".':'No se pudo mandar solo. Quedó en "Para hoy".','err');
    }
    window.sendPend=(id,btn)=>{
      const q=findQ(id);if(!q?.autoPend?.texto||!waPhone(q.telefono))return;
      window.open('https://wa.me/'+waPhone(q.telefono)+'?text='+encodeURIComponent(q.autoPend.texto),'_blank','noopener');
      qUpdate(id,{autoPend:null,autoLog:[...(q.autoLog||[]),{k:q.autoPend.kind||'',t:Date.now(),manual:true}].slice(-12)});
      if(btn){btn.disabled=true;btn.innerHTML='Enviado ✓';btn.classList.remove('ord-btn--wa');}
    };
    window.toggleNoAuto=id=>{const q=findQ(id);if(q)qUpdate(id,{noAuto:!q.noAuto},q.noAuto?q.num+': mensajes automáticos activados ✓':q.num+': solo mensajes manuales');};
    window.setAutoWA=v=>{
      if(!isAdmin()){showToast('Solo un administrador puede cambiar esto','err');return;}
      cotizCfg={...cotizCfg,autoWA:!!v,...(v&&!cotizCfg.autoWADesde?{autoWADesde:Date.now()}:{})};
      try{localStorage.setItem('3dp-cotiz',JSON.stringify(cotizCfg));}catch(_){}
      setDoc(doc(db,'users',ws,'settings','cotizador'),cotizCfg).then(()=>showToast(v?'Seguimiento automático activado ✓':'Seguimiento automático apagado')).catch(()=>showToast('No se pudo guardar','err'));
      renderSettings();
    };
    window.sendPago=id=>{
      const q=findQ(id);if(!q)return;
      if(!String(cotizCfg.pagoInfo||'').trim()){showToast('Primero escribe tus datos de pago','err');irAjuste('Datos de pago para el cliente');return;}
      if(!waPhone(q.telefono)){showToast(q.num+' no tiene teléfono del cliente','err');return;}
      window.open(waLink(q,'pago'),'_blank','noopener');
    };
    window.waQuote=(id,kind)=>{
      let q=findQ(id);if(!q)return;
      // La cotización viaja con su enlace para que el cliente la vea y la apruebe.
      // Solo se agrega si el seguimiento ya funcionó antes en Firebase, para no mandar un enlace roto.
      const pre=(kind==='enviar'||kind==='recordar')&&!isWon(q)&&q.status!=='rechazada';
      let t='';
      if(pre&&!q.track&&trackOk()&&canWrite()){t=newToken();q={...q,track:t};}
      window.open(waLink(q,kind),'_blank','noopener');
      if(kind==='enviar'&&q.status==='borrador')setQuoteStatus(id,'enviada',t?{track:t}:undefined);
      else if(kind==='recordar')qUpdate(id,{remindedAt:Date.now(),...(t?{track:t}:{})}).then(ok=>{if(ok&&q.track)pushTrack(q);});
    };

    // ── Avisos automáticos (inicio y pedidos) ──
    function orderAlerts(){
      const won=quotes.filter(isWon);
      const porCobrar=won.reduce((s,q)=>s+qPend(q)*qTotRef(q),0);
      const nCobrar=won.filter(q=>qPend(q)*qTotRef(q)>0.009).length;
      const sinResp=quotes.filter(q=>q.status==='enviada'&&daysSince(Math.max(q.sentAt||0,q.remindedAt||0)||qDate(q).getTime())>=2).length;
      const bajas=spools.filter(s=>(s.restante||0)<LOW_STOCK).length;
      const vencidas=quotes.filter(isExpired).length;
      const atrasados=quotes.filter(isLate).length;
      const aprobadas=quotes.filter(clientApproved).length;
      return {porCobrar,nCobrar,sinResp,bajas,vencidas,atrasados,aprobadas,pagos:proofs.length};
    }
    function ordersAlertsHTML(){
      const a=orderAlerts();
      const it=[];
      const rl=canWrite()?reminderList():[];
      if(a.atrasados)it.push('<div class="alert-item"><i class="fa-solid fa-calendar-xmark"></i><span><strong>'+a.atrasados+'</strong> pedido'+(a.atrasados!==1?'s':'')+' pasado'+(a.atrasados!==1?'s':'')+' de la fecha prometida</span></div>');
      if(a.aprobadas)it.push(`<div class="alert-item"><i class="fa-solid fa-circle-check"></i><span><strong>${a.aprobadas}</strong> cotizaci${a.aprobadas!==1?'ones aprobadas':'ón aprobada'} por el cliente: falta que la${a.aprobadas!==1?'s':''} confirmes</span></div>`);
      if(a.pagos)it.push(`<div class="alert-item"><i class="fa-solid fa-receipt"></i><span><strong>${a.pagos}</strong> pago${a.pagos!==1?'s':''} reportado${a.pagos!==1?'s':''} por clientes: revísalo${a.pagos!==1?'s':''} y regístralo${a.pagos!==1?'s':''}</span></div>`);
      if(a.nCobrar)it.push(`<div class="alert-item"><i class="fa-solid fa-hand-holding-dollar"></i><span>Por cobrar: <strong>$${fmt(a.porCobrar)}</strong> ref. BCV en ${a.nCobrar} pedido${a.nCobrar!==1?'s':''}</span></div>`);
      if(a.sinResp)it.push(`<div class="alert-item"><i class="fa-solid fa-clock"></i><span><strong>${a.sinResp}</strong> cotizaci${a.sinResp!==1?'ones':'ón'} sin respuesta hace más de 48 h</span></div>`);
      if(a.vencidas)it.push(`<div class="alert-item"><i class="fa-solid fa-calendar-xmark"></i><span><strong>${a.vencidas}</strong> cotizaci${a.vencidas!==1?'ones vencidas':'ón vencida'}: revísala${a.vencidas!==1?'s':''} antes de aprobar</span></div>`);
      if(a.bajas)it.push(`<div class="alert-item"><i class="fa-solid fa-triangle-exclamation"></i><span><strong>${a.bajas}</strong> bobina${a.bajas!==1?'s':''} con menos de ${LOW_STOCK} g</span></div>`);
      if(todos.length){const viejo=daysSince(todos[0].creadoEn||Date.now());it.unshift(`<div class="alert-item" onclick="event.stopPropagation();goTab('tasks')"><i class="fa-solid fa-microphone-lines"></i><span><strong>${todos.length}</strong> cotizaci${todos.length!==1?'ones':'ón'} por hacer${viejo>=1?' (la más vieja, de hace '+viejo+' día'+(viejo!==1?'s':'')+')':''}: toca aquí para verla${todos.length!==1?'s':''}</span></div>`);}
      // Respaldo: avisa si nunca se ha hecho en este dispositivo o si el último tiene más de 30 días
      if(isAdmin()&&allTxs.length+quotes.length>=10){
        let at='';try{at=localStorage.getItem('3dp-backup-at')||'';}catch(_){}
        const dias=at?Math.floor((Date.now()-new Date(at).getTime())/864e5):-1;
        if(dias<0||dias>=30)it.push(`<div class="alert-item" onclick="event.stopPropagation();goTab('settings')"><i class="fa-solid fa-box-archive"></i><span>${dias<0?'Aún no has guardado un respaldo de tus datos en este dispositivo':'Tu último respaldo es de hace <strong>'+dias+'</strong> días'}: toca aquí y descarga uno en Ajustes</span></div>`);
      }
      if(rl.length)it.unshift(`<div class="alert-item alert-hoy" onclick="event.stopPropagation();openReminders()"><i class="fa-brands fa-whatsapp"></i><span><strong>Para hoy:</strong> ${reminderResumen(rl)}. Toca y envía los mensajes</span></div>`);
      return it.length?`<div class="alert-panel" onclick="goTab('orders')">${it.join('')}<i class="fa-solid fa-chevron-right alert-go"></i></div>`:'';
    }

