// Partida: habla con Supabase, dibuja el panel y reacciona a cada cambio de estado.
import { Escena } from './escena.js';
import { CATALOGO } from './modelos.js';

const LOCAL = location.hostname === 'localhost';
const API = LOCAL ? '' : 'https://uiberwskrgqsccexyoxd.supabase.co';
const CLAVE = 'sb_publishable_Kek-sK6lYLPsN3LyF7xqjA_YpXA6kay'; // pública a propósito: la seguridad está en la base de datos
const PASOS = { 20: [1, 2, 5], 50: [1, 5, 10], 100: [2, 10, 25], 200: [5, 20, 50] };
const VER_RESULTADO = 2800;

const $ = s => document.querySelector(s);
const panel = $('#panel'), marcador = $('#marcador');
const memo = {
  leer(k) { try { return JSON.parse(localStorage.getItem('patio.' + k)); } catch { return null; } },
  poner(k, v) { try { localStorage.setItem('patio.' + k, JSON.stringify(v)); } catch { /* modo privado */ } },
};
// Crea elementos sin innerHTML: los nombres los escriben otras personas y así nunca se ejecutan como código
function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith('on')) n[k] = v; else if (k === 'c') n.style.setProperty('--c', v); else if (k in n) n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...hijos.flat().filter(h => h != null && h !== false)); return n;
}
const boton = (t, cls, onclick, extra) => el('button', { className: 'btn ' + cls, onclick, ...extra }, t);
const color = j => `var(--j${j})`;
const euros = n => n + ' €';

async function rpc(fn, args) {
  let r;
  try {
    r = await fetch(`${API}/rest/v1/rpc/patio_${fn}`, { method: 'POST', headers: { apikey: CLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(12000) });
  } catch { throw new Error('Sin conexión. Vuelvo a intentarlo…'); }
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch { /* respuesta vacía */ }
  if (!r.ok) throw new Error(r.status === 400 && d?.message ? d.message : 'Algo ha fallado. Prueba otra vez.');
  return d;
}

let quitaAviso;
function aviso(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('ve'); clearTimeout(quitaAviso); quitaAviso = setTimeout(() => a.classList.remove('ve'), 2600); }

function pinta(quieto, ...hijos) { panel.classList.toggle('quieto', quieto); panel.replaceChildren(...hijos.flat().filter(Boolean)); }

const esc = new Escena($('#lienzo'));
const FOTO = esc.fotos();
if (esc.sin3D) aviso('Este navegador no puede mostrar el patio en 3D');

// ---------- estado ----------
let sala = null;      // { code, token, yo }  (yo = 0 si solo mira)
let S = null;         // último estado recibido
let turnoFin = 0;     // cuándo acaba el turno, en el reloj de este móvil
let vistoLote = 0, mostrando = 0, vista = null, ocupado = false, bucleId = 0;

const guardada = c => (memo.leer('salas') || {})[c];
function guardaSala(s) {
  const t = memo.leer('salas') || {}; t[s.code] = s;
  memo.poner('salas', Object.fromEntries(Object.entries(t).slice(-8)));
}
const votante = () => { let v = memo.leer('votante'); if (!v) { v = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); memo.poner('votante', v); } return v; };

// ---------- inicio ----------
function demo() {
  esc.edita = null; esc.elegir(null); esc.vista = [0]; rotulos();
  esc.poner(1, [], false);
  esc.poner(0, ['cesped', 'piscina', 'arbol', 'mesa', 'columpio', 'perro', 'tumbonas', 'camino', 'palmera', 'flores'].map(o => ({ o })), 'cascada');
}
function inicio() {
  salir(); history.replaceState(null, '', location.pathname); marcador.hidden = true; demo();
  pinta(false, el('h1', {}, 'El mejor patio'),
    el('p', {}, 'Dos jugadores, el mismo dinero y un patio vacío. Puja por cada cosa o plántate.'),
    el('div', { className: 'fila' }, boton('Crear partida', 'ok', crear), boton('Tengo un código', '', () => unirse())));
}
const campoNombre = () => el('input', { id: 'nombre', maxLength: 12, autocomplete: 'off', placeholder: 'Tu nombre', value: memo.leer('nombre') || '', enterKeyHint: 'done' });

