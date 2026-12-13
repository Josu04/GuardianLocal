'use strict';
const fs = require('node:fs');
const path = require('node:path');
const dns = require('node:dns').promises;
const { domainToASCII } = require('node:url');

// Listas publicas de StevenBlack/hosts (licencia MIT).
const RAIZ = 'https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/';
const CATALOGO = {
  apuestas: { nombre: 'Apuestas y casinos', url: RAIZ + 'gambling-only/hosts' },
  redes: { nombre: 'Redes sociales', url: RAIZ + 'social-only/hosts' },
  bulos: { nombre: 'Desinformación', url: RAIZ + 'fakenews-only/hosts' },
  adultos: { nombre: 'Contenido adulto (lista grande)', url: RAIZ + 'porn-only/hosts' },
};

// Devuelve un dominio limpio o null. Es la unica puerta hacia el archivo hosts.
function normalizar(entrada) {
  if (typeof entrada !== 'string') return null;
  let s = entrada.trim().toLowerCase();
  if (!s || /\s/.test(s)) return null;
  try {
    s = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : 'http://' + s).hostname;
  } catch {
    return null;
  }
  s = domainToASCII(s.replace(/\.$/, '').replace(/^www\./, ''));
  const ok = s.length <= 253
    && /^([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(s)
    && !s.endsWith('.localhost');
  return ok ? s : null;
}

const cubre = (regla, dominio) => dominio === regla || dominio.endsWith('.' + regla);
const archivoLista = (dir, id) => path.join(dir, 'listas', id + '.txt');

async function descargarLista(dir, id) {
  const r = await fetch(CATALOGO[id].url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('La descarga devolvió ' + r.status);
  const dominios = new Set();
  for (const linea of (await r.text()).split('\n')) {
    const m = /^0\.0\.0\.0\s+(\S+)/.exec(linea);
    const d = m && normalizar(m[1]);
    if (d) dominios.add(d);
  }
  if (!dominios.size) throw new Error('La lista llegó vacía');
  fs.writeFileSync(archivoLista(dir, id), [...dominios].join('\n'));
  return dominios.size;
}

const cache = new Map();
function leerLista(dir, id) {
  const f = archivoLista(dir, id);
  if (!fs.existsSync(f)) return [];
  const mtime = fs.statSync(f).mtimeMs;
  if (cache.get(f)?.mtime !== mtime) {
    cache.set(f, { mtime, dominios: fs.readFileSync(f, 'utf8').split('\n').filter(Boolean) });
  }
  return cache.get(f).dominios;
}

// Conjunto final de nombres que deben quedar bloqueados.
function bloqueados(store, hijo, ahora = Date.now()) {
  const { reglas, listas } = hijo;
  const { ajustes } = store.data;
  const permitidos = reglas.filter((r) => r.tipo === 'permitir').map((r) => r.dominio);
  const manual = reglas.filter((r) => r.tipo === 'bloquear').map((r) => r.dominio);
  if (hijo.modoEstudio || hijo.estudioHasta > ahora) manual.push(...ajustes.sitiosEstudio);

  const out = new Set();
  const excluido = (d) => permitidos.some((p) => cubre(p, d));
  for (const d of manual) {
    for (const h of [d, 'www.' + d, 'm.' + d]) if (!excluido(h) && !excluido(d)) out.add(h);
  }
  for (const [id, activa] of Object.entries(listas)) {
    if (!activa || !CATALOGO[id]) continue;
    for (const d of leerLista(store.dir, id)) if (!excluido(d)) out.add(d);
  }
  return out;
}

async function revisar(store, hijo, dominio) {
  const set = bloqueados(store, hijo);
  const local = set.has(dominio) || set.has('www.' + dominio);
  let cloudflare = null; // null = sin respuesta
  try {
    const r = new dns.Resolver({ timeout: 2500, tries: 1 });
    r.setServers(['1.1.1.3', '1.0.0.3']);
    cloudflare = (await r.resolve4(dominio)).includes('0.0.0.0');
  } catch { /* dominio inexistente o sin red */ }
  return { dominio, bloqueadoPorReglas: local, marcadoPorCloudflare: cloudflare };
}

module.exports = { CATALOGO, normalizar, cubre, bloqueados, descargarLista, revisar };
