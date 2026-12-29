// Taller en miniatura y render digital de la impresora.
// Dibuja con luz suave: suma muchas pasadas con la luz movida un poco en cada una y, al terminar, la imagen queda quieta
// (no gasta batería). Lo único que se sigue moviendo es el cabezal cuando de verdad se está imprimiendo.
import * as T from './three-r170.min.js?v=170';

const LAPSO = 95, POSES = 8, V3 = (x, y, z) => new T.Vector3(x, y, z);
let R = null, juntos = null, escena1 = null, suma = null, quadCam = null, sumar = null, revelar = null, quad = null, roto = false;

function motor() {
    if (R || roto) return !roto;
    try {
        const c = document.createElement('canvas'), gl = c.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
        if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw 0;
        R = new T.WebGLRenderer({ canvas: c, context: gl, alpha: true, premultipliedAlpha: true });
        R.outputColorSpace = T.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.autoClear = false; R.setClearColor(0, 0);
        c.addEventListener('webglcontextlost', () => { R = null; vistas.forEach(v => v.perdida()); });
    } catch (_) { roto = true; return false; }
    const op = { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter };
    escena1 = new T.WebGLRenderTarget(4, 4, op); suma = new T.WebGLRenderTarget(4, 4, { ...op, depthBuffer: false });
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', m = (fs, x) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false, ...x });
    sumar = m('uniform sampler2D t;varying vec2 u;void main(){gl_FragColor=texture2D(t,u);}', { uniforms: { t: { value: escena1.texture } }, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
    revelar = m('uniform sampler2D t;uniform float n;varying vec2 u;void main(){vec4 c=texture2D(t,u)/n;vec3 k=c.a>.001?c.rgb/c.a*1.5:vec3(0.);k=mix(k*12.92,1.055*pow(max(k,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,k));gl_FragColor=vec4(clamp(k,0.,1.)*c.a,c.a);}', { uniforms: { t: { value: suma.texture }, n: { value: 1 } }, blending: T.NoBlending });
    quad = new T.Mesh(new T.PlaneGeometry(2, 2), sumar); quad.frustumCulled = false; quadCam = new T.Camera(); juntos = new T.Scene(); juntos.add(quad);
    return true;
}

// ── Colores: todo sale del color del taller ──
function paleta(marca) {
    const b = new T.Color(marca), h = {}; b.getHSL(h, T.SRGBColorSpace);
    const l = Math.max(.17, Math.min(.46, h.l)), mat = {}, M = (c, x) => new T.MeshLambertMaterial({ color: c, side: T.DoubleSide, ...x });
    const to = (l, s = 1) => M(new T.Color().setHSL(h.h, Math.min(1, h.s * s), l, T.SRGBColorSpace));
    return {
        pared: to(l + .13, 1.05), pared2: to(l + .08, 1.05), piso: to(l + .25, .95), mueble: to(.86, .9), claro: to(.74, .9), osc2: to(Math.max(.13, l * .62), 1.1), oscuro: to(.1, .9),
        crema: M('#fbf3e2'), dor: M('#f6dc9a'), planta: [0, 1, 2].map(i => to(.42 + i * .09, 1.3)),
        color: c => mat[c] ||= M(c), brillo: (c, e, f) => M(c, { emissive: new T.Color(e), emissiveIntensity: f }),
    };
}

// ── Piezas básicas ──
const GEO = new Map(), geo = (k, f) => { if (!GEO.has(k)) GEO.set(k, f()); return GEO.get(k); };
const cajaRedonda = (w, h, d, r) => {
    const g = new T.BoxGeometry(1, 1, 1, 7, 7, 7), p = g.attributes.position, n = g.attributes.normal, m = [w / 2, h / 2, d / 2], v = V3();
    for (let i = 0; i < p.count; i++) {
        const c = [p.getX(i), p.getY(i), p.getZ(i)].map(x => { const k = Math.round((x + .5) * 7); return k < 4 ? [-1, (3 - k) / 3] : [1, (k - 4) / 3]; });
        v.set(...c.map(([s, o]) => s * Math.tan(o * Math.PI / 4))).normalize();
        n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, ...c.map(([s], j) => s * (m[j] - r) + v.getComponent(j) * r));
    }
    return g;
};
const kit = padre => {
    const add = (g, m, x = 0, y = 0, z = 0, ry = 0, p = padre) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    const box = (w, h, d, m, x, y, z, r = .08, ry = 0, p = padre) => { r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); return add(geo(`c${w},${h},${d},${r}`, () => cajaRedonda(w, h, d, r)), m, x, y + h / 2, z, ry, p); };
    const cil = (r, h, m, x, y, z, p = padre, r2 = r) => add(geo(`l${r},${h},${r2}`, () => new T.CylinderGeometry(r2, r, h, 48)), m, x, y + h / 2, z, 0, p);
    return { add, box, cil };
};
// Pieza de revolución con las capas de verdad; p es cuánto va impreso
const torno = (k, f, h, n, am, tw, p = 1, fino = 1) => geo(`t${k},${p.toFixed(2)},${fino}`, () => {
    const C = Math.round(h / .055), K = fino > 1 ? 6 : 4, H = C * K, N = fino > 1 ? 120 : 72, F = Math.max(K, Math.floor(H * p)), pos = [], ix = [];
    for (let j = 0; j <= F; j++) for (let i = 0; i <= N; i++) { const y = j / H, a = i / N * Math.PI * 2, r = f(y) * (1 + am * Math.cos(n * a + tw * y)) + .017 * Math.abs(Math.sin(j / K * Math.PI)); pos.push(r * Math.cos(a), y * h, r * Math.sin(a)); }
    for (let j = 0; j < F; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
});
const jarron = (s, p, fino) => torno('j' + s, y => s * (.4 + .26 * Math.sin(y * 3.3 + .35) - .1 * y), 1.7 * s, 9, .09, 3, p, fino);
const matero = s => torno('m' + s, y => s * (.42 + .2 * Math.sin(y * 2.4)), .95 * s, 6, .09, 1.3), vaso = s => torno('v' + s, y => s * (.36 + .13 * y), 1.1 * s, 20, .03, 0);

// ── Impresora: abierta o cerrada según el modelo, con los colores cargados, el avance y el calor reales ──
function impresora(p, S, i, fino) {
    const G = new T.Group(), { add, box, cil } = kit(G), nx = -.12, pct = Math.max(0, Math.min(1, (i.pct || 0) / 100)), alto = 1.05, cubo = !!i.cubo;
    S.add(G);
    const cs = (i.colores || []).slice(0, 8), act = cs.find(c => c.on), pieza = act ? p.color(act.c) : cs.length === 1 ? p.color(cs[0].c) : p.dor;
    const caliente = Math.max(0, Math.min(1, ((i.tb || 0) - 45) / 170)), tibia = Math.max(0, Math.min(1, ((i.tc || 0) - 32) / 45));
    const punta = caliente > .02 ? p.brillo('#c9502a', '#ff4a12', caliente * 1.1) : p.oscuro, orilla = tibia > .02 ? p.brillo('#c8703c', '#ff6a1e', tibia * .55) : p.oscuro;
    const yPieza = cubo ? .54 : .53, crece = .16 + pct * alto, yc = yPieza + (pct ? pct * alto : .06) + .15;
    if (cubo) {
        box(2.5, .34, 2.2, p.crema, 0, 0, 0, .12); box(2.5, .2, 2.2, p.crema, 0, 2.5, 0, .09);
        for (const [a, b] of [[-1.16, -1.01], [1.16, -1.01], [-1.16, 1.01], [1.16, 1.01]]) box(.16, 2.3, .16, p.crema, a, .28, b, .05);
        box(2.3, 2.2, .06, p.osc2, 0, .32, -1.02, .02); box(.06, 2.2, 2, p.osc2, -1.17, .32, 0, .02); box(.62, .2, .03, p.oscuro, .78, .07, 1.1, .01);
    } else {
        box(2.1, .3, 1.75, p.crema, 0, 0, 0, .12); box(.5, .05, .5, p.oscuro, .72, .3, .55, .03);
        box(.2, 2.3, .22, p.crema, -1, .1, -.35, .05); box(.2, 2.3, .22, p.crema, 1, .1, -.35, .05); box(2.2, .18, .24, p.crema, 0, 2.3, -.35, .05);
    }
    // cama, con la orilla encendida cuando está caliente
    box(1.5, .05, 1.4, orilla, nx, yPieza - .1, 0, .02); box(1.48, .05, 1.38, p.oscuro, nx, yPieza - .05, 0, .02);
    if (pct > 0) add(jarron(1.02, Math.max(.05, pct * alto / 1.734), fino), pieza, nx, yPieza, -.02);
    // carro y cabezal
    const riel = box(cubo ? 2.2 : 2, .13, .14, p.claro, 0, yc + .12, cubo ? -.2 : -.22, .04), cab = new T.Group(); G.add(cab); cab.position.set(nx, yc, -.02);
    const k2 = kit(cab); k2.box(.42, .5, .34, p.crema, 0, .07, 0, .09); k2.box(.22, .18, .02, p.oscuro, 0, .24, .175, .01); k2.add(geo('punta', () => new T.CylinderGeometry(.09, .025, .17, 24)), punta, 0, 0, 0);
    // carretes: uno por cada color cargado; si no se sabe, dos sin color
    const lista = cs.length ? cs : [{ c: '' }, { c: '' }], n = lista.length, paso = Math.min(.56, 2.15 / n), y = cubo ? 3.12 : 2.92, z = cubo ? .1 : -.35, xs = [];
    if (cubo) { box(Math.max(1.2, n * paso + .22), .34, 1.05, p.osc2, 0, 2.7, z, .1); }
    lista.forEach((c, j) => {
        const x = (j - (n - 1) / 2) * paso; xs.push([x, y + .46, z]);
        for (const s of [-1, 1]) { const d = add(geo('disco', () => new T.CylinderGeometry(.42, .42, .045, 48)), p.oscuro, x + s * paso * .28, y, z); d.rotation.z = Math.PI / 2; }
        const r = add(geo('rollo' + paso.toFixed(3), () => new T.CylinderGeometry(.35, .35, paso * .5, 48)), c.c ? p.color(c.c) : p.claro, x, y, z); r.rotation.z = Math.PI / 2;
    });
    // hilo desde el carrete en uso hasta el cabezal
    let hilo = null; const jx = act ? cs.indexOf(act) : -1;
    const tender = () => {
        if (jx < 0) return; hilo?.geometry.dispose(); if (hilo) G.remove(hilo);
        const a = V3(xs[jx][0], y - .1, z + .36), b = V3(cab.position.x, yc + .57, -.02);
        hilo = add(new T.TubeGeometry(new T.CatmullRomCurve3([a, V3(a.x, a.y - .25, z + .5), V3((a.x + b.x) / 2, (a.y + b.y) / 2, z + .55), V3(b.x, b.y + .16, b.z), b]), 28, .02, 8), pieza, 0, 0, 0);
    };
    tender();
    return { G, mueve(f) { cab.position.x = nx + .4 * f * (.55 + .45 * Math.min(1, crece)); tender(); }, puntos: { boquilla: [nx + .1, yc, .05], cama: [nx + .72, yPieza - .06, .5], pieza: [nx, yPieza + pct * alto / 2, .5], arriba: [0, y + .5, z], carretes: xs } };
}

// Letrero con el nombre del taller, con grosor
function letrero(p, S, texto) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), f = '800 150px "Plus Jakarta Sans",system-ui,sans-serif'; x.font = f;
    const w = Math.ceil(x.measureText(texto).width) + 24; c.width = w; c.height = 210; x.font = f; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(texto, 12, 108);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; const e = Math.min(1.35, 8.2 * 210 / w), m = p.dor.clone(); m.map = t; m.alphaTest = .5; const g = new T.PlaneGeometry(e * w / 210, e);
    for (let i = 0; i < 9; i++) { const o = new T.Mesh(g, m); o.position.set(.3, 5.1, -4.97 + i * .024); o.castShadow = o.receiveShadow = true; S.add(o); }
    return () => { t.dispose(); m.dispose(); g.dispose(); };
}

