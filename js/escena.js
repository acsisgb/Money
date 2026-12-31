// Escena: cámara isométrica, luces, los dos patios y el arrastre de objetos.
import * as T from './vendor/three.module.min.js';
import { CATALOGO, crear, base } from './modelos.js';

const rebote = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // sobrepasa un poco y vuelve
const suave = t => 1 - (1 - t) ** 3;
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

export class Escena {
  constructor(canvas) {
    this.canvas = canvas;
    try { this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
    catch { // sin gráficos 3D el juego sigue, solo que sin dibujar el patio
      this.sin3D = true; const nada = () => 1;
      this.r = { shadowMap: {}, setPixelRatio: nada, getPixelRatio: nada, setSize: nada, setViewport: nada, setScissor: nada, setScissorTest: nada, setClearColor: nada, render: nada };
    }
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap;
    this.r.setClearColor(0, 0); this.r.setScissorTest(true);
    this.s = new T.Scene();
    this.s.add(new T.HemisphereLight(0xffffff, 0xe9dcc4, 2.1));
    this.sol = new T.DirectionalLight(0xfff4e0, 2.1);
    this.sol.castShadow = true; this.sol.shadow.mapSize.set(2048, 2048); this.sol.shadow.bias = -.0006; this.sol.shadow.normalBias = .03;
    Object.assign(this.sol.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
    this.s.add(this.sol, this.sol.target);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100);
    this.az = this.azMeta = .55; this.zoom = 1;
    this.patios = [0, 1].map(i => { const g = base(); g.position.x = i * 60; this.s.add(g); return { g, m: new Map() }; });
    this.vista = [0]; this.edita = null; this.sel = null; this.alMover = this.alElegir = () => {};
    this.huella = new T.Mesh(new T.BoxGeometry(1, .03, 1), new T.MeshBasicMaterial({ color: 0xffc93c }));
    this.huella.visible = false; this.s.add(this.huella);
    this.ray = new T.Raycaster(); this.dedos = new Map();
    this.gestos();
    this.t0 = performance.now();
    const bucle = () => { requestAnimationFrame(bucle); if (!document.hidden) this.pintar(); };
    this.medir(); new ResizeObserver(() => this.medir()).observe(canvas.parentElement);
    bucle();
  }

  medir() {
    const b = this.canvas.parentElement; this.W = b.clientWidth || 1; this.H = b.clientHeight || 1;
    this.r.setSize(this.W, this.H, false); this.pintar(); this.alMedir?.();
  }

  // Miniaturas: cada objeto se fotografía una vez con el mismo motor
  fotos(px = 224) {
    const out = {}, s = new T.Scene(), c = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100);
    s.add(new T.HemisphereLight(0xffffff, 0xe9dcc4, 2.3)); const l = new T.DirectionalLight(0xfff4e0, 2); l.position.set(4, 9, 7); s.add(l);
    const pr = this.r.getPixelRatio(); this.r.setPixelRatio(1); this.r.setSize(px, px, false); this.r.setViewport(0, 0, px, px); this.r.setScissor(0, 0, px, px);
    for (const id in CATALOGO) {
      const o = crear(id); s.add(o); if (o.userData.anim) o.userData.anim(.6);
      const bx = new T.Box3().setFromObject(o), m = bx.getCenter(new T.Vector3());
      c.position.copy(m).add(new T.Vector3(12, 12, 18)); c.lookAt(m); c.updateMatrixWorld();
      let e = 0; // encuadre exacto: se proyectan las 8 esquinas
      for (let i = 0; i < 8; i++) {
        const p = new T.Vector3(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z).applyMatrix4(c.matrixWorldInverse);
        e = Math.max(e, Math.abs(p.x), Math.abs(p.y));
      }
      c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix();
      this.r.render(s, c); out[id] = this.canvas.toDataURL(); s.remove(o);
    }
    this.r.setPixelRatio(pr); this.medir(); return out;
  }

