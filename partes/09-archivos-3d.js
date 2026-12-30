    // ── Carga de librerías externas solo cuando hacen falta ──
    const scriptP={};
    // Huella de cada librería externa: si alguien la altera en su servidor, el navegador se niega a ejecutarla
    const SRI={
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js':'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk',
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.28/jspdf.plugin.autotable.min.js':'sha384-vxxMdt1K6XlME6zkLsgFrrHIeC7XIdAo1GW/uhhObjJXnymxiIi/eoMXsKJA13ZJ',
      'https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js':'sha384-DT0Ls0mO7JmjTnT+oBuMhEJzYJO1zUqzuuMXNdnOmOQRIpN2BgSjvBV/j50NngIT'
    };
    const loadScriptOnce=src=>scriptP[src]||(scriptP[src]=new Promise((res,rej)=>{
      const s=document.createElement('script');s.src=src+(SRI[src]?'?i=1':'');if(SRI[src]){s.integrity=SRI[src];s.crossOrigin='anonymous';}s.onload=res;
      s.onerror=()=>{delete scriptP[src];rej(new Error('script'));};
      document.head.appendChild(s);
    }));

    // ── 1) Leer el archivo laminado (G-code o .3mf): gramos, tiempo y material ──
    const hms=s=>{const m=String(s).trim().match(/^(?:(\d+)d)?\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?/);return m?(+m[1]||0)*86400+(+m[2]||0)*3600+(+m[3]||0)*60+(+m[4]||0):0;};
    function parseGcodeText(txt){
      const out={sec:0,g:0,mat:''};let m;
      const sum=s=>s.split(/[,;]/).map(parseFloat).filter(n=>!isNaN(n)).reduce((a,b)=>a+b,0);
      // Tiempo: Bambu / Orca / PrusaSlicer / Cura
      if((m=txt.match(/total estimated time:\s*([0-9dhms ]+)/i)))out.sec=hms(m[1]);
      if(!out.sec&&(m=txt.match(/estimated printing time \(normal mode\)\s*=\s*([0-9dhms ]+)/i)))out.sec=hms(m[1]);
      if(!out.sec&&(m=txt.match(/estimated printing time[^=\n]*=\s*([0-9dhms ]+)/i)))out.sec=hms(m[1]);
      if(!out.sec&&(m=txt.match(/^;\s*TIME:\s*(\d+)/m)))out.sec=+m[1];
      // Gramos
      if((m=txt.match(/total filament used \[g\]\s*[=:]\s*([\d.]+)/i)))out.g=+m[1];
      if(!out.g&&(m=txt.match(/total filament weight \[g\]\s*[=:]\s*([\d.,; ]+)/i)))out.g=sum(m[1]);
      if(!out.g&&(m=txt.match(/filament used \[g\]\s*[=:]\s*([\d.,; ]+)/i)))out.g=sum(m[1]);
      // Material
      if((m=txt.match(/;\s*filament_type\s*=\s*([^\n;,"]+)/i)))out.mat=m[1].trim();
      // Cura solo da metros: se convierten a gramos con la densidad del material (aproximado)
      if(!out.g&&(m=txt.match(/;\s*Filament used:\s*([\d.]+)\s*m/i))){
        const dens={PLA:1.24,PETG:1.27,ABS:1.04,TPU:1.21}[(out.mat||'').toUpperCase()]||1.24;
        out.g=+m[1]*2.405*dens;out.approx=true;
      }
      return out;
    }
    async function parse3mf(file){
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js');
      const buf=new Uint8Array(await file.arrayBuffer());
      const dec=new TextDecoder();
      const out={sec:0,g:0,mat:''};
      const info=window.fflate.unzipSync(buf,{filter:f=>/slice_info\.config$/i.test(f.name)});
      const k=Object.keys(info)[0];
      if(k){
        const x=dec.decode(info[k]);
        for(const m of x.matchAll(/key="prediction"\s+value="(\d+)"/g))out.sec+=+m[1];
        for(const m of x.matchAll(/key="weight"\s+value="([\d.]+)"/g))out.g+=+m[1];
        const t=x.match(/<filament[^>]*\stype="([^"]+)"/);if(t)out.mat=t[1];
      }
      if(!out.sec&&!out.g){
        const gcs=window.fflate.unzipSync(buf,{filter:f=>/\.gcode$/i.test(f.name)});
        if(!Object.keys(gcs).length){
          // Sin laminar: se mide el modelo
          const ms=window.fflate.unzipSync(buf,{filter:f=>/\.model$/i.test(f.name)});
          const m=mesh3mf(ms);
          if(m)return {mesh:m};
        }
      }
      if(!out.sec||!out.g){
        const gc=window.fflate.unzipSync(buf,{filter:f=>/\.gcode$/i.test(f.name)});
        const g=Object.keys(gc)[0];
        if(g){
          const b=gc[g];
          const p=parseGcodeText(dec.decode(b.subarray(0,400000))+'\n'+dec.decode(b.subarray(Math.max(0,b.length-400000))));
          out.sec=out.sec||p.sec;out.g=out.g||p.g;out.mat=out.mat||p.mat;out.approx=p.approx;
        }
      }
      return out;
    }
    // ── Modelo sin laminar (STL o .3mf): se mide el volumen y la superficie y se estiman gramos y tiempo ──
    // Fórmula calibrada con 72 archivos laminados de 3dproject: paredes de 0,8 mm + 15 % de relleno.
    const DENS={PLA:1.24,PETG:1.27,ABS:1.04,TPU:1.21,ASA:1.07};
    function newAcc(){return {V:0,A:0,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};}
    function addTri(acc,ax,ay,az,bx,by,bz,cx,cy,cz){
      const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      acc.A+=Math.sqrt(nx*nx+ny*ny+nz*nz)/2;
      acc.V+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx))/6;
      for(const [x,y,z] of [[ax,ay,az],[bx,by,bz],[cx,cy,cz]]){
        if(x<acc.lo[0])acc.lo[0]=x;if(y<acc.lo[1])acc.lo[1]=y;if(z<acc.lo[2])acc.lo[2]=z;
        if(x>acc.hi[0])acc.hi[0]=x;if(y>acc.hi[1])acc.hi[1]=y;if(z>acc.hi[2])acc.hi[2]=z;
      }
    }
    function parseSTL(buf){
      const acc=newAcc(),dv=new DataView(buf),n=buf.byteLength>=84?dv.getUint32(80,true):0;
      if(n>0&&84+n*50===buf.byteLength){
        for(let i=0,o=84;i<n;i++,o+=50){
          const f=k=>dv.getFloat32(o+12+k*4,true);
          addTri(acc,f(0),f(1),f(2),f(3),f(4),f(5),f(6),f(7),f(8));
        }
      }else{
        const txt=new TextDecoder().decode(buf),v=[];
        for(const m of txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g))v.push(+m[1],+m[2],+m[3]);
        for(let i=0;i+8<v.length;i+=9)addTri(acc,v[i],v[i+1],v[i+2],v[i+3],v[i+4],v[i+5],v[i+6],v[i+7],v[i+8]);
      }
      return acc;
    }
    // .3mf sin laminar: todas las piezas de la placa, con sus copias y escalas
    function mesh3mf(files){
      const dec=new TextDecoder(),models={};
      for(const [name,data] of Object.entries(files)){
        const xml=dec.decode(data),objs={};
        for(const m of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)){
          const id=(m[1].match(/\bid="(\d+)"/)||[])[1];if(!id)continue;
          const body=m[2];
          if(body.includes('<mesh')){
            const v=[];for(const x of body.matchAll(/<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g))v.push(+x[1],+x[2],+x[3]);
            const acc=newAcc();
            for(const tr of body.matchAll(/<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/g)){
              const a=tr[1]*3,b=tr[2]*3,c=tr[3]*3;
              addTri(acc,v[a],v[a+1],v[a+2],v[b],v[b+1],v[b+2],v[c],v[c+1],v[c+2]);
            }
            objs[id]={mesh:acc};
          }else objs[id]={comps:[...body.matchAll(/<component\b([^>]*)\/?>/g)].map(c=>c[1])};
        }
        models['/'+name.replace(/^\//,'')]=objs;
      }
      const det=tr=>{if(!tr)return 1;const a=tr.trim().split(/\s+/).map(Number);return Math.abs(a[0]*(a[4]*a[8]-a[5]*a[7])-a[1]*(a[3]*a[8]-a[5]*a[6])+a[2]*(a[3]*a[7]-a[4]*a[6]));};
      const resolve=(path,id,depth)=>{
        const o=models[path]?.[id];if(!o||depth>5)return {V:0,A:0};
        if(o.mesh)return {V:Math.abs(o.mesh.V),A:o.mesh.A,box:o.mesh};
        let V=0,A=0;
        for(const c of o.comps){
          const cid=(c.match(/objectid="(\d+)"/)||[])[1],pp=(c.match(/p:path="([^"]+)"/)||[])[1],d=det((c.match(/transform="([^"]+)"/)||[])[1]);
          const r=resolve(pp||path,cid,depth+1);V+=r.V*d;A+=r.A*Math.pow(d,2/3);
        }
        return {V,A};
      };
      const main=Object.keys(models).find(k=>/3d\/3dmodel\.model$/i.test(k));if(!main)return null;
      const xml=dec.decode(files[main.slice(1)]||files[main]);
      const build=(xml.match(/<build[^>]*>([\s\S]*?)<\/build>/)||[])[1]||'';
      let V=0,A=0,n=0,box=null;
      for(const it of build.matchAll(/<item\b([^>]*)\/?>/g)){
        if(/printable="0"/.test(it[1]))continue;
        const id=(it[1].match(/objectid="(\d+)"/)||[])[1],d=det((it[1].match(/transform="([^"]+)"/)||[])[1]);
        const r=resolve(main,id,0);V+=r.V*d;A+=r.A*Math.pow(d,2/3);n++;if(n===1&&r.box&&d>0.99&&d<1.01)box=r.box;
      }
      return V>0?{V,A,n,lo:box?.lo,hi:box?.hi}:null;
    }
    function estimateMesh(m,mat){
      const Vc=m.V/1000,Ac=m.A/100,shell=Math.min(Vc,Ac*0.08);
      const dens=DENS[String(mat||'PLA').toUpperCase()]||1.24;
      const g=dens*(shell+Math.max(0,Vc-shell)*0.15)*1.05;     // calibrado: el laminador da ~5 % más
      const min=13.5*Math.pow(Math.max(g,0.5),0.616);           // calibrado con tus tiempos reales
      return {g:g*1.15,sec:min*1.2*60,gBase:g,minBase:min};     // margen: +15 % gramos, +20 % tiempo
    }

    function setMaterial(mat){
      const sel=document.getElementById('q-material');if(!sel||!mat)return;
      if(![...sel.options].some(o=>o.value===mat))sel.add(new Option(mat,mat));
      sel.value=mat;
    }
    window.loadPrintFile=async file=>{
      if(!file)return;
      {const sub=document.getElementById('file-drop-sub');if(sub)sub.textContent='Laminado (G-code o .3mf) o el modelo sin laminar (STL o .3mf): llena los gramos y el tiempo';}
      const name=file.name||'',low=name.toLowerCase();
      let r=null;
      try{
        if(low.endsWith('.3mf'))r=await parse3mf(file);
        else if(/\.(gcode|gco|g)$/.test(low)){
          const head=await file.slice(0,400000).text();
          const tail=file.size>400000?await file.slice(Math.max(400000,file.size-400000)).text():'';
          r=parseGcodeText(head+'\n'+tail);
        }else if(low.endsWith('.stl')){
          if(file.size>150e6){showToast('El STL es muy grande (más de 150 MB)','err');return;}
          const m=parseSTL(await file.arrayBuffer());
          r=Math.abs(m.V)>0?{mesh:{V:Math.abs(m.V),A:m.A,lo:m.lo,hi:m.hi,n:1}}:null;
        }else{showToast('Usa un G-code, un .3mf o un STL','err');return;}
      }catch(_){showToast('No se pudo leer el archivo','err');return;}
      if(r&&r.mesh){
        const mat=document.getElementById('q-material')?.value||'PLA',e=estimateMesh(r.mesh,mat);
        const set=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
        const mins=Math.max(1,Math.round(e.sec/60));
        set('q-horas',Math.floor(mins/60));set('q-minutos',mins%60);set('q-gramos',Math.max(1,Math.round(e.g*10)/10));
        if(r.mesh.lo&&isFinite(r.mesh.lo[0])){const d=i=>Math.round((r.mesh.hi[i]-r.mesh.lo[i])*10)/10;set('q-dim-x',d(0));set('q-dim-y',d(1));set('q-dim-z',d(2));}
        const pz=document.getElementById('q-pieza');
        if(pz&&(!pz.value.trim()||pz.value==='Pieza Personalizada'))pz.value=name.replace(/\.(stl|3mf)$/i,'').replace(/[_+-]+/g,' ').slice(0,60);
        setDirty(true);calcQuote();
        const sub=document.getElementById('file-drop-sub');
        if(sub)sub.innerHTML='<strong>Estimado</strong> desde '+esc(name)+(r.mesh.n>1?' ('+r.mesh.n+' piezas)':'')+': '+Math.round(e.g)+' g y '+fmtMin(mins)+' con margen. Lamínalo antes de imprimir.';
        showToast('Estimado sin laminar: '+Math.round(e.g)+' g · '+fmtMin(mins)+' (con margen) ✓');
        return;
      }
      if(!r||(!r.sec&&!r.g)){showToast('Ese archivo no trae tiempo ni gramos. Expórtalo ya laminado.','err');return;}
      const set=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v;};
      if(r.sec){const mins=Math.max(1,Math.round(r.sec/60));set('q-horas',Math.floor(mins/60));set('q-minutos',mins%60);}
      if(r.g)set('q-gramos',Math.max(1,Math.round(r.g*10)/10));
      if(r.mat){
        const mat=r.mat.toUpperCase().split(/[\s;,]/)[0];
        setMaterial(mat);
        const pm=cotizCfg.matPrices?.[mat];if(pm!=null)set('q-costoMat',Number(pm).toFixed(2));
        set('q-spool','');
      }
      const pz=document.getElementById('q-pieza');
      if(pz&&(!pz.value.trim()||pz.value==='Pieza Personalizada'))pz.value=name.replace(/(\.gcode)?\.(3mf|gcode|gco|g)$/i,'').replace(/[_-]+/g,' ').slice(0,60);
      setDirty(true);
      calcQuote();
      showToast('Leído: '+(r.g?(Math.round(r.g*10)/10)+' g'+(r.approx?' aprox.':''):'sin gramos')+' · '+(r.sec?fmtMin(r.sec/60):'sin tiempo')+(r.mat?' · '+r.mat:''));
    };

    // ── 4) Bobinas en el cotizador ──
    function fillSpoolSelect(){
      const sel=document.getElementById('q-spool');if(!sel)return;
      const cur=sel.value||quoteDraft?.['q-spool']||'';
      sel.innerHTML='<option value="">Sin bobina (precio manual)</option>'+spools.map(s=>`<option value="${s.id}">${esc(s.name)} · ${esc(s.material)} · quedan ${Math.round(s.restante||0)} g</option>`).join('');
      if([...sel.options].some(o=>o.value===cur))sel.value=cur;
    }
    // Dice si la bobina elegida alcanza para todo el pedido que se está cotizando
    function updateSpoolWarn(){
      const el=document.getElementById('q-spool-warn');if(!el)return;
      const sid=document.getElementById('q-spool')?.value,sp=spools.find(x=>x.id===sid);
      const need=allPieces().filter(i=>i.spoolId===sid).reduce((t,i)=>t+(i.gramos||0)*(i.cant||1)*(1+(i.errPct||0)/100),0);
      if(!sp||!(need>0)){el.innerHTML='';return;}
      // si se está editando un pedido ya confirmado, sus gramos ya están descontados de la bobina
      const mine=((findQ(editingQuote?.id)?.spoolUse||[]).find(u=>u.id===sid)||{}).g||0;
      const have=(sp.restante||0)+mine;
      el.innerHTML=have<need?`<span class="neg"><i class="fa-solid fa-triangle-exclamation"></i> <strong>No alcanza:</strong> esta bobina tiene ${Math.round(have)} g y el pedido necesita ${Math.round(need)} g. Faltan ${Math.round(need-have)} g.</span>`
        :have-need<LOW_STOCK?`Alcanza, pero la bobina quedará con solo ${Math.round(have-need)} g.`:'';
    }
    window.changeSpool=()=>{
      const s=spools.find(x=>x.id===document.getElementById('q-spool')?.value);
      if(s){
        setMaterial(String(s.material||'PLA').toUpperCase());
        const el=document.getElementById('q-costoMat');
        if(el&&s.peso>0)el.value=(s.costo/s.peso*1000).toFixed(2);
      }
      calcQuote();
    };

