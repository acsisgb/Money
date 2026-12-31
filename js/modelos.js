// Catálogo y modelos 3D. Todo son cajas y cilindros de color plano: no hay texturas ni archivos externos.
import * as T from './vendor/three.module.min.js';

// n: nombre · v: precio de tienda jugando con 20 € · w,d: hueco que ocupa · x,z,r: sitio por defecto · fijo: no se mueve
export const CATALOGO = {
  cesped:   { n: 'Césped',          v: 5, fijo: true },
  luces:    { n: 'Guirnalda de luces', v: 3, fijo: true },
  piscina:  { n: 'Piscina',         v: 8, w: 4,   d: 2.6, x: 3.4,  z: 2.9 },
  arbol:    { n: 'Árbol',           v: 4, w: 1.6, d: 1.6, x: -5,   z: -4 },
  palmera:  { n: 'Palmera',         v: 4, w: 1.2, d: 1.2, x: 5.2,  z: -4.2 },
  flores:   { n: 'Flores',          v: 2, w: 2.4, d: .8,  x: 3.2,  z: -4.5 },
  barbacoa: { n: 'Barbacoa',        v: 4, w: 1.4, d: .9,  x: 3.4,  z: -2.6 },
  tumbonas: { n: 'Tumbonas',        v: 3, w: 2.2, d: 1.6, x: 4.6,  z: .5 },
  mesa:     { n: 'Mesa y sombrilla', v: 4, w: 2,  d: 2,   x: 2.2,  z: .3 },
  casita:   { n: 'Casita',          v: 6, w: 2.2, d: 2,   x: -4.7, z: -1.9, r: 1 },
  columpio: { n: 'Columpio',        v: 5, w: 2.4, d: 1.4, x: -4.6, z: .25 },
  cama:     { n: 'Cama elástica',   v: 6, w: 2.4, d: 2.4, x: -4.6, z: 2.3 },
  porteria: { n: 'Portería',        v: 3, w: 2.2, d: 1,   x: -4.6, z: 4.3 },
  perro:    { n: 'Perro con caseta', v: 5, w: 1.4, d: 2,  x: -2.4, z: -3.7 },
  fuente:   { n: 'Fuente',          v: 4, w: 1.6, d: 1.6, x: -1.9, z: 2.1 },
  hamaca:   { n: 'Hamaca',          v: 3, w: 2.4, d: 1,   x: -1.9, z: -1.6 },
  camino:   { n: 'Camino de piedra', v: 2, w: 1.2, d: 4.4, x: .1,  z: -2.7 },
  huerto:   { n: 'Huerto',          v: 2, w: 2.2, d: 1.4, x: -1.5, z: 4.1 },
  canasta:  { n: 'Canasta',         v: 4, w: 1,   d: 1,   x: 5.2,  z: -1.2 },
  gnomo:    { n: 'Gnomo',           v: 1, w: .6,  d: .6,  x: 1.3,  z: -4.5 },
};

const C = {
  hierba: 0x7cc35a, hierba2: 0x68b04a, hoja: 0x3f9b57, hoja2: 0x57b368, tronco: 0x9a6a45,
  madera: 0xd9a066, madera2: 0xb97e4a, agua: 0x3cc3e6, agua2: 0xa5e8f5, blanco: 0xffffff,
  crema: 0xf6efe2, gris: 0xc3ccd0, gris2: 0x8b989e, oscuro: 0x27404a, rojo: 0xe8503a,
  amarillo: 0xffc93c, azul: 0x2f7fd8, rosa: 0xf58fa8, tierra: 0x8a5d3e, arena: 0xe6cfa3,
  arena2: 0xdcc292, naranja: 0xf39237, pared: 0xfdf8ef, tejado: 0xd9694a,
};

const mats = new Map();
export const mat = c => {
  if (!mats.has(c)) mats.set(c, new T.MeshLambertMaterial({ color: c, flatShading: true }));
  return mats.get(c);
};
const luzMat = new T.MeshBasicMaterial({ color: 0xffe08a });

