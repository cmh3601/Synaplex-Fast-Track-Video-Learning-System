<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>Lee tus vídeos. Encuentra la frase exacta. Conserva lo importante.</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.zh-TW.md">繁體中文</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.ko.md">한국어</a> |
  <b>Español</b> |
  <a href="README.fr.md">Français</a> |
  <a href="README.de.md">Deutsch</a>
</p>

![Espacio de trabajo de Synaplex con un vídeo, su eje de voz y una transcripción bilingüe](../images/workbench.png)

Las charlas y clases largas son difíciles de hojear y aún más de buscar. Synaplex es un espacio de estudio personal que las convierte en texto que puedes leer, buscar e interrogar, con cada frase enlazada a su momento en el vídeo. Funciona en tu propio ordenador, usa tu propia clave de la API de Gemini y no necesita cuentas. El programa en sí no usa paquetes de terceros.

> **Versión preliminar.** Desarrollada en macOS, con aplicaciones para Mac y Windows. La interfaz, las guías y las respuestas están en **inglés y chino tradicional**; puedes cambiar de idioma cuando quieras en la barra superior, en los ajustes o en el menú de la aplicación. Las transcripciones conservan el idioma original y los subtítulos se pueden traducir al chino tradicional, inglés, japonés o coreano.

## Qué puedes hacer

| | |
|---|---|
| **Leer en lugar de mirar** | Una vista de lectura a página completa une la transcripción en capítulos y párrafos, con tus notas en su sitio. Se puede guardar como PDF. |
| **Ver la estructura** | Resumen, capítulos, ideas clave y términos, cada uno con un tiempo en el que puedes hacer clic y marcado en el eje de voz. |
| **Buscar en todo** | Busca a la vez en transcripciones, traducciones, notas e ideas clave. Varias palabras pueden estar repartidas en frases vecinas. |
| **Preguntar con pruebas** | Pregunta sobre un vídeo y recibe respuestas que citan el minuto. Adjunta el fotograma actual cuando la imagen importe. |
| **Estudiar frase a frase** | Repite una frase, amplía el tramo, avanza línea a línea y cambia la velocidad, todo con el teclado. |
| **Corregir el texto** | Corrige mientras escuchas, sustituye un nombre en todo el texto, une o elimina líneas y deshaz. |
| **Usar tu material** | Archivos locales, vídeos públicos de YouTube, archivos compartidos de Google Drive, enlaces directos y subtítulos SRT o VTT. |

## Capturas

Los vídeos, las transcripciones y las respuestas que aparecen son ejemplos creados para este proyecto. Las capturas muestran la interfaz en inglés.

| Biblioteca | Vista de lectura |
|---|---|
| ![Biblioteca](../images/library.png) | ![Vista de lectura](../images/read.png) |
| **Respuestas con tiempos** | **Añadir un vídeo** |
| ![Respuestas con tiempos](../images/ask.png) | ![Añadir un vídeo](../images/add.png) |

![Buscar en todo](../images/search.png)

## Primeros pasos

Hay tres formas de usar Synaplex. Tienen las mismas funciones y todas se ejecutan en tu propio ordenador.

