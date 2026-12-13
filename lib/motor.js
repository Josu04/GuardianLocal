'use strict';
const { evaluar, fecha } = require('./tiempo');
const { bloqueados } = require('./reglas');
const { estudioActivo } = require('./juego');
const { PROTEGIDOS } = require('./sistema');
const NOMBRES = require('./apps');

const MOTIVOS = { pausa: 'Ordenador en pausa', horario: 'Fuera de horario', limite: 'Tiempo de hoy agotado' };
const UMBRALES = [1, 5, 10];
const GRACIA_REPETIDA = 20;

class Motor {
  constructor(store, sistema) {
    this.store = store;
    this.sistema = sistema;
    this.anterior = Date.now();
    this.graciaDesde = null;
    this.graciaDe = null;
    this.avisados = new Set();
    this.yaBloqueado = new Set(); // hijos a los que ya se bloqueo en este corte
    this.seguido = new Map();     // hijo -> { segundos, visto }
    this.ocupado = false;
  }

  estadoDe(hijo) {
    return this.sistema.estado(hijo.usuario, hijo.id);
  }

  // El hijo que esta delante del ordenador, si hay alguno.
  activo() {
    for (const hijo of this.store.data.hijos) {
      const s = this.estadoDe(hijo);
      if (s.activa) return { hijo, s };
    }
    return null;
  }

  anotarApps(hijo, s, hoy, delta) {
    const abiertas = new Set(s.procesos.map((p) => p.nombre).filter((n) => Object.hasOwn(NOMBRES, n)));
    const dia = (hijo.usoApps[hoy] ||= {});
    for (const n of abiertas) dia[n] = (dia[n] || 0) + delta;
    for (const k of Object.keys(hijo.usoApps).sort().slice(0, -14)) delete hijo.usoApps[k];
  }

  async saludar(hijo, s, e, hoy) {
    const clave = `${hijo.id}:${hoy}:hola`;
    if (this.avisados.has(clave)) return;
    this.avisados.add(clave);
    const cuanto = e.sinLimite ? 'Hoy no tienes límite de minutos.' : `Hoy te quedan ${Math.ceil(e.restante / 60)} minutos.`;
    await this.sistema.avisar(s.sesion, `¡Hola ${hijo.nombre}! ${cuanto} Tu pantalla: http://localhost${this.puerto ? ':' + this.puerto : ''}`);
  }

  async recordarDescanso(hijo, s, delta, ahora) {
    if (!hijo.descansoCada) return;
    let c = this.seguido.get(hijo.id);
    // Cinco minutos fuera ya cuentan como descanso.
    if (!c || ahora.getTime() - c.visto > 5 * 60e3) c = { segundos: 0 };
    c.visto = ahora.getTime();
    c.segundos += delta;
    if (c.segundos >= hijo.descansoCada * 60) {
      c.segundos = 0;
      await this.sistema.avisar(s.sesion, 'Toca un descanso: levántate, estira y mira lejos un momento.');
    }
    this.seguido.set(hijo.id, c);
  }

  async tick(ahora = new Date()) {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      await this.paso(ahora);
    } finally {
      this.ocupado = false;
    }
  }

  async paso(ahora) {
    const delta = Math.min(Math.max((ahora.getTime() - this.anterior) / 1000, 0), 15);
    this.anterior = ahora.getTime();
    const a = this.activo();

    // Las webs solo se bloquean mientras un hijo esta delante, y con sus reglas.
    await this.sistema.aplicarHosts(a ? bloqueados(this.store, a.hijo, ahora.getTime()) : new Set());

    if (!a || a.s.bloqueada) {
      this.graciaDesde = null;
      return;
    }
    const { hijo, s } = a;
    if (this.graciaDe !== hijo.id) {
      this.graciaDesde = null;
      this.graciaDe = hijo.id;
    }

    let e = evaluar(hijo, ahora);
    const hoy = fecha(ahora);
    if (e.permitido) {
      hijo.uso[hoy] = (hijo.uso[hoy] || 0) + delta;
      for (const k of Object.keys(hijo.uso).sort().slice(0, -60)) {
        delete hijo.uso[k];
        delete hijo.cortes[k];
      }
      this.anotarApps(hijo, s, hoy, delta);
      this.store.save();
      e = evaluar(hijo, ahora);
    }

    const prohibidas = new Set(hijo.apps);
    if (estudioActivo(hijo, ahora)) this.store.data.ajustes.appsEstudio.forEach((x) => prohibidas.add(x));
    const cerradas = new Set();
    for (const p of s.procesos) {
      if (prohibidas.has(p.nombre) && !PROTEGIDOS.has(p.nombre)) {
        this.sistema.cerrar(p.pid);
        cerradas.add(p.nombre);
      }
    }
    for (const n of cerradas) this.store.log(`Se cerró ${n}`, 'bloqueo', hijo);

    const clave = (min) => `${hijo.id}:${hoy}:${min}`;
    if (e.permitido) {
      this.graciaDesde = null;
      this.yaBloqueado.delete(hijo.id);
      await this.saludar(hijo, s, e, hoy);
      await this.recordarDescanso(hijo, s, delta, ahora);
      for (const min of UMBRALES) {
        if (e.restante <= min * 60) {
          if (!this.avisados.has(clave(min))) {
            // Los umbrales mayores ya no tienen sentido.
            UMBRALES.filter((m) => m >= min).forEach((m) => this.avisados.add(clave(m)));
            await this.sistema.avisar(s.sesion, `Queda(n) ${min} minuto(s). Guarda lo que estés haciendo.`);
          }
          break;
        }
        this.avisados.delete(clave(min));
      }
      return;
    }

    // Margen para leer el aviso y pedir mas tiempo antes de bloquear.
    // Volver a iniciar sesion no regala otro margen completo.
    const completa = this.store.data.ajustes.graciaSegundos;
    const gracia = this.yaBloqueado.has(hijo.id) ? Math.min(completa, GRACIA_REPETIDA) : completa;
    if (this.graciaDesde === null) {
      this.graciaDesde = ahora.getTime();
      await this.sistema.avisar(s.sesion,
        `${MOTIVOS[e.motivo]}. La pantalla se bloqueará en ${gracia} segundos. Puedes pedir tiempo en http://localhost`
        + `${this.puerto ? ':' + this.puerto : ''}`);
    }
    if (ahora.getTime() - this.graciaDesde >= gracia * 1000) {
      await this.sistema.bloquearPantalla(s.sesion);
      this.yaBloqueado.add(hijo.id);
      if (e.motivo !== 'pausa' && !this.avisados.has(`${hijo.id}:${hoy}:corte`)) {
        this.avisados.add(`${hijo.id}:${hoy}:corte`);
        hijo.cortes[hoy] = (hijo.cortes[hoy] || 0) + 1;
      }
      this.store.log(`Pantalla bloqueada: ${MOTIVOS[e.motivo].toLowerCase()}`, 'bloqueo', hijo);
      this.graciaDesde = null;
    }
  }
}

module.exports = { Motor };