function pon(g, geo, c, x, y, z) {
  const m = new T.Mesh(geo, typeof c === 'number' ? mat(c) : c);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  g.add(m); return m;
}
// y es siempre la base de la pieza: así se apilan sin hacer cuentas
const caja = (g, w, h, d, c, x = 0, y = 0, z = 0) => pon(g, new T.BoxGeometry(w, h, d), c, x, y + h / 2, z);
const cil = (g, r1, r2, h, c, x = 0, y = 0, z = 0, s = 16) => pon(g, new T.CylinderGeometry(r1, r2, h, s), c, x, y + h / 2, z);
const bola = (g, r, c, x, y, z, det = 1) => pon(g, new T.IcosahedronGeometry(r, det), c, x, y, z);
// barra entre dos puntos
function barra(g, a, b, r, c) {
  const A = new T.Vector3(...a), B = new T.Vector3(...b), m = pon(g, new T.CylinderGeometry(r, r, A.distanceTo(B), 8), c, 0, 0, 0);
  m.position.copy(A).add(B).multiplyScalar(.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize());
  return m;
}
const grupo = (g, x = 0, y = 0, z = 0) => { const h = new T.Group(); h.position.set(x, y, z); g.add(h); return h; };

const HACER = {
  cesped(g) {
    const s = caja(g, 11.9, .06, 9.9, C.hierba, 0, 0, 0); s.castShadow = false;
    for (let i = 0; i < 5; i++) { const f = caja(g, 1.19, .02, 9.9, C.hierba2, -4.76 + i * 2.38, .055, 0); f.castShadow = false; }
  },
  luces(g) {
    const P = [[-5.8, -4.7], [-5.8, 4.8], [5.8, 4.8], [5.8, -4.7]];
    for (const [x, z] of P) cil(g, .06, .06, 2.8, C.oscuro, x, 0, z, 8);
    for (let k = 0; k < 3; k++) {
      const [a, b] = [P[k], P[k + 1]], n = 9; let ant = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = 2.75 - Math.sin(t * Math.PI) * .7;
        const p = [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
        if (ant) barra(g, ant, p, .018, C.oscuro);
        if (i && i < n) bola(g, .13, luzMat, p[0], y - .13, p[2]).castShadow = false;
        ant = p;
      }
    }
  },
  piscina(g) {
    caja(g, 4, .22, 2.6, C.crema);
    const a = caja(g, 3.4, .04, 2, C.agua, 0, .2, 0); a.castShadow = false;
    const olas = [[-.9, -.5, .8], [.5, -.1, 1], [-.4, .45, .7], [1.1, .6, .5]].map(([x, z, w]) => {
      const o = caja(g, w, .01, .06, C.agua2, x, .24, z); o.castShadow = false; return o;
    });
    for (const x of [-1.35, -.95]) barra(g, [x, .2, -1.1], [x, .75, -1.1], .035, C.gris2);
    barra(g, [-1.35, .72, -1.1], [-.95, .72, -1.1], .035, C.gris2);
    const f = pon(g, new T.TorusGeometry(.27, .1, 8, 18), C.rojo, .9, .3, .1); f.rotation.x = Math.PI / 2;
    return t => {
      olas.forEach((o, i) => { o.position.x += Math.sin(t * .9 + i * 1.7) * .0016; });
      f.position.set(.9 + Math.sin(t * .4) * .25, .3 + Math.sin(t * 1.6) * .015, .1 + Math.cos(t * .3) * .2);
    };
  },
  arbol(g) {
    cil(g, .14, .2, 1.3, C.tronco, 0, 0, 0, 8);
    const c = grupo(g, 0, 1.2, 0);
    bola(c, .85, C.hoja, 0, .65, 0); bola(c, .55, C.hoja2, .45, 1.15, .2); bola(c, .5, C.hoja2, -.5, .45, .35);
    for (const [x, y, z] of [[.5, .5, .62], [-.2, .9, .72], [-.65, .85, .1], [.1, .2, .8]]) bola(c, .09, C.rojo, x, y, z);
    return t => { c.rotation.z = Math.sin(t * .8) * .02; };
  },
  palmera(g) {
    let x = 0; for (let i = 0; i < 6; i++) { cil(g, .11, .15, .45, i % 2 ? C.madera2 : C.tronco, x, i * .43, 0, 8); x += .035; }
    const c = grupo(g, x, 2.6, 0);
    for (let i = 0; i < 7; i++) {
      const h = grupo(c); h.rotation.y = i / 7 * Math.PI * 2;
      const a = caja(h, .75, .05, .28, i % 2 ? C.hoja : C.hoja2, .4, 0, 0); a.rotation.z = .12;
      const b = caja(h, .6, .05, .2, i % 2 ? C.hoja : C.hoja2, .98, -.13, 0); b.rotation.z = -.65;
    }
    bola(c, .12, C.tierra, .14, -.1, .1); bola(c, .12, C.tierra, -.12, -.1, .12);
    return t => { c.rotation.z = Math.sin(t * .9) * .03; };
  },
  flores(g) {
    caja(g, 2.4, .3, .8, C.madera2); caja(g, 2.2, .04, .6, C.tierra, 0, .28, 0);
    const cs = [C.rojo, C.amarillo, C.rosa, C.blanco];
    for (let i = 0; i < 12; i++) {
      const x = -.95 + (i % 6) * .38, z = i < 6 ? -.15 : .16, h = .22 + (i * 7 % 4) * .05;
      cil(g, .02, .02, h, C.hoja, x, .3, z, 6); bola(g, .11, cs[i % 4], x, .36 + h, z, 0);
    }
  },
  barbacoa(g) {
    caja(g, 1.4, .8, .8, C.crema); caja(g, .6, .4, .02, C.oscuro, -.2, .2, .4);
    caja(g, .8, .1, .6, C.oscuro, -.2, .8, 0);
    for (let i = 0; i < 6; i++) caja(g, .03, .03, .6, C.gris, -.5 + i * .12, .9, 0);
    caja(g, .1, .05, .32, C.rojo, -.35, .93, 0); caja(g, .1, .05, .32, C.rojo, -.15, .93, 0); caja(g, .1, .05, .32, C.naranja, .05, .93, 0);
    cil(g, .1, .1, .26, C.rojo, .5, .8, .1, 10);
    const h = [0, 1, 2].map(() => { const m = bola(g, .1, C.blanco, -.2, 1.2, -.1, 0); m.castShadow = false; return m; });
    return t => h.forEach((m, i) => { const k = (t * .35 + i / 3) % 1; m.position.y = 1.05 + k * 1.1; m.scale.setScalar(Math.sin(k * Math.PI) * .9 + .01); });
  },
  tumbonas(g) {
    for (const [x, c] of [[-.6, C.azul], [.6, C.amarillo]]) {
      const h = grupo(g, x);
      for (const [a, b] of [[-.32, -.5], [.32, -.5], [-.32, .6], [.32, .6]]) caja(h, .08, .3, .08, C.madera2, a, 0, b);
      caja(h, .78, .08, 1.05, C.blanco, 0, .3, .2); caja(h, .62, .05, .95, c, 0, .38, .22);
      const r = grupo(h, 0, .34, -.3); r.rotation.x = -.75;
      caja(r, .78, .08, .62, C.blanco, 0, 0, -.28); caja(r, .62, .05, .55, c, 0, .08, -.28);
    }
  },
  mesa(g) {
    cil(g, .3, .3, .06, C.gris2); cil(g, .05, .05, 2.2, C.madera2, 0, 0, 0, 8);
    caja(g, 1.1, .08, 1.1, C.blanco, 0, .66, 0);
    for (const [x, z] of [[-.78, 0], [.78, 0], [0, -.78], [0, .78]]) { caja(g, .42, .07, .42, C.amarillo, x, .38, z); caja(g, .3, .38, .3, C.madera2, x, 0, z); }
    for (let i = 0; i < 8; i++) {
      const m = pon(g, new T.CylinderGeometry(.03, 1.15, .45, 2, 1, false, i * Math.PI / 4, Math.PI / 4), i % 2 ? C.blanco : C.rojo, 0, 2.25, 0);
      m.material = mat(i % 2 ? C.blanco : C.rojo).clone(); m.material.side = T.DoubleSide;
    }
    cil(g, .1, .1, .2, C.naranja, .25, .74, .2, 10); cil(g, .07, .07, .16, C.azul, -.25, .74, .25, 10);
  },
  casita(g) {
    caja(g, 1.9, .2, 1.6, C.madera2); caja(g, 1.6, 1.2, 1.3, C.azul, 0, .2, 0);
    caja(g, .5, .85, .04, C.blanco, -.35, .2, .65); caja(g, .4, .4, .04, C.amarillo, .4, .65, .65);
    caja(g, .04, .4, .4, C.amarillo, .8, .65, 0);
    for (const s of [-1, 1]) { const t = caja(g, 1.25, .1, 1.7, C.rojo, s * .48, 1.72, 0); t.rotation.z = -s * .7; }
    const f = new T.Shape(); f.moveTo(-.8, 0); f.lineTo(.8, 0); f.lineTo(0, .68); f.closePath();
    pon(g, new T.ExtrudeGeometry(f, { depth: 1.28, bevelEnabled: false }), C.azul, 0, 1.4, -.64);
  },
  columpio(g) {
    for (const x of [-1.1, 1.1]) { barra(g, [x, 0, -.6], [x, 1.9, 0], .06, C.rojo); barra(g, [x, 0, .6], [x, 1.9, 0], .06, C.rojo); }
    barra(g, [-1.2, 1.9, 0], [1.2, 1.9, 0], .06, C.rojo);
    const s = [-.48, .48].map(x => {
      const h = grupo(g, x, 1.9, 0);
      for (const a of [-.2, .2]) barra(h, [a, 0, 0], [a, -1.4, 0], .018, C.oscuro);
      caja(h, .5, .06, .26, C.amarillo, 0, -1.45, 0); return h;
    });
    return t => s.forEach((h, i) => { h.rotation.x = Math.sin(t * 1.8 + i * 1.4) * .28; });
  },
  cama(g) {
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cil(g, .05, .05, 1.75, C.gris2, Math.cos(a) * 1.08, 0, Math.sin(a) * 1.08, 8); }
    cil(g, 1.12, 1.12, .12, C.azul, 0, .5, 0, 28); cil(g, .88, .88, .02, C.oscuro, 0, .615, 0, 28);
    const r = pon(g, new T.TorusGeometry(1.08, .035, 6, 28), C.amarillo, 0, 1.72, 0); r.rotation.x = Math.PI / 2;
    const p = bola(g, .2, C.rojo, 0, .84, 0);
    return t => { const k = (t * .9) % 1; p.position.y = .84 + 4 * k * (1 - k) * .9; };
  },
  porteria(g) {
    for (const x of [-1, 1]) { caja(g, .1, 1.3, .1, C.blanco, x, 0, .35); barra(g, [x, 1.25, .35], [x, 0, -.4], .025, C.gris); }
    caja(g, 2.1, .1, .1, C.blanco, 0, 1.25, .35);
    for (let i = 1; i < 8; i++) barra(g, [-1 + i * .25, 1.25, .35], [-1 + i * .25, 0, -.4], .012, C.blanco);
    for (let i = 0; i < 5; i++) { const k = i / 5; barra(g, [-1, 1.25 * k, -.4 + .75 * k], [1, 1.25 * k, -.4 + .75 * k], .012, C.blanco); }
    bola(g, .17, C.blanco, .45, .17, .42);
  },
  perro(g) {
    const h = grupo(g, 0, 0, -.45);
    caja(h, 1, .7, .9, C.madera); caja(h, .46, .5, .04, C.oscuro, 0, 0, .45);
    for (const s of [-1, 1]) { const t = caja(h, .75, .08, 1.1, C.rojo, s * .29, .84, 0); t.rotation.z = -s * .65; }
    const f = new T.Shape(); f.moveTo(-.5, 0); f.lineTo(.5, 0); f.lineTo(0, .36); f.closePath();
    pon(h, new T.ExtrudeGeometry(f, { depth: .88, bevelEnabled: false }), C.madera, 0, .7, -.44);
    const p = grupo(g, .1, 0, .58); p.rotation.y = .5;
    for (const [x, z] of [[-.12, -.18], [.12, -.18], [-.12, .18], [.12, .18]]) caja(p, .1, .2, .1, C.arena, x, 0, z);
    caja(p, .36, .3, .58, C.arena, 0, .18, 0);
    const c = grupo(p, 0, .48, .32);
    caja(c, .36, .32, .3, C.arena); caja(c, .2, .15, .14, C.blanco, 0, .02, .2); caja(c, .08, .06, .03, C.oscuro, 0, .12, .28);
    for (const s of [-1, 1]) { caja(c, .08, .24, .16, C.tierra, s * .2, .08, -.02); caja(c, .05, .05, .02, C.oscuro, s * .1, .2, .15); }
    caja(p, .38, .06, .1, C.rojo, 0, .42, .22);
    const r = grupo(p, 0, .44, -.28); const q = caja(r, .07, .28, .07, C.tierra, 0, 0, -.04); q.rotation.x = -.5;
    return t => { r.rotation.z = Math.sin(t * 9) * .5; c.rotation.y = Math.sin(t * .7) * .35; };
  },
  fuente(g) {
    cil(g, .8, .8, .35, C.gris, 0, 0, 0, 8); cil(g, .66, .66, .03, C.agua, 0, .34, 0, 8);
    cil(g, .13, .18, .7, C.gris, 0, .3, 0, 8); cil(g, .42, .2, .14, C.gris, 0, .95, 0, 8); cil(g, .35, .35, .02, C.agua, 0, 1.08, 0, 8);
    const d = Array.from({ length: 12 }, () => { const m = bola(g, .06, C.agua2, 0, 1, 0, 0); m.castShadow = false; return m; });
    return t => d.forEach((m, i) => {
      const k = (t * .8 + (i % 3) / 3) % 1, a = Math.floor(i / 3) * Math.PI / 2 + .4;
      m.position.set(Math.cos(a) * k * .55, 1.1 + 1.3 * k - 2 * k * k, Math.sin(a) * k * .55);
    });
  },
  hamaca(g) {
    for (const s of [-1, 1]) { barra(g, [s * 1.1, 0, 0], [s * 1.05, 1.15, 0], .06, C.madera2); caja(g, .14, .08, .9, C.madera2, s * 1.1, 0, 0); }
    caja(g, 2.2, .08, .12, C.madera2);
    const h = grupo(g, 0, 1.1, 0), n = 9;
    const y = i => -.62 * Math.sin(i / n * Math.PI);
    for (let i = 0; i < n; i++) {
      const x0 = -.85 + i * 1.7 / n, x1 = x0 + 1.7 / n, a = Math.atan2(y(i + 1) - y(i), x1 - x0);
      const m = caja(h, 1.72 / n / Math.cos(a), .04, .66, i % 2 ? C.blanco : C.rojo, (x0 + x1) / 2, (y(i) + y(i + 1)) / 2 - .02, 0); m.rotation.z = a;
    }
    for (const s of [-1, 1]) for (const z of [-.3, .3]) barra(h, [s * 1.05, 0, 0], [s * .85, 0, z], .015, C.oscuro);
    return t => { h.rotation.x = Math.sin(t * 1.1) * .12; };
  },
  camino(g) {
    [[-.12, -1.85, 1], [.12, -1.1, .9], [-.08, -.36, 1], [.14, .38, .92], [-.1, 1.12, 1], [.08, 1.86, .94]].forEach(([x, z, w], i) => {
      const m = caja(g, w, .1, .6, i % 2 ? C.crema : C.gris, x, 0, z); m.rotation.y = (i % 2 ? 1 : -1) * .06; m.castShadow = false;
    });
  },
  huerto(g) {
    caja(g, 2.2, .24, 1.4, C.madera2); caja(g, 2, .04, 1.2, C.tierra, 0, .22, 0);
    for (let i = 0; i < 5; i++) {
      const x = -.8 + i * .4;
      bola(g, .16, C.hoja2, x, .36, -.36, 0);
      const z = pon(g, new T.ConeGeometry(.07, .2, 6), C.naranja, x, .3, .02); z.rotation.x = Math.PI; bola(g, .08, C.hoja, x, .43, .02, 0);
      barra(g, [x, .24, .4], [x, .85, .4], .02, C.madera); bola(g, .13, C.hoja, x, .6, .4, 0); bola(g, .075, C.rojo, x + .08, .56, .5);
    }
  },
  canasta(g) {
    caja(g, .7, .12, .7, C.oscuro); caja(g, .12, 2.2, .12, C.gris2, 0, .1, -.2);
    caja(g, 1, .7, .06, C.blanco, 0, 2, -.08); caja(g, .4, .3, .02, C.rojo, 0, 2.1, -.04); caja(g, .32, .22, .02, C.blanco, 0, 2.14, -.03);
    const a = pon(g, new T.TorusGeometry(.2, .025, 6, 18), C.rojo, 0, 2.06, .18); a.rotation.x = Math.PI / 2;
    const b = bola(g, .16, C.naranja, 0, 3, .18);
    return t => {
      const k = (t * .55) % 1; // entra por el aro, bota y vuelve a subir
      b.position.y = k < .5 ? .16 + 2.5 * (1 - (k * 2) ** 2) : .16 + 2.5 * (1 - (2 - k * 2) ** 2);
    };
  },
  gnomo(g) {
    cil(g, .16, .22, .3, C.azul, 0, 0, 0, 10); bola(g, .15, 0xf3c9a5, 0, .4, 0); bola(g, .13, C.blanco, 0, .31, .08);
    pon(g, new T.ConeGeometry(.17, .42, 10), C.rojo, 0, .68, 0); bola(g, .035, C.rosa, 0, .41, .15);
  },
};

