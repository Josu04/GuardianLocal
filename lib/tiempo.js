'use strict';
// Logica de horarios y limites. Sin efectos: facil de probar.

const fecha = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const aMinutos = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

function evaluar(data, ahora = new Date()) {
  const dia = data.horario[ahora.getDay()];
  const hoy = fecha(ahora);
  const usado = data.uso[hoy] || 0;
  const extra = data.extra[hoy] || 0;
  const sinLimite = data.sinLimite === hoy;
  const porLimite = sinLimite ? Infinity : dia.limite * 60 + extra - usado;
  const base = { usado, limite: dia.limite * 60 + extra, desde: dia.desde, hasta: dia.hasta };

  const vuelve = data.pausadoHasta > ahora.getTime() ? data.pausadoHasta : 0;
  base.sinLimite = sinLimite;
  if (data.pausado || data.finDia === hoy || vuelve) return { ...base, permitido: false, restante: 0, motivo: 'pausa', vuelve };

  if (data.permisoHasta > ahora.getTime()) {
    return { ...base, permitido: true, restante: Math.round((data.permisoHasta - ahora.getTime()) / 1000), motivo: 'permiso' };
  }

  const seg = ahora.getHours() * 3600 + ahora.getMinutes() * 60 + ahora.getSeconds();
  const inicio = aMinutos(dia.desde) * 60;
  const fin = aMinutos(dia.hasta) * 60;
  if (seg < inicio || seg >= fin) return { ...base, permitido: false, restante: 0, motivo: 'horario' };
  if (porLimite <= 0) return { ...base, permitido: false, restante: 0, motivo: 'limite' };

  const porHorario = fin - seg;
  return {
    ...base,
    // Sin limite de minutos manda la hora de cierre.
    ...(sinLimite && { limite: usado + porHorario }),
    permitido: true,
    restante: Math.min(porLimite, porHorario),
    motivo: porLimite <= porHorario ? 'limite' : 'horario',
  };
}

function quitarPausas(data) {
  data.pausado = false;
  data.pausadoHasta = 0;
  data.finDia = '';
}

// "+N minutos" siempre debe dar N minutos mas, sea cual sea la causa del bloqueo.
function conceder(data, minutos, ahora = new Date()) {
  quitarPausas(data);
  const e = evaluar(data, ahora);
  const hoy = fecha(ahora);
  if (e.motivo === 'limite') {
    // Si ya se paso del limite, primero se cubre el exceso.
    const exceso = Math.max(0, e.usado - e.limite);
    data.extra[hoy] = (data.extra[hoy] || 0) + exceso + minutos * 60;
    if (evaluar(data, ahora).restante >= minutos * 60) return;
  }
  const actual = evaluar(data, ahora).restante;
  data.permisoHasta = ahora.getTime() + (actual + (e.motivo === 'limite' ? 0 : minutos * 60)) * 1000;
}

module.exports = { evaluar, conceder, quitarPausas, fecha };
