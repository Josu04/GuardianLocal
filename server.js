'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const A = require('./lib/auth');
const R = require('./lib/reglas');
const { Store, nuevoHijo } = require('./lib/store');
const { Motor } = require('./lib/motor');
const { Windows, Simulado, componerHosts } = require('./lib/sistema');
const { crearPanel, anadirRegla, quitarRegla } = require('./lib/panel');
const { crearNino } = require('./lib/nino');
const { fallo } = require('./lib/util');

const DIAS_SESION = 7;

function ipsPropias() {
  return Object.values(os.networkInterfaces()).flat().map((i) => i.address);
}

const limpiarIp = (ip = '') => ip.replace(/^::ffff:/, '');
const esEstePC = (ip) => ip === '::1' || ip.startsWith('127.') || ipsPropias().includes(ip);

// Evita ataques de DNS rebinding: solo se aceptan IPs, localhost o el nombre del equipo.
function hostValido(cabecera = '') {
  const h = cabecera.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  const equipo = os.hostname().toLowerCase();
  return net.isIP(h) > 0 || h === 'localhost' || h === equipo || h === equipo + '.local';
}

function leerCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));
}

async function leerJson(req) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw fallo(415, 'Se esperaba JSON');
  let texto = '';
  for await (const trozo of req) {
    texto += trozo;
    if (texto.length > 200_000) throw fallo(413, 'Demasiado grande');
  }
  try {
    return JSON.parse(texto) || {};
  } catch {
    throw fallo(400, 'JSON no válido');
  }
}