function opciones(vals, ini, txt) {
  let v = ini;
  const f = el('div', { className: 'fila', role: 'group' }, vals.map(x => boton(txt(x), 'opc', e => {
    v = x; [...f.children].forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget));
  }, { 'aria-pressed': String(x === ini) })));
  return [f, () => v];
}
async function enviar(b, fn) {
  if (ocupado) return; ocupado = true; b.disabled = true;
  try { await fn(); } catch (e) { aviso(e.message); b.disabled = false; } finally { ocupado = false; }
}
function crear() {
  const n = campoNombre(), [fd, dinero] = opciones([20, 50, 100, 200], 50, euros), [fl, lotes] = opciones([8, 12, 16], 12, x => x + ' cosas');
  pinta(false, el('label', {}, 'Nombre', n), el('label', {}, 'Dinero para cada uno'), fd, el('label', {}, 'Duración'), fl,
    boton('Crear partida', 'ok ancho', e => enviar(e.currentTarget, async () => {
      const s = await rpc('crear', { nombre: n.value, euros: dinero(), n: lotes() });
      memo.poner('nombre', n.value.trim()); entrar(s);
    })), el('button', { className: 'volver', onclick: inicio }, 'Volver'));
}
function unirse(code = '', info) {
  const n = campoNombre(), c = el('input', { className: 'codigo', maxLength: 4, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, placeholder: 'ABCD', value: code });
  pinta(false, info && el('h2', {}, `${info.nombres[0]} te reta`), info && el('p', {}, `Tendréis ${euros(info.dinero0)} cada uno para ${info.total} cosas.`),
    !info && el('label', {}, 'Código de la partida', c), el('label', {}, 'Nombre', n),
    boton('Entrar', 'ok ancho', e => enviar(e.currentTarget, async () => {
      const s = await rpc('unirse', { c: c.value.trim().toUpperCase(), nombre: n.value });
      memo.poner('nombre', n.value.trim()); entrar(s);
    })), el('button', { className: 'volver', onclick: inicio }, 'Volver'));
}

// ---------- sala ----------
function salir() { bucleId++; sala = S = null; vistoLote = 0; mostrando = 0; vista = null; }
function entrar(s) {
  salir(); sala = s; if (s.yo) guardaSala(s);
  history.replaceState(null, '', '?sala=' + s.code);
  esc.elegir(null); esc.poner(0, [], false); esc.poner(1, [], false);
  escuchar(bucleId);
}
// Pregunta cada segundo «¿ha cambiado algo?». Si no, Supabase responde null y casi no gasta datos
async function escuchar(id) {
  let fallos = 0;
  while (id === bucleId) {
    if (!document.hidden) {
      try { const d = await rpc('estado', { c: sala.code, ver: S?.v ?? 0 }); if (id !== bucleId) return; fallos = 0; if (d) llega(d); }
      catch (e) {
        if (id !== bucleId) return;
        if (/no existe/.test(e.message)) { aviso(e.message); return inicio(); }
        if (++fallos % 4 === 2) aviso(e.message);
      }
    }
    await new Promise(r => setTimeout(r, S?.fase === 'fin' ? 3000 : S?.fase === 'espera' ? 1500 : 900));
  }
}
const pide = () => rpc('estado', { c: sala.code, ver: S?.v ?? 0 }).then(d => { if (d && sala) llega(d); }).catch(() => {});
async function accion(fn, args) {
  if (ocupado) return; ocupado = true;
  const id = bucleId;
  try { await rpc(fn, { c: sala.code, token: sala.token, ...args }); } catch (e) { aviso(e.message); }
  if (id === bucleId) await pide(); ocupado = false; if (id === bucleId) dibuja(true);
}

