'use strict';
// Aviso al movil del padre mediante ntfy (opcional, desactivado por defecto).
// Es lo unico que sale a internet por si solo, y no incluye nombres ni webs.
async function avisarPadre(ajustes, mensaje = 'Tienes una petición nueva en GuardianLocal') {
  const n = ajustes.ntfy;
  if (!n.activo || !n.tema) return false;
  try {
    const r = await fetch(`${n.servidor.replace(/\/+$/, '')}/${encodeURIComponent(n.tema)}`, {
      method: 'POST', body: mensaje, signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch (e) {
    console.error('[ntfy]', e.message);
    return false;
  }
}

module.exports = { avisarPadre };
