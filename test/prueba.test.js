'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store, nuevoHijo } = require('../lib/store');
const J = require('../lib/juego');
const { evaluar, conceder } = require('../lib/tiempo');
const { normalizar, bloqueados } = require('../lib/reglas');
const { Simulado, componerHosts } = require('../lib/sistema');
const { crearApp, hostValido } = require('../server');

const dirs = [];
const nuevoStore = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-'));
  dirs.push(d);
  return new Store(d);
};
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

test('normalizar rechaza entradas peligrosas', () => {
  assert.equal(normalizar('https://www.YouTube.com/watch?v=1'), 'youtube.com');
  for (const mala of ['a.com\n1.2.3.4 banco.com', 'localhost', '127.0.0.1', 'hola', '', '# x.com']) {
    assert.equal(normalizar(mala), null, JSON.stringify(mala));
  }
});

test('las excepciones ganan a los bloqueos', () => {
  const s = nuevoStore();
  s.data.hijos[0].reglas = [{ dominio: 'ejemplo.com', tipo: 'bloquear' }, { dominio: 'm.ejemplo.com', tipo: 'permitir' }];
  const set = bloqueados(s, s.data.hijos[0]);
  assert.ok(set.has('www.ejemplo.com'));
  assert.ok(!set.has('m.ejemplo.com'));
});

test('el bloque de hosts se pone y se quita sin tocar el resto', () => {
  const original = '# mio\r\n1.2.3.4 nas\r\n';
  const con = componerHosts(original, new Set(['x.com']));
  assert.match(con, /0\.0\.0\.0 x\.com/);
  assert.equal(componerHosts(con, new Set(['x.com'])), con);
  assert.equal(componerHosts(con, new Set()), original);
});

test('conceder minutos funciona en cualquier situacion', () => {
  const casos = [
    ['en horario', new Date(2026, 0, 5, 10, 0), 0, 7200 + 1800],
    ['limite agotado', new Date(2026, 0, 5, 10, 0), 8000, 1800],
    ['de noche', new Date(2026, 0, 5, 23, 0), 0, 1800],
    ['a punto de acabar el horario', new Date(2026, 0, 5, 20, 50), 0, 600 + 1800],
  ];
  for (const [nombre, ahora, usado, esperado] of casos) {
    const data = nuevoHijo();
    data.uso['2026-01-05'] = usado;
    conceder(data, 30, ahora);
    const e = evaluar(data, ahora);
    assert.equal(e.permitido, true, nombre);
    assert.equal(e.restante, esperado, nombre);
  }
});

test('el motor cierra apps y bloquea tras el margen', async () => {
  const s = nuevoStore();
  const sis = new Simulado();
  const { motor } = crearApp({ store: s, sistema: sis });
  sis.activa = true;
  s.data.hijos[0].apps = ['steam.exe'];
  s.data.hijos[0].pausado = true;
  const t = Date.now();
  await motor.tick(new Date(t));
  assert.ok(!sis.procesos.some((p) => p.nombre === 'steam.exe'));
  assert.equal(sis.bloqueada, false);
  await motor.tick(new Date(t + 61000));
  assert.equal(sis.bloqueada, true);
});

