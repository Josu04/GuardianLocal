'use strict';
const $ = (id) => document.getElementById(id);
const ESTADOS = { pendiente: 'Esperando', aprobada: 'Aprobada', rechazada: 'Ahora no' };
const CORTES = {
  pausa: ['pausa', 'El ordenador está en pausa. Toca descansar un momento.'],
  horario: ['noche', 'Ahora no es hora de ordenador.'],
  limite: ['meta', 'Ya has usado todo tu tiempo de hoy. ¡Buen momento para otra cosa!'],
};
const AVATARES = ['zorro', 'gato', 'panda', 'robot', 'rana', 'buho', 'alien', 'pulpo'];
const COLORES = ['violeta', 'azul', 'verde', 'rosa', 'naranja', 'turquesa'];
const FONDOS = { auto: 'Día y noche', olas: 'Olas', hexagonos: 'Panal', circuito: 'Circuito', ninguno: 'Sin fondo' };
let D = null;
let vistas = null;  // estado anterior de cada peticion, para celebrar respuestas
let mini = null;    // ventana flotante con el contador
const pintado = {}; // evita repintar (y reiniciar animaciones) si nada cambia

function siCambia(clave, valor, pintar) {
  const firma = JSON.stringify(valor);
  if (pintado[clave] === firma) return;
  pintado[clave] = firma;
  pintar();
}

function animo(e) {
  if (e.restante <= 300) return 'Queda muy poco: guarda tu partida o tu trabajo.';
  if (e.restante <= 900) return 'Ve cerrando lo que estés haciendo.';
  return 'Tienes tiempo de sobra. ¡Pásalo bien!';
}

const reloj = (e) => anillo(e.permitido ? e.restante / Math.max(e.limite, 1) : 0,
  h('strong', { class: e.permitido ? '' : 'corto' }, e.permitido ? duracion(e.restante) : MOTIVOS[e.motivo]),
  h('small', {}, e.permitido ? 'te quedan' : `Hoy: de ${e.desde} a ${e.hasta}`));

// Resumen rapido para el estilo adolescente.
function cifras(e) {
  const dato = (valor, nombre) => h('div', {}, h('strong', {}, valor), h('small', {}, nombre));
  return h('div', { class: 'cifras' },
    dato(duracion(e.usado), 'usado hoy'),
    dato(String(D.racha), D.racha === 1 ? 'día de racha' : 'días de racha'),
    dato(String(D.retosHechos), D.retosHechos === 1 ? 'reto hecho' : 'retos hechos'));
}

function pintarEstado() {
  const e = D.estado;
  const peque = D.estilo === 'peque';
  const nivel = !e.permitido ? 'cortado' : e.restante <= 900 ? 'poco' : 'libre';
  let [dibujo, frase] = e.permitido ? ['dia', animo(e)] : CORTES[e.motivo];
  if (e.vuelve) frase = `Descanso: vuelves a las ${hora(e.vuelve)}. Estira las piernas.`;
  const primera = !$('estado').childElementCount;
  $('estado').className = `card estado ${nivel}${primera ? ' primera' : ''}`;
  $('estado').replaceChildren(...[
    peque && escena(dibujo),
    reloj(e),
    h('p', { class: 'animo' }, frase),
    e.sinLimite && e.permitido && h('p', { class: 'pildora' }, '🎉 Hoy sin límite de minutos'),
    D.modoEstudio && h('p', { class: 'pildora' }, D.estudioHasta ? `📚 Solo deberes hasta las ${hora(D.estudioHasta)}` : '📚 Modo estudio activado'),
    peque && D.racha > 1 && h('p', { class: 'pildora racha' }, icono('llama'), `${D.racha} días seguidos cerrando a tiempo`),
    !peque && cifras(e),
  ].filter(Boolean));
  if (mini && !mini.closed) {
    mini.document.body.className = 'mini estado ' + nivel;
    mini.document.body.replaceChildren(reloj(e));
  }
}

function pintarRetos() {
  $('zona-retos').hidden = !D.retos.length;
  $('retos').replaceChildren(...D.retos.map((r) => h('div', { class: 'reto ' + r.estado },
    h('span', { class: 'premio' }, `+${r.minutos}`, h('small', {}, 'min')),
    h('span', {}, h('strong', {}, r.titulo), h('small', {}, r.diario ? 'Cada día' : 'Una vez')),
    r.estado === 'disponible'
      ? h('button', { class: 'primario', onclick: () => enviar('reto', { id: r.id }, '¡Bien! Ahora toca que lo confirmen.') }, '¡Hecho!')
      : h('b', { class: 'marca ' + (r.estado === 'hecho' ? 'aprobada' : 'pendiente') }, r.estado === 'hecho' ? 'Conseguido' : 'Esperando'))));
}

function pintarLogros() {
  $('logros').replaceChildren(h('div', { class: 'logros' }, D.logros.map((l) => {
    const listo = l.hay >= l.meta;
    return h('div', { class: listo ? 'logro listo' : 'logro' },
      h('span', {}, icono(l.icono)), h('strong', {}, l.nombre), h('small', {}, listo ? '¡Conseguido!' : `${l.hay} de ${l.meta}`));
  })));
}

function pintarPeticiones() {
  $('peticiones').replaceChildren(...D.solicitudes.map((x) => h('article', { class: 'peticion' },
    h('div', { class: 'fila' },
      h('span', {}, h('strong', {}, x.tipo === 'web' ? x.dominio : x.tipo === 'reto' ? x.titulo : `${x.minutos} minutos`), h('small', {}, hace(x.t))),
      h('b', { class: 'marca ' + x.estado }, ESTADOS[x.estado])),
    x.concedidos && x.concedidos !== x.minutos && h('small', {}, `Te han dado ${x.concedidos} minutos.`),
    x.soloDeberes && h('small', {}, ' Son solo para deberes.'),
    x.respuesta && h('blockquote', {}, x.respuesta))),
  ...(D.solicitudes.length ? [] : [escena('buzon', 'suelta'), h('p', { class: 'vacio' }, 'Todavía no has pedido nada.')]));
}