| Versión | Se abre en | Qué necesitas |
|---|---|---|
| **Aplicación para Windows** | Su propia ventana | Windows 10 u 11 (64 bits). Todo lo demás está incluido. |
| **Aplicación para Mac** | Su propia ventana | macOS 13.5 o posterior con chip de Apple. Todo lo demás está incluido. |
| **Versión web** | Tu navegador, en macOS, Windows o Linux | [Node.js](https://nodejs.org) 24 o posterior y [ffmpeg](https://ffmpeg.org) |

### Aplicación para Windows

Descarga `Synaplex-Setup-<versión>-x64.exe` de la [última versión](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest) y ábrelo. No necesita permisos de administrador e incluye Node.js y ffmpeg. Tu biblioteca está en `%LOCALAPPDATA%\Synaplex\data` y se conserva al actualizar o desinstalar.

> El instalador no tiene firma de código, así que Windows SmartScreen puede mostrar un aviso. Elige **Más información → Ejecutar de todas formas**. Cada cambio se instala y se abre automáticamente en un equipo de pruebas con Windows, pero todavía lo ha usado poca gente en su propio PC. Si algo falla, [abre un issue](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

### Aplicación para Mac

Descarga `Synaplex-Mac-<versión>-arm64.dmg` de la [última versión](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest), ábrelo y arrastra **知萃** a Applications. Incluye Node.js y ffmpeg. Tu biblioteca está en `~/Library/Application Support/Synaplex/data` y se conserva al actualizar o eliminar la aplicación.

> La aplicación no está notarizada por Apple, así que macOS la bloquea la primera vez. Cierra el aviso sin mover la aplicación a la papelera, abre **Ajustes del Sistema → Privacidad y seguridad**, baja hasta el final y elige **Abrir igualmente**. Solo hay que hacerlo una vez. En un Mac con Intel, usa la versión web de abajo.

Si ya usas una aplicación para Mac compilada por ti, ciérrala primero. Copia todo el contenido de la carpeta `data/` del proyecto en la carpeta anterior y luego sustituye la aplicación. Si has conectado un asistente de IA, copia otra vez su comando desde los ajustes.

### Versión web

Inicia Synaplex en un terminal y abre http://localhost:4711 en el navegador. Deja el terminal abierto mientras lo usas; si lo cierras, Synaplex se detiene. No usa Docker.

macOS:

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows: abre PowerShell e instala las herramientas.

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

Cierra PowerShell, vuelve a abrirlo, y descarga e inicia Synaplex.

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux: instala Node.js, ffmpeg y Git con tu gestor de paquetes y ejecuta los mismos tres últimos comandos.

### Primer uso

1. Abre la aplicación o, en la versión web, http://localhost:4711.
2. Ve a **Settings (Ajustes)** y pega una [clave de la API de Gemini](https://aistudio.google.com/apikey). Se comprueba con Google y se guarda en el llavero de macOS o, en Windows, cifrada para tu cuenta de usuario. En Linux se guarda sin cifrar en un archivo de tu carpeta de usuario (`.config/synaplex`).
3. Elige **Add video (Añadir vídeo)** y pega un enlace o suelta un archivo.

Sin clave puedes reproducir vídeos, tomar notas y cargar subtítulos.

## Actualizar

Synaplex busca una versión nueva una vez por semana, y puedes comprobarlo cuando quieras en **Settings → Updates (Ajustes → Actualizaciones)**. No se instala nada hasta que pulses el botón. Hace una copia de la base de datos, prueba la versión nueva con una copia y vuelve a la anterior si no arranca. Tu biblioteca se conserva. Si has modificado el código, no sobrescribe tus cambios.

Las aplicaciones descargadas para Mac y Windows obtienen la versión nueva de GitHub y comprueban que esté intacta. La de Mac la prueba y se sustituye a sí misma. La de Windows se cierra y abre el instalador.

Las versiones anteriores a la 1.2.0 no tienen actualizador. Ejecuta esto una vez en la carpeta de Synaplex y reinícialo:

```bash
git pull
```

## Conectar un asistente de IA

Synaplex incluye un servidor MCP de solo lectura. Claude Code, Codex y Gemini (Antigravity CLI) pueden buscar en tu biblioteca y enlazar al momento exacto. La página de ajustes muestra el comando de cada uno. Los asistentes no pueden cambiar ni borrar nada.

## Teclado

| Tecla | Acción |
|---|---|
| `Space` | Reproducir o pausar |
| `←` `→` | Retroceder o avanzar 5 segundos; con `Shift`, capítulo anterior o siguiente |
| `↑` `↓` | Frase anterior o siguiente |
| `R` | Repetir esta frase; `+` y `-` cambian el tramo |
| `,` `.` | Más lento o más rápido |
| `V` | Bilingüe, original o traducción |
| `N` | Pausar y escribir una nota |
| `E` | Vista de lectura |
| `/` | Buscar en la biblioteca |
| `?` | Mostrar todos los atajos |

## Privacidad y coste

- Tu biblioteca se guarda en tu ordenador: en la carpeta `data/` con la versión web, en `~/Library/Application Support/Synaplex/data` con la aplicación para Mac o en `%LOCALAPPDATA%\Synaplex\data` con la de Windows. Al copiar esa carpeta, copias todo salvo la clave de la API.
- Al analizar un vídeo, Google recibe el audio y una copia comprimida; con YouTube, solo el enlace. Las traducciones y preguntas envían el título y la transcripción, y las preguntas incluyen también la conversación reciente. Las notas y etiquetas nunca se envían a Google.
- Con una clave gratuita de Gemini, Google puede usar lo que envías para mejorar sus productos. Consulta las [condiciones de la API de Gemini](https://ai.google.dev/gemini-api/terms).
- La comprobación semanal solo se conecta a GitHub y no envía nada de tu biblioteca. Puedes desactivarla en los ajustes.
- El uso se cobra a tu propia clave. En una prueba, una clase de 50 minutos tardó unos 90 segundos y usó unos 350 000 tokens con Gemini Helium.
- **No instales Synaplex en un servidor público.** No tiene inicio de sesión y solo acepta conexiones de tu propio ordenador.

La IA puede equivocarse. Haz clic en el tiempo y comprueba la fuente antes de citarla. Usa solo vídeos que tengas derecho a usar.

## Desarrollo

```bash
npm test
```

Las pruebas usan un servidor Gemini simulado: no hace falta clave ni tienen coste. El servidor es Node.js puro, la interfaz es JavaScript puro y no hay paso de compilación. Las notas de diseño están en [docs/DESIGN.md](../DESIGN.md) (chino tradicional).

Para crear el instalador de Windows, consulta [windows/README.md](../../windows/README.md) (chino tradicional).

Para crear la aplicación para Mac desde el código, ejecuta `app/build.sh` (sigue usando esta carpeta) o `app/package.sh` (la versión que se descarga).

## Contribuir

**Las pull requests son bienvenidas. Ayúdame a mejorar el sistema de aprendizaje con vídeo que estoy desarrollando.**

Son muy útiles las traducciones de la interfaz, las pruebas en Windows y Linux y las mejoras en las transcripciones. Empieza por [CONTRIBUTING.md](../../CONTRIBUTING.md).

La aplicación para Windows es obra de [ottolan0728](https://github.com/ottolan0728). ¡Gracias!

## Licencia

[MIT](../../LICENSE). Synaplex es un proyecto independiente y no está afiliado a Google, YouTube, Anthropic ni OpenAI.
