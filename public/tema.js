'use strict';
// Se carga en <head> para aplicar el tema antes de pintar.
const TEMAS = { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' };

function temaActual() {
  const t = localStorage.getItem('tema');
  return t && Object.hasOwn(TEMAS, t) ? t : 'auto';
}

function ponerTema(t) {
  localStorage.setItem('tema', t);
  if (t === 'auto') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = t;
}

ponerTema(temaActual());