test('acceso: solo el padre, con limite de intentos', async (t) => {
  const s = nuevoStore();
  const { servidor, codigo } = crearApp({ store: s, sistema: new Simulado() });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  t.after(() => servidor.close());
  const url = `http://127.0.0.1:${servidor.address().port}`;
  const post = (ruta, cuerpo, extra = {}) => fetch(url + ruta, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Panel': '1', ...extra }, body: JSON.stringify(cuerpo),
  });

  assert.equal((await fetch(url + '/interfazpadre')).status, 200);
  assert.equal((await fetch(url + '/api/panel')).status, 401);
  const mal = codigo() === '000000' ? '111111' : '000000';
  assert.equal((await post('/api/configurar', { codigo: mal, password: 'secreta123' })).status, 403);

  const ok = await post('/api/configurar', { codigo: codigo(), password: 'secreta123' });
  assert.equal(ok.status, 200);
  const Cookie = ok.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  assert.equal((await fetch(url + '/api/panel', { headers: { Cookie } })).status, 200);

  // Sin la cabecera propia no se acepta (CSRF).
  const csrf = await fetch(url + '/api/accion/pausa', { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(csrf.status, 403);

  // El token de extension solo sirve para webs.
  const { token } = await (await post('/api/token-extension', {}, { Cookie })).json();
  const auth = { Authorization: 'Bearer ' + token };
  assert.equal((await post('/api/ext/reglas', { dominio: 'juegos.com' }, auth)).status, 200);
  assert.equal((await fetch(url + '/api/panel', { headers: auth })).status, 401);

  // El padre puede conceder menos de lo pedido y responder.
  await post('/api/nino/solicitud', { tipo: 'tiempo', minutos: 60 });
  const hijo = s.data.hijos[0].id;
  const pid = s.data.hijos[0].solicitudes[0].id;
  assert.equal((await post('/api/accion/solicitud', { hijo, id: pid, aprobar: true, minutos: 999 }, { Cookie })).status, 400);
  assert.equal(s.data.hijos[0].solicitudes[0].estado, 'pendiente');
  await post('/api/accion/solicitud', { hijo, id: pid, aprobar: true, minutos: 15, respuesta: 'Vale' }, { Cookie });
  const vista = await (await fetch(url + '/api/nino/estado')).json();
  assert.equal(vista.solicitudes[0].concedidos, 15);
  assert.equal(vista.solicitudes[0].respuesta, 'Vale');

  // Retos: el hijo lo marca, el padre confirma y da minutos solo para deberes.
  const accion = (n, c) => post('/api/accion/' + n, { hijo, ...c }, { Cookie });
  await accion('reto', { titulo: 'Leer', minutos: 20, diario: true });
  const reto = s.data.hijos[0].retos[0].id;
  assert.equal((await post('/api/nino/reto', { id: reto })).status, 200);
  assert.equal((await post('/api/nino/reto', { id: reto })).status, 409);
  await accion('solicitud', { id: s.data.hijos[0].solicitudes[0].id, aprobar: true, soloDeberes: true });
  const tras = s.data.hijos[0];
  assert.equal(tras.retosHechos, 1);
  assert.ok(J.estudioActivo(tras));
  assert.equal(J.estadoReto(tras, tras.retos[0]), 'hecho');

  // Limite de peticiones al dia, avatar validado y mensajes.
  await accion('perfil', { maxPeticiones: 1 });
  assert.equal((await post('/api/nino/solicitud', { tipo: 'tiempo', minutos: 15 })).status, 429);
  assert.equal((await post('/api/nino/perfil', { avatar: '<svg>' })).status, 400);
  await accion('mensaje', { texto: 'A cenar' });
  const conMensaje = await (await fetch(url + '/api/nino/estado')).json();
  assert.equal(conMensaje.mensajes[0].texto, 'A cenar');

  // Cada hijo tiene sus propias reglas.
  await post('/api/accion/nuevo-hijo', { nombre: 'Ana' }, { Cookie });
  await accion('regla', { dominio: 'solo-uno.com' });
  assert.equal(s.data.hijos[1].reglas.some((x) => x.dominio === 'solo-uno.com'), false);

  // Con "solo dispositivos autorizados", la contrasena sola no basta.
  await post('/api/accion/ajustes', { soloConfianza: true }, { Cookie });
  assert.equal((await post('/api/entrar', { password: 'secreta123' })).status, 401);
  const { codigo: cod } = await (await post('/api/codigo-equipo', {}, { Cookie })).json();
  assert.equal((await post('/api/entrar', { password: 'secreta123', codigoEquipo: cod })).status, 200);

  for (let i = 0; i < 5; i++) await post('/api/entrar', { password: 'nope' });
  assert.equal((await post('/api/entrar', { password: 'secreta123' })).status, 429);
});

test('rechaza nombres de host ajenos (DNS rebinding)', () => {
  assert.ok(hostValido('192.168.1.20:8420'));
  assert.ok(hostValido('localhost:8420'));
  assert.ok(!hostValido('malo.example:8420'));
});

test('la configuracion de un solo nino se migra sin perder nada', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-'));
  dirs.push(d);
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({
    password: { sal: 'a', hash: 'b' }, usuarioNino: 'lucas', horario: nuevoHijo().horario, pausado: true,
    reglas: [{ dominio: 'x.com', tipo: 'bloquear' }], listas: { redes: { activa: true, total: 5 } },
  }));
  const s = new Store(d);
  const [h] = s.data.hijos;
  assert.equal(h.nombre, 'Lucas');
  assert.equal(h.pausado, true);
  assert.equal(h.reglas.length, 1);
  assert.equal(h.listas.redes, true);
  assert.equal(s.data.listas.redes.total, 5);
  assert.deepEqual(s.data.password, { sal: 'a', hash: 'b' });
  assert.equal(s.data.asistenteHecho, true);
});

