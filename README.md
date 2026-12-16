<div align="center">

# OpenMU Studio

**The admin panel your [OpenMU](https://github.com/MUnique/OpenMU) server deserves.**

<sub>Built on top of <a href="https://github.com/MUnique/OpenMU">MUnique/OpenMU</a>, the open source MU Online server by sven-n and contributors. Studio is an independent add-on, not part of the official project.</sub>

Edit any character's Equipment, Inventory and Vault, give Items, Zen and WCoin to your players, run Guilds and Castle Siege, tune Rates and Drops, and audit every change, all from one fast panel built for day-to-day game mastering on **OpenMU Season 6 Episode 3**.

[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)
[![OpenMU Season 6 Ep 3](https://img.shields.io/badge/OpenMU-Season%206%20Ep%203-8a6d3b)](https://github.com/MUnique/OpenMU)
![Runtime: Bun](https://img.shields.io/badge/runtime-Bun-black)
![Runs on Linux and Windows](https://img.shields.io/badge/runs%20on-Linux%20%C2%B7%20Windows-555)
![UI: English and Español](https://img.shields.io/badge/UI-English%20%C2%B7%20Espa%C3%B1ol-4a6fa5)
![Tests: 600+ passing](https://img.shields.io/badge/tests-600%2B%20passing-2ea44f)

🇪🇸 **Studio está completo en español.** [Lee este README en español](#versión-en-español) · [Guía de instalación en español](Studio/docs/local-setup.md).

![Character editor: Equipment, Inventory and Item details with Options, Ancient and Harmony](docs/screenshots/character-editor.png)

<sub>🖼️ <b>About the Item icons:</b> the original MU Online icons belong to Webzen, so they are not shown or shipped here. These screenshots use Studio's own icons. <b>If you copy the icons from your game client, Studio shows your real Items</b> (see <a href="Studio/docs/resources.md">resources</a>).</sub>

</div>

## What you can do

- 🎒 **Edit Equipment, Inventory and Vault** on a real grid: add, move, store or delete Items, with Level, Options, Excellent, Ancient, Harmony and Sockets.
- 🎁 **Give things to players:** Items, Zen, WCoin or Goblin Points to one player or to everyone online, in one reviewed batch.
- 🧙 **Fix characters:** Stats, Skills, rename, unlock classes, rescue to Lorencia, ban or disconnect.
- 🏰 **Run the world:** Guilds, Castle Siege, Rates, Drops, Spawns, Monsters, NPC Shops, Events and Cash Shop.
- 🔎 **Keep control:** live Server logs, Activity, a full Audit and an Economy census ("who has this Item?").

## Why Studio

Running an OpenMU server usually means juggling the original web panel, SQL queries and the game client. Studio puts the daily work in one place and makes it safe:

- 🛡️ **Review, then confirm.** Every change shows exactly what will happen before it is saved. Nothing is written by a single stray click.
- 📜 **Everything is audited.** Each operation lands in the Audit log with who did it, when and the result, next to the operations OpenMU records itself.
- ⚡ **Online or offline.** Studio knows when a player is connected and applies changes the way the server expects, or tells you to wait.
- 🧭 **Find anything fast.** Press `Ctrl K` to jump to any page, account, character or Guild.
- 🔒 **Local by design.** Studio listens on `127.0.0.1` only, signs in with your OpenMU Administrator user and supports two-factor codes.
- 🌐 **Bilingual.** Full English and Spanish interface that keeps the usual MU names (Inventory, Excellent, Ancient, Wings, Vault…).

## Feature tour

### Accounts and characters
Edit Equipment, Inventory and Vault on a real grid: add, move, store or remove Items and set Level, Options, Excellent, Ancient, Harmony and Sockets. Change Stats and Skills, rescue a stuck character to Lorencia, rename, ban, disconnect, unlock classes and fix account details (e-mail, Security Code, Vault Zen and Vault password).

| Inventory ↔ Vault | Account profile |
|---|---|
| ![Move Items between Inventory and Vault](docs/screenshots/vault.png) | ![Account profile with characters, bans and password reset](docs/screenshots/accounts.png) |

### Compensation
Give Zen, Items, WCoin or Goblin Points to many players at once. Paste a list or add everyone online, review the whole batch, and Studio sends one change per character and checks each result.

![Compensation for many players at once](docs/screenshots/compensation.png)

### Guilds and Rankings
Browse the Guild directory, edit the notice, change members and ranks, manage alliances and rivalries, transfer leadership or disband. Minigame rankings sit on the same page.

![Guild directory and Guild administration](docs/screenshots/guilds.png)

### Castle Siege
See the live state of the siege: owner, registered Guilds, taxes, collected tributes and every gate and statue with its defense and regeneration.

![Castle Siege state](docs/screenshots/castle-siege.png)

### World settings
Tune EXP and Zen rates globally or per channel, plus Drops, Spawns, Gates, Warps, NPC Shops, Monsters, Events, Boxes and Kundun, each with a review step before saving.

| Rates | Monsters and NPCs |
|---|---|
| ![World rates](docs/screenshots/world-rates.png) | ![Monsters and NPCs](docs/screenshots/world-monsters.png) |

### Game rules and Game catalog
Read and edit the rules players live with: progression caps, Party, Zen limits, Drops, PvP and Reset. The Game catalog searches every Item, Skill, character class, Option, set, recipe and Jewel mix, and traces where an Item comes from.

| Game rules | Game catalog |
|---|---|
| ![Game rules](docs/screenshots/game-rules.png) | ![Game catalog](docs/screenshots/game-catalog.png) |

### Operations
Start, stop and restart game channels and Connect Servers one by one, send announcements to one channel or all of them, and watch connections and ports.

![Operations: game channels and Connect Servers](docs/screenshots/operations.png)

### Server logs
Read OpenMU logs newest first, filter by level, text and time, follow them live and download a view. Passwords, keys and addresses are hidden automatically.

![Server logs with filters and live follow](docs/screenshots/server-logs.png)

### Activity and Audit
One timeline for Studio and OpenMU changes, plus the full Audit with filters by action, outcome and date, CSV export and the detail of every entry.

| Activity | Audit |
|---|---|
| ![Activity timeline](docs/screenshots/activity.png) | ![OpenMU audit](docs/screenshots/audit.png) |

### NPC Shops and Economy
Arrange each merchant's assortment on a grid with Level, quantity and Options, and follow Zen and Jewels across the whole server with "who has this Item?".

| NPC Shops | Economy |
|---|---|
| ![NPC Shop assortment editor](docs/screenshots/npc-shops.png) | ![Economy census of Zen and Jewels](docs/screenshots/economy.png) |

### And more
- **Cash Shop:** products, prices, sale status, WCoin and Goblin Points.
- **Admin users:** create panel users, change roles and passwords, reset two-factor sign-in and manage API keys.
- **Game data, Plugins and History:** game data reference, active OpenMU plugins and every change Studio made.

### Home, in English or Spanish

| English | Español |
|---|---|
| ![Home in English](docs/screenshots/home.png) | ![Inicio en español](docs/screenshots/home-spanish.png) |

## Quick start

Studio needs **OpenMU built with the Studio patch** (`OpenMU/studio-openmu.patch`) on the MUnique base pinned in [`manifest.json`](manifest.json). Plain OpenMU only offers a small part of what Studio uses.

1. Build and start OpenMU with the patch applied.
2. In the `Studio` folder run `powershell -ExecutionPolicy Bypass -File tools/setup-local.ps1` on Windows, or `sh tools/setup-local.sh` on Linux. It asks for your OpenMU Administrator user without echoing the password.
3. Run `bun run console/server.ts` and open <http://127.0.0.1:8091/studio/>.

Full guide: [English](Studio/docs/local-setup.en.md) · [Español](Studio/docs/local-setup.md).

## Security and privacy

Studio is meant to run on the same PC as your server and listens only on loopback. Read [SECURITY.md](SECURITY.md) and the [privacy notes](Studio/docs/privacy.md) before exposing anything to a network. Never commit `state/local.json`: it holds your local emergency access.

## More documentation

- [Panel code and tests](Studio/README.md)
- [Release resources and optional resources](Studio/docs/resources.md)

## Licenses and credits

- Studio: [MIT](LICENSE).
- [OpenMU](https://github.com/MUnique/OpenMU), and therefore the server patch, is the work of MUnique, sven-n and contributors, also under MIT: [OpenMU/LICENSE](OpenMU/LICENSE).
- Cinzel font: [SIL Open Font License](Studio/licenses/Cinzel-OFL.txt).
- MU Online is a trademark of Webzen. Game client art is **not** included: without it Studio draws its own icon for each kind of Item, and each installation can add the original ones.

---

## Versión en español

**El panel de administración que tu servidor [OpenMU](https://github.com/MUnique/OpenMU) merece.** Studio es un complemento independiente construido sobre [MUnique/OpenMU](https://github.com/MUnique/OpenMU), el servidor open source de MU Online de sven-n y sus colaboradores. Edita personajes, compensa a jugadores, gestiona Guilds y Castle Siege, ajusta Rates y Drops, lee los registros y audita cada cambio desde un solo panel pensado para el día a día de **OpenMU Season 6 Episode 3**. La interfaz está completa en español: cambia de idioma con un clic, arriba a la derecha. Las capturas de arriba muestran cada sección.

> 🖼️ **Sobre los iconos de Items:** los iconos originales de MU Online son de Webzen, así que no se muestran ni se incluyen aquí. Las capturas usan los iconos propios de Studio. **Si copias los iconos de tu cliente del juego, Studio muestra tus Items reales** (ver [recursos](Studio/docs/resources.md#versión-en-español)).

### Qué puedes hacer

- 🎒 **Editar Equipment, Inventory y Vault** sobre una cuadrícula real: añadir, mover, guardar o borrar Items, con Level, Options, Excellent, Ancient, Harmony y Sockets.
- 🎁 **Dar cosas a los jugadores:** Items, Zen, WCoin o Goblin Points a uno o a todos los conectados, en un solo lote revisado.
- 🧙 **Arreglar personajes:** Stats, Skills, renombrar, desbloquear clases, rescatar a Lorencia, banear o desconectar.
- 🏰 **Gestionar el mundo:** Guilds, Castle Siege, Rates, Drops, Spawns, Monsters, Tiendas NPC, Eventos y Cash Shop.
- 🔎 **Tener el control:** registros del servidor en vivo, Actividad, Auditoría completa y censo de Economía («¿quién tiene este Item?»).

### Por qué Studio

Administrar un servidor OpenMU suele significar ir y venir entre el panel web original, consultas SQL y el cliente del juego. Studio reúne el trabajo diario en un solo lugar y lo hace seguro:

- 🛡️ **Revisar y confirmar.** Cada cambio muestra exactamente qué pasará antes de guardarse. Nada se escribe por un clic accidental.
- 📜 **Todo queda auditado.** Cada operación entra en la Auditoría con quién, cuándo y el resultado, junto a las operaciones que registra OpenMU.
- ⚡ **Con el jugador conectado o no.** Studio sabe si el jugador está en línea y aplica el cambio como el servidor lo espera, o te avisa de que esperes.
- 🧭 **Encuentra todo rápido.** Pulsa `Ctrl K` para saltar a cualquier página, cuenta, personaje o Guild.
- 🔒 **Local por diseño.** Studio escucha solo en `127.0.0.1`, entra con tu usuario Administrator de OpenMU y admite códigos de doble factor.
- 🌐 **Bilingüe.** Interfaz completa en inglés y español, con los nombres habituales de MU (Inventory, Excellent, Ancient, Wings, Vault…).

### Recorrido por las funciones

- **Cuentas y personajes:** edita Equipment, Inventory y Vault sobre una cuadrícula real: añade, mueve, guarda o quita Items y ajusta Level, Options, Excellent, Ancient, Harmony y Sockets. Cambia Stats y Skills, rescata a Lorencia a un personaje atascado, renombra, banea, desconecta, desbloquea clases y corrige datos de cuenta (e-mail, Security Code, Zen y contraseña del Vault).
- **Compensación:** da Zen, Items, WCoin o Goblin Points a muchos jugadores a la vez. Pega una lista o añade a todos los conectados, revisa el lote completo y Studio envía un cambio por personaje y comprueba cada resultado.
- **Guilds y Rankings:** directorio de Guilds, aviso, miembros y cargos, alianzas y rivalidades, traspaso de liderazgo o disolución. En la misma página, los rankings de minijuegos.
- **Castle Siege:** estado en vivo del asedio: dueño, Guilds inscritas, impuestos, tributos recaudados y cada puerta y estatua con su defensa y regeneración.
- **Configuración del mundo:** Rates de EXP y Zen globales o por canal, Drops, Spawns, Gates, Warps, Tiendas NPC, Monsters, Eventos, Boxes y Kundun, siempre con revisión antes de guardar.
- **Reglas y Catálogo del juego:** lee y edita las reglas con las que viven los jugadores (límites de progreso, Party, Zen, Drops, PvP y Reset). El catálogo busca cada Item, Skill, clase, Option, set, receta y combinación de Jewels, y rastrea de dónde sale un Item.
- **Operación:** arranca, detén y reinicia canales y Connect Servers uno a uno, envía anuncios a un canal o a todos y vigila conexiones y puertos.
- **Registros del servidor:** registros de OpenMU del más nuevo al más viejo, con filtros por nivel, texto y horas, seguimiento en vivo y descarga. Contraseñas, claves y direcciones se ocultan solas.
- **Actividad y Auditoría:** una línea de tiempo con los cambios de Studio y OpenMU, y la Auditoría completa con filtros por acción, resultado y fecha, exportación CSV y el detalle de cada entrada.
- **Y más:** Economía (censo de solo lectura de Zen y Jewels en todos los personajes y Vaults, con tendencia de 30 días y «¿quién tiene este Item?»), Cash Shop (productos, precios, estado de venta, WCoin y Goblin Points), Administradores (usuarios del panel, roles, contraseñas, doble factor y claves API), Datos del juego, Plugins e Historial.

### Inicio rápido

Studio necesita **OpenMU compilado con el parche de Studio** (`OpenMU/studio-openmu.patch`) sobre la base de MUnique fijada en [`manifest.json`](manifest.json). OpenMU sin el parche solo ofrece una parte pequeña de lo que Studio usa.

1. Compila y arranca OpenMU con el parche aplicado.
2. En la carpeta `Studio` ejecuta `powershell -ExecutionPolicy Bypass -File tools/setup-local.ps1` en Windows, o `sh tools/setup-local.sh` en Linux. Pide tu usuario Administrator de OpenMU sin mostrar la contraseña.
3. Ejecuta `bun run console/server.ts` y abre <http://127.0.0.1:8091/studio/>.

Guía completa: [Español](Studio/docs/local-setup.md) · [English](Studio/docs/local-setup.en.md).

### Seguridad y privacidad

Studio está pensado para correr en la misma PC que tu servidor y escucha solo en loopback. Lee [SECURITY.md](SECURITY.md#versión-en-español) y las [notas de privacidad](Studio/docs/privacy.md#versión-en-español) antes de exponer algo a una red. Nunca subas `state/local.json`: guarda tu acceso local de emergencia.

### Más documentación

- [Código del panel y pruebas](Studio/README.md#versión-en-español)
- [Recursos de la entrega y recursos opcionales](Studio/docs/resources.md#versión-en-español)

### Licencias y créditos

- Studio: [MIT](LICENSE).
- [OpenMU](https://github.com/MUnique/OpenMU), y por tanto el parche del servidor, es obra de MUnique, sven-n y sus colaboradores, también bajo MIT: [OpenMU/LICENSE](OpenMU/LICENSE).
- Fuente Cinzel: [SIL Open Font License](Studio/licenses/Cinzel-OFL.txt).
- MU Online es una marca de Webzen. El arte del cliente del juego **no** se incluye: sin él, Studio dibuja iconos propios por tipo de Item, y cada instalación puede añadir los originales.
