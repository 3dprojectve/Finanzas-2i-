    // ── PDF de cotización (plantilla profesional) ──────────────────────────
    // Solo presenta datos: lee los valores ya calculados por calcQuote() sin modificar la lógica.
    // Muestra el precio en USD referencial BCV y su equivalente en Bs. a tasa BCV (sin tasa paralela ni precio en divisas).
    const BIZ={get name(){return taller.nombre},get tagline(){return taller.lema},get phone(){return taller.whatsapp},get email(){return taller.correo},get ig(){return taller.instagram}};
    const PDF_FONT_BASE='https://cdn.jsdelivr.net/npm/@expo-google-fonts/plus-jakarta-sans@0.4.2/';
    const PDF_FONT_FILES={normal:'400Regular/PlusJakartaSans_400Regular.ttf',medium:'500Medium/PlusJakartaSans_500Medium.ttf',bold:'700Bold/PlusJakartaSans_700Bold.ttf'};
    let pdfFontCache=null;
    async function loadPdfFonts(){
      if(pdfFontCache)return pdfFontCache;
      const toB64=buf=>{let s='';const b=new Uint8Array(buf);for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));return btoa(s);};
      const out={};
      for(const [k,f] of Object.entries(PDF_FONT_FILES)){
        const r=await fetch(PDF_FONT_BASE+f);if(!r.ok)throw new Error('font');
        out[k]=toB64(await r.arrayBuffer());
      }
      pdfFontCache=out;return out;
    }

    // jsPDF se descarga solo cuando hace falta (al entrar al cotizador), no al abrir la app
    const PDF_LIBS=['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.28/jspdf.plugin.autotable.min.js'];
    let pdfLibsP=null;
    function ensurePdfLibs(){
      if(window.jspdf?.jsPDF?.API?.autoTable)return Promise.resolve();
      if(!pdfLibsP){
        const load=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s);});
        pdfLibsP=load(PDF_LIBS[0]).then(()=>load(PDF_LIBS[1])).catch(e=>{pdfLibsP=null;throw e;});
      }
      return pdfLibsP;
    }

    // Logo para el PDF: se convierte a datos una sola vez, cuando hace falta
    let logoP=null,logoK='';
    function logoData(){
      if(logoK!==window.LOGO_3DP){logoP=null;logoK=window.LOGO_3DP;}
      if(!logoP)logoP=fetch(window.LOGO_3DP).then(r=>r.ok?r.blob():Promise.reject()).then(b=>new Promise((ok,no)=>{const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=no;fr.readAsDataURL(b);})).catch(()=>{logoP=null;return '';});
      return logoP;
    }
    window.generatePDF=async(share,q)=>{
      try{await ensurePdfLibs();}
      catch(_){showToast('No se pudo cargar el generador de PDF. Revisa tu conexión.','err');return;}
      const {jsPDF}=window.jspdf;
      const doc=new jsPDF({unit:'mm',format:'a4'});

      // Tipografía moderna (Plus Jakarta Sans); si no hay internet se usa Helvetica
      let F='helvetica',FM='bold';
      try{
        const fonts=await loadPdfFonts();
        doc.addFileToVFS('PJS-Regular.ttf',fonts.normal);doc.addFont('PJS-Regular.ttf','PJS','normal');
        doc.addFileToVFS('PJS-Medium.ttf',fonts.medium);doc.addFont('PJS-Medium.ttf','PJS','medium');
        doc.addFileToVFS('PJS-Bold.ttf',fonts.bold);doc.addFont('PJS-Bold.ttf','PJS','bold');
        F='PJS';FM='medium';
      }catch(_){}

      // ── Datos (mismos campos que el cotizador) ──
      // q = pedido guardado (botón Enviar PDF en Pedidos). Sin q se usa lo que hay en el cotizador.
      const cliente  =q?(q.cliente||'Cliente Particular'):(document.getElementById('q-cliente')?.value||'Cliente Particular');
      // Una fila por pieza. Precio referencial BCV: protege contra la brecha (misma fórmula que el cotizador)
      let pieces,factor=1;
      const div=q?!!q.div:!!document.getElementById('q-divisas')?.checked;
      const val=i=>div?(i.precioUSD||0):itemRef(i);
      if(q){
        pieces=isMulti(q)?q.items:[{pieza:q.pieza,cant:q.cant||1,material:q.material,gramos:q.gramos,minutos:q.minutos,dims:q.dims,precioUSD:q.precioUSD,refFix:q.refFix}];
        // El PDF debe sumar exactamente el total del pedido (precio pactado si ya está confirmado)
        const base=pieces.reduce((s,i)=>s+val(i)*(i.cant||1),0);
        if(base>0)factor=qTotRef(q)/base;
      }else{calcQuote();pieces=allPieces();}
      if(!pieces.length){showToast('Completa la cotización antes de generar el PDF','err');return;}
      const rows=pieces.map(it=>{
        it={...it,cant:it.cant||1};
        const unit=val(it)*factor;
        let desc=[it.material,it.gramos?it.gramos+' g por pieza':'',it.minutos?fmtMin(it.minutos)+' de impresión':''].filter(Boolean).join('  ·  ');
        if(it.dims)desc+='\nDimensiones: '+it.dims;
        if(it.extras?.length)desc+='\nIncluye: '+it.extras.join(', ');
        return {pieza:it.pieza||'Pieza de Manufactura',cant:it.cant,unit,sub:unit*it.cant,desc};
      });
      const pieza    =rows.length>1?rows.length+' piezas':rows[0].pieza;
      const totalUSD =rows.reduce((s,r)=>s+r.sub,0);
      const now      =q?qDate(q):new Date();
      const fecha    =now.toLocaleDateString('es-VE');
      const vence    =new Date(q?(q.validUntil||now.getTime()+(q.validDays||3)*864e5):now.getTime()+(window.lastQuote?.validez||3)*864e5).toLocaleDateString('es-VE');
      const pad=n=>String(n).padStart(2,'0');
      const numCot   =q?.num||editingQuote?.num||'COT-'+String(now.getFullYear()).slice(2)+pad(now.getMonth()+1)+pad(now.getDate())+'-'+pad(now.getHours())+pad(now.getMinutes());

      const usd=v=>'$'+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
      const ves=v=>'Bs. '+v.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});

      // ── Paleta: color del taller ──
      const hexRGB=h=>{const n=parseInt(okColor(h).slice(1),16);return [n>>16&255,n>>8&255,n&255];};
      const GREEN=hexRGB(taller.color),GREEN2=GREEN.map(v=>Math.min(255,Math.round(v+(255-v)*.18))),CREAM=[246,241,231],CREAM2=[251,248,242],INK=[33,37,34],MUTED=[110,113,106],LINE=[226,218,202];
      const W=210,H=297,M=18,CW=W-M*2;
      const setF=(style,size,color)=>{doc.setFont(F,style==='medium'?FM:style);doc.setFontSize(size);doc.setTextColor(...(color||INK));};

      // ── Cabecera ──
      doc.setFillColor(...CREAM);doc.rect(0,0,W,50,'F');
      doc.setFillColor(...GREEN);doc.rect(0,50,W,1.6,'F');
      let logoOk=false;
      const LOGO=okLogo(taller.logo)||es3dp()?await logoData():'';
      if(LOGO){
        try{
          const p=doc.getImageProperties(LOGO);
          const maxW=60,maxH=30;const r=Math.min(maxW/p.width,maxH/p.height);
          const lw=p.width*r,lh=p.height*r;
          doc.addImage(LOGO,p.fileType||'PNG',M,7,lw,lh,undefined,'FAST');
          logoOk=true;
        }catch(_){}
      }
      if(!logoOk){setF('bold',20,GREEN);doc.text(BIZ.name,M,24);}
      setF('normal',8.5,MUTED);doc.text(BIZ.tagline,M,44);

      setF('bold',22,GREEN);doc.text('COTIZACIÓN',W-M,22,{align:'right'});
      setF('normal',9,MUTED);
      doc.text('N.º',W-M-34,31);doc.text('Fecha',W-M-34,37);doc.text('Vence',W-M-34,43);
      setF('medium',9,INK);
      doc.text(numCot,W-M,31,{align:'right'});doc.text(fecha,W-M,37,{align:'right'});doc.text(vence,W-M,43,{align:'right'});

      // ── Cliente / Emisor ──
      let y=62;
      const colW=(CW-8)/2;
      const card=(x,title,lines)=>{
        doc.setFillColor(...CREAM2);doc.setDrawColor(...LINE);doc.setLineWidth(0.3);
        doc.roundedRect(x,y,colW,30,2.5,2.5,'FD');
        setF('bold',7.5,GREEN2);doc.text(title.toUpperCase(),x+6,y+7.5,{charSpace:0.4});
        setF('bold',11,INK);doc.text(doc.splitTextToSize(lines[0],colW-12)[0],x+6,y+14.5);
        setF('normal',8.8,MUTED);
        lines.slice(1).forEach((l,i)=>doc.text(doc.splitTextToSize(l,colW-12)[0],x+6,y+20.5+i*5));
      };
      card(M,'Cotización para',[cliente,'Proyecto: '+pieza]);
      card(M+colW+8,'Emitida por',[BIZ.name,'WhatsApp: '+BIZ.phone,[BIZ.email,BIZ.ig].filter(Boolean).join('  ·  ')]);
      y+=40;

      // ── Detalle ──
      doc.autoTable({
        startY:y,margin:{left:M,right:M},
        head:[['Descripción','Cant.','Precio unit.','Subtotal']],
        body:rows.map(r=>[{content:r.pieza+'\n'+r.desc},String(r.cant),usd(r.unit),usd(r.sub)]),
        theme:'plain',
        styles:{font:F,fontSize:9.5,textColor:INK,cellPadding:{top:4.5,bottom:4.5,left:4,right:4},valign:'middle'},
        headStyles:{fillColor:GREEN,textColor:[255,255,255],fontStyle:F==='PJS'?'bold':'bold',fontSize:8.5},
        columnStyles:{0:{cellWidth:'auto'},1:{cellWidth:18,halign:'center'},2:{cellWidth:30,halign:'right'},3:{cellWidth:32,halign:'right'}},
        didParseCell:d=>{
          if(d.section==='head'&&d.column.index>0)d.cell.styles.halign=d.column.index===1?'center':'right';
          if(d.section==='body'&&d.column.index===0){d.cell.styles.minCellHeight=Math.max(20,14.5+rows[d.row.index].desc.split('\n').length*4.4);d.cell.text=d.cell.text.map(()=>'' );}
        },
        didDrawCell:d=>{
          if(d.section==='body'&&d.column.index===0){
            const x=d.cell.x+4;let ty=d.cell.y+7;const r=rows[d.row.index];
            setF('bold',10.5,INK);
            doc.splitTextToSize(r.pieza,d.cell.width-8).forEach(l=>{doc.text(l,x,ty);ty+=5;});
            setF('normal',8.5,MUTED);
            r.desc.split('\n').forEach(part=>doc.splitTextToSize(part,d.cell.width-8).forEach(l=>{doc.text(l,x,ty);ty+=4.4;}));
          }
          if(d.section==='body'){doc.setDrawColor(...LINE);doc.setLineWidth(0.3);doc.line(d.cell.x,d.cell.y+d.cell.height,d.cell.x+d.cell.width,d.cell.y+d.cell.height);}
        }
      });
      // altura dinámica de la descripción
      y=doc.lastAutoTable.finalY+8;

      // ── Totales ──
      const tx=W-M-82,tw=82;
      setF('normal',9.5,MUTED);doc.text('Subtotal',tx,y+4);
      setF('medium',9.5,INK);doc.text(usd(totalUSD),W-M,y+4,{align:'right'});
      y+=9;
      doc.setFillColor(...GREEN);doc.roundedRect(tx-4,y,tw+4,15,2.5,2.5,'F');
      setF('bold',10,[255,255,255]);doc.text(div?'TOTAL (en divisas)':'TOTAL (ref. BCV)',tx+2,y+9.6);
      setF('bold',15,[255,255,255]);doc.text(usd(totalUSD),W-M-5,y+10,{align:'right'});
      y+=15;
      if(div){
        y+=7;
        setF('normal',8.8,MUTED);doc.text('Pago en dólares: efectivo, Zelle o USDT',tx,y);
      }else if(bcvRate>0){
        y+=7;
        setF('normal',8.8,MUTED);doc.text('Equivalente en bolívares',tx,y);
        setF('bold',10.5,GREEN);doc.text(ves(totalUSD*bcvRate),W-M,y,{align:'right'});
        y+=4.6;
        setF('normal',7.8,MUTED);doc.text('Tasa oficial BCV'+(bcvUpdated?' ('+new Date(bcvUpdated).toLocaleDateString('es-VE')+')':'')+': '+ves(bcvRate)+' por USD',W-M,y,{align:'right'});
      }

      // Llamado a la acción (lado izquierdo de los totales)
      const ctaY=doc.lastAutoTable.finalY+8;
      setF('bold',11,GREEN);doc.text('¿Listo para empezar?',M,ctaY+4);
      setF('normal',8.8,MUTED);
      doc.text(doc.splitTextToSize('Confirma tu pedido por WhatsApp al '+BIZ.phone+' y ponemos tu pieza en producción. Cotización válida hasta el '+vence+'.',tx-M-14),M,ctaY+10);

      // ── Condiciones ──
      const BOTTOM=H-20;
      const header2=()=>{
        doc.setFillColor(...CREAM);doc.rect(0,0,W,16,'F');doc.setFillColor(...GREEN);doc.rect(0,16,W,0.8,'F');
        setF('bold',10,GREEN);doc.text(BIZ.name,M,10.5);
        setF('normal',8.5,MUTED);doc.text('Cotización '+numCot,W-M,10.5,{align:'right'});
        return 28;
      };
      const ensure=h=>{if(y+h>BOTTOM){doc.addPage();y=header2();}};
      y+=9;
      ensure(20);
      setF('bold',12,GREEN);doc.text('Condiciones de pago y venta',M,y);
      y+=3;doc.setDrawColor(...LINE);doc.setLineWidth(0.4);doc.line(M,y,W-M,y);y+=7;
      const cls=[
        {t:'Política de pago 70/30',c:'Para iniciar la producción se requiere el 70% del total. El 30% restante se cancela al momento de la entrega o el envío.'},
        ...(div?[{t:'Pago en divisas',c:'Este precio es para pago en dólares (efectivo, Zelle o USDT). Si prefieres pagar en bolívares, pídenos la cotización a tasa BCV.'},
          {t:'Moneda',c:'Los montos están expresados en dólares estadounidenses (USD).'}]:[{t:'Monto en bolívares',c:'El equivalente en Bs. se calcula a la tasa oficial BCV del día de la cotización. Si el pago se realiza después de 24 horas, el monto en Bs. se recalcula a la tasa BCV vigente.'},
        {t:'Precio de referencia',c:'Los precios están expresados en dólares (USD) referenciales a la tasa oficial BCV. El monto en bolívares es su equivalente a esa tasa.'}]),
        {t:'Responsabilidad de diseño',c:'No somos responsables por fallas derivadas de archivos suministrados por el cliente. Optimizaciones técnicas pueden generar cargos adicionales.'},
        {t:'Cancelaciones',c:'Una vez iniciada la manufactura no se reembolsan anticipos por compromiso de materiales, energía y horas de máquina.'},
        {t:'Plazos',c:'Los tiempos de entrega son estimados. No nos responsabilizamos por retrasos derivados de fallas eléctricas o escasez de materia prima.'}
      ];
      // Dos columnas para que las condiciones queden en la misma hoja
      const gap=8,colWc=(CW-gap)/2;
      const measure=it=>{setF('normal',8.3,MUTED);const lines=doc.splitTextToSize(it.c,colWc-8);return {lines,h:4.8+lines.length*3.9+3.4};};
      const ms=cls.map(measure);
      const half=Math.ceil(cls.length/2);
      const colH=k=>ms.slice(k?half:0,k?cls.length:half).reduce((s,m)=>s+m.h,0);
      const drawClause=(it,m,i,x,yy)=>{
        doc.setFillColor(...GREEN2);doc.circle(x+2,yy-1.3,2.3,'F');
        setF('bold',7.2,[255,255,255]);doc.text(String(i+1),x+2,yy-0.1,{align:'center'});
        setF('bold',9.2,INK);doc.text(it.t,x+7,yy);
        setF('normal',8.3,MUTED);doc.text(m.lines,x+7,yy+4.8);
      };
      if(y+Math.max(colH(0),colH(1))<=BOTTOM){
        [0,1].forEach(k=>{let yy=y;for(let i=k?half:0;i<(k?cls.length:half);i++){drawClause(cls[i],ms[i],i,M+k*(colWc+gap),yy);yy+=ms[i].h;}});
        y+=Math.max(colH(0),colH(1));
      }else{
        cls.forEach((it,i)=>{ensure(ms[i].h);drawClause(it,ms[i],i,M,y);y+=ms[i].h;});
      }

      // ── Pie de página en todas las hojas ──
      const pages=doc.getNumberOfPages();
      for(let p=1;p<=pages;p++){
        doc.setPage(p);
        doc.setDrawColor(...LINE);doc.setLineWidth(0.3);doc.line(M,H-15,W-M,H-15);
        setF('normal',7.8,MUTED);
        doc.text([BIZ.name,'WhatsApp '+BIZ.phone,BIZ.email,BIZ.ig].filter(Boolean).join('  ·  '),M,H-9.5);
        doc.text('Página '+p+' de '+pages,W-M,H-9.5,{align:'right'});
      }

      const fname='Cotizacion_'+slugTaller()+'_'+cliente.replace(/\s+/g,'_')+'_'+fecha.replace(/\//g,'-')+'.pdf';
      // Compartir directo (WhatsApp, correo…) cuando el teléfono lo permite; si no, se descarga
      if(share&&navigator.canShare){
        let file=null,ok=false;
        try{file=new File([doc.output('blob')],fname,{type:'application/pdf'});ok=navigator.canShare({files:[file]});}catch(_){}
        if(ok){
          const go=()=>navigator.share({files:[file],title:'Cotización '+numCot});
          try{await go();return;}
          catch(e){
            if(e?.name==='AbortError')return;
            // El teléfono a veces exige un toque nuevo para abrir Compartir: se le pide con un botón
            if(e?.name==='NotAllowedError'){
              openModal('PDF listo','<p style="margin:0 0 14px;color:var(--text2);font-size:.92rem">El PDF de '+esc(numCot)+' ya está preparado. Toca el botón y elige WhatsApp.</p>',async()=>{
                closeModal();
                try{await go();}catch(e2){if(e2?.name!=='AbortError'){doc.save(fname);showToast('PDF descargado');}}
              },'Compartir PDF');
              return;
            }
          }
        }
      }
      doc.save(fname);
      showToast('PDF descargado');
    };



        // ── History ───────────────────────────────
    function renderHistory(){
      const txs=filteredTxs();
      const fIn=txs.filter(t=>t.type==='Ingreso').reduce((s,t)=>s+t.amount,0);
      const fOut=txs.filter(t=>t.type==='Egreso').reduce((s,t)=>s+t.amount,0);
      // categorías conocidas + cualquier categoría antigua presente en los datos
      const allCats=[...new Set([...CATS,...allTxs.map(t=>t.category).filter(Boolean)])];
      document.getElementById('main-content').innerHTML=`
        <div class="page-head page-head--row">
          <div>
            <div class="page-title">Historial</div>
            <div class="page-sub">Ingresos y egresos del negocio</div>
          </div>
          <button class="btn-ghost" onclick="exportCSV()"><i class="fa-solid fa-file-csv"></i> Exportar</button>
        </div>
        ${ordersSeg('historial')}
        <div class="filter-row">
          <select id="fil-type" onchange="applyFilter()">
            <option value="">Ingresos y egresos</option>
            <option value="Ingreso" ${filterType==='Ingreso'?'selected':''}>Solo ingresos</option>
            <option value="Egreso" ${filterType==='Egreso'?'selected':''}>Solo egresos</option>
          </select>
          <select id="fil-cat" onchange="applyFilter()">
            <option value="">Todas las categorías</option>
            ${allCats.map(c=>`<option value="${esc(c)}" ${filterCat===c?'selected':''}>${esc(c)}</option>`).join('')}
          </select>
          <input type="date" id="fil-from" value="${filterFrom}" onchange="applyFilter()" aria-label="Desde"/>
          <input type="date" id="fil-to" value="${filterTo}" onchange="applyFilter()" aria-label="Hasta"/>
          ${filterCat||filterFrom||filterTo||filterType?`<button class="btn-clear" onclick="clearFilter()"><i class="fa-solid fa-xmark"></i> Limpiar</button>`:''}
        </div>
        <div class="hist-totals">
          <div><span>Ingresos</span><strong class="pos">$${fmt(fIn)}</strong></div>
          <div><span>Egresos</span><strong class="neg">$${fmt(fOut)}</strong></div>
          <div><span>Balance</span><strong class="${fIn-fOut>=0?'pos':'neg'}">$${fmt(fIn-fOut)}</strong></div>
        </div>
        <div class="tx-count">${txs.length} registro${txs.length!==1?'s':''}</div>
        <div class="tx-list">
          ${txs.length===0?'<div class="empty">Sin resultados para este filtro</div>':txs.map(tx=>txRow(tx,true)).join('')}
        </div>`;
    }

