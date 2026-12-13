'use strict';
// Pantallas del panel. Usa las utilidades de padre.js.
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const RESPUESTAS = ['¡Disfruta!', 'Primero los deberes', 'Hoy no, mañana'];
const MENSAJES = ['En 10 minutos cenamos 🍝', 'Guarda y ven un momento', 'Hora de descansar la vista 👀', '¡Bien hecho hoy! 💪'];
const IDEAS_RETOS = [['Ordenar el cuarto', 20], ['Leer 20 minutos', 30], ['Hacer los deberes', 30], ['Poner la mesa', 10], ['Sacar al perro', 15]];
const AVATARES = ['zorro', 'gato', 'panda', 'robot', 'rana', 'buho', 'alien', 'pulpo'];
const COLORES = ['violeta', 'azul', 'verde', 'rosa', 'naranja', 'turquesa'];
const FONDOS = ['auto', 'olas', 'hexagonos', 'circuito', 'ninguno'];
const PLANTILLAS = {
  colegio: { nombre: '🎒 Colegio', ayuda: 'Tardes cortas entre semana', dias: [['10:00', '20:30', 120], ...Array(4).fill(['16:00', '20:30', 60]), ['16:00', '22:00', 120], ['10:00', '22:00', 180]] },
  finde: { nombre: '🎉 Fin de semana', ayuda: 'Más libertad de viernes a domingo', dias: [['09:00', '21:00', 180], null, null, null, null, ['16:00', '22:30', 150], ['09:00', '22:30', 210]] },
  vacaciones: { nombre: '🏖️ Vacaciones', ayuda: 'Todos los días igual', dias: Array(7).fill(['10:00', '22:00', 180]) },
};

const borradores = new Map(); // peticiones a medio responder
let filtro = '';
let soloDeberes = false;
let borradorMensaje = '';
const borradorReto = { titulo: '', minutos: 20, diario: true };

const nombreApp = (exe) => P.nombresApps[exe] || exe.replace(/\.exe$/, '').replace(/^./, (c) => c.toUpperCase());

function tarjeta(titulo, ...hijos) {
  return h('section', { class: 'card' }, titulo && h('h2', {}, titulo), ...hijos);
}

function fila(titulo, detalle, ...extra) {
  return h('div', { class: 'fila' },
    h('span', {}, h('strong', {}, titulo), detalle && h('small', {}, detalle)), ...extra);
}

const columnas = (izquierda, derecha) => h('div', { class: 'columnas' },
  h('div', { class: 'col' }, izquierda), h('div', { class: 'col' }, derecha));

const vacio = (texto) => h('p', { class: 'vacio' }, texto);

function interruptor(texto, ayuda, marcado, cambiar) {
  return h('label', { class: 'fila interruptor' },
    h('span', {}, h('strong', {}, texto), ayuda && h('small', {}, ayuda)),
    h('input', { type: 'checkbox', checked: !!marcado, onchange: (e) => { e.target.blur(); cambiar(e.target.checked); } }));
}

function chipsRadio(grupo, opciones, actual, cambiar) {
  return h('div', { class: 'chips', role: 'radiogroup' }, opciones.map(([valor, nombre]) => h('label', {},
    h('input', { type: 'radio', name: grupo, checked: actual === valor, onchange: (e) => { e.target.blur(); cambiar(valor); } }),
    h('span', {}, nombre))));
}

// ---------- Inicio ----------
function peticion(s) {
  const b = borradores.get(s.id) || { minutos: s.minutos, respuesta: '', soloDeberes: false };
  borradores.set(s.id, b);
  const respuesta = h('input', {
    placeholder: 'Contéstale (opcional)', value: b.respuesta, maxLength: 140,
    oninput: (e) => { b.respuesta = e.target.value; },
  });
  const resolver = async (aprobar) => {
    const ok = await accion('solicitud', { hijo: s.de.id, id: s.id, aprobar, minutos: b.minutos, respuesta: b.respuesta, soloDeberes: b.soloDeberes },
      aprobar ? 'Aprobada' : 'Rechazada');
    if (ok) borradores.delete(s.id);
  };
  const titulo = s.tipo === 'web' ? `${s.de.nombre} quiere entrar en ${s.dominio}`
    : s.tipo === 'reto' ? `${s.de.nombre} dice que ha hecho: ${s.titulo}`
      : `${s.de.nombre} pide ${s.minutos} minutos más`;
  const opciones = s.tipo === 'web' ? [] : [...new Set([15, 30, s.minutos])].sort((x, y) => x - y);

  return h('article', { class: 'peticion' },
    h('div', { class: 'quien' }, avatar(s.de.avatar), h('p', {}, h('strong', {}, titulo), h('small', {}, hace(s.t) + (s.tipo === 'reto' ? ` · premio ${s.minutos} min` : '')))),
    s.motivo && h('blockquote', {}, s.motivo),
    opciones.length > 1 && chipsRadio('min-' + s.id, opciones.map((m) => [m, `${m} min`]), b.minutos, (m) => { b.minutos = m; }),
    s.tipo !== 'web' && interruptor('Solo para deberes', 'Juegos y redes seguirán bloqueados', b.soloDeberes, (v) => { b.soloDeberes = v; }),
    h('div', { class: 'chips' }, RESPUESTAS.map((r) =>
      h('button', { type: 'button', class: 'chip-boton', onclick: () => { respuesta.value = b.respuesta = r; } }, r))),
    respuesta,
    h('div', { class: 'par' },
      h('button', { class: 'ok', onclick: () => resolver(true) }, s.tipo === 'reto' ? 'Sí, lo ha hecho' : 'Aprobar'),
      h('button', { onclick: () => resolver(false) }, s.tipo === 'reto' ? 'Todavía no' : 'Ahora no')));
}

