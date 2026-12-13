'use strict';
async function llamar(cuerpo) {
  const { servidor, token } = await chrome.storage.local.get(['servidor', 'token']);
  if (!servidor || !token) throw new Error('Falta configurar la extensión');
  const r = await fetch(servidor + '/api/ext/reglas', {
    method: cuerpo ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, ...(cuerpo && { 'Content-Type': 'application/json' }) },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  const datos = await r.json();
  if (!r.ok) throw new Error(datos.error);
  return datos;
}
