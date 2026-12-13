'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DIA = () => ({ limite: 120, desde: '08:00', hasta: '21:00' });

function nuevoHijo(datos = {}) {
  return {
    id: crypto.randomBytes(5).toString('base64url'),
    nombre: '',
    usuario: '',                              // cuenta de Windows
    avatar: 'zorro',
    color: 'violeta',
    fondo: 'auto',
    estilo: 'peque',                          // 'peque' | 'teen'
    horario: Array.from({ length: 7 }, DIA),  // 0 = domingo
    uso: {},                                  // fecha -> segundos usados
    extra: {},                                // fecha -> segundos de bonus
    cortes: {},                               // fecha -> veces que hubo que bloquear
    permisoHasta: 0,
    estudioHasta: 0,
    pausado: false,
    pausadoHasta: 0,                          // descanso con vuelta automatica
    finDia: '',                               // fecha en la que se dio por terminado
    sinLimite: '',                            // fecha sin limite de minutos
    descansoCada: 0,                          // minutos; 0 = sin recordatorio
    usoApps: {},                              // fecha -> { exe: segundos }
    modoEstudio: false,
    maxPeticiones: 5,
    reglas: [],
    apps: [],
    listas: {},                               // id -> activa
    solicitudes: [],
    retos: [],
    retosHechos: 0,
    mensajes: [],
    ...datos,
  };
}

function porDefecto() {
  return {
    version: 2,
    password: null,
    zona: '',                                 // zona horaria fijada al instalar
    asistenteHecho: false,
    hijos: [],
    listas: {},                               // id -> { total, actualizada }
    registro: [],
    dispositivos: [],
    extensiones: [],
    sesiones: [],
    ajustes: {
      soloConfianza: false,
      panelDesdeEstePC: true,
      graciaSegundos: 60,
      dnsFamiliar: false,
      sitiosEstudio: ['youtube.com', 'tiktok.com', 'instagram.com', 'twitch.tv', 'roblox.com', 'discord.com'],
      appsEstudio: ['steam.exe', 'robloxplayerbeta.exe', 'discord.exe', 'epicgameslauncher.exe'],
      marca: { nombre: '', logo: 'buho', color: 'violeta', fondo: 'auto' },
      ntfy: { activo: false, servidor: 'https://ntfy.sh', tema: '' },
    },
  };
}

// La version 1 tenia un solo nino con todos sus datos en la raiz.
function migrar(viejo) {
  if (viejo.hijos || !viejo.horario) return viejo;
  const listas = {};
  const activas = {};
  for (const [id, l] of Object.entries(viejo.listas || {})) {
    if (l.total) listas[id] = { total: l.total, actualizada: l.actualizada };
    activas[id] = !!l.activa;
  }
  const u = viejo.usuarioNino || '';
  const hijo = nuevoHijo({ usuario: u, nombre: u ? u[0].toUpperCase() + u.slice(1) : 'Mi peque', listas: activas });
  for (const k of ['horario', 'uso', 'extra', 'permisoHasta', 'pausado', 'modoEstudio', 'reglas', 'apps', 'solicitudes']) {
    if (viejo[k] !== undefined) hijo[k] = viejo[k];
    delete viejo[k];
  }
  delete viejo.usuarioNino;
  return { ...viejo, version: 2, hijos: [hijo], listas, asistenteHecho: !!viejo.password };
}

// Devuelve la configuracion guardada, o null si no existe o esta dañada.
function leer(archivo) {
  try {
    const c = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    return c && typeof c === 'object' && !Array.isArray(c) ? c : null;
  } catch {
    return null;
  }
}

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'config.json');
    fs.mkdirSync(path.join(dir, 'listas'), { recursive: true });
    const base = porDefecto();
    let leido = leer(this.file);
    if (!leido) {
      const dañado = fs.existsSync(this.file);
      // Se conserva el archivo roto por si se quiere recuperar algo a mano.
      if (dañado) fs.renameSync(this.file, path.join(dir, `config.dañado-${Date.now()}.json`));
      leido = leer(this.file + '.bak');
      if (dañado || leido) console.error(leido ? 'Configuración recuperada de la copia de seguridad.' : 'Configuración dañada: se empieza de cero.');
    }
    leido = migrar(leido || {});
    this.data = { ...base, ...leido, ajustes: { ...base.ajustes, ...leido.ajustes } };
    this.data.hijos = this.data.hijos.map((h) => nuevoHijo(h));
    if (!this.data.hijos.length) this.data.hijos.push(nuevoHijo({ nombre: 'Mi peque' }));
  }

  hijo(id) {
    return this.data.hijos.find((h) => h.id === id);
  }

  save() {
    const tmp = this.file + '.tmp';
    const texto = JSON.stringify(this.data, null, 2);
    fs.mkdirSync(path.join(this.dir, 'listas'), { recursive: true });
    fs.writeFileSync(tmp, texto);
    fs.renameSync(tmp, this.file);
    fs.writeFileSync(this.file + '.bak', texto);
  }

  log(texto, tipo = 'info', hijo) {
    this.data.registro.unshift({ t: Date.now(), tipo, texto, hijo: hijo?.id });
    this.data.registro.length = Math.min(this.data.registro.length, 300);
    this.save();
  }
}

module.exports = { Store, nuevoHijo };
