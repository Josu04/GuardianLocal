'use strict';
// Retos, rachas, logros y limite de peticiones.
const { fecha } = require('./tiempo');

const esHoy = (t, ahora) => fecha(new Date(t)) === fecha(ahora);
const estudioActivo = (hijo, ahora = new Date()) => hijo.modoEstudio || hijo.estudioHasta > ahora.getTime();

// disponible | esperando | hecho
function estadoReto(hijo, reto, ahora = new Date()) {
  const s = hijo.solicitudes.filter((x) => x.retoId === reto.id);
  if (s.some((x) => x.estado === 'pendiente')) return 'esperando';
  if (s.some((x) => x.estado === 'aprobada' && esHoy(x.resuelta, ahora))) return 'hecho';
  return 'disponible';
}

// Dias seguidos (con uso) sin que hubiera que bloquear la pantalla.
function racha(hijo, ahora = new Date()) {
  const dias = Object.keys(hijo.uso).filter((k) => k <= fecha(ahora) && hijo.uso[k] >= 60).sort().reverse();
  let n = 0;
  for (const k of dias) {
    if (hijo.cortes[k]) break;
    n++;
  }
  return n;
}

function logros(hijo, ahora = new Date()) {
  const r = racha(hijo, ahora);
  return [
    { id: 'reto1', icono: 'estrella', nombre: 'Primer reto', hay: hijo.retosHechos, meta: 1 },
    { id: 'reto10', icono: 'trofeo', nombre: '10 retos', hay: hijo.retosHechos, meta: 10 },
    { id: 'racha3', icono: 'llama', nombre: '3 días seguidos', hay: r, meta: 3 },
    { id: 'racha7', icono: 'corona', nombre: 'Semana perfecta', hay: r, meta: 7 },
  ].map((l) => ({ ...l, hay: Math.min(l.hay, l.meta) }));
}

// Los retos no cuentan: pedir confirmacion de una tarea no es insistir.
function peticionesRestantes(hijo, ahora = new Date()) {
  const hoy = hijo.solicitudes.filter((s) => s.tipo !== 'reto' && esHoy(s.t, ahora)).length;
  return Math.max(0, hijo.maxPeticiones - hoy);
}

module.exports = { estudioActivo, estadoReto, racha, logros, peticionesRestantes };