function pintarMensajes() {
  $('mensajes').replaceChildren(...D.mensajes.map((m) => h('div', { class: 'card mensaje' },
    avatar('buho'),
    h('span', {}, h('small', {}, `Mensaje de casa · ${hora(m.t)}`), h('strong', {}, m.texto)),
    h('button', { class: 'primario', onclick: () => enviar('leido', { id: m.id }) }, 'Vale'))));
}

function pintarPerfil() {
  $('retrato').replaceChildren(avatar(D.avatar));
  const opcion = (campo, valor, ...contenido) => h('button', {
    type: 'button', class: D[campo] === valor ? 'elegido' : '', 'aria-label': valor, 'aria-pressed': String(D[campo] === valor),
    onclick: () => enviar('perfil', { [campo]: valor }),
  }, ...contenido);
  $('avatares').replaceChildren(...AVATARES.map((a) => opcion('avatar', a, avatar(a))));
  $('colores').replaceChildren(...COLORES.map((c) => opcion('color', c, h('i', { class: 'muestra ' + c }))));
  $('fondos').replaceChildren(...Object.keys(FONDOS).map((v) => opcion('fondo', v, h('i', { class: 'trama ' + v, title: FONDOS[v] }))));
}

function aplicar(datos) {
  D = datos;
  document.body.dataset.color = D.color;
  document.body.dataset.estilo = D.estilo;
  document.body.dataset.fondo = D.fondo;
  if (mini && !mini.closed) mini.document.documentElement.dataset.color = D.color;
  if (D.nombre) $('saludo').textContent = D.estilo === 'peque' ? `¡Hola, ${D.nombre}!` : D.nombre;
  const t = new Date().getHours();
  $('sobre').textContent = D.estilo === 'peque' ? 'Mi tiempo' : t < 6 || t >= 21 ? 'Buenas noches' : t < 13 ? 'Buenos días' : 'Buenas tardes';

  if (vistas) {
    const cambiadas = D.solicitudes.filter((x) => vistas.get(x.id) === 'pendiente' && x.estado !== 'pendiente');
    if (cambiadas.some((x) => x.estado === 'aprobada')) {
      confeti();
      aviso('🎉 ¡Aprobado!');
    } else if (cambiadas.length) aviso('Te han respondido: ahora no.');
  }
  vistas = new Map(D.solicitudes.map((x) => [x.id, x.estado]));

  siCambia('estado', [D.estilo, Math.ceil(D.estado.restante / 60), Math.floor(D.estado.usado / 60), D.retosHechos, D.estado.permitido, D.estado.motivo, D.estado.sinLimite, D.estado.vuelve, D.modoEstudio, D.estudioHasta, D.racha], pintarEstado);
  siCambia('perfil', [D.avatar, D.color, D.fondo], pintarPerfil);
  siCambia('retos', D.retos, pintarRetos);
  siCambia('logros', D.logros, pintarLogros);
  siCambia('mensajes', D.mensajes, pintarMensajes);
  siCambia('peticiones', [D.solicitudes, D.solicitudes.map((x) => hace(x.t))], pintarPeticiones);
  document.querySelector('.quedan').textContent = D.quedan
    ? `Hoy puedes hacer ${D.quedan} ${D.quedan === 1 ? 'petición' : 'peticiones'} más.`
    : 'Ya no quedan peticiones por hoy.';
}

async function refrescar() {
  try {
    aplicar(await pedir('/api/nino/estado'));
  } catch (e) {
    aviso(e.message);
  }
}

async function enviar(accion, cuerpo, mensaje) {
  try {
    aplicar(await pedir('/api/nino/' + accion, cuerpo));
    if (mensaje) aviso(mensaje);
    return true;
  } catch (e) {
    aviso(e.message);
    return false;
  }
}

// Contador pequeno siempre visible (Chrome y Edge).
async function abrirMini() {
  mini = await documentPictureInPicture.requestWindow({ width: 220, height: 220 });
  const hoja = mini.document.createElement('link');
  hoja.rel = 'stylesheet';
  hoja.href = location.origin + '/estilo.css';
  mini.document.head.append(hoja);
  const raiz = mini.document.documentElement;
  if (temaActual() !== 'auto') raiz.dataset.tema = temaActual();
  raiz.dataset.color = D.color;
  delete pintado.estado;
  aplicar(D);
}

$('tiempo').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const datos = new FormData(ev.target);
  const motivo = [datos.get('motivo'), $('detalle').value.trim()].filter(Boolean).join(' · ');
  if (await enviar('solicitud', { tipo: 'tiempo', minutos: Number(datos.get('minutos')), motivo }, 'Enviada. Aquí verás la respuesta.')) ev.target.reset();
});
$('web').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (await enviar('solicitud', { tipo: 'web', dominio: $('dominio').value, motivo: $('para').value }, 'Enviada.')) ev.target.reset();
});
$('retrato').addEventListener('click', () => { $('perfil').hidden = !$('perfil').hidden; });

if ('documentPictureInPicture' in window) {
  $('cabecera').append(h('button', { class: 'redondo', type: 'button', title: 'Contador flotante', 'aria-label': 'Abrir contador flotante', onclick: () => D && abrirMini() }, icono('mini')));
}
$('cabecera').append(botonTema());
refrescar();
setInterval(refrescar, 5000);
