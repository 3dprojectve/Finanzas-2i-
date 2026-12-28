// Pieza 3D de Inicio: una lámpara que se imprime según la meta del mes. Se descarga aparte, cuando la pantalla ya está lista.
const CAPAS = 58;
const PERFIL = 7;
const COMUN = `#version 300 es
precision highp float;precision highp int;
uniform float uA,uB,uOla,uIntro,uT,uGiro,uIncl,uAsp,uFoco,uMouse,uFuerza,uBoq,uLejos;
uniform vec3 uColA,uColB;
const float PI=3.14159265,ALTO=1.24;
float forma(float k,float a,float t){
  if(k<.5){float p=.25+.21*sin(PI*(.10+.78*t))+.05*smoothstep(.82,1.,t);return p*(1.+.11*cos(7.*a+t*6.2));}
  if(k<1.5){float g=a+t*2.1,c=abs(cos(g)),s=abs(sin(g));c*=c;c*=c;c*=c;s*=s;s*=s;s*=s;return .385*pow(c+s,-.125)*(1.-.1*sin(PI*t));}
  if(k<2.5){float e=2.*t-1.;return .5*sqrt(max(1.-e*e*.86,.02))*(1.+.055*sin(18.*a+t*9.)*sin(PI*t));}
  float s=PI/3.,q=mod(a+t*1.15,s)-s*.5;return (.27+.2*t)*cos(s*.5)/cos(q)*(1.+.02*sin(t*40.));
}
float lampara(){
  float f=(1.-step(.5,abs(uB-2.)))*smoothstep(.55,1.05,uOla),v=uIntro>.5?0.:(1.-step(.5,abs(uA-2.)))*(1.-smoothstep(0.,.45,uOla));
  return max(f,v)*(.93+.07*sin(uT*1.7));
}
float mezcla(float t){return smoothstep(uOla-.05,uOla+.05,t);}
float radio(float a,float t){
  float m=mezcla(t),r=mix(forma(uB,a,t),forma(uA,a,t),uIntro>.5?0.:m);
  float c=1.-abs(2.*m-1.);
  r+=uIntro>.5?0.:.05*c;
  float d=t-uMouse;
  r*=1.+uFuerza*.16*exp(-d*d*70.)*(1.+.35*sin(5.*a-uT*5.));
  return r;
}
float torsion(float t){float d=t-uMouse;return uFuerza*.55*exp(-d*d*40.);}
vec3 aVista(vec3 p){
  float c=cos(uGiro),s=sin(uGiro);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  c=cos(uIncl);s=sin(uIncl);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);
}
vec4 proyecta(vec3 v){float w=uLejos-v.z;return vec4(v.x*uFoco/uAsp,(v.y+.09)*uFoco,(w-1.)/6.*w,w);}
`;
const VERTICE = COMUN + `
layout(location=0) in vec3 aP;
uniform int uModo;
out vec3 vN,vV,vR;out float vT,vF,vA;out vec2 vS;
void main(){
  vec3 p,n;vT=0.;vF=0.;vA=aP.x;vS=vec2(0.);vR=vec3(0.);
  if(uModo==0){
    float t=aP.y/${CAPAS - 1}.,f=aP.z,a=aP.x+torsion(t);
    float e=.012,r=radio(aP.x,t),r2=radio(aP.x+e,t);
    vec3 q=vec3(cos(a)*r,0.,sin(a)*r),q2=vec3(cos(a+e)*r2,0.,sin(a+e)*r2);
    vec3 g=normalize(q2-q);vec3 fuera=normalize(vec3(g.z,0.,-g.x));
    float h=ALTO/${CAPAS}.;
    p=q+fuera*cos(f)*.021;p.y=(aP.y+.5+.58*sin(f))*h-ALTO*.5;
    n=normalize(fuera*cos(f)+vec3(0.,1.,0.)*sin(f));vT=t;vF=sin(f);vR=aVista(fuera);
  }else if(uModo==1){
    float r=radio(uBoq,clamp(uOla,0.,1.));
    vec3 c=vec3(cos(uBoq)*r,clamp(uOla,0.,1.)*ALTO-ALTO*.5+.018,sin(uBoq)*r);
    p=c+vec3(cos(aP.x)*aP.z,aP.y,sin(aP.x)*aP.z);n=vec3(cos(aP.x),aP.y<.09?-.5:.05,sin(aP.x));vT=aP.y;
  }else{p=vec3(aP.x*1.15,-ALTO*.5-.004,aP.z*1.15);n=vec3(0.,1.,0.);vS=aP.xz;}
  vec3 v=aVista(p);vV=v;vN=aVista(n);
  gl_Position=proyecta(v);
}`;
const FRAGMENTO = COMUN + `
in vec3 vN,vV,vR;in float vT,vF,vA;in vec2 vS;uniform int uModo;out vec4 sal;
void main(){
  vec3 luz=normalize(vec3(-.55,.75,.7)),ojo=normalize(vec3(0.,0.,uLejos)-vV);
  if(uModo==2){
    float d=length(vS);
    float sombra=.62*smoothstep(.62,.12,d);
    float anillo=.22*smoothstep(.012,.0,abs(d-.80))+.12*smoothstep(.008,.0,abs(d-.62));
    float marca=step(.955,cos(atan(vS.y,vS.x)*36.))*smoothstep(.03,.0,abs(d-.86))*.3;
    float al=anillo+marca;vec3 c=vec3(.73,.90,.79)*al;
    float luzp=lampara();
    vec3 tibio=vec3(1.,.88,.62)*luzp*.55*exp(-d*d*2.6)*smoothstep(1.,.7,d);
    sal=vec4(c+tibio,max(al,sombra*(1.-.75*luzp)));return;
  }
  vec3 n=normalize(vN);bool dentro=dot(n,ojo)<0.||(uModo==0&&dot(vR,ojo)<-.12);if(dot(n,ojo)<0.)n=-n;
  float dif=max(dot(n,luz),0.),env=.5+.5*n.y,borde=pow(1.-max(dot(n,ojo),0.),3.);
  float br=pow(max(dot(n,normalize(luz+ojo)),0.),42.);
  if(uModo==1){
    vec3 m=vT<.09?vec3(.86,.77,.52):vec3(.93,.92,.86);
    sal=vec4(m*(.28+.75*dif+.18*env)+br*.7,1.);return;
  }
  if(uIntro>.5&&vT>uOla)discard;
  float k=uIntro>.5?0.:step(.5,mezcla(vT));
  vec3 base=mix(uColB,uColA,k);float quien=mix(uB,uA,k);
  float hueco=mix(.5,1.,smoothstep(-1.,-.1,vF)*smoothstep(1.,.35,vF)*.6+.4);
  vec3 c=base*(.17+.86*dif+.22*env)*hueco;
  c+=br*.34+borde*vec3(.42,.72,.56)*.42;
  if(dentro)c=base*(.10+.16*env)*hueco;
  if(quien>1.5&&quien<2.5){
    float cara=max(dot(n,ojo),0.);
    vec3 brillo=mix(vec3(.80,.62,.36),vec3(1.,.965,.84),smoothstep(.15,1.,cara))*(1.-.2*abs(vF))+.1;
    c=mix(c,dentro?vec3(1.,.95,.78):brillo,lampara()*.92);
  }
  float frente=exp(-abs(vT-uOla)*34.)*(uOla>0.&&uOla<1.05?1.:0.);
  float ang=abs(atan(sin(vA-uBoq),cos(vA-uBoq)));
  c+=vec3(.62,1.,.78)*frente*(.35+1.1*exp(-ang*1.6));
  sal=vec4(c,1.);
}`;
export const FORMAS = [
    { nombre: "Florero", color: [0.36, 0.72, 0.54] },
    { nombre: "Lapicero", color: [0.93, 0.88, 0.76] },
    { nombre: "Lámpara", color: [0.95, 0.88, 0.7] },
    { nombre: "Matera", color: [0.22, 0.52, 0.4] },
];
export function montarPieza(lienzo, { alCambiar, alListo, quieta = false, forma = 0, tope = 0 }) {
    const gl = lienzo.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl)
        return null;
    const compilar = (tipo, codigo) => {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, codigo);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw new Error(gl.getShaderInfoLog(s) ?? "shader");
        return s;
    };
    const prog = gl.createProgram();
    try {
        gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICE));
        gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENTO));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
            throw new Error(gl.getProgramInfoLog(prog) ?? "enlace");
    }
    catch (e) {
        console.error("Pieza 3D:", e);
        return null;
    }
    gl.useProgram(prog);
    const u = (n) => gl.getUniformLocation(prog, n);
    const U = Object.fromEntries(["uA", "uB", "uOla", "uIntro", "uT", "uGiro", "uIncl", "uAsp", "uFoco", "uMouse", "uFuerza", "uBoq", "uLejos", "uColA", "uColB", "uModo"].map((n) => [n, u(n)]));
    const malla = (puntos, indices) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(puntos), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
        return { vao, n: indices.length };
    };
    const coser = (filas, cols, base, ind) => {
        for (let f = 0; f < filas - 1; f++)
            for (let c = 0; c < cols; c++) {
                const a = base + f * (cols + 1) + c, b = a + cols + 1;
                ind.push(a, b, a + 1, a + 1, b, b + 1);
            }
    };
    const VUELTA = Math.PI * 2;
    const seg = window.innerWidth < 768 ? 176 : 264;
    const pts = [], ind = [];
    for (let i = 0; i < CAPAS; i++) {
        const base = pts.length / 3;
        for (let p = 0; p < PERFIL; p++) {
            const f = (-0.5 + p / (PERFIL - 1)) * Math.PI * 0.96;
            for (let s = 0; s <= seg; s++)
                pts.push((s / seg) * VUELTA, i, f);
        }
        coser(PERFIL, seg, base, ind);
    }
    const pieza = malla(pts, ind);
    const bp = [], bi = [];
    const perfil = [[0, 0], [0, 0.012], [0.062, 0.045], [0.089, 0.045], [0.091, 0.07], [0.2, 0.07], [0.201, 0.052], [0.27, 0.052], [0.27, 0]];
    for (const [y, r] of perfil)
        for (let s = 0; s <= 28; s++)
            bp.push((s / 28) * VUELTA, y, r);
    coser(perfil.length, 28, 0, bi);
    const boquilla = malla(bp, bi);
    const piso = malla([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1], [0, 1, 2, 2, 1, 3]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let a = forma, b = forma, ola = quieta ? (tope || 1.2) : 0, intro = !quieta || tope > 0, pausa = 0, siguiente = null;
    let giro = 0.4, vel = 0, incl = 0.42, fuerza = 0, meta = 0, raton = 0.5, t = 0, antes = 0, cuadro = 0;
    let despierta = performance.now(), apuro = false, ultimo = 0, vivo = true, visible = true, arrastra = false, px = 0, listo = false;
    const medir = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(lienzo.clientWidth * dpr), h = Math.round(lienzo.clientHeight * dpr);
        if (w && h && (lienzo.width !== w || lienzo.height !== h)) {
            lienzo.width = w;
            lienzo.height = h;
        }
    };
    const pintar = () => {
        medir();
        const asp = lienzo.width / Math.max(lienzo.height, 1);
        gl.viewport(0, 0, lienzo.width, lienzo.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(U.uA, a);
        gl.uniform1f(U.uB, b);
        gl.uniform1f(U.uOla, ola);
        gl.uniform1f(U.uIntro, intro ? 1 : 0);
        gl.uniform1f(U.uT, t);
        gl.uniform1f(U.uGiro, giro);
        gl.uniform1f(U.uIncl, incl);
        gl.uniform1f(U.uAsp, asp);
        gl.uniform1f(U.uFoco, 3.45 * Math.min(1, asp * 1.04));
        gl.uniform1f(U.uLejos, 4);
        gl.uniform1f(U.uMouse, raton);
        gl.uniform1f(U.uFuerza, fuerza);
        gl.uniform1f(U.uBoq, (t * 5.2) % VUELTA);
        gl.uniform3fv(U.uColA, FORMAS[a].color);
        gl.uniform3fv(U.uColB, FORMAS[b].color);
        const dibujar = (m, modo) => {
            gl.uniform1i(U.uModo, modo);
            gl.bindVertexArray(m.vao);
            gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
        };
        gl.disable(gl.DEPTH_TEST);
        dibujar(piso, 2);
        gl.enable(gl.DEPTH_TEST);
        dibujar(pieza, 0);
        if (intro && ola < 1.03)
            dibujar(boquilla, 1);
    };
    const paso = (ahora) => {
        cuadro = 0;
        if (!vivo || !visible)
            return;
        const dt = Math.min((ahora - (antes || ahora)) / 1000, 0.05);
        antes = ahora;
        if (tope && !arrastra && ola >= tope && ahora - Math.max(despierta, ultimo) > 14000) return;
        t += dt;
        if (tope) ola = Math.min(tope, ola + dt / 2.4);
        else if (ola < 1.12)
            ola += (dt / (intro ? 3.6 : 4.4)) * (siguiente !== null ? 6 : apuro ? 2 : 1);
        else {
            if (intro)
                intro = false;
            a = b;
            pausa += dt;
            if (siguiente !== null || (pausa > 2.6 && !arrastra)) {
                apuro = siguiente !== null;
                b = siguiente ?? (b + 1) % FORMAS.length;
                siguiente = null;
                pausa = 0;
                ola = -0.08;
                alCambiar(b);
            }
        }
        if (!arrastra) {
            giro += (0.34 + vel) * dt;
            vel *= Math.exp(-dt * 2.2);
        }
        if (!arrastra && ahora - ultimo > 1100)
            meta = 0; // el puntero se quedó quieto
        fuerza += (meta - fuerza) * (1 - Math.exp(-dt * 7));
        pintar();
        if (!listo) {
            listo = true;
            alListo();
        }
        pedir();
    };
    const pedir = () => {
        if (!cuadro && vivo && visible && !quieta)
            cuadro = requestAnimationFrame(paso);
    };
    const altura = (e) => {
        const c = lienzo.getBoundingClientRect();
        raton = Math.min(1, Math.max(0, 0.5 + (0.5 - (e.clientY - c.top) / c.height) * 1.45));
    };
    const mover = (e) => {
        altura(e);
        meta = 1;
        ultimo = performance.now();
        pedir();
        if (arrastra) {
            const d = (e.clientX - px) * 0.009;
            giro += d;
            vel = Math.max(-7, Math.min(7, d * 55));
            px = e.clientX;
            if (quieta)
                pintar();
        }
    };
    const bajar = (e) => {
        arrastra = true;
        px = e.clientX;
        vel = 0;
        altura(e);
        meta = 1;
        ultimo = performance.now();
        try {
            lienzo.setPointerCapture(e.pointerId);
        }
        catch { }
    };
    const soltar = (e) => {
        arrastra = false;
        if (e.pointerType !== "mouse" || e.type !== "pointerup")
            meta = 0;
    };
    const eventos = [
        ["pointermove", mover], ["pointerdown", bajar], ["pointerup", soltar], ["pointercancel", soltar], ["pointerleave", soltar],
    ];
    if (!quieta)
        eventos.forEach(([n, f]) => lienzo.addEventListener(n, f));
    const vista = new IntersectionObserver(([e]) => { visible = e.isIntersecting; antes = 0; despierta = performance.now(); pedir(); });
    vista.observe(lienzo);
    const tam = new ResizeObserver(() => { if (quieta)
        pintar(); });
    tam.observe(lienzo);
    if (quieta) {
        pintar();
        alListo();
    }
    pedir();
    return {
        poner(k) { if (k === tope) return; tope = k; despierta = performance.now(); if (quieta) { ola = k; pintar(); } else { ola = Math.min(ola, k); pedir(); } },
        elegir(f) {
            if (quieta) {
                a = b = f;
                pintar();
                alCambiar(f);
                return;
            }
            if (ola >= 1.12) {
                if (f !== b)
                    siguiente = f;
            }
            else
                siguiente = f === b ? null : f;
            alCambiar(f); // el botón responde al momento
        },
        destruir() {
            vivo = false;
            cancelAnimationFrame(cuadro);
            vista.disconnect();
            tam.disconnect();
            eventos.forEach(([n, f]) => lienzo.removeEventListener(n, f));
        },
    };
}