function crearApp({ store, sistema, puerto = 8420 }) {
  const motor = new Motor(store, sistema);
  motor.puerto = puerto;
  const freno = new A.Freno();
  let codigoInicial = null;
  let vinculo = null; // { codigo, expira, intentos }

  if (!store.data.password) {
    codigoInicial = A.codigo();
    fs.writeFileSync(path.join(store.dir, 'codigo-inicial.txt'), codigoInicial);
  }

  const estatico = {
    '/': ['nino.html', 'text/html'],
    '/interfazpadre': ['padre.html', 'text/html'],
    '/padre.js': ['padre.js', 'text/javascript'],
    '/padre-vistas.js': ['padre-vistas.js', 'text/javascript'],
    '/nino.js': ['nino.js', 'text/javascript'],
    '/comun.js': ['comun.js', 'text/javascript'],
    '/dibujos.js': ['dibujos.js', 'text/javascript'],
    '/tema.js': ['tema.js', 'text/javascript'],
    '/estilo.css': ['estilo.css', 'text/css'],
    '/manifest.json': ['manifest.json', 'application/manifest+json'],
    '/icono.svg': ['icono.svg', 'image/svg+xml'],
    ...Object.fromEntries(['dia', 'noche', 'olas', 'hexagonos', 'circuito'].map((n) => [`/fondos/${n}.svg`, [`fondos/${n}.svg`, 'image/svg+xml']])),
    '/vendor/qr.js': ['vendor/qr.js', 'text/javascript'],
    '/fuentes/jakarta.woff2': ['fuentes/jakarta.woff2', 'font/woff2'],
    '/fuentes/nunito.woff2': ['fuentes/nunito.woff2', 'font/woff2'],
  };

  const buscarSesion = (req) => {
    const t = leerCookies(req).sesion;
    if (!t) return null;
    const h = A.huella(t);
    return store.data.sesiones.find((s) => s.hash === h && s.expira > Date.now()) || null;
  };
  const dispositivoDe = (req) => {
    const t = leerCookies(req).equipo;
    return t ? store.data.dispositivos.find((d) => d.hash === A.huella(t)) || null : null;
  };
  const cookie = (nombre, valor, seg) => `${nombre}=${valor}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seg}`;

  function nuevoDispositivo(req) {
    const token = A.azar();
    const d = { id: A.azar(6), hash: A.huella(token), nombre: nombreNavegador(req), creado: Date.now() };
    store.data.dispositivos.push(d);
    return { d, token };
  }

  function nombreNavegador(req) {
    const ua = req.headers['user-agent'] || '';
    const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Otro';
    const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
    return `${nav} en ${so}`;
  }

  function abrirSesion(res, req, ip) {
    const token = A.azar();
    store.data.sesiones = store.data.sesiones.filter((s) => s.expira > Date.now()).slice(-20);
    store.data.sesiones.push({ hash: A.huella(token), expira: Date.now() + DIAS_SESION * 864e5 });
    const cookies = [cookie('sesion', token, DIAS_SESION * 86400)];
    if (!dispositivoDe(req)) {
      const { token: t } = nuevoDispositivo(req);
      cookies.push(cookie('equipo', t, 365 * 86400));
    }
    res.setHeader('Set-Cookie', cookies);
    store.log(`Sesión de padre abierta desde ${ip}`, 'acceso');
  }

  function validarPassword(p) {
    if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw fallo(400, 'La contraseña necesita al menos 8 caracteres');
  }

  const panel = crearPanel({ store, sistema, motor, puerto, freno, validarPassword, esEstePC });
  const nino = crearNino({ store, motor });

  async function api(req, res, ruta, ip) {
    const local = esEstePC(ip);

    // --- Nino: solo desde el propio PC ---
    if (ruta.startsWith('/api/nino/')) {
      if (!local) throw fallo(403, 'Solo desde el ordenador supervisado');
      if (ruta === '/api/nino/estado' && req.method === 'GET') return nino.estado();
      if (req.method === 'POST') return nino.accion(ruta.slice('/api/nino/'.length), await leerJson(req));
      throw fallo(404, 'No existe');
    }

    // --- Extension del padre: token propio, solo puede gestionar webs ---
    if (ruta.startsWith('/api/ext/')) {
      const t = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
      if (freno.bloqueado(ip)) throw fallo(429, 'Demasiados intentos');
      if (!t || !store.data.extensiones.some((x) => x.hash === A.huella(t))) {
        freno.fallo(ip);
        throw fallo(401, 'Extensión no vinculada');
      }
      if (ruta === '/api/ext/reglas' && req.method === 'GET') {
        return { hijos: store.data.hijos.map(({ id, nombre, reglas }) => ({ id, nombre, reglas })) };
      }
      if (ruta === '/api/ext/reglas' && req.method === 'POST') {
        const b = await leerJson(req);
        const destinos = b.hijo ? [store.hijo(b.hijo)].filter(Boolean) : store.data.hijos;
        if (!destinos.length) throw fallo(404, 'Ese perfil ya no existe');
        for (const h of destinos) {
          if (b.tipo === 'quitar') quitarRegla(store, h, (r) => r.dominio === R.normalizar(b.dominio));
          else anadirRegla(store, h, b, 'extensión');
        }
        motor.tick();
        return { ok: true };
      }
      throw fallo(404, 'No existe');
    }

    // --- Padre ---
    if (!local || store.data.ajustes.panelDesdeEstePC || !store.data.password) {
      /* acceso al panel permitido */
    } else {
      throw fallo(403, 'El panel está desactivado en este ordenador');
    }
    // La cabecera propia impide que otra web envie peticiones en nombre del padre.
    if (req.method !== 'GET' && req.headers['x-panel'] !== '1') throw fallo(403, 'Petición rechazada');

    if (ruta === '/api/inicio' && req.method === 'GET') {
      const conSesion = !!buscarSesion(req);
      return {
        configurado: !!store.data.password,
        marca: store.data.ajustes.marca,
        sesion: conSesion,
        pideCodigoEquipo: store.data.ajustes.soloConfianza && !dispositivoDe(req),
      };
    }

    if (ruta === '/api/configurar' && req.method === 'POST') {
      const b = await leerJson(req);
      if (store.data.password) throw fallo(409, 'Ya está configurado');
      if (freno.bloqueado(ip)) throw fallo(429, 'Demasiados intentos. Espera 15 minutos');
      if (String(b.codigo).trim() !== codigoInicial) {
        freno.fallo(ip);
        throw fallo(403, 'Código inicial incorrecto');
      }
      validarPassword(b.password);
      store.data.password = A.cifrar(b.password);
      codigoInicial = null;
      fs.rmSync(path.join(store.dir, 'codigo-inicial.txt'), { force: true });
      abrirSesion(res, req, ip);
      return { ok: true };
    }

    if (ruta === '/api/entrar' && req.method === 'POST') {
      const b = await leerJson(req);
      if (freno.bloqueado(ip)) throw fallo(429, 'Demasiados intentos. Espera 15 minutos');
      let ok = A.comprobar(b.password, store.data.password);
      const necesitaCodigo = store.data.ajustes.soloConfianza && !dispositivoDe(req);
      if (ok && necesitaCodigo) {
        ok = !!vinculo && vinculo.expira > Date.now() && vinculo.intentos < 5 && String(b.codigoEquipo).trim() === vinculo.codigo;
        if (vinculo && !ok) vinculo.intentos++;
        if (ok) vinculo = null;
      }
      if (!ok) {
        const n = freno.fallo(ip);
        store.log(`Intento de acceso fallido desde ${ip}${local ? ' (este PC)' : ''} (${n})`, 'alerta');
        throw fallo(401, necesitaCodigo ? 'Contraseña o código de equipo incorrectos' : 'Contraseña incorrecta');
      }
      freno.acierto(ip);
      abrirSesion(res, req, ip);
      return { ok: true };
    }

    const sesion = buscarSesion(req);
    if (!sesion) throw fallo(401, 'Inicia sesión');
    if (store.data.ajustes.soloConfianza && !dispositivoDe(req)) throw fallo(401, 'Dispositivo no autorizado');

    if (ruta === '/api/panel' && req.method === 'GET') return panel.datos(req, ip, dispositivoDe(req));
    if (ruta === '/api/revisar' && req.method === 'POST') {
      const b = await leerJson(req);
      const dominio = R.normalizar(b.dominio);
      if (!dominio) throw fallo(400, 'Eso no parece una web válida');
      return R.revisar(store, store.hijo(b.hijo) || store.data.hijos[0], dominio);
    }
    if (ruta === '/api/salir' && req.method === 'POST') {
      store.data.sesiones = store.data.sesiones.filter((s) => s !== sesion);
      store.save();
      res.setHeader('Set-Cookie', cookie('sesion', '', 0));
      return { ok: true };
    }
    if (ruta === '/api/codigo-equipo' && req.method === 'POST') {
      vinculo = { codigo: A.codigo(), expira: Date.now() + 10 * 60e3, intentos: 0 };
      return { codigo: vinculo.codigo };
    }
    if (ruta === '/api/token-extension' && req.method === 'POST') {
      const token = A.azar();
      store.data.extensiones.push({ id: A.azar(6), hash: A.huella(token), creado: Date.now() });
      store.log('Nueva extensión vinculada', 'acceso');
      return { token };
    }
    const accion = ruta.startsWith('/api/accion/') && ruta.slice('/api/accion/'.length);
    if (accion && Object.hasOwn(panel.acciones, accion) && req.method === 'POST') {
      await panel.acciones[accion](await leerJson(req), req, ip);
      store.save();
      await motor.tick();
      return panel.datos(req, ip, dispositivoDe(req));
    }
    throw fallo(404, 'No existe');
  }

  async function manejar(req, res) {
    const ip = limpiarIp(req.socket.remoteAddress);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!hostValido(req.headers.host)) throw fallo(421, 'Nombre de host no permitido');
      const ruta = new URL(req.url, 'http://x').pathname.replace(/(.)\/$/, '$1');
      if (ruta.startsWith('/api/')) {
        const cuerpo = await api(req, res, ruta, ip);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(cuerpo));
      }
      const archivo = req.method === 'GET' && estatico[ruta];
      if (!archivo) throw fallo(404, 'No encontrado');
      res.writeHead(200, { 'Content-Type': archivo[1].startsWith('font/') ? archivo[1] : archivo[1] + '; charset=utf-8' });
      res.end(fs.readFileSync(path.join(__dirname, 'public', archivo[0])));
    } catch (e) {
      if (!e.status) console.error(e);
      res.writeHead(e.status || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: e.status ? e.message : 'Error interno' }));
    }
  }

  return { servidor: http.createServer(manejar), motor, codigo: () => codigoInicial };
}