function tarjetaEstado(n) {
  const e = n.estado;
  const situacion = !n.activa ? 'Sin sesión abierta' : n.bloqueada ? 'Pantalla bloqueada' : 'Usando el ordenador ahora';
  return h('section', { class: 'card estado ' + (!e.permitido ? 'cortado' : e.restante <= 900 ? 'poco' : 'libre') + (animar ? ' primera' : '') },
    h('div', { class: 'quien centrado' }, avatar(n.avatar), h('p', {}, h('strong', {}, n.nombre), h('small', { class: n.activa && !n.bloqueada ? 'viva' : '' }, situacion))),
    anillo(e.permitido ? e.restante / Math.max(e.limite, 1) : 0,
      h('strong', { class: e.permitido ? '' : 'corto' }, e.permitido ? duracion(e.restante) : MOTIVOS[e.motivo]),
      h('small', {}, e.permitido ? 'disponibles' : `Hoy de ${e.desde} a ${e.hasta}`)),
    h('p', { class: 'nota' }, e.sinLimite ? `Lleva ${duracion(e.usado)} · hoy sin límite de minutos` : `Lleva ${duracion(e.usado)} de ${duracion(e.limite)} hoy`),
    e.vuelve && h('p', { class: 'pildora' }, `☕ Descanso hasta las ${hora(e.vuelve)}`),
    (e.sinLimite || n.finDia === P.hoy) && h('button', { class: 'chip-boton', onclick: () => accion('hoy', { hijo: n.id, modo: 'normal' }, 'Vuelta al horario normal') }, 'Volver al horario normal'),
    n.estudio && h('p', { class: 'pildora' }, !n.modoEstudio && n.estudioHasta ? `📚 Solo deberes hasta las ${hora(n.estudioHasta)}` : '📚 Modo estudio'),
    !n.usuario && h('p', { class: 'error' }, 'Falta su cuenta de Windows (Ajustes → Perfiles)'));
}

function tarjetaRapidas(n) {
  const parado = n.estado.motivo === 'pausa' && !n.estado.permitido;
  const hoy = (modo, mensaje) => accion('hoy', { hijo: n.id, modo }, mensaje, () => accion('hoy', { hijo: n.id, modo: 'normal' }));
  return tarjeta('Acciones rápidas',
    h('button', { class: 'ancho grande-boton ' + (parado ? 'ok' : 'peligro'), onclick: () => accion('pausa', { hijo: n.id, activa: !parado }, parado ? 'Reanudado' : 'Ordenador en pausa') },
      icono(parado ? 'play' : 'pausa'), parado ? 'Reanudar' : 'Pausar el ordenador'),
    h('p', { class: 'etiqueta' }, 'Solo por hoy'),
    h('div', { class: 'rejilla' },
      h('button', { title: 'Pausa de 15 minutos; vuelve sola', onclick: () => accion('descanso', { hijo: n.id, minutos: 15 }, 'Descanso de 15 minutos') }, '☕ Descanso'),
      h('button', { onclick: () => hoy('sinLimite', 'Hoy sin límite de minutos') }, '🎉 Sin límite'),
      h('button', { onclick: () => hoy('fin', 'Terminado por hoy') }, '🌙 Terminar')),
    h('p', { class: 'etiqueta' }, 'Dar tiempo extra'),
    h('div', { class: 'rejilla' }, [15, 30, 60].map((m) =>
      h('button', { onclick: () => accion('tiempo', { hijo: n.id, minutos: m, soloDeberes }, `+${m} minutos${soloDeberes ? ' para deberes' : ''}`) }, `+${m} min`))),
    interruptor('El extra es solo para deberes', 'Juegos, vídeos y redes bloqueados durante esos minutos', soloDeberes, (v) => { soloDeberes = v; }),
    interruptor('Modo estudio', 'Bloquea juegos, vídeos y redes hasta que lo quites', n.modoEstudio,
      (v) => accion('estudio', { hijo: n.id, activo: v }, v ? 'Modo estudio activado' : 'Modo estudio desactivado')));
}

