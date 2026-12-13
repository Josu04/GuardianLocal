<div align="center">

<img src="public/icono.svg" width="96" alt="Logo de GuardianLocal: un búho dentro de un escudo">

# GuardianLocal

**Control parental para casa. Local, sencillo y sin espiar.**

Sin cuentas, sin suscripciones y sin nube: todo se queda en tu ordenador.

`Windows` · `Node.js 20+` · `sin dependencias que instalar` · `licencia MIT` · `versión 0.1.0 (experimental)`

</div>

> [!WARNING]
> **Primera versión experimental.** La interfaz y la lógica están probadas en modo simulación.
> El modo real (bloqueo de pantalla, cierre de apps, filtro web e instalador) **todavía no se ha verificado en un equipo**.
> Pruébalo antes en una máquina virtual o en un PC de sobra.

## Qué es

GuardianLocal ayuda a acordar el tiempo de ordenador en casa. El padre o la madre lo gestiona desde el móvil, por la wifi de casa. El niño ve en su pantalla cuánto le queda y puede pedir más.

La idea es **conversar más que vigilar**: horarios claros, peticiones con respuesta y retos que dan minutos.

| Panel de la familia | Pantalla del peque | Estilo adolescente |
|---|---|---|
| ![Panel](docs/panel.png) | ![Peque](docs/peque.png) | ![Adolescente](docs/adolescente.png) |

## Lo que hace y lo que no

| Sí | No |
|---|---|
| Limita horas y minutos por día | No graba la pantalla ni usa la cámara |
| Bloquea las webs y apps que elijas | No registra teclas ni lee mensajes |
| Cuenta cuánto están abiertas las apps conocidas | No guarda el historial de navegación |
| Avisa al niño antes de cortar | No se esconde: su pantalla dice que hay control parental |

### Funciones

**Para la familia**
- Varios hijos, cada uno con su horario, reglas, apps y retos.
- Peticiones: conceder menos minutos, responder o marcarlos como "solo para deberes".
- Retos que dan minutos, mensajes rápidos, pausa, descanso y "sin límite por hoy".
- Horario visual con plantillas de colegio, fin de semana y vacaciones.
- Listas de categorías, filtro familiar por DNS y extensión de navegador.
- Nombre de la familia, tres logos, colores y fondos animados. Modo claro y oscuro.

**Para el niño**
- Contador claro, retos, rachas y logros.
- Personaje, color y fondo a su gusto.
- Dos estilos: peque y adolescente.

## Pruébalo sin riesgo

