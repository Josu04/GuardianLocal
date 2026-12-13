'use strict';
// Dibujos vectoriales propios. Las animaciones estan en estilo.css.
function s(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  el.append(...hijos.flat().filter(Boolean));
  return el;
}

const circ = (cx, cy, r, fill, extra) => s('circle', { cx, cy, r, fill, ...extra });
const elip = (cx, cy, rx, ry, fill, extra) => s('ellipse', { cx, cy, rx, ry, fill, ...extra });
const traz = (d, fill, extra) => s('path', { d, fill, ...extra });
const linea = (d, color, ancho = 3) => s('path', { d, fill: 'none', stroke: color, 'stroke-width': ancho, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const ojos = (x1, x2, y, r = 5) => s('g', { class: 'ojos' },
  circ(x1, y, r, '#1f2233'), circ(x2, y, r, '#1f2233'),
  circ(x1 + r / 3, y - r / 3, r / 3, '#fff'), circ(x2 + r / 3, y - r / 3, r / 3, '#fff'));

const PERSONAJES = {
  zorro: ['#ffe3c7', () => [
    traz('M20 44 24 14l22 18ZM80 44 76 14 54 32Z', '#f07c2e'), traz('M26 34 27 22l10 9ZM74 34 73 22l-10 9Z', '#4a2a1a'),
    traz('M50 26c24 0 34 18 34 32 0 0-16 28-34 28S16 58 16 58c0-14 10-32 34-32Z', '#f58d3d'),
    traz('M16 58c14-4 24 4 34 14 10-10 20-18 34-14-6 14-20 28-34 28S22 72 16 58Z', '#fff'),
    ojos(36, 64, 53), elip(50, 71, 6, 4.5, '#3a2418'), linea('M50 75v4M44 80q6 4 12 0', '#3a2418', 2)]],
  gato: ['#e6e0ff', () => [
    traz('M20 46 22 15l24 18ZM80 46 78 15 54 33Z', '#8d86b8'), traz('M26 34 27 24l9 8ZM74 34 73 24l-9 8Z', '#f7a8bd'),
    elip(50, 58, 34, 29, '#a29bcb'), elip(50, 70, 17, 12, '#fff'), ojos(36, 64, 54),
    traz('M45 64h10l-5 6Z', '#e5708f'), linea('M50 70q-4 5-9 2M50 70q4 5 9 2', '#4b4668', 2),
    linea('M30 66 12 62M30 72l-17 3M70 66l18-4M70 72l17 3', '#6f6a94', 1.8)]],
  panda: ['#d6f3e4', () => [
    circ(24, 28, 13, '#2b2d3a'), circ(76, 28, 13, '#2b2d3a'), circ(50, 56, 34, '#fff'),
    elip(35, 52, 10, 12, '#2b2d3a', { transform: 'rotate(25 35 52)' }), elip(65, 52, 10, 12, '#2b2d3a', { transform: 'rotate(-25 65 52)' }),
    s('g', { class: 'ojos' }, circ(37, 52, 4, '#fff'), circ(63, 52, 4, '#fff'), circ(37, 52, 2, '#111'), circ(63, 52, 2, '#111')),
    elip(50, 67, 6, 4, '#2b2d3a'), linea('M42 74q8 7 16 0', '#2b2d3a', 2.5)]],
  robot: ['#d9ecff', () => [
    linea('M50 28V15', '#5b6b8c'), circ(50, 13, 5, '#ff6b6b', { class: 'luz' }),
    s('rect', { x: 11, y: 48, width: 9, height: 20, rx: 4, fill: '#5b6b8c' }), s('rect', { x: 80, y: 48, width: 9, height: 20, rx: 4, fill: '#5b6b8c' }),
    s('rect', { x: 19, y: 28, width: 62, height: 57, rx: 16, fill: '#9fb4d6' }),
    s('rect', { x: 27, y: 39, width: 46, height: 25, rx: 11, fill: '#1f2a44' }),
    s('g', { class: 'ojos' }, circ(39, 51, 5.5, '#5ef2d0'), circ(61, 51, 5.5, '#5ef2d0')),
    linea('M38 74h24M44 71v6M50 71v6M56 71v6', '#3d4a68', 2.5)]],
  rana: ['#fff3c4', () => [
    circ(31, 35, 15, '#4fbf6b'), circ(69, 35, 15, '#4fbf6b'), elip(50, 62, 37, 27, '#4fbf6b'),
    circ(31, 34, 10, '#fff'), circ(69, 34, 10, '#fff'), ojos(31, 69, 35),
    circ(26, 66, 5, '#ff9bab', { opacity: .8 }), circ(74, 66, 5, '#ff9bab', { opacity: .8 }),
    linea('M32 68q18 15 36 0', '#1d5a31'), circ(45, 55, 1.8, '#1d5a31'), circ(55, 55, 1.8, '#1d5a31')]],
  buho: ['#cfe8ff', () => [
    traz('M20 36 22 14l18 12ZM80 36 78 14 60 26Z', '#8a5a3b'),
    elip(50, 55, 32, 33, '#a5704a'), elip(50, 68, 21, 19, '#e9c9a0'),
    circ(37, 45, 14, '#fff'), circ(63, 45, 14, '#fff'), ojos(37, 63, 45, 7),
    traz('M44 55h12l-6 11Z', '#f5a623'), linea('M40 72q4 4 8 0M52 72q4 4 8 0M46 80q4 4 8 0', '#b58a5f', 2.2)]],
  alien: ['#2b2350', () => [
    linea('M36 27 27 13M64 27l9-14', '#69e0b0'), circ(27, 12, 4.5, '#ffd45c', { class: 'luz' }), circ(73, 12, 4.5, '#ffd45c', { class: 'luz' }),
    traz('M50 22c22 0 34 14 34 30 0 18-22 36-34 36S16 70 16 52c0-16 12-30 34-30Z', '#69e0b0'),
    s('g', { class: 'ojos' }, elip(36, 52, 9, 13, '#14172b', { transform: 'rotate(-28 36 52)' }), elip(64, 52, 9, 13, '#14172b', { transform: 'rotate(28 64 52)' }),
      circ(38, 47, 2.8, '#fff'), circ(66, 47, 2.8, '#fff')),
    linea('M43 74q7 5 14 0', '#1c6b50', 2.5)]],
  pulpo: ['#ffe0ec', () => [
    s('g', { class: 'tentaculos' }, linea('M27 60q-12 8-7 23M39 66q-6 10 0 22M50 68v21M61 66q6 10 0 22M73 60q12 8 7 23', '#c46be0', 9)),
    traz('M18 52c0-20 14-34 32-34s32 14 32 34c0 14-14 20-32 20s-32-6-32-20Z', '#d27cee'),
    ojos(38, 62, 48, 6), circ(29, 58, 4.5, '#ff8fb5'), circ(71, 58, 4.5, '#ff8fb5'), linea('M43 61q7 6 14 0', '#6b2a80', 2.5)]],
};

function avatar(nombre, clase = '') {
  const [fondo, dibujar] = PERSONAJES[nombre] || PERSONAJES.zorro;
  return s('svg', { viewBox: '0 0 100 100', class: 'avatar ' + clase, 'aria-hidden': 'true' }, circ(50, 50, 50, fondo), dibujar());
}

const estrellita = (x, y, t, clase) => traz(`M${x} ${y - t}q${t * .25} ${t * .75} ${t} ${t}q-${t * .75} ${t * .25}-${t} ${t}q-${t * .25}-${t * .75}-${t}-${t}q${t * .75}-${t * .25} ${t}-${t}Z`, '#ffc94d', { class: 'brilla ' + (clase || '') });
const nube = (x, y, e) => s('g', { transform: `translate(${x} ${y}) scale(${e})` }, s('g', { class: 'deriva' },
  circ(0, 8, 9, '#fff'), circ(12, 3, 12, '#fff'), circ(25, 9, 8, '#fff'), s('rect', { x: 0, y: 8, width: 25, height: 9, fill: '#fff' })));

const ESCENAS = {
  dia: () => [
    s('rect', { width: 220, height: 120, fill: '#aee0ff' }),
    s('g', { class: 'gira' }, linea('M178 8v10M178 58v10M148 38h10M198 38h10M157 17l7 7M192 52l7 7M199 17l-7 7M164 52l-7 7', '#ffc94d', 4)),
    circ(178, 38, 16, '#ffd45c'), nube(22, 18, 1), nube(92, 38, .7),
    traz('M0 92q55-30 110-4t110-10V120H0Z', '#7ed48a'),
    traz('M0 106q60-18 120 0t100-8V120H0Z', '#57bd6c')],
  noche: () => [
    s('rect', { width: 220, height: 120, fill: '#2a2a66' }),
    traz('M178 20a24 24 0 1 0 14 40 20 20 0 0 1-14-40Z', '#ffe38a', { class: 'mece' }),
    estrellita(30, 28, 7), estrellita(72, 18, 5, 'b'), estrellita(112, 40, 6, 'c'), estrellita(140, 16, 4, 'b'), estrellita(52, 52, 4, 'c'),
    traz('M0 96q55-28 110-4t110-12V120H0Z', '#1d1d4a'),
    s('g', { class: 'ronca' }, linea('M112 62h8l-8 9h8M126 46h11l-11 12h11', '#c9c9ff', 2.5))],
  pausa: () => [
    s('rect', { width: 220, height: 120, fill: '#ffe2c2' }),
    linea('M96 40q-8-10 0-20M112 40q-8-10 0-20M128 40q-8-10 0-20', '#c98b5a', 4),
    traz('M80 50h64v28a26 26 0 0 1-26 26h-12a26 26 0 0 1-26-26Z', '#fff'), linea('M144 60h6a12 12 0 0 1 0 24h-8', '#fff', 7),
    ojos(100, 124, 68, 4), linea('M104 80q8 7 16 0', '#1f2233', 2.5), s('rect', { x: 62, y: 104, width: 100, height: 6, rx: 3, fill: '#c98b5a' })],
  meta: () => [
    s('rect', { width: 220, height: 120, fill: '#d8f5df' }),
    traz('M0 100q70-22 130-4t90-6V120H0Z', '#57bd6c'),
    linea('M104 96V24', '#7a5236', 5), traz('M107 26h44l-11 14 11 14h-44Z', '#ff6b6b', { class: 'ondea' }),
    estrellita(62, 40, 10), estrellita(172, 58, 8, 'b'), estrellita(48, 74, 6, 'c')],
  buzon: () => [
    traz('M30 82q40-44 92-24', 'none', { stroke: '#b9bce0', 'stroke-width': 3, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round' }),
    s('g', { class: 'vuela' }, traz('m120 42 62-22-24 60-14-22Z', '#8b8cf8'), traz('m182 20-38 38 2 20 12-18Z', '#6366d6')),
    estrellita(60, 36, 7), estrellita(188, 82, 5, 'b')],
};

let marcos = 0;
function escena(nombre, clase = '') {
  const atributos = { viewBox: '0 0 220 120', class: 'escena ' + clase, 'aria-hidden': 'true' };
  if (nombre === 'buzon') return s('svg', atributos, ESCENAS[nombre]());
  // Todo se recorta a la tarjeta redondeada: nada asoma por las esquinas.
  const id = 'marco' + (++marcos);
  return s('svg', atributos,
    s('clipPath', { id }, s('rect', { width: 220, height: 120, rx: 18 })),
    s('g', { 'clip-path': `url(#${id})` }, ESCENAS[nombre]()));
}

// Logo en tres variantes. Toma los colores de la familia.
let logos = 0;
function logo(variante = 'buho', tamano = 36) {
  const id = 'logo' + (++logos);
  const forma = 'M32 3 8 12v18c0 15 10 26 24 31 14-5 24-16 24-31V12Z';
  const dentro = {
    casa: () => [traz('M19 29 32 18.5 45 29v13a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3Z', '#fff'),
      linea('M14.5 30.5 32 16.5l17.5 14', '#fff', 4.5),
      traz('M32 40.5c-8-5-8-11.5-3.5-11.5 2 0 3.5 1.5 3.5 3 0-1.5 1.5-3 3.5-3 4.5 0 4.5 6.500-3.500 11.500Z', '#ff6b8b', { class: 'late' })],
    escudo: () => [linea('m20 31 9 9 16-18', '#fff', 6)],
    buho: () => [
      // orejas, cara, ojos, pico y plumas
      traz('M14 15q10 1 17 8l-13 6ZM50 15q-10 1-17 8l13 6Z', '#fff'),
      circ(23.5, 30, 10.5, '#fff'), circ(40.5, 30, 10.5, '#fff'),
      s('g', { class: 'ojos' }, circ(24.5, 30, 5, '#23264a'), circ(39.5, 30, 5, '#23264a'), circ(26, 28, 1.6, '#fff'), circ(41, 28, 1.6, '#fff')),
      traz('M28 37q4-2 8 0l-4 7.5Z', '#ffc94d', { stroke: '#ffc94d', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
      linea('M22 47q3 3.5 6 0M36 47q3 3.5 6 0M29 52q3 3.5 6 0', '#fff', 2.2)],
  }[variante] || (() => []);
  return s('svg', { viewBox: '0 0 64 64', width: tamano, height: tamano, class: 'logotipo', 'aria-hidden': 'true' },
    s('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 }, s('stop', { offset: '0%', class: 'a' }), s('stop', { offset: '100%', class: 'b' })),
    s('clipPath', { id: id + 'c' }, s('path', { d: forma })),
    traz(forma, `url(#${id})`),
    s('g', { 'clip-path': `url(#${id}c)` }, s('path', { d: 'M-20 0h10l-20 64h-10Z', fill: '#fff', opacity: .35, class: 'destello' })),
    dentro());
}

function confeti() {
  const capa = document.createElement('div');
  capa.className = 'confeti';
  const colores = ['#ff6b6b', '#ffc94d', '#57bd6c', '#4aa8ff', '#b06bff', '#ff7ac3'];
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colores[i % colores.length];
    p.style.animationDelay = Math.random() * .6 + 's';
    p.style.animationDuration = 1.8 + Math.random() * 1.4 + 's';
    p.style.setProperty('--x', (Math.random() * 200 - 100) + 'px');
    capa.append(p);
  }
  document.body.append(capa);
  setTimeout(() => capa.remove(), 4200);
}