function armarTaller(e) {
    const S = new T.Scene(), p = paleta(e.color), { add, box, cil } = kit(S), pts = {}, mueven = [];
    box(10.4, .5, 10.4, p.piso, 0, -.5, 0, .22); box(.4, 6.8, 10.4, p.pared, -5.2, -.5, 0, .18); box(10.8, 6.8, .4, p.pared2, 0, -.5, -5.2, .18);
    const suelta = letrero(p, S, e.nombre);
    // mesa de impresoras: hasta tres
    const l = e.imps.slice(0, 3), n = Math.max(1, l.length), IX = n > 1 ? .35 : .6, IZ = -3.55, an = [5.4, 6.2, 8][n - 1], ex = n === 3 ? .5 : IX;
    box(an, .22, 2.5, p.mueble, ex, 1.55, IZ, .09); for (const [a, b] of [[-1, -.95], [1, -.95], [-1, .95], [1, .95]]) box(.22, 1.56, .22, p.osc2, ex + a * (an / 2 - .3), 0, IZ + b, .05); box(an - .7, .14, 2, p.osc2, ex, .5, IZ, .05);
    for (let i = 0; i < 4; i++) { const c = cil(.36, .24, [p.crema, p.dor, p.claro, p.crema][i], IX - 1.5 + i * .95, .64, IZ + .2); c.rotation.x = 0; }
    pts.imps = (l.length ? l : [{ e: 'libre' }]).map((i, k) => {
        const r = impresora(p, S, i), s = [1.04, 1, .92][n - 1], x = n === 1 ? IX - .35 : ex + (k - (n - 1) / 2) * [0, 2.95, 2.6][n - 1];
        r.G.position.set(x, 1.77, IZ); r.G.scale.setScalar(s); if (i.e === 'imprimiendo') mueven.push(r);
        const a = q => [x + q[0] * s, 1.77 + q[1] * s, IZ + q[2] * s]; return { id: i.id, arriba: a(r.puntos.arriba), centro: a([0, 1.3, 0]) };
    });
    if (n === 1) { box(.95, .66, .1, p.oscuro, IX + 1.75, 2.07, IZ - .1, .05, -.35); box(.3, .32, .1, p.osc2, IX + 1.75, 1.77, IZ - .15, .03, -.35); }
    // repisa: una pieza por cada pedido listo
    for (const y of [2, 3.7]) box(1.25, .16, 4.4, p.mueble, -4.4, y, .9, .05);
    const pz = [[vaso(.85), p.crema, 3.86, -.6], [jarron(.62), p.claro, 3.86, .6], [matero(.8), p.dor, 3.86, 1.75], [jarron(.78), p.dor, 2.16, -.55], [matero(.95), p.crema, 2.16, .85], [vaso(.8), p.claro, 2.16, 2.2]];
    pz.slice(0, Math.min(6, e.listos)).forEach(([g, m, y, z]) => add(g, m, -4.35, y, z));
    if (e.listos < 4) for (let i = 0; i < 4; i++) { const r = add(geo('disco2', () => new T.CylinderGeometry(.4, .4, .2, 48)), [p.crema, p.claro, p.dor, p.osc2][i], -4.4, 2.56, -.5 + i * .36); r.rotation.x = Math.PI / 2; }
    pts.letrero = [IX + .2, 6.75, -5];
    pts.repisa = [-4.4, 5.1, .9];
    // mesa de empaque
    const EX = -1.7, EZ = 2.95; box(3.3, .2, 2.1, p.mueble, EX, 1.25, EZ, .09); for (const [a, b] of [[-1.4, -.8], [1.4, -.8], [-1.4, .8], [1.4, .8]]) box(.2, 1.26, .2, p.osc2, EX + a, 0, EZ + b, .05);
    const cx = EX - .35, cz = EZ - .05, cy = 1.45, cinta = add(geo('cinta', () => new T.TorusGeometry(.2, .09, 16, 40)), p.osc2, EX + 1.05, cy + .09, EZ + .35); cinta.rotation.x = Math.PI / 2;
    if (e.empaque) {
        box(1.3, .06, 1.1, p.dor, cx, cy, cz, .01); for (const [w, d, a, b] of [[1.3, .06, 0, .52], [1.3, .06, 0, -.52], [.06, 1.1, .62, 0], [.06, 1.1, -.62, 0]]) box(w, .72, d, p.dor, cx + a, cy, cz + b, .01);
        for (const [a, b, rx, rz, w, d] of [[0, .78, .55, 0, 1.3, .5], [0, -.78, -.55, 0, 1.3, .5], [.87, 0, 0, -.55, .5, 1.1], [-.87, 0, 0, .55, .5, 1.1]]) { const o = add(geo(`tapa${w}`, () => new T.BoxGeometry(w, .035, d)), p.dor, cx + a, cy + .6, cz + b); o.rotation.set(rx, 0, rz); }
        add(jarron(.68), p.crema, cx, cy + .1, cz);
    } else for (let i = 0; i < 3; i++) box(1.3 - i * .08, .1, 1 - i * .06, p.dor, cx, cy + i * .1, cz, .02, i * .06); // cajas sin armar
    pts.empaque = [EX, .2, EZ + 1.4];
    // mostrador: las monedas son lo que falta por cobrar
    const K = new T.Group(), q = kit(K); K.position.set(3.1, 0, 2.1); S.add(K); q.box(1.5, 1.5, 3.2, p.crema, 0, 0, 0, .16); q.box(1.7, .16, 3.4, p.mueble, 0, 1.5, 0, .07);
    q.box(.75, .36, .85, p.osc2, 0, 1.66, .55, .08); q.box(.08, .6, .8, p.oscuro, -.1, 1.95, .55, .04).rotation.z = -.35;
    for (let i = 0; i < Math.min(8, e.cobrar * 2); i++) q.cil(.2, .06, p.dor, i < 5 ? .15 : .3, 1.66 + (i < 5 ? i : i - 5) * .065, i < 5 ? -.6 : -1.08);
    pts.mostrador = [3.4, .1, 3.9];
    add(matero(1.05), p.crema, 4.15, 0, -1.2); for (let i = 0; i < 9; i++) { const h = add(geo('hoja', () => new T.SphereGeometry(.32, 20, 14)), p.planta[i % 3], 4.15 + .42 * Math.cos(i * 2.4), 1.35 + (i % 4) * .24, -1.2 + .42 * Math.sin(i * 2.4)); h.scale.set(.55, 1.25, .55); h.rotation.set(Math.sin(i * 2.4) * .7, 0, -Math.cos(i * 2.4) * .7); }
    cil(1.75, .05, p.claro, .55, 0, .4); cil(1.5, .06, p.dor, .55, 0, .4);
    const cajas = mueven.map(r => new T.Box3().setFromObject(r.G));
    return { S, pts, mueven, cajas, suelta, luz: 10, cam: { dir: [20, 15.5, 20], ve: [0, 2.55, 0], alto: 7.35, ancho: 7.6 } };
}

