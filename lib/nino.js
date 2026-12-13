'use strict';
// API de la pantalla del nino. Solo accesible desde el propio ordenador.
const A = require('./auth');
const R = require('./reglas');
const J = require('./juego');
const { evaluar } = require('./tiempo');
const { avisarPadre } = require('./avisos');
const { fallo, texto, entero, uno, AVATARES, COLORES, FONDOS } = require('./util');

function crearNino({ store, motor }) {
  // Quien esta delante; si no hay nadie, el primero.
  const quien = () => motor.activo()?.hijo || store.data.hijos[0];

  function estado() {
    const h = quien();
    return {
      id: h.id,
      nombre: h.nombre,
      avatar: h.avatar,
      color: h.color,
      fondo: h.fondo,
      retosHechos: h.retosHechos,
      estilo: h.estilo,
      estado: evaluar(h),
      modoEstudio: J.estudioActivo(h),
      estudioHasta: h.estudioHasta > Date.now() && !h.modoEstudio ? h.estudioHasta : 0,
      solicitudes: h.solicitudes.slice(0, 6),
      quedan: J.peticionesRestantes(h),
      retos: h.retos.map((r) => ({ ...r, estado: J.estadoReto(h, r) })),
      racha: J.racha(h),
      logros: J.logros(h),
      mensajes: h.mensajes.filter((m) => !m.leido),
    };
  }

  function guardar(h, s, registro) {
    h.solicitudes.unshift(s);
    h.solicitudes.length = Math.min(h.solicitudes.length, 60);
    store.log(registro, 'peticion', h);
    avisarPadre(store.data.ajustes);
  }

  const acciones = {
    solicitud: (h, b) => {
      if (h.solicitudes.filter((s) => s.estado === 'pendiente' && s.tipo !== 'reto').length >= 3) {
        throw fallo(429, 'Ya tienes 3 peticiones esperando respuesta');
      }
      if (!J.peticionesRestantes(h)) throw fallo(429, 'Ya has usado todas las peticiones de hoy');
      const s = { id: A.azar(6), t: Date.now(), estado: 'pendiente', motivo: texto(b.motivo, 140) };
      if (b.tipo === 'web') {
        s.tipo = 'web';
        s.dominio = R.normalizar(b.dominio);
        if (!s.dominio) throw fallo(400, 'Escribe una web válida');
      } else {
        s.tipo = 'tiempo';
        s.minutos = entero(b.minutos, 5, 120);
      }
      guardar(h, s, s.tipo === 'web' ? `Pide acceso a ${s.dominio}` : `Pide ${s.minutos} minutos`);
    },
    reto: (h, b) => {
      const r = h.retos.find((x) => x.id === b.id);
      if (!r) throw fallo(404, 'Ese reto ya no existe');
      if (J.estadoReto(h, r) !== 'disponible') throw fallo(409, 'Ese reto ya está enviado o hecho');
      const s = { id: A.azar(6), t: Date.now(), estado: 'pendiente', tipo: 'reto', retoId: r.id, titulo: r.titulo, minutos: r.minutos, motivo: '' };
      guardar(h, s, `Dice que ha hecho: ${r.titulo}`);
    },
    perfil: (h, b) => {
      if (b.avatar !== undefined) h.avatar = uno(b.avatar, AVATARES);
      if (b.color !== undefined) h.color = uno(b.color, COLORES);
      if (b.fondo !== undefined) h.fondo = uno(b.fondo, FONDOS);
      store.save();
    },
    leido: (h, b) => {
      const m = h.mensajes.find((x) => x.id === b.id);
      if (m) m.leido = true;
      store.save();
    },
  };

  return {
    estado,
    accion(nombre, cuerpo) {
      if (!Object.hasOwn(acciones, nombre)) throw fallo(404, 'No existe');
      acciones[nombre](quien(), cuerpo);
      return estado();
    },
  };
}

module.exports = { crearNino };