  // lista: objetos ganados por ese jugador. Los nuevos caen del cielo.
  poner(i, lista, animar = true) {
    const P = this.patios[i], vivos = new Set(lista.map(o => o.o));
    for (const [id, o] of P.m) if (!vivos.has(id)) { P.g.remove(o.g); P.m.delete(id); if (this.sel === o) this.elegir(null); }
    for (const d of lista) {
      const k = CATALOGO[d.o]; if (!k) continue;
      let o = P.m.get(d.o);
      if (!o) {
        const g = crear(d.o), n = P.m.size;
        o = { id: d.o, g, k, i, x: d.x ?? k.x ?? 0, z: d.z ?? k.z ?? 0, r: d.r ?? k.r ?? 0, nace: animar ? performance.now() + (animar === 'cascada' ? n * 90 : 250) : -1e9 };
        g.traverse(m => { m.userData.o = o; }); P.g.add(g); P.m.set(d.o, o);
        if (d.x == null && !k.fijo && !this.cabe(o)) this.buscarSitio(o);
        g.position.set(o.x, 0, o.z); g.rotation.y = o.r * Math.PI / 2;
      } else if (d.x != null && !(this.sel === o)) { o.x = d.x; o.z = d.z; o.r = d.r; }
    }
  }

  tam(o) { return o.r % 2 ? [o.k.d, o.k.w] : [o.k.w, o.k.d]; }
  cabe(o) {
    const [w, d] = this.tam(o);
    if (Math.abs(o.x) + w / 2 > 6.01 || Math.abs(o.z) + d / 2 > 5.01) return false;
    for (const q of this.patios[o.i].m.values()) {
      if (q === o || q.k.fijo) continue; const [a, b] = this.tam(q);
      if (Math.abs(q.x - o.x) < (a + w) / 2 - .06 && Math.abs(q.z - o.z) < (b + d) / 2 - .06) return false;
    }
    return true;
  }
  buscarSitio(o) {
    for (let z = 4.5; z >= -4.5; z -= .5) for (let x = -5.5; x <= 5.5; x += .5) { o.x = x; o.z = z; if (this.cabe(o)) return true; }
    o.x = o.k.x; o.z = o.k.z; return false;
  }

  elegir(o) { if (this.sel === o) return; this.sel = o; this.alElegir(o); }
  girar() {
    const o = this.sel; if (!o) return false; const r0 = o.r, x0 = o.x, z0 = o.z;
    for (let k = 1; k < 4; k++) { // si un giro no cabe, prueba el siguiente
      o.r = (r0 + k) % 4; const [w, d] = this.tam(o);
      o.x = limitar(x0, -6 + w / 2, 6 - w / 2); o.z = limitar(z0, -5 + d / 2, 5 - d / 2);
      if (this.cabe(o)) { this.alMover(o); return true; }
    }
    o.r = r0; o.x = x0; o.z = z0; return false;
  }