function tarjetaMensaje(n) {
  const entrada = h('input', { placeholder: 'Escribe un mensaje…', maxLength: 140, value: borradorMensaje, oninput: (e) => { borradorMensaje = e.target.value; } });
  const mandar = async (t) => {
    if (await accion('mensaje', { hijo: n.id, texto: t }, 'Mensaje enviado')) {
      borradorMensaje = '';
      pintar();
    }
  };
  return tarjeta(`Mensaje para ${n.nombre}`,
    h('div', { class: 'chips' }, MENSAJES.map((m) => h('button', { type: 'button', class: 'chip-boton', onclick: () => mandar(m) }, m))),
    h('form', { class: 'linea', onsubmit: (e) => { e.preventDefault(); if (entrada.value.trim()) mandar(entrada.value); } },
      entrada, h('button', { class: 'primario' }, 'Enviar')),
    n.mensajes[0] && h('p', { class: 'nota' }, `Último: “${n.mensajes[0].texto}” · ${n.mensajes[0].leido ? 'leído ✓' : 'sin leer'}`));
}

function tarjetaRetos(n) {
  const b = borradorReto;
  const titulo = h('input', { placeholder: 'Nuevo reto, p. ej. ordenar el cuarto', maxLength: 60, value: b.titulo, oninput: (e) => { b.titulo = e.target.value; } });
  const crear = async (datos) => {
    if (await accion('reto', { hijo: n.id, ...datos }, 'Reto creado')) {
      b.titulo = '';
      pintar();
    }
  };
  return tarjeta('Retos que dan minutos',
    n.retos.map((r) => h('div', { class: 'fila' },
      h('b', { class: 'premio' }, `+${r.minutos}`),
      h('span', {}, h('strong', {}, r.titulo), h('small', {}, `${r.diario ? 'Cada día' : 'Una vez'} · ${{ disponible: 'sin hacer', esperando: 'esperando tu confirmación', hecho: 'hecho hoy ✓' }[r.estado]}`)),
      h('button', { class: 'redondo', 'aria-label': `Quitar ${r.titulo}`, onclick: () => accion('reto', { hijo: n.id, quitar: r.id }, 'Reto quitado') }, icono('quitar')))),
    !n.retos.length && h('div', {}, vacio('Sin retos todavía. Toca una idea para empezar:'),
      h('div', { class: 'chips' }, IDEAS_RETOS.map(([t, m]) => h('button', { type: 'button', class: 'chip-boton', onclick: () => crear({ titulo: t, minutos: m, diario: true }) }, `${t} +${m}`)))),
    h('form', { onsubmit: (e) => { e.preventDefault(); crear(b); } }, titulo,
      chipsRadio('reto-min', [10, 20, 30, 60].map((m) => [m, `+${m} min`]), b.minutos, (m) => { b.minutos = m; }),
      interruptor('Se repite cada día', '', b.diario, (v) => { b.diario = v; }),
      h('button', { class: 'ancho primario' }, icono('mas'), 'Añadir reto')));
}

function tarjetaApps(n) {
  const usadas = Object.entries(n.usoApps[P.hoy] || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = usadas[0]?.[1] || 1;
  return tarjeta('Apps de hoy',
    usadas.map(([exe, seg]) => h('div', { class: 'uso' },
      h('b', { class: 'inicial' }, nombreApp(exe).charAt(0)),
      h('span', {}, h('strong', {}, nombreApp(exe)), h('i', { style: `width:${Math.max(4, Math.round((seg / max) * 100))}%` })),
      h('small', {}, duracion(seg)))),
    usadas.length ? h('p', { class: 'nota' }, 'Tiempo que han estado abiertas, aunque fuera en segundo plano.') : vacio('Todavía no se ha abierto ninguna app conocida.'));
}

function tarjetaSemana(n) {
  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(P.hoy + 'T12:00');
    d.setDate(d.getDate() - 6 + i);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { dia: DIAS[d.getDay()].slice(0, 2), seg: n.uso[k] || 0, hoy: i === 6 };
  });
  const max = Math.max(...semana.map((s) => s.seg), 3600);
  const media = semana.reduce((t, s) => t + s.seg, 0) / 7;
  return tarjeta('Últimos 7 días',
    h('p', { class: 'nota' }, `Media diaria: ${duracion(media)}`),
    h('div', { class: 'grafico' }, semana.map((s) =>
      h('div', { class: s.hoy ? 'hoy' : '', title: duracion(s.seg) },
        h('small', {}, s.seg >= 60 ? (s.seg / 3600).toFixed(1) + ' h' : '–'),
        h('i', { style: `height:${Math.round((s.seg / max) * 90) + 4}px` }),
        h('small', {}, s.dia)))),
    h('p', { class: 'etiqueta' }, `Logros · racha de ${n.racha} ${n.racha === 1 ? 'día' : 'días'}`),
    h('div', { class: 'logros' }, n.logros.map((l) => h('div', { class: l.hay >= l.meta ? 'logro listo' : 'logro' },
      h('span', {}, icono(l.icono)), h('strong', {}, l.nombre), h('small', {}, `${l.hay} de ${l.meta}`)))));
}

