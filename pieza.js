// Inicio: el logo del taller convertido en una pieza 3D que se imprime capa por capa.
// Recibe cualquier logo (con o sin fondo), saca su silueta y le da grosor. Se descarga aparte, cuando la pantalla ya está lista.
const D = 4, F = 4, ALTO = 1.42, BASE = -.69, CREMA = [1, .94, .78];

// ── Del dibujo a la silueta ──
// Distancia de cada punto al borde del logo (algoritmo de Felzenszwalb y Huttenlocher)
function edt(g, w, h) {
    const n = Math.max(w, h), f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
    const linea = (ini, paso, largo) => {
        for (let q = 0; q < largo; q++) f[q] = g[ini + q * paso];
        v[0] = 0; z[0] = -1e20; z[1] = 1e20;
        for (let q = 1, k = 0; q < largo; q++) {
            let s;
            do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
            k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
        }
        for (let q = 0, k = 0; q < largo; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[ini + q * paso] = f[r] + (q - r) * (q - r); }
    };
    for (let x = 0; x < w; x++) linea(x, w, h);
    for (let y = 0; y < h; y++) linea(y * w, 1, w);
}
function distancia(m, w, h) {
    const fuera = new Float64Array(w * h), dentro = new Float64Array(w * h), r = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const d = .5 - m[i]; fuera[i] = m[i] >= .99 ? 0 : m[i] <= .01 ? 1e12 : Math.max(0, d) ** 2; dentro[i] = m[i] >= .99 ? 1e12 : m[i] <= .01 ? 0 : Math.max(0, -d) ** 2; }
    edt(fuera, w, h); edt(dentro, w, h);
    for (let i = 0; i < w * h; i++) r[i] = Math.min(1e3, Math.sqrt(fuera[i])) - Math.min(1e3, Math.sqrt(dentro[i]));
    return r;
}
const luz = (r, g, b) => .299 * r + .587 * g + .114 * b;
export function analizar(img) {
    const M = 14, e = 300 / Math.max(img.width, img.height), iw = Math.max(1, Math.round(img.width * e)), ih = Math.max(1, Math.round(img.height * e));
    let w = iw + M * 2, h = ih + M * 2;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, M, M, iw, ih);
    const px = x.getImageData(0, 0, w, h).data, N = w * h, m = new Float32Array(N);
    const en = (a, b) => 4 * ((b + M) * w + a + M), dif = (i, k) => Math.hypot(px[i] - k[0], px[i + 1] - k[1], px[i + 2] - k[2]);
    // ¿Trae fondo? Si las esquinas son opacas y del mismo color, ese color se quita
    const esq = [en(1, 1), en(iw - 2, 1), en(1, ih - 2), en(iw - 2, ih - 2)], k0 = [px[esq[0]], px[esq[0] + 1], px[esq[0] + 2]];
    const opaco = esq.every(i => px[i + 3] > 240), liso = opaco && esq.every(i => dif(i, k0) < 34);
    let area = 0;
    for (let i = 0; i < N; i++) { const a = px[i * 4 + 3] / 255; m[i] = liso ? a * Math.min(1, Math.max(0, (dif(i * 4, k0) - 26) / 44)) : a; m[i] = Math.min(1, Math.max(0, (m[i] - .2) / .6)); }
    // Poros sueltos que dejan los logos recortados: se tapan
    for (let y = 1; y < h - 1; y++) for (let X = 1; X < w - 1; X++) { const i = y * w + X; if (m[i] < 1) { let n = 0; for (const o of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) n += m[i + o] > .5; if (n > 6) m[i] = 1; } }
    for (let i = 0; i < N; i++) area += m[i];
    if (area < N * .004) return null;                 // logo vacío o de un solo color con su fondo
    // Color más común de la pieza, y lo que se distingue de él va en relieve
    const cub = {}; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let i = 0; i < N; i++) if (m[i] > .5) {
        const j = i * 4, k = (px[j] >> 5) << 6 | (px[j + 1] >> 5) << 3 | px[j + 2] >> 5, q = cub[k] || (cub[k] = [0, 0, 0, 0]);
        q[0]++; q[1] += px[j]; q[2] += px[j + 1]; q[3] += px[j + 2];
        const X = i % w, Y = i / w | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    const top = Object.values(cub).sort((a, b) => b[0] - a[0])[0], dom = [top[1] / top[0], top[2] / top[0], top[3] / top[0]];
    const caja = (x1 - x0 + 1) * (y1 - y0 + 1), placa = area / caja > .72, rel = new Float32Array(N); let ar = 0;
    if (placa) for (let i = 0; i < N; i++) { rel[i] = m[i] * Math.min(1, Math.max(0, (dif(i * 4, dom) - 40) / 50)); ar += rel[i]; }
    const hayRel = placa && ar > area * .01 && ar < area * .7;
    // Colores: los muy oscuros se aclaran para que se vean sobre el fondo verde; el borde toma el color de adentro
    let col = new Float32Array(N * 3), ya = new Uint8Array(N), otros = 0;
    for (let i = 0; i < N; i++) if (m[i] > .85) {
        const j = i * 4; let r = px[j] / 255, g = px[j + 1] / 255, b = px[j + 2] / 255; if (dif(j, dom) > 70) otros++;
        col.set([r, g, b], i * 3); ya[i] = 1;
    }
    const uno = otros < area * .05, tope = uno ? .5 : .24, fza = uno ? 1 : .5;
    for (let i = 0; i < N; i++) if (ya[i]) { const j = i * 3, l = luz(col[j], col[j + 1], col[j + 2]), t = l < tope ? Math.min(1, (1 - l / tope) ** .45 * 1.12) * fza : 0; for (let q = 0; q < 3; q++) col[j + q] += (CREMA[q] - col[j + q]) * t; }
    for (let v = 0; v < 12; v++) { const nu = ya.slice(); for (let i = w; i < N - w; i++) if (!ya[i]) { let n = 0, s = [0, 0, 0]; for (const o of [i - 1, i + 1, i - w, i + w]) if (ya[o]) { n++; for (let q = 0; q < 3; q++) s[q] += col[o * 3 + q]; } if (n) { nu[i] = 1; for (let q = 0; q < 3; q++) col[i * 3 + q] = s[q] / n; } } ya = nu; }
    const s1 = distancia(m, w, h), s2 = hayRel ? distancia(rel, w, h) : null, sd = new Float32Array(N * 2), rgb = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) { sd[i * 2] = s1[i]; sd[i * 2 + 1] = s2 ? s2[i] : 1e3; for (let q = 0; q < 3; q++) rgb[i * 4 + q] = Math.min(255, col[i * 3 + q] * 255); rgb[i * 4 + 3] = 255; }
    // Hasta dónde llega cada fila, para que la boquilla no se pasee por el aire
    const filas = []; for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let X = 0; X < w; X++) if (m[y * w + X] > .5) { if (a < 0) a = X; b = X; } filas.push(a < 0 ? null : [a, b]); }
    return { w, h, sd, rgb, filas, x0, x1: x1 + 1, y0, y1: y1 + 1 };
}