Necesitas [Node.js](https://nodejs.org) 20 o superior.

```powershell
node server.js
```

| Pantalla | Dirección |
|---|---|
| Panel de la familia | `http://localhost:8420/interfazpadre` |
| Pantalla del niño | `http://localhost:8420/` |

La primera vez, la consola muestra un código para crear la contraseña. En este **modo simulación no se toca nada de Windows**: en *Inicio → Simulación* puedes fingir que un hijo está usando el ordenador.

## Instalación real

Requisitos:

- Windows 10 u 11. Los avisos en pantalla necesitan la edición Pro o superior.
- Cada hijo usa una cuenta **estándar** y no conoce la contraseña de ningún administrador.
- Node.js instalado para todos los usuarios.
- La red de casa marcada como **Privada**.

En PowerShell **como administrador**:

```powershell
powershell -ExecutionPolicy Bypass -File .\instalar.ps1 -Usuario nombre_del_nino
```

La instalación empieza con datos nuevos y muestra el código para crear la contraseña. Los demás hijos se añaden en *Ajustes → Perfiles* (comprueba que sus cuentas no sean de administrador).

## Desinstalar y recuperar el equipo

Como administrador:

```powershell
powershell -ExecutionPolicy Bypass -File .\desinstalar.ps1
```

Deshace todos los cambios: servicio, `hosts`, DNS, políticas del navegador, firewall y acceso directo. Añade `-ConservarDatos` para guardar perfiles y ajustes.

**Funciona aunque se hayan borrado los archivos del programa.** Si tampoco tienes el repositorio, vuelve a descargarlo y ejecuta ese archivo.

| Si pasa esto | Qué ocurre |
|---|---|
| Se daña o se borra `config.json` | Se recupera de la copia automática `config.json.bak` |
| Se pierden los datos por completo | Arranca de cero y genera un código nuevo en `data` |
| El servicio se detiene | Deja de controlar tiempo y apps. Las webs ya bloqueadas y el DNS **siguen así** hasta que vuelva o desinstales |
| Se borra la carpeta del programa | Ejecuta `desinstalar.ps1` desde el repositorio |

### Contraseña olvidada

Como administrador:

```powershell
$env:GL_DATA="C:\Program Files\GuardianLocal\data"
node "C:\Program Files\GuardianLocal\server.js" --reset
Stop-ScheduledTask GuardianLocal; Start-ScheduledTask GuardianLocal
```

El código nuevo queda en `data\codigo-inicial.txt`.

## Qué cambia en tu PC

| Cambio | Para qué |
|---|---|
| `C:\Program Files\GuardianLocal` | Programa y datos (los datos, solo legibles por administradores) |
| Tarea programada como SYSTEM | Que una cuenta estándar no pueda cerrarlo |
| Bloque marcado en `hosts` | Bloquear webs mientras el niño está delante |
| DNS del adaptador (opcional) | Filtro familiar |
| Políticas de Chrome, Edge y Firefox | Desactivar el DNS cifrado, que saltaría el filtro |
| Regla de firewall (red privada, red local) | Entrar desde el móvil |

## Privacidad

Los datos se guardan solo en tu equipo. Únicamente sale a internet:

- La descarga de una lista de categorías cuando la activas ([StevenBlack/hosts](https://github.com/StevenBlack/hosts)).
- El botón **Revisar** y el filtro familiar, que usan el DNS de Cloudflare `1.1.1.3`.
- Los avisos al móvil, **si los activas**: un texto genérico a [ntfy.sh](https://ntfy.sh), sin nombres ni webs.

## Extensión del navegador

Para bloquear la web que estás viendo, desde tu propio ordenador:

1. `chrome://extensions` o `edge://extensions` → Modo desarrollador → *Cargar descomprimida* → carpeta `extension`.
2. En el panel: *Ajustes → Generar token*.
3. En la extensión, pon `http://IP-del-PC:8420` y el token.

## Limitaciones

- La conexión es **HTTP sin cifrar**: úsala solo en una red de casa de confianza.
- Una VPN, un proxy o un navegador portátil pueden saltarse el filtro web.
- Las apps se bloquean por nombre de archivo; si se renombran, no se detectan.
- `hosts` no admite comodines: bloquea el dominio, `www.` y `m.`.
- El filtro por `hosts` y DNS afecta a todo el equipo.
- Arrancar desde un USB o en modo seguro lo evita: protege la BIOS con contraseña.

No sustituye hablar en casa, y no está pensado para supervisar a adultos ni equipos ajenos.

## Desarrollo

```powershell
node --test
```

```
server.js        servidor HTTP y acceso
lib/             horarios, reglas, motor y adaptador de Windows
public/          interfaz (HTML, CSS y JavaScript sin frameworks)
extension/       extensión para Chrome y Edge
scripts/         ayudantes de PowerShell
test/            pruebas
```

Las ideas, errores y mejoras son bienvenidos en *Issues*. Lo más útil ahora: **resultados de la instalación real** en distintos equipos.

### Ideas para próximas versiones

- [ ] Pantalla de diagnóstico del servicio
- [ ] Límite de tiempo por aplicación
- [ ] HTTPS
- [ ] Copia de seguridad y restauración de perfiles
- [ ] Accesorios para los personajes

## Créditos y licencias

- Código: [MIT](LICENSE).
- Fuentes Plus Jakarta Sans y Nunito: SIL Open Font License, en `public/fuentes`.
- Código QR: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), de Kazuhiko Arase (MIT).
- Listas de bloqueo (se descargan aparte): [StevenBlack/hosts](https://github.com/StevenBlack/hosts) (MIT).