// Con varios hijos, cada linea de actividad dice de quien es.
function conNombre(r) {
  const quien = P.hijos.length > 1 && P.hijos.find((x) => x.id === r.hijo);
  return quien ? `${quien.nombre}: ${r.texto}` : r.texto;
}

function vistaInicio(n) {
  const pend = porResponder();
  return [columnas([
    pend.length > 0 && h('section', { class: 'card destacada' }, h('h2', {}, `Peticiones (${pend.length})`), pend.map(peticion)),
    tarjetaEstado(n),
    tarjetaRapidas(n),
    tarjetaMensaje(n),
    P.simulacion && tarjeta('Simulación',
      h('p', { class: 'nota' }, `No se toca tu Windows. Finge que ${n.nombre} está usando el ordenador para ver cómo reacciona.`),
      interruptor(`${n.nombre} tiene la sesión abierta`, '', n.activa, (v) => accion('simular', { hijo: n.id, activa: v })),
      h('ul', { class: 'log' }, P.eventos.map((t) => h('li', {}, h('span', {}, t))))),
  ], [
    tarjetaRetos(n),
    tarjetaApps(n),
    tarjetaSemana(n),
    tarjeta('Actividad reciente',
      h('ul', { class: 'log' }, P.registro.slice(0, 10).map((r) => h('li', { class: 't-' + r.tipo },
        h('span', {}, conNombre(r)),
        h('time', {}, hace(r.t))))),
      !P.registro.length && vacio('Todavía no hay actividad.')),
  ])];
}

// ---------- Webs ----------
function vistaWebs(n) {
  const entrada = h('input', { placeholder: 'youtube.com o pega un enlace', value: porAnadir, autocapitalize: 'none' });
  const resultado = h('p', { class: 'nota', role: 'status' });
  const anadir = async (tipo) => {
    const dominio = entrada.value.trim();
    if (!dominio) return entrada.focus();
    porAnadir = '';
    entrada.value = '';
    if (!await accion('regla', { hijo: n.id, dominio, tipo }, tipo === 'permitir' ? 'Web permitida' : 'Web bloqueada')) entrada.value = dominio;
  };
  const revisar = async () => {
    if (!entrada.value.trim()) return entrada.focus();
    resultado.textContent = 'Consultando…';
    try {
      const r = await pedir('/api/revisar', { hijo: n.id, dominio: entrada.value });
      const cf = r.marcadoPorCloudflare === null ? 'Cloudflare no respondió' : r.marcadoPorCloudflare ? 'Cloudflare la marca como adulta o peligrosa' : 'Cloudflare no la marca';
      resultado.textContent = `${r.dominio}: ${r.bloqueadoPorReglas ? 'bloqueada por tus reglas' : 'no está bloqueada'} · ${cf}`;
    } catch (e) {
      resultado.textContent = e.message;
    }
  };
  const lista = h('div');
  const pintarLista = () => {
    const visibles = n.reglas.filter((r) => r.dominio.includes(filtro));
    lista.replaceChildren(...visibles.map((r) => h('div', { class: 'fila' },
      h('b', { class: 'marca ' + r.tipo }, r.tipo === 'permitir' ? 'Permitida' : 'Bloqueada'),
      h('span', {}, h('strong', {}, r.dominio), h('small', {}, `Desde ${r.origen} · ${hace(r.creado)}`)),
      h('button', { class: 'redondo', 'aria-label': `Quitar ${r.dominio}`, onclick: () => accion('quitar-regla', { hijo: n.id, id: r.id }, `${r.dominio} quitada`,
        () => accion('regla', { hijo: n.id, dominio: r.dominio, tipo: r.tipo })) }, icono('quitar')))),
    ...(visibles.length ? [] : [vacio(n.reglas.length ? 'Nada coincide con la búsqueda.' : 'Aún no has añadido ninguna web.')]));
  };
  pintarLista();

  return [columnas([
    tarjeta(`Añadir una web para ${n.nombre}`,
      h('form', { onsubmit: (ev) => { ev.preventDefault(); anadir('bloquear'); } }, entrada,
        h('div', { class: 'rejilla' },
          h('button', { type: 'submit', class: 'peligro' }, 'Bloquear'),
          h('button', { type: 'button', class: 'ok', onclick: () => anadir('permitir') }, 'Permitir'),
          h('button', { type: 'button', onclick: revisar }, 'Revisar'))),
      resultado),
    tarjeta('Filtros automáticos',
      interruptor('Filtro familiar DNS', 'Adultos y sitios peligrosos (Cloudflare). Afecta a todo el PC', P.ajustes.dnsFamiliar,
        (v) => accion('ajustes', { dnsFamiliar: v })),
      P.catalogo.map((l) => interruptor(l.nombre, l.total ? `${l.total.toLocaleString('es')} dominios` : 'Se descarga al activarla', n.listas[l.id],
        (v) => { if (v) aviso('Preparando lista…'); accion('lista', { hijo: n.id, id: l.id, activa: v }); }))),
  ], [
    tarjeta(`Reglas de ${n.nombre} (${n.reglas.length})`,
      h('input', { type: 'search', placeholder: 'Buscar…', value: filtro, oninput: (e) => { filtro = e.target.value.toLowerCase(); pintarLista(); } }),
      lista),
  ])];
}