export function crear(id) {
  const g = new T.Group();
  g.userData.anim = HACER[id](g);
  const k = CATALOGO[id];
  if (!k.fijo) { // caja invisible para que sea fácil acertar con el dedo
    const h = new T.Mesh(new T.BoxGeometry(k.w, 1.4, k.d)); h.position.y = .7; h.visible = false; g.add(h);
  }
  return g;
}

// El patio vacío: base, suelo de tierra, casa al fondo y valla
export function base() {
  const g = new T.Group();
  caja(g, 12.6, .7, 10.6, C.arena2, 0, -.72, 0); caja(g, 12.6, .3, 10.6, C.tierra, 0, -1.02, 0);
  caja(g, 12, .02, 10, C.arena, 0, -.02, 0).castShadow = false;
  // casa
  const h = grupo(g, 0, 0, -5.5);
  caja(h, 12.6, 3.2, .7, C.pared, 0, -.02, -.1);
  caja(h, 13, .25, 1.5, C.tejado, 0, 3.18, 0); caja(h, 12.6, .3, .9, C.tejado, 0, 3.42, -.2);
  caja(h, 1.5, 2.3, .06, C.oscuro, .1, 0, .26); caja(h, .62, 2.1, .06, C.agua2, -.24, .1, .28); caja(h, .62, 2.1, .06, C.agua2, .44, .1, .28);
  for (const x of [-3.6, 3.7]) {
    caja(h, 1.9, 1.3, .06, C.blanco, x, 1, .26); caja(h, .78, 1.1, .06, C.agua2, x - .44, 1.1, .28); caja(h, .78, 1.1, .06, C.agua2, x + .44, 1.1, .28);
  }
  // valla lateral de tablas
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) caja(g, .1, 1, .62, C.blanco, s * 6.14, -.02, -4.65 + i * .835);
    caja(g, .06, .12, 10, C.gris, s * 6.06, .6, 0); caja(g, .06, .12, 10, C.gris, s * 6.06, .2, 0);
  }
  return g;
}
