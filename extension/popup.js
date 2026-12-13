'use strict';
const $ = (id) => document.getElementById(id);
let dominio = null;

async function mostrar() {
  if (!dominio) {
    $('estado').textContent = 'Abre una página web para gestionarla.';
    return;
  }
  try {
    const { hijos } = await llamar();
    const elegido = $('hijo').value;
    $('hijo').replaceChildren(new Option('Para todos', ''), ...hijos.map((x) => new Option(x.nombre, x.id)));
    $('hijo').value = hijos.some((x) => x.id === elegido) ? elegido : '';
    $('estado').textContent = hijos.filter((x) => !$('hijo').value || x.id === $('hijo').value).map((x) => {
      const r = x.reglas.find((y) => dominio === y.dominio || dominio.endsWith('.' + y.dominio));
      return x.nombre + ': ' + (r ? (r.tipo === 'bloquear' ? 'bloqueada' : 'permitida') : 'sin regla');
    }).join(' · ');
  } catch (e) {
    $('estado').textContent = e.message;
    $('config').open = true;
  }
}

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (/^https?:/.test(tab?.url || '')) dominio = new URL(tab.url).hostname.replace(/^www\./, '');
  $('dominio').textContent = dominio || 'GuardianLocal';
  const { servidor, token } = await chrome.storage.local.get(['servidor', 'token']);
  $('servidor').value = servidor || '';
  $('token').value = token || '';
  mostrar();
})();

document.querySelectorAll('[data-tipo]').forEach((b) => b.addEventListener('click', async () => {
  if (!dominio) return;
  try {
    await llamar({ dominio, tipo: b.dataset.tipo, hijo: $('hijo').value || undefined });
    mostrar();
  } catch (e) {
    $('estado').textContent = e.message;
  }
}));

$('hijo').addEventListener('change', mostrar);

$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  let url;
  try {
    url = new URL($('servidor').value.trim());
  } catch {
    $('estado').textContent = 'Dirección no válida';
    return;
  }
  // El permiso se pide solo para la IP del PC del nino.
  if (!await chrome.permissions.request({ origins: [`http://${url.hostname}/*`] })) return;
  await chrome.storage.local.set({ servidor: url.origin, token: $('token').value.trim() });
  mostrar();
});