// ---------- Apps ----------
function vistaApps(n) {
  const entrada = h('input', { placeholder: 'juego.exe', autocapitalize: 'none' });
  const bloquear = (nombre) => accion('app', { hijo: n.id, nombre }, `${nombreApp(nombre)} bloqueada`, () => accion('app', { hijo: n.id, nombre, quitar: true }));
  const abiertas = n.procesos.filter((p) => !n.apps.includes(p));
  const filaApp = (exe, boton) => h('div', { class: 'fila' },
    h('b', { class: 'inicial' }, nombreApp(exe).charAt(0)),
    h('span', {}, h('strong', {}, nombreApp(exe)), h('small', {}, exe)), boton);
  return [columnas([
    tarjeta('Abiertas ahora mismo',
      abiertas.map((p) => filaApp(p, h('button', { onclick: () => bloquear(p) }, 'Bloquear'))),
      !abiertas.length && vacio(n.procesos.length ? 'No queda ninguna por bloquear.' : `${n.nombre} no tiene sesión abierta.`)),
  ], [
    tarjeta(`Bloqueadas para ${n.nombre}`,
      n.apps.map((a) => filaApp(a, h('button', { onclick: () => accion('app', { hijo: n.id, nombre: a, quitar: true }, 'App desbloqueada') }, 'Permitir'))),
      !n.apps.length && vacio('Ninguna.'),
      h('form', { class: 'linea', onsubmit: (e) => { e.preventDefault(); if (entrada.value) bloquear(entrada.value); entrada.value = ''; } },
        entrada, h('button', { class: 'peligro' }, 'Bloquear'))),
  ])];
}

// ---------- Horario ----------
const aMin = (t) => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function conPlantilla(horario, clave) {
  return horario.map((d, i) => {
    const p = PLANTILLAS[clave].dias[i];
    return p ? { desde: p[0], hasta: p[1], limite: p[2] } : d;
  });
}

async function aplicarPlantilla(n, clave) {
  const previo = n.horario;
  await accion('horario', { hijo: n.id, horario: conPlantilla(previo, clave) }, 'Plantilla aplicada',
    () => accion('horario', { hijo: n.id, horario: previo }));
}

// Barra de 24 h con dos tiradores y un deslizador de minutos.
function diaVisual(i, d) {
  const rango = (name, value) => h('input', { type: 'range', name, min: 0, max: 1435, step: 5, value, 'aria-label': `${DIAS[i]}: ${name}` });
  const desde = rango('desde', aMin(d.desde));
  const hasta = rango('hasta', aMin(d.hasta));
  const limite = h('input', { type: 'range', name: 'limite', min: 0, max: Math.max(480, d.limite), step: 5, value: d.limite, 'aria-label': `${DIAS[i]}: minutos` });
  const tramo = h('i', { class: 'tramo' });
  const horas = h('span');
  const total = h('span', { class: 'pildora' });
  const actualizar = (ev) => {
    let a = Number(desde.value);
    let b = Number(hasta.value);
    // Los tiradores no se cruzan.
    if (a > b - 15) {
      if (ev?.target === desde) desde.value = a = Math.max(0, b - 15);
      else hasta.value = b = Math.min(1435, a + 15);
    }
    tramo.style.left = `${(a / 1435) * 100}%`;
    tramo.style.width = `${((b - a) / 1435) * 100}%`;
    horas.textContent = `${aHora(a)} – ${aHora(b)}`;
    total.textContent = duracion(Number(limite.value) * 60);
  };
  [desde, hasta, limite].forEach((x) => x.addEventListener('input', actualizar));
  actualizar();
  return h('fieldset', { 'data-dia': i },
    h('div', { class: 'cabeza' }, h('strong', {}, DIAS[i]), horas, total),
    h('div', { class: 'doble' }, tramo, desde, hasta),
    limite);
}