// ── La escena ──
const VERT = `#version 300 es
layout(location=0) in vec2 a;out vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 v;out vec4 sal;
uniform sampler2D uSd,uCo;
uniform vec2 uCaja,uCen,uMed;uniform float uEsc,uAsp,uGiro,uIncl,uFre,uAlfa,uPix,uBrillo,uCalor,uCapa;uniform vec3 uBoq;uniform vec2 uPlaca;
const float Y0=${BASE.toFixed(3)},E1=.068,E2=.105,R=.012;
vec2 uvDe(vec2 p){return vec2((p.x-uCen.x)/uCaja.x,-(p.y-uCen.y)/uCaja.y)*.5+.5;}
vec2 silueta(vec2 p){vec2 q=p-uCen,f=max(abs(q)-uCaja*.985,0.);return texture(uSd,clamp(uvDe(p),.005,.995)).rg*uEsc+length(f);}
float grosor(float d,float z,float h){vec2 w=vec2(d+R,abs(z)-h+R);return min(max(w.x,w.y),0.)+length(max(w,0.))-R;}
float pieza(vec3 p){vec2 s=silueta(p.xy);return max(min(grosor(s.x,p.z,E1),grosor(max(s.y,s.x),p.z,E2)),p.y-uFre);}
float cajaR(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float boquilla(vec3 p){
  p-=uBoq;if(p.y>1.2)return 9.;
  float r=length(p.xz),c=max((r-.012-max(p.y,0.)*.62)*.84,max(-p.y,p.y-.085));
  float b=cajaR(p-vec3(0.,.135,0.),vec3(.092,.052,.075),.016);
  float t=max(r-.045,abs(p.y-.26)-.09);float al=max(r-(.078+.0*p.y),max(abs(p.y-.29)-.075,.011-abs(fract((p.y-.2)*28.)-.5)*.036));
  float carro=cajaR(p-vec3(0.,.43,-.03),vec3(.17,.09,.1),.03);
  float riel=max(length(p.yz-vec2(.43,-.1))-.03,abs(p.x+uBoq.x)-uPlaca.x-.25);
  return min(min(min(c,b),min(t,al)),min(carro,riel));
}
vec2 mapa(vec3 p){float a=pieza(p),b=uBoq.y>5.?9.:boquilla(p);return a<b?vec2(a,0.):vec2(b,1.);}
vec3 estudio(vec3 d){
  vec3 c=mix(vec3(.05,.09,.075),vec3(.30,.40,.35),smoothstep(-.4,.9,d.y));
  c+=vec3(1.,.96,.86)*1.5*smoothstep(.72,.95,dot(d,normalize(vec3(-.6,.62,.6))));
  c+=vec3(.55,.9,.72)*.8*smoothstep(.55,.95,dot(d,normalize(vec3(.95,.15,-.25))));
  return c;
}
vec3 normal(vec3 p){vec2 e=vec2(.0028,0.);return normalize(vec3(mapa(p+e.xyy).x-mapa(p-e.xyy).x,mapa(p+e.yxy).x-mapa(p-e.yxy).x,mapa(p+e.yyx).x-mapa(p-e.yyx).x));}
const vec3 L=vec3(-.52,.68,.52);
float sombra(vec3 p,int n){float s=1.,t=.03;for(int i=0;i<n;i++){float d=mapa(p+L*t).x;s=min(s,9.*d/t);t+=clamp(d,.02,.16);if(s<.02||t>1.9)break;}return clamp(s,0.,1.);}
vec3 material(vec3 p,vec3 n,vec3 rd,float id,bool lejos){
  vec3 base;float br=26.,es=.30;
  if(id>.5){
    vec3 q=p-uBoq;base=q.y<.086?vec3(.86,.62,.28):q.y<.19?vec3(.20,.22,.21):q.y<.37?vec3(.62,.65,.63):vec3(.13,.17,.15);es=q.y<.37?.75:.3;br=60.;
    base+=vec3(1.,.42,.12)*uCalor*exp(-max(q.y,0.)*30.)*.9;
  }else{
    base=texture(uCo,clamp(uvDe(p.xy),.005,.995)).rgb;base*=base;
    float cara=1.-abs(n.y),f=p.y/uCapa*6.28318;                   // surcos de las capas
    float dt=lejos?0.:smoothstep(3.2,1.2,uPix*6.28318*${D}./uCapa);
    n=normalize(n+vec3(0.,sin(f)*.2*cara*dt,0.));base*=1.-.07*(.5+.5*cos(f))*cara*dt;
  }
  float dif=max(dot(n,L),0.),s=lejos?1.:sombra(p+n*.008,14);
  float ao=lejos?1.:clamp(.45+.55*mapa(p+n*.09).x/.09,0.,1.);
  vec3 ref=reflect(rd,n);float fr=pow(1.-max(dot(n,-rd),0.),4.);
  vec3 c=base*(vec3(1.55,1.46,1.28)*dif*s+estudio(n)*.8*ao);
  c+=estudio(ref)*(es*.22+fr*.5)*ao*(.4+.6*s);
  c+=vec3(1.,.95,.84)*pow(max(dot(ref,L),0.),br)*es*s;
  if(id<.5){
    float h=max(uFre-p.y,0.),dx=abs(p.x-uBoq.x);
    c+=vec3(1.,.47,.14)*uCalor*(exp(-h*44.)*(.10+1.5*exp(-dx*7.))+.32*exp(-h*9.-dx*5.));
    float ba=p.x*.55+p.y-uBrillo;c+=vec3(1.,.95,.8)*.5*exp(-ba*ba*42.)*(.3+dif);
  }
  return c;
}
vec4 marcha(vec3 ro,vec3 rd,float t,float fin,int n,out vec3 cerca){
  float mi=9.,tm=t,id=0.;
  for(int i=0;i<n;i++){vec3 p=ro+rd*t;vec2 m=mapa(p);if(m.x/t<mi){mi=m.x/t;tm=t;id=m.y;}if(m.x<min(.0005,uPix*.14)*t||t>fin)break;t+=m.x*.92;}
  cerca=ro+rd*tm;return vec4(mi,tm,id,0.);
}
void main(){
  vec3 ro=vec3(0.,.02,${D}.),rd=normalize(vec3(v.x*uAsp,v.y,-${F}.));
  float c=cos(uIncl),s=sin(uIncl);mat3 X=mat3(1.,0.,0.,0.,c,-s,0.,s,c);c=cos(uGiro);s=sin(uGiro);mat3 Y=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
  ro=Y*(X*ro);rd=Y*(X*rd);
  vec4 o=vec4(0.);
  // Cama: placa oscura con reflejo
  float tp=(Y0-ro.y)/rd.y;
  if(rd.y<0.){
    vec3 p=ro+rd*tp;vec2 q=abs(p.xz)-uPlaca+.09;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.09,px=uPix*tp/max(-rd.y,.15);
    float al=smoothstep(px,-px,d);
    if(al>0.){
      vec3 b=vec3(.040,.066,.055);vec2 g=abs(fract(p.xz/.16)-.5);
      b+=vec3(.05,.085,.068)*smoothstep(.5-px*4.,.5,max(g.x,g.y))*.55;
      b+=vec3(.92,.80,.52)*.55*smoothstep(.012+px,.004,abs(d+.03));
      b*=.45+.75*sombra(p+vec3(0.,.004,0.),18);
      vec3 r=reflect(rd,vec3(0.,1.,0.)),k;vec4 m=marcha(p,r,.01,1.7,22,k);float fr=.16+.5*pow(1.+rd.y,5.);
      if(m.x<.006)b+=material(k,normal(k),r,m.z,true)*fr*exp(-(k.y-Y0)*2.6);
      b+=vec3(1.,.45,.13)*uCalor*.35*exp(-length(p-uBoq)*3.4);
      o=vec4(sqrt(b/(1.+b*.25))*al,al);
    }
    float so=.34*(1.-al)*smoothstep(.34,0.,d);o+=vec4(0.,0.,0.,so);
  }
  // Pieza y boquilla
  vec3 lim=vec3(uMed.x+.36,1.75,.2),a=(-lim-ro)/rd,b=(lim-ro)/rd,mn=min(a,b),mx=max(a,b);float t0=max(max(mn.x,mn.y),mn.z),t1=min(min(mx.x,mx.y),mx.z);
  if(t1>t0){
    vec3 p;vec4 m=marcha(ro,rd,max(t0,.5),t1,76,p);float al=clamp(1.15-m.x/uPix,0.,1.);
    if(al>0.&&p.y>Y0-.004){vec3 k=material(p,normal(p),rd,m.z,false);k=sqrt(k/(1.+k*.22));o=vec4(k*al,al)+o*(1.-al);}
  }
  sal=o*uAlfa;
}`;