async function main() {
  const args = process.argv.slice(2);
  const opcion = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const real = args.includes('--real');
  const dir = process.env.GL_DATA || path.join(__dirname, 'data');
  const puerto = Number(process.env.PORT) || 8420;
  const store = new Store(dir);

  const usuario = opcion('--usuario');
  if (usuario !== undefined) {
    const { hijos } = store.data;
    if (!hijos.some((h) => h.usuario.toLowerCase() === usuario.toLowerCase())) {
      const nombre = usuario.charAt(0).toUpperCase() + usuario.slice(1);
      const libre = hijos.find((h) => !h.usuario);
      if (libre) Object.assign(libre, { usuario, nombre });
      else hijos.push(nuevoHijo({ usuario, nombre }));
    }
    store.save();
    if (args.includes('--solo-configurar')) return;
  }
  if (args.includes('--reset')) {
    Object.assign(store.data, { password: null, sesiones: [], dispositivos: [], extensiones: [] });
    store.data.ajustes.soloConfianza = false;
    store.data.ajustes.panelDesdeEstePC = true;
    store.log('Acceso restablecido desde la consola', 'acceso');
    console.log('Acceso restablecido. Arranca de nuevo para obtener un código.');
    return;
  }
  if (args.includes('--limpiar')) {
    const hosts = path.join(process.env.SystemRoot, 'System32', 'drivers', 'etc', 'hosts');
    fs.writeFileSync(hosts, componerHosts(fs.readFileSync(hosts, 'latin1'), new Set()), 'latin1');
    console.log('Bloqueos retirados del archivo hosts.');
    return;
  }

  // Una cuenta estandar puede cambiar la zona horaria de Windows: se fija la de la instalacion.
  if (real) {
    if (!store.data.zona) {
      store.data.zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
      store.save();
    }
    process.env.TZ = store.data.zona;
  }
  const sistema = real ? new Windows(dir) : new Simulado();
  const app = crearApp({ store, sistema, puerto });
  setInterval(() => app.motor.tick().catch((e) => console.error(e)), 5000);
  app.servidor.listen(puerto, '0.0.0.0', () => {
    console.log(`\nGuardianLocal (${real ? 'MODO REAL' : 'modo simulación: no toca el sistema'})`);
    console.log(`  Pantalla del niño:  http://localhost:${puerto}/`);
    console.log(`  Panel del padre:    http://localhost:${puerto}/interfazpadre`);
    Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal)
      .forEach((i) => console.log(`  Desde el móvil:     http://${i.address}:${puerto}/interfazpadre`));
    if (app.codigo()) console.log(`\n  Código de configuración inicial: ${app.codigo()}\n`);
  });
}

if (require.main === module) main();

module.exports = { crearApp, hostValido };