test('la racha se corta cuando hubo que bloquear', () => {
  const h = nuevoHijo({ uso: { '2026-01-01': 600, '2026-01-02': 600, '2026-01-04': 600 }, cortes: { '2026-01-01': 1 } });
  assert.equal(J.racha(h, new Date(2026, 0, 4, 12)), 2);
});

test('volver a iniciar sesion no regala otro margen completo', async () => {
  const s = nuevoStore();
  const sis = new Simulado();
  const { motor } = crearApp({ store: s, sistema: sis });
  sis.activa = true;
  s.data.hijos[0].pausado = true;
  const t = Date.now();
  await motor.tick(new Date(t));
  await motor.tick(new Date(t + 61000));
  assert.equal(sis.bloqueada, true);
  await motor.tick(new Date(t + 66000));
  sis.bloqueada = false; // vuelve a entrar
  await motor.tick(new Date(t + 71000));
  await motor.tick(new Date(t + 92000));
  assert.equal(sis.bloqueada, true);
});

test('sin limite, terminar por hoy y descanso', () => {
  const ahora = new Date(2026, 0, 5, 10, 0);
  const h = nuevoHijo({ uso: { '2026-01-05': 8000 }, sinLimite: '2026-01-05' });
  assert.equal(evaluar(h, ahora).permitido, true);
  assert.equal(evaluar(h, ahora).restante, 11 * 3600);
  h.finDia = '2026-01-05';
  assert.equal(evaluar(h, ahora).motivo, 'pausa');
  conceder(h, 15, ahora);
  assert.equal(evaluar(h, ahora).permitido, true);
  h.pausadoHasta = ahora.getTime() + 60000;
  assert.equal(evaluar(h, ahora).permitido, false);
  assert.equal(evaluar(h, new Date(ahora.getTime() + 61000)).permitido, true);
});

test('una configuracion dañada o borrada no impide arrancar', () => {
  const s = nuevoStore();
  s.data.hijos[0].nombre = 'Lucas';
  s.data.password = { sal: 'a', hash: 'b' };
  s.save();
  fs.writeFileSync(s.file, '{ roto');
  assert.equal(new Store(s.dir).data.hijos[0].nombre, 'Lucas');
  fs.rmSync(s.file, { force: true });
  assert.deepEqual(new Store(s.dir).data.password, { sal: 'a', hash: 'b' });
  fs.writeFileSync(s.file, 'null');
  fs.rmSync(s.file + '.bak');
  assert.equal(new Store(s.dir).data.password, null);
  fs.rmSync(s.dir, { recursive: true, force: true });
  s.save();
  assert.ok(fs.existsSync(s.file));
});