export function montarLogo(lienzo, { quieta = false, dura = 8.5, alListo = () => {}, alTerminar = null } = {}) {
    const gl = lienzo.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return null;
    const comp = (t, c) => { const s = gl.createShader(t); gl.shaderSource(s, c); gl.compileShader(s); return s; };
    const pr = gl.createProgram(), sv = comp(gl.VERTEX_SHADER, VERT), sf = comp(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(pr, sv); gl.attachShader(pr, sf); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('Logo 3D:', gl.getShaderInfoLog(sf) || gl.getProgramInfoLog(pr)); return null; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = {}; for (const n of ['uSd', 'uCo', 'uCaja', 'uCen', 'uMed', 'uEsc', 'uAsp', 'uGiro', 'uIncl', 'uFre', 'uAlfa', 'uPix', 'uBrillo', 'uCalor', 'uCapa', 'uBoq', 'uPlaca']) U[n] = gl.getUniformLocation(pr, n);
    const tex = i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
    tex(0); tex(1); gl.uniform1i(U.uSd, 0); gl.uniform1i(U.uCo, 1);

    const IMPRIME = dura, LUCE = 9, SALE = .7, VUELTAS = 5;
    let A = null, geo = null, fase = 'imprime', t = 0, reloj = 0, vueltas = 0, antes = 0, cuadro = 0, vivo = true, visible = true, listo = false;
    let giroX = 0, vel = 0, arrastra = false, px = 0, nx = 0, calidad = 1, lento = 0, asp = 1;
    // Tamaño de la pieza según el espacio: el logo siempre entra completo
    const medidas = () => {
        if (!A) return;
        const W = A.x1 - A.x0, H = A.y1 - A.y0, e = Math.min(ALTO / H, Math.min(3.4, asp * 1.5) / W), alto = H * e, ancho = W * e;
        geo = { e, alto, ancho, cx: 0, cy: BASE + alto / 2 };
        const mx = (A.x0 + A.x1) / 2 - A.w / 2, my = (A.y0 + A.y1) / 2 - A.h / 2;
        gl.uniform2f(U.uCaja, A.w * e / 2, A.h * e / 2); gl.uniform2f(U.uCen, -mx * e, geo.cy + my * e);
        gl.uniform2f(U.uMed, ancho / 2, alto / 2); gl.uniform1f(U.uEsc, e); gl.uniform1f(U.uCapa, alto / Math.max(26, Math.round(58 * alto / ALTO)));
        gl.uniform2f(U.uPlaca, ancho / 2 + .17, .33);
    };
    const pintar = dt => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2) * calidad, cw = lienzo.clientWidth, ch = lienzo.clientHeight;
        if (!cw || !ch || !A) return false;
        const k = Math.min(dpr, Math.sqrt(520000 / (cw * ch))), w = Math.round(cw * k), h = Math.round(ch * k);
        if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
        if (Math.abs(asp - w / h) > .01 || !geo) { asp = w / h; medidas(); }
        const p = fase === 'imprime' ? Math.min(1, t / IMPRIME) : 1, y = BASE + geo.alto * p, activo = fase === 'imprime';
        const f = A.filas[Math.min(A.h - 1, Math.max(0, Math.round(A.y1 - 1 - (A.y1 - A.y0 - 1) * p)))], mx = (A.x0 + A.x1) / 2;
        const a = f ? (f[0] - mx) * geo.e : nx, b = f ? (f[1] - mx) * geo.e : nx, o = Math.asin(Math.sin(t * 5.4)) / Math.PI + .5;
        nx += ((a + (b - a) * o) - nx) * Math.min(1, dt * 16);
        const sube = activo ? 0 : fase === 'luce' ? Math.pow(Math.min(1, t / 1.1), 2) * 1.6 : 9;
        gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(U.uAsp, asp); gl.uniform1f(U.uPix, 2 / h / F); gl.uniform1f(U.uIncl, .2);
        gl.uniform1f(U.uGiro, giroX + (quieta ? -.35 : .4 * Math.sin(reloj * .52 - .9)));
        gl.uniform1f(U.uFre, activo ? y : 9); gl.uniform1f(U.uAlfa, fase === 'sale' ? Math.max(0, 1 - t / SALE) : activo ? Math.min(1, t / .5) : 1);
        gl.uniform1f(U.uCalor, activo ? 1 : fase === 'luce' ? Math.max(0, 1 - t / 1.4) : 0);
        gl.uniform1f(U.uBrillo, fase === 'luce' && !quieta ? -2.6 + Math.max(0, t - .9) * 2.6 : -9);
        gl.uniform3f(U.uBoq, nx, sube > 1.5 || quieta ? 9 : y + .004 + sube, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!listo) { listo = true; alListo(); }
        return true;
    };
    const paso = ahora => {
        cuadro = 0; if (!vivo || !visible || !A) return;
        const real = antes ? (ahora - antes) / 1000 : .016, dt = Math.min(real, .05); antes = ahora;
        // Si el teléfono va justo, baja la nitidez en vez de trabarse
        if (real > .034 && real < .5) { if (++lento > 10 && calidad > .4) { calidad *= .8; lento = 0; } } else if (lento > 0) lento -= .5;
        t += dt; reloj += dt;
        if (fase === 'imprime' && t >= IMPRIME) { fase = 'luce'; t = 0; }
        else if (fase === 'luce' && alTerminar && t > 1.2) { const f = alTerminar; alTerminar = null; f(); }
        else if (fase === 'luce' && t >= LUCE && !arrastra && vueltas < VUELTAS - 1) { fase = 'sale'; t = 0; }
        else if (fase === 'sale' && t >= SALE) { fase = 'imprime'; t = 0; vueltas++; }
        if (!arrastra) { giroX += vel * dt; vel *= Math.exp(-dt * 2.4); giroX *= Math.exp(-dt * .5); }
        pintar(dt);
        if (fase === 'luce' && t > 45 && !arrastra) return;         // nadie lo está mirando: descansa la batería
        pedir();
    };
    const pedir = () => { if (!cuadro && vivo && visible && !quieta && A) cuadro = requestAnimationFrame(paso); };
    const bajar = e => { arrastra = true; px = e.clientX; vel = 0; if (fase === 'luce' && t > 40) t = 5; antes = 0; pedir(); try { lienzo.setPointerCapture(e.pointerId); } catch { } };
    const mover = e => { if (!arrastra) return; const d = (e.clientX - px) * .011; giroX += d; vel = Math.max(-6, Math.min(6, d * 50)); px = e.clientX; };
    const soltar = () => { arrastra = false; };
    const ev = [['pointerdown', bajar], ['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]];
    if (!quieta) ev.forEach(([n, f]) => lienzo.addEventListener(n, f));
    const vista = new IntersectionObserver(([e]) => { visible = e.isIntersecting; antes = 0; pedir(); }); vista.observe(lienzo);
    const tam = new ResizeObserver(() => { if (quieta) pintar(0); }); tam.observe(lienzo);
    return {
        // Pone un logo nuevo y lo imprime desde cero. Devuelve false si no se le puede sacar una figura.
        poner(img) {
            const n = analizar(img); if (!n) return false;
            A = n; geo = null;
            gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, n.w, n.h, 0, gl.RG, gl.FLOAT, n.sd);
            gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n.w, n.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, n.rgb);
            this.reimprimir(); return true;
        },
        reimprimir() { fase = quieta ? 'luce' : 'imprime'; t = quieta ? 5 : 0; vueltas = 0; antes = 0; if (quieta) pintar(0); else pedir(); },
        // Solo para las pruebas: dibuja un momento exacto
        ver(f, seg, giro) { fase = f; t = seg; cancelAnimationFrame(cuadro); cuadro = 0; for (let i = 0; i < 30; i++) { reloj = 1.73 + (giro || 0); } nx = 0; pintar(1); vivo = false; },
        destruir() { vivo = false; cancelAnimationFrame(cuadro); vista.disconnect(); tam.disconnect(); ev.forEach(([n, f]) => lienzo.removeEventListener(n, f)); },
    };
}