function vistaHorario(n) {
  const form = h('form', {
    onsubmit: (ev) => {
      ev.preventDefault();
      const horario = [];
      for (const f of form.querySelectorAll('fieldset')) {
        const v = (name) => Number(f.querySelector(`[name=${name}]`).value);
        horario[f.dataset.dia] = { desde: aHora(v('desde')), hasta: aHora(v('hasta')), limite: v('limite') };
      }
      accion('horario', { hijo: n.id, horario }, 'Horario guardado');
    },
  },
  h('div', { class: 'escala', 'aria-hidden': 'true' }, ['0 h', '6 h', '12 h', '18 h', '24 h'].map((t) => h('small', {}, t))),
  [1, 2, 3, 4, 5, 6, 0].map((i) => diaVisual(i, n.horario[i])),
  h('button', { class: 'ancho primario grande-boton' }, 'Guardar horario'));
  return [
    h('section', { class: 'card entera' },
      h('h2', {}, 'Plantillas de un toque'),
      h('div', { class: 'plantillas' }, Object.entries(PLANTILLAS).map(([k, p]) =>
        h('button', { type: 'button', onclick: () => aplicarPlantilla(n, k) }, h('strong', {}, p.nombre), h('small', {}, p.ayuda))))),
    h('section', { class: 'card entera' },
      h('h2', {}, `Semana de ${n.nombre}`),
      h('p', { class: 'nota' }, 'Arrastra los extremos de cada barra para las horas, y el deslizador de debajo para el tiempo total.'),
      form),
  ];
}

// ---------- Personalizacion ----------
const NOMBRES_FONDO = { auto: 'Día y noche', olas: 'Olas', hexagonos: 'Panal', circuito: 'Circuito', ninguno: 'Sin fondo' };

// Fila de opciones visuales; avisa al elegir una.
function galeria(valores, actual, dibujo, elegir, clase = '', nombres = {}) {
  return h('div', { class: 'selector ' + clase }, valores.map((v) => h('button', {
    type: 'button', class: actual === v ? 'elegido' : '', title: nombres[v] || v, 'aria-label': nombres[v] || v, 'aria-pressed': String(actual === v),
    onclick: () => elegir(v),
  }, dibujo(v))));
}

function tarjetaMarca() {
  const m = P.ajustes.marca;
  const guardar = (cambio) => accion('ajustes', { marca: cambio }, 'Guardado');
  const nombre = h('input', { value: m.nombre, placeholder: 'p. ej. Casa García', maxLength: 30 });
  return tarjeta('Hazlo tuyo',
    h('form', { class: 'linea', onsubmit: (e) => { e.preventDefault(); guardar({ nombre: nombre.value }); } }, nombre, h('button', {}, 'Guardar')),
    h('p', { class: 'etiqueta' }, 'Logo'),
    galeria(['buho', 'casa', 'escudo'], m.logo, (v) => logo(v, 46), (v) => guardar({ logo: v }), 'logos', { casa: 'Hogar', escudo: 'Escudo', buho: 'Búho' }),
    h('p', { class: 'etiqueta' }, 'Color del panel'),
    galeria(COLORES, m.color, (v) => h('i', { class: 'muestra ' + v }), (v) => guardar({ color: v }), 'colores'),
    h('p', { class: 'etiqueta' }, 'Fondo animado'),
    galeria(FONDOS, m.fondo, (v) => h('i', { class: 'trama ' + v }), (v) => guardar({ fondo: v }), 'fondos', NOMBRES_FONDO));
}

// ---------- Perfiles ----------
function formularioPerfil(n, alGuardar) {
  const b = { nombre: n.nombre, usuario: n.usuario, avatar: n.avatar, color: n.color, fondo: n.fondo, estilo: n.estilo, maxPeticiones: n.maxPeticiones, descansoCada: n.descansoCada };
  const texto = (k, props) => h('input', { ...props, value: b[k], oninput: (e) => { b[k] = e.target.value; } });
  const selector = (k, valores, dibujo, clase) => {
    const caja = h('div', { class: 'selector ' + clase });
    const pintarOpciones = () => caja.replaceChildren(...valores.map((v) => h('button', {
      type: 'button', class: b[k] === v ? 'elegido' : '', 'aria-label': v, 'aria-pressed': String(b[k] === v),
      onclick: () => { b[k] = v; pintarOpciones(); },
    }, dibujo(v))));
    pintarOpciones();
    return caja;
  };
  return h('form', { onsubmit: (e) => { e.preventDefault(); alGuardar({ ...b, maxPeticiones: Number(b.maxPeticiones), descansoCada: Number(b.descansoCada) }); } },
    campo('Nombre', texto('nombre', { required: true, maxLength: 30 })),
    campo('Cuenta de Windows (no debe ser administrador)', texto('usuario', { placeholder: 'p. ej. lucas', autocapitalize: 'none' })),
    h('p', { class: 'etiqueta' }, 'Personaje'), selector('avatar', AVATARES, (v) => avatar(v), ''),
    h('p', { class: 'etiqueta' }, 'Color'), selector('color', COLORES, (v) => h('i', { class: 'muestra ' + v }), 'colores'),
    h('p', { class: 'etiqueta' }, 'Fondo'), selector('fondo', FONDOS, (v) => h('i', { class: 'trama ' + v }), 'fondos'),
    h('p', { class: 'etiqueta' }, 'Estilo de su pantalla'),
    chipsRadio('estilo-' + n.id, [['peque', '🧸 Peque: dibujos y color'], ['teen', '🎧 Adolescente: sobrio']], b.estilo, (v) => { b.estilo = v; }),
    campo('Recordar un descanso cada… (minutos, 0 = nunca)', texto('descansoCada', { type: 'number', min: 0, max: 180 })),
    campo('Peticiones al día como máximo', texto('maxPeticiones', { type: 'number', min: 0, max: 20 })),
    h('button', { class: 'ancho primario' }, 'Guardar perfil'));
}

