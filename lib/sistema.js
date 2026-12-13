'use strict';
// Todo lo que toca Windows vive aqui. El modo simulacion no modifica nada.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawn, execFile } = require('node:child_process');

const INI = '# >>> GuardianLocal (no editar)';
const FIN = '# <<< GuardianLocal';

const PROTEGIDOS = new Set(['system', 'idle', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'smss',
  'svchost', 'dwm', 'explorer', 'logonui', 'node', 'fontdrvhost', 'sihost'].map((n) => n + '.exe'));

function componerHosts(actual, dominios) {
  if (!dominios.size && !actual.includes(INI)) return actual;
  const bloque = new RegExp(`\\r?\\n?${INI.replace(/[()]/g, '\\$&')}[\\s\\S]*?${FIN}\\r?\\n?`, 'g');
  const limpio = actual.replace(bloque, '\r\n').replace(/(\r?\n)+$/, '') + '\r\n';
  if (!dominios.size) return limpio;
  const lineas = [...dominios].map((d) => `0.0.0.0 ${d}\r\n:: ${d}`);
  return `${limpio}${INI}\r\n${lineas.join('\r\n')}\r\n${FIN}\r\n`;
}

const ejecutar = (cmd, args) => new Promise((ok) => {
  execFile(cmd, args, { windowsHide: true }, (err) => {
    if (err) console.error(`[sistema] ${cmd}: ${err.message}`);
    ok(!err);
  });
});

const PS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const script = (n) => path.join(__dirname, '..', 'scripts', n);

class Windows {
  constructor(dataDir) {
    this.real = true;
    this.dataDir = dataDir;
    this.hosts = path.join(process.env.SystemRoot, 'System32', 'drivers', 'etc', 'hosts');
    this.ultima = null;
    this.recibida = 0;
    this.firma = null;
    this.iniciarAgente();
  }

  iniciarAgente() {
    const p = spawn(PS, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script('agente.ps1')], { windowsHide: true });
    readline.createInterface({ input: p.stdout }).on('line', (l) => {
      try {
        this.ultima = JSON.parse(l);
        this.recibida = Date.now();
      } catch { /* linea parcial */ }
    });
    p.stderr.on('data', (d) => console.error('[agente]', String(d)));
    p.on('exit', () => setTimeout(() => this.iniciarAgente(), 5000));
  }

  // { activa, bloqueada, sesion, procesos: [{nombre, pid}] } de la cuenta del nino
  estado(usuario) {
    const u = this.ultima;
    const vacio = { activa: false, bloqueada: false, sesion: null, procesos: [] };
    if (!u || Date.now() - this.recibida > 20000 || !usuario) return vacio;
    const procs = [].concat(u.procesos || []).filter(
      (p) => p.s === u.consola && p.u && p.u.split('\\').pop().toLowerCase() === usuario.toLowerCase());
    if (!procs.length) return vacio;
    return {
      activa: true,
      bloqueada: [].concat(u.bloqueadas || []).includes(u.consola),
      sesion: u.consola,
      procesos: procs.map((p) => ({ nombre: p.n.toLowerCase() + '.exe', pid: p.p })),
    };
  }

  bloquearPantalla(sesion) {
    return ejecutar('tsdiscon.exe', [String(sesion)]);
  }

  avisar(sesion, texto) {
    return ejecutar('msg.exe', [String(sesion), '/time:30', texto]);
  }

  cerrar(pid) {
    try { process.kill(pid); } catch { /* ya cerrado */ }
  }

  async aplicarHosts(dominios) {
    const firma = [...dominios].sort().join(',');
    if (firma === this.firma) return;
    // latin1 conserva cada byte que ya hubiera en el archivo.
    const actual = fs.readFileSync(this.hosts, 'latin1');
    const nuevo = componerHosts(actual, dominios);
    if (nuevo !== actual) {
      try {
        const copia = path.join(this.dataDir, 'hosts.original');
        if (!fs.existsSync(copia)) fs.writeFileSync(copia, actual, 'latin1');
        fs.writeFileSync(this.hosts, nuevo, 'latin1');
      } catch (e) {
        console.error('[sistema] no se pudo escribir hosts:', e.message);
        return;
      }
      await ejecutar('ipconfig.exe', ['/flushdns']);
    }
    this.firma = firma;
  }

  dnsFamiliar(activar) {
    return ejecutar(PS, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script('dns.ps1'),
      activar ? '-Activar' : '-Restaurar', '-Estado', path.join(this.dataDir, 'dns-previo.json')]);
  }
}

class Simulado {
  constructor() {
    this.real = false;
    this.activa = false;
    this.cuenta = null; // id del hijo que "esta delante"; null = cualquiera
    this.bloqueada = false;
    this.procesos = ['chrome.exe', 'discord.exe', 'steam.exe', 'notepad.exe'].map((nombre, i) => ({ nombre, pid: 1000 + i }));
    this.hostsActual = new Set();
    this.eventos = [];
  }

  estado(_usuario, id) {
    const activa = this.activa && (this.cuenta === null || this.cuenta === id);
    return { activa, bloqueada: activa && this.bloqueada, sesion: activa ? 1 : null, procesos: activa ? [...this.procesos] : [] };
  }

  anotar(t) {
    this.eventos.push(t);
    console.log('[simulacion]', t);
  }

  bloquearPantalla() { this.bloqueada = true; this.anotar('Pantalla bloqueada'); }
  avisar(_s, texto) { this.anotar('Aviso: ' + texto); }
  cerrar(pid) {
    const p = this.procesos.find((x) => x.pid === pid);
    this.procesos = this.procesos.filter((x) => x.pid !== pid);
    if (p) this.anotar('Cerrada ' + p.nombre);
  }
  aplicarHosts(dominios) {
    if (dominios.size !== this.hostsActual.size) this.anotar(`hosts: ${dominios.size} nombres bloqueados`);
    this.hostsActual = new Set(dominios);
  }
  dnsFamiliar(activar) { this.anotar('DNS familiar ' + (activar ? 'activado' : 'restaurado')); }
}

module.exports = { Windows, Simulado, componerHosts, PROTEGIDOS };
