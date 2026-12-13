'use strict';
// Estado, navegacion y acceso. Las pantallas estan en padre-vistas.js.
const app = document.getElementById('app');
const PESTANAS = {
  inicio: { icono: 'inicio', nombre: 'Inicio', titulo: 'Hoy' },
  webs: { icono: 'web', nombre: 'Webs', titulo: 'Páginas web' },
  apps: { icono: 'apps', nombre: 'Apps', titulo: 'Aplicaciones' },
  horario: { icono: 'reloj', nombre: 'Horario', titulo: 'Horario' },
  ajustes: { icono: 'ajustes', nombre: 'Ajustes', titulo: 'Ajustes' },
};
let P = null;
let pestana = PESTANAS[sessionStorage.pestana] ? sessionStorage.pestana : 'inicio';
let elegido = sessionStorage.hijo || '';
let pendientes = 0;
let animar = true;  // solo al cambiar de pantalla, no en cada refresco
let pasoAsistente = 0;

// Enlaces: #add=dominio (marcador) y #codigo=123456 (QR)
const enlace = new URLSearchParams(location.hash.slice(1));
let porAnadir = enlace.get('add') || '';
const codigoEnlace = enlace.get('codigo') || '';
if (porAnadir) pestana = 'webs';
if (location.hash) history.replaceState(null, '', location.pathname);

const hijo = () => P.hijos.find((x) => x.id === elegido) || P.hijos[0];
const porResponder = () => P.hijos.flatMap((x) => x.solicitudes.filter((y) => y.estado === 'pendiente').map((y) => ({ ...y, de: x })));

async function accion(nombre, cuerpo, mensaje, deshacer) {
  try {
    P = await pedir('/api/accion/' + nombre, cuerpo);
    pendientes = porResponder().length;
    pintar();
    if (mensaje) aviso(mensaje, deshacer && { texto: 'Deshacer', hacer: deshacer });
    return true;
  } catch (e) {
    if (e.status === 401) return arrancar();
    aviso(e.message);
    return false;
  }
}

// Color y fondo que ha elegido la familia.
function vestir(marca) {
  document.body.dataset.color = marca.color;
  document.body.dataset.fondo = marca.fondo;
}

async function arrancar() {
  P = null;
  const ini = await pedir('/api/inicio').catch((e) => ({ error: e.message }));
  if (ini.error) return app.replaceChildren(h('div', { class: 'login card' }, icono('escudo'), h('p', {}, ini.error)));
  if (ini.sesion) return refrescar(true);
  pantallaAcceso(ini);
}

function campo(etiqueta, control) {
  return h('label', { class: 'campo' }, h('span', {}, etiqueta), control);
}

function pantallaAcceso(ini) {
  vestir(ini.marca);
  const nuevo = !ini.configurado;
  const error = h('p', { class: 'error', role: 'alert' });
  const enviar = async (ev) => {
    ev.preventDefault();
    const datos = Object.fromEntries(new FormData(ev.target));
    try {
      await pedir(nuevo ? '/api/configurar' : '/api/entrar', datos);
      refrescar(true);
    } catch (e) {
      error.textContent = e.message;
    }
  };
  app.replaceChildren(h('form', { class: 'login card', onsubmit: enviar },
    h('div', { class: 'esquina' }, botonTema()),
    h('div', { class: 'trio' }, avatar('gato'), h('span', { class: 'central' }, logo(ini.marca.logo, 88)), avatar('rana')),
    h('h1', {}, nuevo ? 'Primera configuración' : ini.marca.nombre || 'Panel de padres'),
    h('p', { class: 'nota' }, nuevo ? 'Solo se hace una vez.' : 'Entra para ver y ajustar el ordenador.'),
    nuevo && campo('Código inicial (sale en la consola del PC)', h('input', { name: 'codigo', inputMode: 'numeric', required: true })),
    campo(nuevo ? 'Crea una contraseña (mínimo 8)' : 'Contraseña', h('input', { name: 'password', type: 'password', minLength: nuevo ? 8 : 1, required: true, autocomplete: nuevo ? 'new-password' : 'current-password' })),
    ini.pideCodigoEquipo && campo('Código de equipo (genéralo en un dispositivo autorizado)', h('input', { name: 'codigoEquipo', inputMode: 'numeric', value: codigoEnlace, required: true })),
    h('button', { class: 'primario grande-boton', type: 'submit' }, nuevo ? 'Guardar y entrar' : 'Entrar'),
    error));
}

async function refrescar(forzar) {
  let nuevo;
  try {
    nuevo = await pedir('/api/panel');
  } catch (e) {
    if (e.status === 401 || e.status === 403) return arrancar();
    return aviso('Sin conexión con el PC');
  }
  const antes = P && JSON.stringify(P);
  P = nuevo;
  const n = porResponder().length;
  if (n > pendientes && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(200);
  const cambioPeticiones = n !== pendientes;
  pendientes = n;
  document.title = (n ? `(${n}) ` : '') + 'Panel de padres · GuardianLocal';
  if (forzar) return pintar();
  // No repintar mientras se escribe, ni si no ha cambiado nada.
  const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  const vivo = pestana === 'inicio' || pestana === 'apps';
  if (!escribiendo && P.asistenteHecho && (cambioPeticiones || (vivo && antes !== JSON.stringify(P)))) pintar();
}

function irA(id) {
  pestana = sessionStorage.pestana = id;
  animar = true;
  pintar();
  scrollTo(0, 0);
}

function selectorHijo() {
  if (P.hijos.length < 2 || pestana === 'ajustes') return null;
  return h('div', { class: 'perfiles', role: 'tablist' }, P.hijos.map((x) => h('button', {
    class: x.id === hijo().id ? 'activo' : '', role: 'tab', 'aria-selected': String(x.id === hijo().id),
    onclick: () => { elegido = sessionStorage.hijo = x.id; animar = true; pintar(); },
  }, avatar(x.avatar), x.nombre)));
}

function saludo() {
  const t = new Date().getHours();
  return t < 6 || t >= 21 ? 'Buenas noches' : t < 13 ? 'Buenos días' : 'Buenas tardes';
}

function pintar() {
  if (!P) return;
  if (!P.asistenteHecho) return app.replaceChildren(asistente());
  const y = scrollY;
  const marca = P.ajustes.marca;
  vestir(marca);
  app.replaceChildren(...[
    h('nav', {},
      h('div', { class: 'logo' }, logo(marca.logo), h('span', {}, marca.nombre || 'GuardianLocal', marca.nombre && h('small', {}, 'GuardianLocal'))),
      Object.entries(PESTANAS).map(([id, p]) => h('button', {
        class: id === pestana ? 'activa' : '',
        'aria-current': id === pestana ? 'page' : 'false',
        onclick: () => irA(id),
      }, icono(p.icono), h('span', {}, p.nombre), id === 'inicio' && pendientes > 0 && h('b', {}, String(pendientes))))),
    h('div', { class: 'pagina' + (animar ? ' entra' : '') },
      h('header', {},
        h('span', { class: 'logo-movil' }, logo(marca.logo, 40)),
        h('div', {}, h('small', {}, saludo()), h('h1', {}, PESTANAS[pestana].titulo)),
        P.simulacion && h('span', { class: 'simulacion' }, 'Simulación'),
        botonTema()),
      selectorHijo(),
      h('div', { class: 'contenido' }, VISTAS[pestana](hijo()).flat()))]);
  animar = false;
  scrollTo(0, y);
}

arrancar();
setInterval(() => { if (P && !document.hidden) refrescar(false); }, 5000);