function tarjetaPerfiles() {
  return tarjeta('Perfiles',
    P.hijos.map((n) => h('details', { class: 'perfil' },
      h('summary', {}, avatar(n.avatar), h('span', {}, h('strong', {}, n.nombre), h('small', {}, n.usuario || 'sin cuenta de Windows'))),
      formularioPerfil(n, (b) => accion('perfil', { hijo: n.id, ...b }, 'Perfil guardado')),
      P.hijos.length > 1 && h('button', { class: 'ancho peligro', onclick: () => {
        if (confirm(`¿Eliminar el perfil de ${n.nombre} con sus reglas y su historial?`)) accion('quitar-hijo', { hijo: n.id }, 'Perfil eliminado');
      } }, 'Eliminar perfil'))),
    h('button', { class: 'ancho', onclick: () => accion('nuevo-hijo', { nombre: `Peque ${P.hijos.length + 1}`, avatar: AVATARES[P.hijos.length % 8], color: COLORES[P.hijos.length % 6] }, 'Perfil añadido. Ábrelo para completarlo.') },
      icono('mas'), 'Añadir otro hijo'));
}

// ---------- QR ----------
function dibujoQR(valor) {
  const q = qrcode(0, 'M');
  q.addData(valor);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  }
  return s('svg', { viewBox: `-3 -3 ${n + 6} ${n + 6}`, class: 'qr', role: 'img', 'aria-label': 'Código QR del panel' },
    s('rect', { x: -3, y: -3, width: n + 6, height: n + 6, fill: '#fff' }), s('path', { d, fill: '#111' }));
}

function conectarMovil() {
  const base = P.direcciones[0];
  if (!base) return h('p', { class: 'nota' }, 'Este PC no está conectado a ninguna red.');
  const caja = h('div', { class: 'centro' });
  const pintarQR = async (url) => {
    let destino = url;
    // Con "solo dispositivos autorizados" el QR incluye un codigo de un solo uso.
    if (P.ajustes.soloConfianza) destino += '#codigo=' + (await pedir('/api/codigo-equipo', {})).codigo;
    caja.replaceChildren(dibujoQR(destino), h('p', { class: 'mono' }, url));
  };
  pintarQR(base);
  return h('div', {},
    h('p', { class: 'nota' }, 'Con el móvil en la misma wifi, apunta la cámara al código. Después te pedirá la contraseña.'),
    caja,
    P.direcciones.length > 1 && h('details', {}, h('summary', {}, '¿No abre? Prueba otra dirección'),
      P.direcciones.map((d) => h('button', { class: 'ancho mono', type: 'button', onclick: () => pintarQR(d) }, d))));
}