function armarImpresora(e) {
    const S = new T.Scene(), p = paleta(e.color), { cil } = kit(S);
    cil(2.1, .26, p.pared, 0, -.26, 0); cil(2.1, .06, p.piso, 0, 0, 0);
    const r = impresora(p, S, e, 2); r.G.position.y = .06; r.G.rotation.y = -.1; r.G.updateMatrixWorld(true);
    const w = q => r.G.localToWorld(V3(...q)).toArray(), t = r.puntos, mueven = e.e === 'imprimiendo' ? [r] : [];
    return { S, mueven, cajas: mueven.map(r => new T.Box3().setFromObject(r.G)), pts: { boquilla: w(t.boquilla), cama: w(t.cama), arriba: w(t.arriba), carretes: t.carretes.map(w) }, luz: 4.2, cam: { dir: [9, 8.5, 20], ve: [0, e.cubo ? 1.5 : 1.4, 0], alto: e.cubo ? 2.35 : 2.25, ancho: 2.55 } };
}

const soltar = m => { m?.suelta?.(); const v = new Set(); m?.S.traverse(o => { if (o.material) v.add(o.material); if (o.geometry && ![...GEO.values()].includes(o.geometry)) o.geometry.dispose(); }); v.forEach(x => x.dispose()); };

// ── Una vista: un lienzo normal en la pantalla que recibe la imagen terminada ──
const vistas = new Set(); let cuadro = 0;
const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(trabajar); };
function trabajar() {
    cuadro = 0; const l = [...vistas].filter(v => v.tarea && v.visible && v.lienzo.isConnected), v = l[l.length - 1]; if (!v || document.hidden) return;
    const t0 = performance.now(); let k = 0;
    try { do { if (v.tarea.next().done) { v.tarea = null; break; } } while (++k < 6 && performance.now() - t0 < 9); }
    catch (err) { console.warn('Taller 3D:', err); v.tarea = null; v.falla?.(); }
    pedir();
}
document.addEventListener('visibilitychange', pedir);