function llega(d) {
  if (d.code !== sala.code || (S && d.v <= S.v)) return;
  const antes = S; S = d; turnoFin = performance.now() + (d.ms ?? 0);
  if (!antes && !sala.yo && d.fase === 'espera') { const c = d.code; salir(); demo(); return unirse(c, d); }
  if (!antes) vistoLote = d.ultimo?.n ?? 0;
  for (const j of [1, 2]) esc.poner(j - 1, d.objetos.filter(o => o.j === j), antes ? true : 'cascada');
  if (d.ultimo && d.ultimo.n > vistoLote) {
    vistoLote = d.ultimo.n; mostrando = performance.now() + VER_RESULTADO; esc.elegir(null);
    if (d.ultimo.g) mirar([d.ultimo.g - 1]);
    if (d.ultimo.g === sala.yo) { setTimeout(() => confeti(30), 350); vibra([20, 40, 20]); }
    const id = bucleId; setTimeout(() => { if (id === bucleId) { mostrando = 0; mirar(null); dibuja(); } }, VER_RESULTADO);
  } else if (d.fase === 'puja' && d.turno === sala.yo && antes?.turno !== d.turno) vibra(30);
  if (d.fase === 'fin' && antes?.fase !== 'fin') { esc.elegir(null); vista = null; mirar([0, 1]); if (antes) { confeti(120); vibra([30, 60, 30]); } }
  const mismo = antes && antes.fase === d.fase && antes.idx === d.idx;
  if (mismo && d.fase === 'decorar' && antes.listo + '' === d.listo + '') return ficha(antes); // solo se ha movido un mueble
  dibuja(mismo, antes);
}
const vibra = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };

function mirar(v) { // null = mi patio (o los dos al final)
  esc.vista = v || (vista !== null && S?.fase !== 'fin' ? [vista] : S?.fase === 'fin' ? [0, 1] : [Math.max(0, sala.yo - 1)]);
  esc.edita = sala?.yo && S && ['puja', 'decorar'].includes(S.fase) ? sala.yo - 1 : null;
  if (esc.vista[0] !== esc.edita) esc.elegir(null); rotulos();
}
function rotulos() {
  $('#rotulos').className = esc.apilado() ? '' : 'lado';
  $('#rotulos').replaceChildren(...(esc.vista.length > 1 ? S.nombres.map((n, i) => el('div', {}, el('span', { c: color(i + 1) }, n))) : []));
}

function ficha(antes) {
  marcador.hidden = S.fase === 'espera'; if (marcador.hidden) return;
  marcador.replaceChildren(...[1, 2].map(j => {
    const turno = S.fase === 'puja' && !mostrando && S.turno === j, viendo = esc.vista.length === 1 && esc.vista[0] === j - 1;
    return el('button', { className: 'ficha' + (turno ? ' turno' : ''), c: color(j), onclick: () => { if (mostrando || S.fase === 'fin') return; vista = j - 1; mirar(null); ficha(); } },
      el('span', { className: 'quien' }, el('b', {}, S.nombres[j - 1]), S.fase === 'fin' ? 'le sobran' : viendo ? 'mirando' : 'ver patio'),
      el('span', { className: 'euros' + (antes && antes.dinero[j - 1] !== S.dinero[j - 1] ? ' pop' : '') }, euros(S.dinero[j - 1])));
  }));
}

const precioTienda = id => Math.max(1, Math.round(CATALOGO[id].v * S.dinero0 / 20));

function dibuja(quieto = false, antes) {
  if (!S || !sala) return;
  if (mostrando) { ficha(antes); return resultado(); }
  mirar(null); ficha(antes);
  ({ espera, puja, decorar, fin })[S.fase](quieto);
}

