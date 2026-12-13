'use strict';
// Todo el texto se inserta como texto, nunca como HTML.
function h(etiqueta, props = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

const ICONOS = {
  inicio: 'M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  reloj: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2',
  ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19',
  luna: 'M20 14.5A8.5 8.5 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z',
  auto: 'M3 5h18v11H3zM8 20h8M12 16v4',
  pausa: 'M8 5v14M16 5v14',
  play: 'M7 4v16l13-8Z',
  libro: 'M12 6c-2-2-6-2-8-1v13c2-1 6-1 8 1 2-2 6-2 8-1V5c-2-1-6-1-8 1ZM12 6v13',
  escudo: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.500-1 8-4 8-9V6Z',
  quitar: 'M6 6l12 12M18 6 6 18',
  mensaje: 'M4 5h16v11H9l-5 4Z',
  estrella: 'm12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.2 9.4l6.1-.8Z',
  trofeo: 'M7 4h10v6a5 5 0 0 1-10 0ZM7 6H4c0 4 2 5 3 5M17 6h3c0 4-2 5-3 5M12 15v4M8 21h8',
  llama: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 4 2-2 2-6 1-9Z',
  corona: 'm4 8 4 4 4-7 4 7 4-4-2 11H6Z',
  mini: 'M4 5h16v14H4zM12 12h6v5h-6z',
  mas: 'M12 5v14M5 12h14',
};

function icono(nombre) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icono');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONOS[nombre]);
  svg.append(p);
  return svg;
}

// Anillo de progreso: fraccion entre 0 y 1.
function anillo(fraccion, ...centro) {
  const degradado = 'deg' + Math.random().toString(36).slice(2, 7);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('aria-hidden', 'true');
  const largo = 2 * Math.PI * 52;
  const paradas = [['0%', 'a'], ['100%', 'b']].map(([en, clase]) => {
    const p = document.createElementNS(ns, 'stop');
    p.setAttribute('offset', en);
    p.setAttribute('class', clase);
    return p;
  });
  const g = document.createElementNS(ns, 'linearGradient');
  g.setAttribute('id', degradado);
  g.append(...paradas);
  svg.append(g);
  for (const [clase, parte] of [['pista', 1], ['valor', Math.min(1, Math.max(0, fraccion))]]) {
    if (!parte) continue;
    const c = document.createElementNS(ns, 'circle');
    Object.entries({ class: clase, cx: 60, cy: 60, r: 52, 'stroke-dasharray': `${parte * largo} ${largo}` })
      .forEach(([k, v]) => c.setAttribute(k, v));
    if (clase === 'valor') c.setAttribute('stroke', `url(#${degradado})`);
    svg.append(c);
  }
  return h('div', { class: 'anillo' }, svg, h('div', {}, ...centro));
}

function botonTema() {
  const iconos = { auto: 'auto', claro: 'sol', oscuro: 'luna' };
  const b = h('button', { class: 'redondo', type: 'button' });
  const pintar = () => {
    const t = temaActual();
    b.replaceChildren(icono(iconos[t]));
    b.title = 'Tema: ' + TEMAS[t];
    b.setAttribute('aria-label', b.title);
  };
  b.addEventListener('click', () => {
    const orden = Object.keys(TEMAS);
    ponerTema(orden[(orden.indexOf(temaActual()) + 1) % orden.length]);
    pintar();
    aviso('Tema ' + TEMAS[temaActual()].toLowerCase());
  });
  pintar();
  return b;
}

async function pedir(ruta, cuerpo) {
  const r = await fetch(ruta, cuerpo === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Panel': '1' },
    body: JSON.stringify(cuerpo),
  });
  const datos = await r.json();
  if (!r.ok) throw Object.assign(new Error(datos.error), { status: r.status });
  return datos;
}

function duracion(seg) {
  const m = Math.ceil(Math.max(0, seg) / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

function hace(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return 'ahora mismo';
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.floor(m / 60)} h`;
  return new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

function aviso(texto, accion) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, texto,
    accion && h('button', { onclick: () => { t.remove(); accion.hacer(); } }, accion.texto));
  document.body.append(t);
  setTimeout(() => t.remove(), accion ? 7000 : 3500);
}

const hora = (t) => new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

const MOTIVOS = { pausa: 'En pausa', horario: 'Fuera de horario', limite: 'Tiempo agotado' };