// ---------- Ajustes ----------
function vistaAjustes() {
  const sitios = h('textarea', { rows: 6, value: P.ajustes.sitiosEstudio.join('\n') });
  const gracia = h('input', { type: 'number', min: 0, max: 600, value: P.ajustes.graciaSegundos });
  const codigoEquipo = h('p', { class: 'codigo' });
  const token = h('textarea', { rows: 2, readOnly: true, hidden: true, onclick: (e) => e.target.select() });
  const actual = h('input', { type: 'password', placeholder: 'Contraseña actual', autocomplete: 'current-password' });
  const nueva = h('input', { type: 'password', placeholder: 'Nueva (mínimo 8)', autocomplete: 'new-password' });
  const ntfy = P.ajustes.ntfy;
  const marcador = `javascript:open('${P.direcciones[0] || location.origin + '/interfazpadre'}#add='+encodeURIComponent(location.hostname))`;

  return [columnas([
    tarjetaPerfiles(),
    tarjeta('Apariencia', chipsRadio('tema', Object.entries(TEMAS), temaActual(), (id) => { ponerTema(id); pintar(); })),
    tarjetaMarca(),
    tarjeta('Conectar el móvil', conectarMovil()),
    tarjeta('Avisos en el móvil',
      interruptor('Avisarme cuando pidan algo', 'Usa la app gratuita ntfy. El aviso no lleva nombres ni webs', ntfy.activo,
        (v) => accion('ajustes', { ntfy: { activo: v } })),
      ntfy.activo && h('div', {},
        h('p', { class: 'nota' }, 'Instala “ntfy” en tu móvil, pulsa + y suscríbete a este tema. No lo compartas:'),
        h('p', { class: 'codigo' }, ntfy.tema),
        h('button', { class: 'ancho', onclick: () => accion('probar-aviso', {}, 'Aviso de prueba enviado') }, 'Enviar prueba'))),
  ], [
    tarjeta('Bloqueo',
      campo('Segundos de margen antes de bloquear', gracia),
      campo('Webs del modo estudio (una por línea)', sitios),
      h('button', { class: 'ancho primario', onclick: () => accion('ajustes', { graciaSegundos: Number(gracia.value), sitiosEstudio: sitios.value.split(/\s+/) }, 'Guardado') }, 'Guardar')),
    tarjeta('Seguridad',
      interruptor('Solo dispositivos autorizados', 'Aunque sepan la contraseña, otro equipo necesitará un código tuyo',
        P.ajustes.soloConfianza, (v) => accion('ajustes', { soloConfianza: v })),
      interruptor('Permitir el panel en el PC supervisado', 'Desactívalo desde tu móvil', P.ajustes.panelDesdeEstePC,
        async (v) => { if (!await accion('ajustes', { panelDesdeEstePC: v })) pintar(); }),
      P.dispositivos.map((d) => fila(d.nombre + (d.actual ? ' (este)' : ''), 'Autorizado ' + hace(d.creado),
        !d.actual && h('button', { onclick: () => accion('quitar-dispositivo', { id: d.id }) }, 'Quitar'))),
      h('button', { class: 'ancho', onclick: async () => { codigoEquipo.textContent = (await pedir('/api/codigo-equipo', {})).codigo + ' · 10 min, un solo uso'; } }, 'Autorizar otro dispositivo'),
      codigoEquipo,
      h('details', {}, h('summary', {}, 'Cambiar contraseña'),
        h('form', { onsubmit: async (e) => { e.preventDefault(); if (await accion('password', { actual: actual.value, nueva: nueva.value }, 'Contraseña cambiada')) arrancar(); } },
          actual, nueva, h('button', { class: 'ancho primario' }, 'Cambiar'))),
      h('button', { class: 'ancho', onclick: async () => { await pedir('/api/salir', {}); arrancar(); } }, 'Cerrar sesión')),
    tarjeta('Añadir webs en un clic',
      h('p', { class: 'nota' }, 'En tu ordenador (Chrome o Edge): carga la carpeta "extension" y pega este token.'),
      h('button', { class: 'ancho', onclick: async () => { token.value = (await pedir('/api/token-extension', {})).token; token.hidden = false; token.focus(); token.select(); } }, 'Generar token'),
      token,
      P.extensiones.map((x) => fila('Extensión vinculada', hace(x.creado),
        h('button', { onclick: () => accion('quitar-extension', { id: x.id }, 'Desvinculada') }, 'Revocar'))),
      h('details', {}, h('summary', {}, 'En el móvil'),
        h('p', { class: 'nota' }, 'Crea un marcador con este texto como dirección y púlsalo estando en la web que quieras bloquear.'),
        h('textarea', { rows: 3, readOnly: true, value: marcador, onclick: (e) => e.target.select() }))),
  ])];
}

// ---------- Asistente inicial ----------
function asistente() {
  const n = P.hijos[0];
  const terminar = () => accion('asistente', {}, '¡Todo listo!');
  const pasos = [
    () => [escena('dia', 'suelta'), h('h1', {}, '¿Quién va a usar el ordenador?'),
      formularioPerfil(n, async (b) => { if (await accion('perfil', { hijo: n.id, ...b })) { pasoAsistente = 1; pintar(); } })],
    () => [escena('noche', 'suelta'), h('h1', {}, '¿Qué horario le ponemos?'),
      h('p', { class: 'nota' }, 'Podrás ajustarlo cuando quieras.'),
      h('div', { class: 'plantillas' }, Object.entries(PLANTILLAS).map(([k, p]) => h('button', {
        type: 'button', onclick: async () => {
          pasoAsistente = 2;
          if (!await accion('horario', { hijo: n.id, horario: conPlantilla(n.horario, k) })) pasoAsistente = 1;
        },
      }, h('strong', {}, p.nombre), h('small', {}, p.ayuda)))),
      h('button', { class: 'ancho', onclick: () => { pasoAsistente = 2; pintar(); } }, 'Dejar el horario actual')],
    () => [h('h1', {}, 'Conecta tu móvil'), conectarMovil(),
      h('button', { class: 'ancho primario grande-boton', onclick: terminar }, 'Terminar')],
  ];
  return h('div', { class: 'login card asistente entra' },
    h('div', { class: 'esquina' }, botonTema()),
    h('div', { class: 'puntos' }, pasos.map((_, i) => h('i', { class: i <= pasoAsistente ? 'hecho' : '' }))),
    pasos[pasoAsistente](),
    h('button', { class: 'enlace', type: 'button', onclick: terminar }, 'Saltar asistente'));
}

const VISTAS = { inicio: vistaInicio, webs: vistaWebs, apps: vistaApps, horario: vistaHorario, ajustes: vistaAjustes };