function crearVista(lienzo, armar, { quieta = false, alListo = () => {}, alFallar = () => {} } = {}) {
    if (!motor()) return null;
    const x = lienzo.getContext('2d'); let m = null, clave = '', estado = null, cam = null, W = 0, H = 0, base = null, poses = [], caja = null, reloj = 0, paso = 0;
    const N = 44;
    const camara = () => {
        const c = m.cam, a = W / H, z = Math.max(c.alto, c.ancho / a), d = V3(...c.dir).normalize().multiplyScalar(32), o = V3(...c.ve);
        cam = new T.OrthographicCamera(-z * a, z * a, z, -z, .1, 90); cam.position.copy(o).add(d); cam.lookAt(o); cam.updateMatrixWorld();
    };
    // Dibuja un recorte (rx,ry,rw,rh) de la imagen completa; devuelve un lienzo
    function* pasadas(rx, ry, rw, rh, cada) {
        const l = new T.DirectionalLight('#fff', 1), sc = l.shadow.camera, r = m.luz; l.castShadow = true; l.shadow.mapSize.set(1024, 1024);
        Object.assign(sc, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 }); l.shadow.normalBias = .03; m.S.add(l, l.target);
        const sal = document.createElement('canvas'); sal.width = rw; sal.height = rh; let ok = false;
        try {
            for (let k = 0; k < N; k++) {
                if (!R) return null;
                for (const t of [escena1, suma]) if (t.width !== rw || t.height !== rh) t.setSize(rw, rh);
                const u = (k + .5) / N, g = k * 2.399963, d = V3();
                if (k % 2) { d.set(-.15 + .2 * Math.cos(g) * Math.sqrt(u), 1, .62 + .2 * Math.sin(g) * Math.sqrt(u)).normalize(); d.x += .35; d.normalize(); l.intensity = 4.3; l.color.set('#fff1da'); }
                else { const q = Math.sqrt(u * .96); d.set(q * Math.cos(g), Math.sqrt(1 - q * q), q * Math.sin(g)); l.intensity = 3.3; l.color.set('#eaf1ff'); }
                l.position.copy(d).multiplyScalar(28); l.updateMatrixWorld();
                cam.setViewOffset(W, H, rx + ((k * .618) % 1) - .5, ry + ((k * .414) % 1) - .5, rw, rh);
                R.setRenderTarget(escena1); R.clear(); R.render(m.S, cam);
                R.setRenderTarget(suma); if (!k) R.clear(); quad.material = sumar; R.render(juntos, quadCam);
                if (k === N - 1 || (cada && k === 11)) {
                    R.setRenderTarget(null); if (R.domElement.width !== rw || R.domElement.height !== rh) R.setSize(rw, rh, false);
                    R.clear(); quad.material = revelar; revelar.uniforms.n.value = k + 1; R.render(juntos, quadCam);
                    const c = sal.getContext('2d'); c.clearRect(0, 0, rw, rh); c.drawImage(R.domElement, 0, 0); cada?.(sal, k === N - 1);
                }
                yield;
            }
            ok = true;
        } finally { m?.S.remove(l, l.target); l.shadow.dispose(); l.dispose(); R?.setRenderTarget(null); }
        return ok ? sal : null;
    }
    const pinta = () => { if (!base) return; x.clearRect(0, 0, W, H); x.drawImage(base, 0, 0); const p = poses[paso]; if (p) { x.clearRect(caja[0], caja[1], caja[2], caja[3]); x.drawImage(p, caja[0], caja[1]); } };
    const late = () => {
        clearTimeout(reloj); reloj = 0; if (poses.length < POSES || !lienzo.isConnected || !v.visible || document.hidden) return;
        const c = 2 * POSES - 2, k = Math.floor(performance.now() / LAPSO) % c; paso = k < POSES ? k : c - k; pinta(); reloj = setTimeout(late, LAPSO);
    };
    function* todo() {
        const nueva = [], primera = !base;
        const b = yield* pasadas(0, 0, W, H, primera ? (s, fin) => { base = s; poses = []; pinta(); if (!fin) alListo(); } : null);
        if (!b) return; base = b; poses = []; pinta(); alListo();
        if (quieta || !m.mueven.length) return;
        // El recuadro donde se mueve el cabezal
        let a = [1e9, 1e9, -1e9, -1e9]; const q = V3(); cam.clearViewOffset();
        m.cajas.forEach(b => { for (let i = 0; i < 8; i++) { q.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z + .25 : b.min.z).project(cam); const X = (q.x + 1) / 2 * W, Y = (1 - q.y) / 2 * H; a = [Math.min(a[0], X), Math.min(a[1], Y), Math.max(a[2], X), Math.max(a[3], Y)]; } });
        const rx = Math.max(0, Math.floor(a[0])), ry = Math.max(0, Math.floor(a[1])), rw = Math.min(W, Math.ceil(a[2])) - rx, rh = Math.min(H, Math.ceil(a[3])) - ry; if (rw < 8 || rh < 8) return;
        for (let i = 0; i < POSES; i++) { m.mueven.forEach(r => r.mueve(-Math.cos(i / (POSES - 1) * Math.PI))); const s = yield* pasadas(rx, ry, rw, rh); if (!s) return; nueva.push(s); }
        caja = [rx, ry, rw, rh]; poses = nueva; late();
    }
    const medir = () => { const d = Math.min(2, window.devicePixelRatio || 1), w = lienzo.clientWidth, h = lienzo.clientHeight, k = Math.min(d, Math.sqrt(900000 / (w * h || 1))); return [Math.round(w * k), Math.round(h * k)]; };
    const empezar = () => {
        const [w, h] = medir(); if (!w || !h || !estado) return;
        if (w !== W || h !== H) { W = lienzo.width = w; H = lienzo.height = h; base = null; poses = []; }
        v.tarea?.return(); clearTimeout(reloj); soltar(m); m = armar(estado); camara(); v.tarea = todo(); pedir();
    };
    const mira = new IntersectionObserver(([e]) => { v.visible = e.isIntersecting; if (v.visible) { pedir(); late(); } }); mira.observe(lienzo);
    const tam = new ResizeObserver(() => { const [w, h] = medir(); if (w && h && (w !== W || h !== H)) { empezar(); v.alMedir?.(); } }); tam.observe(lienzo);
    const v = {
        lienzo, visible: true, tarea: null, falla: alFallar, alMedir: null,
        poner(e) { const k = JSON.stringify(e); if (k === clave) { pedir(); late(); return; } clave = k; estado = e; empezar(); },
        // Dónde cae cada cosa, en porcentaje del lienzo
        puntos() { if (!m || !cam) return null; cam.clearViewOffset(); const f = q => { const a = V3(...q).project(cam); return [(a.x + 1) * 50, (1 - a.y) * 50]; }, r = o => Array.isArray(o) ? typeof o[0] === 'number' ? f(o) : o.map(r) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, y]) => [k, typeof y === 'string' || y === undefined ? y : r(y)])) : o; return r(m.pts); },
        perdida() { v.tarea = null; alFallar(); },
        listo: () => !!base, animada: () => poses.length === POSES,
        destruir() { v.tarea?.return(); v.tarea = null; clearTimeout(reloj); mira.disconnect(); tam.disconnect(); soltar(m); m = null; base = null; poses = []; vistas.delete(v); },
    };
    vistas.add(v); return v;
}
export const montarTaller = (lienzo, op) => crearVista(lienzo, armarTaller, op);
export const montarImpresora = (lienzo, op) => crearVista(lienzo, armarImpresora, op);