function espera(q) {
  const url = location.origin + location.pathname + '?sala=' + S.code;
  pinta(q, el('h2', {}, 'Esperando al otro jugador'), el('p', {}, 'Que abra el enlace o entre con este código.'),
    el('div', { className: 'clave' }, S.code),
    boton('Enviar enlace', 'ok ancho', async () => {
      if (navigator.share) { try { await navigator.share({ title: 'El mejor patio', text: `${S.nombres[0]} te reta a decorar el mejor patio. Código: ${S.code}`, url }); } catch { /* cancelado */ } }
      else { try { await navigator.clipboard.writeText(url); aviso('Enlace copiado'); } catch { aviso(url); } }
    }), el('button', { className: 'volver', onclick: inicio }, 'Salir'));
}

function resultado() {
  const u = S.ultimo, n = CATALOGO[u.o].n;
  pinta(false, el('div', { className: 'martillo', c: u.g ? color(u.g) : 'var(--tinta)' }, el('img', { src: FOTO[u.o], alt: '' }),
    el('h2', {}, u.g === sala.yo ? '¡Para ti!' : u.g ? `Para ${S.nombres[u.g - 1]}` : 'Nadie lo quiere'), el('p', {}, u.g ? `${n} por ${euros(u.e)}` : n)));
}

function puja(q) {
  const yo = sala.yo, mio = S.turno === yo, c = CATALOGO[S.lote], tengo = yo ? S.dinero[yo - 1] : 0, solo = S.paso && !S.lider;
  let abajo;
  if (mio) {
    // cada botón dice el total que ofreces, para no tener que sumar
    const pasos = solo ? [1] : [...new Set(PASOS[S.dinero0].map(p => Math.min(S.precio + p, tengo)))].filter(p => p > S.precio);
    abajo = [el('div', { className: 'fila' }, pasos.map(p => boton((solo ? 'Me lo quedo por ' : '') + euros(p), 'ok', () => accion('pujar', { lote: S.idx, euros: p }), { disabled: ocupado }))),
      el('div', { className: 'fila' }, boton(S.lider ? `Me planto` : 'No lo quiero', 'oscuro', () => accion('plantarse', { lote: S.idx }), { disabled: ocupado }))];
  } else abajo = [el('div', { className: 'espera', style: yo ? 'height:128px' : null }, `${S.nombres[S.turno - 1]} está pensando…`)];
  pinta(q, el('div', { className: 'lote' }, el('img', { src: FOTO[S.lote], alt: '' }),
    el('div', { className: 'txt' }, el('small', {}, `${S.idx} de ${S.total}`), el('h2', {}, c.n), el('small', {}, `En tienda: ${euros(precioTienda(S.lote))}`)),
    el('div', { className: 'puja', c: S.lider ? color(S.lider) : null }, el('b', { className: q ? 'pop' : '' }, euros(S.precio)), el('small', {}, S.lider ? S.nombres[S.lider - 1] : 'sin pujas'))),
    reloj(color(S.turno), 25), abajo);
}
const reloj = (c, seg) => el('div', { className: 'tiempo', c, 'data-seg': seg }, el('i'));
setInterval(() => {
  const t = $('.tiempo'); if (!t) return; const k = Math.max(0, Math.min(1, (turnoFin - performance.now()) / 1000 / t.dataset.seg));
  t.firstChild.style.transform = `scaleX(${k})`; t.classList.toggle('prisa', k * t.dataset.seg < 6);
}, 100);

function decorar(q) {
  const yo = sala.yo;
  pinta(q, el('h2', {}, 'Últimos retoques'),
    el('p', {}, yo ? 'Toca un objeto para moverlo o girarlo.' : 'Los jugadores están colocando sus cosas.'), reloj('var(--tinta)', 120),
    yo && (S.listo[yo - 1] ? el('div', { className: 'espera' }, `Esperando a ${S.nombres[2 - yo]}…`) : boton('Mi patio está listo', 'ok ancho', () => accion('listo', {}))));
}

