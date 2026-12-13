'use strict';
const crypto = require('node:crypto');

const azar = (n = 32) => crypto.randomBytes(n).toString('base64url');
const huella = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const codigo = () => String(crypto.randomInt(0, 1e6)).padStart(6, '0');

function cifrar(password) {
  const sal = azar(16);
  return { sal, hash: crypto.scryptSync(password, sal, 64).toString('hex') };
}

function comprobar(password, guardado) {
  if (!guardado || typeof password !== 'string') return false;
  return crypto.timingSafeEqual(crypto.scryptSync(password, guardado.sal, 64), Buffer.from(guardado.hash, 'hex'));
}

// 5 fallos por IP o 20 en total bloquean 15 minutos.
class Freno {
  constructor() {
    this.fallos = new Map();
  }

  recientes(clave) {
    const l = (this.fallos.get(clave) || []).filter((t) => Date.now() - t < 15 * 60e3);
    this.fallos.set(clave, l);
    return l;
  }

  bloqueado(ip) {
    return this.recientes(ip).length >= 5 || this.recientes('*').length >= 20;
  }

  fallo(ip) {
    this.recientes(ip).push(Date.now());
    this.recientes('*').push(Date.now());
    return this.recientes(ip).length;
  }

  acierto(ip) {
    this.fallos.delete(ip);
  }
}

module.exports = { azar, huella, codigo, cifrar, comprobar, Freno };