  rayo(e) {
    const b = this.canvas.getBoundingClientRect();
    this.camara(this.vista[0], this.W, this.H);
    this.ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam);
  }
  suelo(e) { this.rayo(e); const p = this.ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3()); if (p) p.x -= this.vista[0] * 60; return p; }

  gestos() {
    const c = this.canvas; let arr = null, dist = 0, movido = 0;
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId); this.dedos.set(e.pointerId, [e.clientX, e.clientY]); movido = 0;
      if (this.dedos.size === 2) { if (arr) this.soltar(arr); arr = null; dist = 0; return; }
      if (this.edita !== null && this.vista.length === 1 && this.vista[0] === this.edita) {
        const p = this.suelo(e), h = this.ray.intersectObjects([...this.patios[this.edita].m.values()].filter(o => !o.k.fijo).map(o => o.g), true)[0];
        if (h && p) { const o = h.object.userData.o; this.elegir(o); arr = { o, dx: o.x - p.x, dz: o.z - p.z, x: o.x, z: o.z }; }
      }
    });
    c.addEventListener('pointermove', e => {
      const a = this.dedos.get(e.pointerId); if (!a) return;
      const dx = e.clientX - a[0]; movido += Math.hypot(dx, e.clientY - a[1]); this.dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.dedos.size === 2) {
        const [p, q] = [...this.dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (dist) this.zoom = limitar(this.zoom * d / dist, .8, 2.2); dist = d; return;
      }
      if (arr) {
        if (movido < 6) return; const p = this.suelo(e); if (!p) return;
        const [w, d] = this.tam(arr.o); arr.mueve = true;
        arr.o.x = limitar(Math.round((p.x + arr.dx) * 4) / 4, -6 + w / 2, 6 - w / 2);
        arr.o.z = limitar(Math.round((p.z + arr.dz) * 4) / 4, -5 + d / 2, 5 - d / 2);
      } else this.azMeta = limitar(this.azMeta - dx * .006, -.95, .95);
    });
    const fin = e => {
      if (!this.dedos.delete(e.pointerId)) return; dist = 0;
      if (arr) { this.soltar(arr); arr = null; } else if (movido < 6) this.elegir(null);
    };
    c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoom = limitar(this.zoom * Math.exp(-e.deltaY * .001), .8, 2.2); }, { passive: false });
  }
  soltar(a) {
    if (!a.mueve) return;
    if (this.cabe(a.o)) { if (a.o.x !== a.x || a.o.z !== a.z) this.alMover(a.o); } else { a.o.x = a.x; a.o.z = a.z; }
  }

  camara(i, w, h) {
    const c = this.cam, el = .62, x = i * 60, m = new T.Vector3(x, 1.35, 0);
    c.position.set(x + Math.sin(this.az) * Math.cos(el) * 30, 1.35 + Math.sin(el) * 30, Math.cos(this.az) * Math.cos(el) * 30);
    const a = Math.abs(this.az), hw = 6.6 * Math.cos(a) + 5.9 * Math.sin(a) + .9, hh = (6.6 * Math.sin(a) + 5.9 * Math.cos(a)) * Math.sin(el) + 2.1;
    const e = Math.max(hw / w, hh / h) / this.zoom;
    c.left = -w * e; c.right = w * e; c.top = h * e; c.bottom = -h * e;
    c.lookAt(m); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }

  // dos patios: uno sobre otro o lado a lado, según dónde se vean más grandes
  apilado() { const m = (w, h) => Math.min(w / 14.5, h / 12); return m(this.W, this.H / 2) > m(this.W / 2, this.H); }

  pintar() {
    if (!this.W) return;
    const ahora = performance.now(), t = (ahora - this.t0) / 1000, n = this.vista.length;
    this.az += (this.azMeta - this.az) * .15;
    for (const P of this.patios) for (const o of P.m.values()) {
      const k = limitar((ahora - o.nace) / 700, 0, 1), g = o.g; g.visible = k > 0;
      if (o.k.fijo) g.scale.set(suave(k) || .001, o.id === 'cesped' ? 1 : suave(k) || .001, suave(k) || .001);
      else {
        g.scale.setScalar(Math.max(.001, rebote(k)));
        g.position.x += (o.x - g.position.x) * .35; g.position.z += (o.z - g.position.z) * .35;
        g.position.y = (1 - suave(k)) * 4 + (this.sel === o ? .18 : 0);
        const giro = o.r * Math.PI / 2 - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(giro), Math.cos(giro)) * .25;
      }
      if (g.userData.anim) g.userData.anim(t);
    }
    const o = this.sel, H = this.huella; H.visible = !!o;
    if (o) { const [w, d] = this.tam(o); H.scale.set(w + .2, 1, d + .2); H.position.set(o.i * 60 + o.x, .09, o.z); H.material.color.set(this.cabe(o) ? 0xffc93c : 0xe8503a); }
    const apilado = this.apilado();
    this.vista.forEach((i, j) => {
      const w = n > 1 && !apilado ? this.W / 2 : this.W, h = n > 1 && apilado ? this.H / 2 : this.H;
      const x = n > 1 && !apilado ? j * w : 0, y = n > 1 && apilado ? (1 - j) * h : 0;
      this.r.setViewport(x, y, w, h); this.r.setScissor(x, y, w, h);
      this.patios.forEach((P, k) => { P.g.visible = k === i; });
      this.sol.position.set(i * 60 + 9, 17, 9); this.sol.target.position.set(i * 60, 0, 0); this.sol.target.updateMatrixWorld();
      this.camara(i, w, h); this.r.render(this.s, this.cam);
    });
    this.patios.forEach(P => { P.g.visible = true; });
  }
}
