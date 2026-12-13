'use strict';
// Datos y acciones del panel de padres. Todo requiere sesion iniciada.
const os = require('node:os');
const A = require('./auth');
const R = require('./reglas');
const J = require('./juego');
const { nuevoHijo } = require('./store');
const { PROTEGIDOS } = require('./sistema');
const { evaluar, conceder, quitarPausas, fecha } = require('./tiempo');
const NOMBRES = require('./apps');
const { avisarPadre } = require('./avisos');
const { fallo, texto, entero, uno, COLORES, AVATARES, ESTILOS, FONDOS, LOGOS } = require('./util');

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function anadirRegla(store, hijo, cuerpo, origen) {
  const dominio = R.normalizar(cuerpo.dominio);
  if (!dominio) throw fallo(400, 'Eso no parece una web válida');
  const tipo = cuerpo.tipo === 'permitir' ? 'permitir' : 'bloquear';
  if (hijo.reglas.length >= 2000) throw fallo(400, 'Demasiadas reglas');
  hijo.reglas = hijo.reglas.filter((r) => r.dominio !== dominio);
  hijo.reglas.unshift({ id: A.azar(6), dominio, tipo, origen, creado: Date.now() });
  store.log(`${tipo === 'permitir' ? 'Permitida' : 'Bloqueada'} ${dominio} (${origen})`, 'regla', hijo);
}

function quitarRegla(store, hijo, filtro) {
  const fuera = hijo.reglas.find(filtro);
  if (!fuera) return;
  hijo.reglas = hijo.reglas.filter((r) => r !== fuera);
  store.log(`Quitada la regla de ${fuera.dominio}`, 'regla', hijo);
}

function direcciones(puerto) {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    // Las redes domesticas primero; los adaptadores virtuales suelen usar otros rangos.
    .sort((x, y) => Number(y.address.startsWith('192.168.')) - Number(x.address.startsWith('192.168.')))
    .map((i) => `http://${i.address}:${puerto}/interfazpadre`);
}