function fin(q) {
  const [a, b] = S.votos, total = a + b, yo = sala.yo, valor = j => S.objetos.filter(o => o.j === j).reduce((s, o) => s + precioTienda(o.o), 0);
  const titulo = !total ? '¿Qué patio es más bonito?' : a === b ? 'Empate' : `Gana el patio de ${S.nombres[a > b ? 0 : 1]}`;
  const mivoto = (memo.leer('votos') || {})[S.code];
  const url = location.origin + location.pathname + '?sala=' + S.code;
  const cajas = el('div', { className: 'res' }, [1, 2].map(j => el('div', { c: color(j) }, el('b', {}, S.nombres[j - 1]), el('strong', {}, S.votos[j - 1] + (S.votos[j - 1] === 1 ? ' voto' : ' votos')), `Vale ${euros(valor(j))}`)));
  if (!yo) {
    return pinta(q, el('h2', {}, titulo), cajas, el('div', { className: 'fila' }, [1, 2].map(j => boton(mivoto === j ? 'Tu voto' : `Voto a ${S.nombres[j - 1]}`, mivoto === j ? 'oscuro' : 'ok', async () => {
      try { await rpc('votar', { c: S.code, votante: votante(), token: null, voto: j }); memo.poner('votos', { ...(memo.leer('votos') || {}), [S.code]: j }); await pide(); } catch (e) { aviso(e.message); }
    }))));
  }
  pinta(q, el('h2', {}, titulo), !total && el('p', {}, 'Decide el jurado: enviad el enlace a la familia para que vote.'), cajas,
    el('div', { className: 'fila' }, boton('Pedir votos', 'ok', async () => {
      if (navigator.share) { try { await navigator.share({ title: 'El mejor patio', text: `¿Qué patio es más bonito, el de ${S.nombres[0]} o el de ${S.nombres[1]}?`, url }); } catch { /* cancelado */ } }
      else { try { await navigator.clipboard.writeText(url); aviso('Enlace copiado'); } catch { aviso(url); } }
    }), boton(S.revancha ? 'Ir a la revancha' : 'Revancha', 'oscuro', e => enviar(e.currentTarget, async () => {
      const code = await rpc('revancha', { c: S.code, token: sala.token }); entrar({ code, token: sala.token, yo });
    }))), el('button', { className: 'volver', onclick: inicio }, 'Salir'));
}

// ---------- mover objetos ----------
esc.alMedir = () => { $('#rotulos').className = esc.apilado() ? '' : 'lado'; };
esc.alElegir = o => { $('#girar').hidden = !o; };
esc.alMover = o => { if (sala) rpc('colocar', { c: sala.code, token: sala.token, objeto: o.id, x: o.x, z: o.z, r: o.r }).catch(e => aviso(e.message)); };
$('#girar').onclick = () => { if (!esc.girar()) aviso('Aquí no cabe girado'); };

// ---------- confeti ----------
const cc = $('#confeti'), cx = cc.getContext('2d'); let papel = [];
function confeti(n) {
  cc.width = innerWidth; cc.height = innerHeight;
  const cs = ['#1f6fc9', '#d6432e', '#ffc93c', '#7cc35a', '#ffffff'];
  const vacio = !papel.length;
  for (let i = 0; i < n; i++) papel.push({ x: innerWidth / 2, y: innerHeight * .45, vx: (Math.random() - .5) * 14, vy: -4 - Math.random() * 11, r: Math.random() * 6, g: (Math.random() - .5) * .3, w: 6 + Math.random() * 6, c: cs[i % 5] });
  if (vacio) cae();
}
function cae() {
  cx.clearRect(0, 0, cc.width, cc.height);
  papel = papel.filter(p => p.y < cc.height + 20);
  for (const p of papel) { p.x += p.vx; p.y += p.vy; p.vy += .32; p.vx *= .985; p.r += p.g; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); cx.restore(); }
  if (papel.length) requestAnimationFrame(cae);
}

// ---------- arranque ----------
document.addEventListener('visibilitychange', () => { if (!document.hidden && sala) pide(); });
const c = (new URLSearchParams(location.search).get('sala') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
if (c.length === 4) entrar(guardada(c) || { code: c, token: null, yo: 0 }); else inicio();
if (LOCAL) window.prueba = { esc, get S() { return S; }, get ocupado() { return ocupado; }, get mostrando() { return mostrando; } };
