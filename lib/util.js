'use strict';
const fallo = (status, mensaje) => Object.assign(new Error(mensaje), { status });

const texto = (v, max) => String(v ?? '').trim().slice(0, max);

const entero = (v, min, max) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw fallo(400, 'Número fuera de rango');
  return n;
};

const uno = (v, opciones) => {
  if (!opciones.includes(v)) throw fallo(400, 'Opción no válida');
  return v;
};

const AVATARES = ['zorro', 'gato', 'panda', 'robot', 'rana', 'buho', 'alien', 'pulpo'];
const COLORES = ['violeta', 'azul', 'verde', 'rosa', 'naranja', 'turquesa'];
const ESTILOS = ['peque', 'teen'];
const FONDOS = ['auto', 'olas', 'hexagonos', 'circuito', 'ninguno'];
const LOGOS = ['buho', 'casa', 'escudo'];

module.exports = { fallo, texto, entero, uno, AVATARES, COLORES, ESTILOS, FONDOS, LOGOS };