function crearPanel({ store, sistema, motor, puerto, freno, validarPassword, esEstePC }) {
  function datos(req, ip, dispositivo) {
    const d = store.data;
    return {
      simulacion: !sistema.real,
      asistenteHecho: d.asistenteHecho,
      hoy: fecha(new Date()),
      nombresApps: NOMBRES,
      hijos: d.hijos.map((h) => {
        const s = motor.estadoDe(h);
        return {
          ...h,
          estado: evaluar(h),
          activa: s.activa,
          bloqueada: s.bloqueada,
          procesos: [...new Set(s.procesos.map((p) => p.nombre))].filter((n) => !PROTEGIDOS.has(n)).sort(),
          estudio: J.estudioActivo(h),
          racha: J.racha(h),
          logros: J.logros(h),
          retos: h.retos.map((r) => ({ ...r, estado: J.estadoReto(h, r) })),
          mensajes: h.mensajes.slice(0, 5),
        };
      }),
      catalogo: Object.entries(R.CATALOGO).map(([id, c]) => ({ id, nombre: c.nombre, ...d.listas[id] })),
      registro: d.registro.slice(0, 80),
      ajustes: d.ajustes,
      dispositivos: d.dispositivos.map(({ id, nombre, creado }) => ({ id, nombre, creado, actual: dispositivo?.id === id })),
      extensiones: d.extensiones.map(({ id, creado }) => ({ id, creado })),
      direcciones: direcciones(puerto),
      desdeEstePC: esEstePC(ip),
      eventos: sistema.real ? [] : sistema.eventos.slice(-6).reverse(),
    };
  }

  const elHijo = (id) => {
    const h = store.hijo(id);
    if (!h) throw fallo(404, 'Ese perfil ya no existe');
    return h;
  };

  function perfil(h, b) {
    if (b.nombre !== undefined) {
      const n = texto(b.nombre, 30);
      if (!n) throw fallo(400, 'Escribe un nombre');
      h.nombre = n;
    }
    if (b.usuario !== undefined) h.usuario = texto(b.usuario, 60);
    if (b.avatar !== undefined) h.avatar = uno(b.avatar, AVATARES);
    if (b.color !== undefined) h.color = uno(b.color, COLORES);
    if (b.fondo !== undefined) h.fondo = uno(b.fondo, FONDOS);
    if (b.estilo !== undefined) h.estilo = uno(b.estilo, ESTILOS);
    if (b.descansoCada !== undefined) h.descansoCada = entero(b.descansoCada, 0, 180);
    if (b.maxPeticiones !== undefined) h.maxPeticiones = entero(b.maxPeticiones, 0, 20);
  }

  const acciones = {
    pausa: (b) => {
      const h = elHijo(b.hijo);
      if (b.activa) h.pausado = true;
      else quitarPausas(h);
      if (!b.activa && !sistema.real) sistema.bloqueada = false;
      store.log(b.activa ? 'Pausa activada' : 'Pausa desactivada', 'padre', h);
    },
    descanso: (b) => {
      const h = elHijo(b.hijo);
      const min = entero(b.minutos, 1, 120);
      h.pausadoHasta = Date.now() + min * 60e3;
      store.log(`Descanso de ${min} minutos`, 'padre', h);
    },
    hoy: (b) => {
      const h = elHijo(b.hijo);
      const modo = uno(b.modo, ['sinLimite', 'fin', 'normal']);
      quitarPausas(h);
      h.sinLimite = modo === 'sinLimite' ? fecha(new Date()) : '';
      h.finDia = modo === 'fin' ? fecha(new Date()) : '';
      if (modo === 'fin') h.permisoHasta = 0;
      else if (!sistema.real) sistema.bloqueada = false;
      store.log({ sinLimite: 'Hoy sin límite de minutos', fin: 'Terminado por hoy', normal: 'Vuelta al horario normal' }[modo], 'padre', h);
    },
    tiempo: (b) => {
      const h = elHijo(b.hijo);
      const min = entero(b.minutos, 1, 480);
      conceder(h, min);
      if (b.soloDeberes) h.estudioHasta = Date.now() + min * 60e3;
      if (!sistema.real) sistema.bloqueada = false;
      store.log(`Concedidos ${min} minutos${b.soloDeberes ? ' solo para deberes' : ''}`, 'padre', h);
    },
    estudio: (b) => {
      const h = elHijo(b.hijo);
      h.modoEstudio = !!b.activo;
      if (!b.activo) h.estudioHasta = 0;
      store.log('Modo estudio ' + (b.activo ? 'activado' : 'desactivado'), 'padre', h);
    },
    horario: (b) => {
      const h = elHijo(b.hijo);
      if (!Array.isArray(b.horario) || b.horario.length !== 7) throw fallo(400, 'Horario incompleto');
      h.horario = b.horario.map((d) => {
        if (!HORA.test(d.desde) || !HORA.test(d.hasta) || d.desde >= d.hasta) throw fallo(400, 'La hora de inicio debe ser anterior a la de fin');
        return { limite: entero(d.limite, 0, 1440), desde: d.desde, hasta: d.hasta };
      });
      h.permisoHasta = 0;
      store.log('Horario actualizado', 'padre', h);
    },
    regla: (b) => anadirRegla(store, elHijo(b.hijo), b, 'panel'),
    'quitar-regla': (b) => quitarRegla(store, elHijo(b.hijo), (r) => r.id === b.id),
    app: (b) => {
      const h = elHijo(b.hijo);
      let n = texto(b.nombre, 60).toLowerCase();
      if (n && !n.endsWith('.exe')) n += '.exe';
      if (!/^[\w .()+-]+\.exe$/.test(n) || PROTEGIDOS.has(n)) throw fallo(400, 'No se puede bloquear esa aplicación');
      h.apps = h.apps.filter((a) => a !== n);
      if (!b.quitar) h.apps.push(n);
      store.log(`${b.quitar ? 'Desbloqueada' : 'Bloqueada'} la aplicación ${n}`, 'regla', h);
    },
    lista: async (b) => {
      const h = elHijo(b.hijo);
      uno(b.id, Object.keys(R.CATALOGO));
      if (b.activa && !store.data.listas[b.id]?.total) {
        try {
          store.data.listas[b.id] = { total: await R.descargarLista(store.dir, b.id), actualizada: Date.now() };
        } catch (e) {
          throw fallo(502, 'No se pudo descargar la lista: ' + e.message);
        }
      }
      h.listas[b.id] = !!b.activa;
      store.log(`Lista "${R.CATALOGO[b.id].nombre}" ${b.activa ? 'activada' : 'desactivada'}`, 'regla', h);
    },
    solicitud: (b) => {
      const h = elHijo(b.hijo);
      const s = h.solicitudes.find((x) => x.id === b.id && x.estado === 'pendiente');
      if (!s) throw fallo(404, 'Esa petición ya no está pendiente');
      // Validar todo antes de cambiar nada.
      const minutos = b.aprobar && s.tipo !== 'web' ? entero(b.minutos ?? s.minutos, 5, 120) : 0;
      if (b.aprobar && s.tipo === 'web') anadirRegla(store, h, { dominio: s.dominio, tipo: 'permitir' }, 'petición');
      s.estado = b.aprobar ? 'aprobada' : 'rechazada';
      s.respuesta = texto(b.respuesta, 140);
      s.resuelta = Date.now();
      if (minutos) {
        s.concedidos = minutos;
        s.soloDeberes = !!b.soloDeberes;
        conceder(h, minutos);
        if (s.soloDeberes) h.estudioHasta = Date.now() + minutos * 60e3;
        if (!sistema.real) sistema.bloqueada = false;
      }
      if (b.aprobar && s.tipo === 'reto') {
        h.retosHechos++;
        h.retos = h.retos.filter((r) => r.id !== s.retoId || r.diario);
      }
      store.log(`Petición ${s.estado}`, 'padre', h);
    },
    reto: (b) => {
      const h = elHijo(b.hijo);
      if (b.quitar) {
        h.retos = h.retos.filter((r) => r.id !== b.quitar);
        h.solicitudes = h.solicitudes.filter((s) => !(s.retoId === b.quitar && s.estado === 'pendiente'));
        return;
      }
      const titulo = texto(b.titulo, 60);
      if (!titulo) throw fallo(400, 'Escribe qué tiene que hacer');
      if (h.retos.length >= 20) throw fallo(400, 'Demasiados retos');
      h.retos.push({ id: A.azar(6), titulo, minutos: entero(b.minutos, 5, 120), diario: !!b.diario });
      store.log(`Nuevo reto: ${titulo}`, 'padre', h);
    },
    mensaje: async (b) => {
      const h = elHijo(b.hijo);
      const t = texto(b.texto, 140);
      if (!t) throw fallo(400, 'Escribe un mensaje');
      h.mensajes.unshift({ id: A.azar(6), t: Date.now(), texto: t, leido: false });
      h.mensajes.length = Math.min(h.mensajes.length, 20);
      const s = motor.estadoDe(h);
      if (s.activa) await sistema.avisar(s.sesion, t);
      store.log(`Mensaje enviado: ${t}`, 'padre', h);
    },
    perfil: (b) => {
      perfil(elHijo(b.hijo), b);
      store.log('Perfil actualizado', 'padre', elHijo(b.hijo));
    },
    'nuevo-hijo': (b) => {
      if (store.data.hijos.length >= 8) throw fallo(400, 'Máximo 8 perfiles');
      const h = nuevoHijo();
      perfil(h, { ...b, nombre: b.nombre ?? '' });
      store.data.hijos.push(h);
      store.log(`Añadido el perfil de ${h.nombre}`, 'padre', h);
    },
    'quitar-hijo': (b) => {
      const h = elHijo(b.hijo);
      if (store.data.hijos.length === 1) throw fallo(400, 'Tiene que quedar al menos un perfil');
      store.data.hijos = store.data.hijos.filter((x) => x !== h);
      store.log(`Eliminado el perfil de ${h.nombre}`, 'padre');
    },
    asistente: () => { store.data.asistenteHecho = true; },
    ajustes: async (b, req, ip) => {
      const a = store.data.ajustes;
      if ('panelDesdeEstePC' in b) {
        // Para no dejar fuera al padre, solo se puede desactivar desde otro dispositivo.
        if (!b.panelDesdeEstePC && esEstePC(ip)) throw fallo(400, 'Desactívalo desde tu móvil u otro equipo');
        a.panelDesdeEstePC = !!b.panelDesdeEstePC;
      }
      if ('marca' in b) {
        const m = b.marca;
        a.marca = {
          nombre: texto(m.nombre ?? a.marca.nombre, 30),
          logo: uno(m.logo ?? a.marca.logo, LOGOS),
          color: uno(m.color ?? a.marca.color, COLORES),
          fondo: uno(m.fondo ?? a.marca.fondo, FONDOS),
        };
      }
      if ('soloConfianza' in b) a.soloConfianza = !!b.soloConfianza;
      if ('graciaSegundos' in b) a.graciaSegundos = entero(b.graciaSegundos, 0, 600);
      if ('sitiosEstudio' in b) a.sitiosEstudio = [].concat(b.sitiosEstudio).map(R.normalizar).filter(Boolean).slice(0, 200);
      if ('ntfy' in b) {
        const activo = !!b.ntfy.activo;
        let servidor = texto(b.ntfy.servidor ?? a.ntfy.servidor, 200) || 'https://ntfy.sh';
        if (!/^https?:\/\/[\w.-]+(:\d+)?\/?$/.test(servidor)) throw fallo(400, 'Servidor de avisos no válido');
        // El tema funciona como clave: largo y al azar.
        a.ntfy = { activo, servidor, tema: a.ntfy.tema || (activo ? 'guardian-' + A.azar(12) : '') };
      }
      if ('dnsFamiliar' in b) {
        a.dnsFamiliar = !!b.dnsFamiliar;
        await sistema.dnsFamiliar(a.dnsFamiliar);
      }
      store.log('Ajustes cambiados', 'padre');
    },
    'probar-aviso': async () => {
      if (!await avisarPadre(store.data.ajustes, 'Prueba de GuardianLocal: los avisos funcionan')) {
        throw fallo(502, 'No se pudo enviar el aviso');
      }
    },
    'quitar-dispositivo': (b) => {
      store.data.dispositivos = store.data.dispositivos.filter((d) => d.id !== b.id);
      store.data.sesiones = [];
      store.log('Dispositivo eliminado; se cerraron todas las sesiones', 'acceso');
    },
    'quitar-extension': (b) => {
      store.data.extensiones = store.data.extensiones.filter((x) => x.id !== b.id);
      store.log('Extensión desvinculada', 'acceso');
    },
    password: (b, req, ip) => {
      if (freno.bloqueado(ip)) throw fallo(429, 'Demasiados intentos. Espera 15 minutos');
      if (!A.comprobar(b.actual, store.data.password)) {
        freno.fallo(ip);
        throw fallo(403, 'La contraseña actual no es correcta');
      }
      validarPassword(b.nueva);
      store.data.password = A.cifrar(b.nueva);
      store.data.sesiones = [];
      store.log('Contraseña cambiada', 'acceso');
    },
    simular: (b) => {
      if (sistema.real) throw fallo(400, 'Solo en modo simulación');
      sistema.activa = !!b.activa;
      sistema.cuenta = b.activa ? elHijo(b.hijo).id : null;
      sistema.bloqueada = false;
    },
  };

  return { datos, acciones };
}

module.exports = { crearPanel, anadirRegla, quitarRegla };
