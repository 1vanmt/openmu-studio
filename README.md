<div align="center">

# OpenMU Studio

**The admin panel your OpenMU server deserves.**

Edit characters, compensate players, run Guilds and Castle Siege, tune Rates and Drops, read logs and audit every change, all from one fast panel built for day-to-day game mastering on **OpenMU Season 6 Episode 3**.

[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)
![OpenMU Season 6 Ep 3](https://img.shields.io/badge/OpenMU-Season%206%20Ep%203-8a6d3b)
![Runtime: Bun](https://img.shields.io/badge/runtime-Bun-black)
![UI: English and Español](https://img.shields.io/badge/UI-English%20%C2%B7%20Espa%C3%B1ol-4a6fa5)
![Tests: 605 passing](https://img.shields.io/badge/tests-605%20passing-2ea44f)

🇪🇸 **Studio está completo en español.** Cambia de idioma con un clic, arriba a la derecha. [Guía de instalación en español](Studio/docs/local-setup.md).

![Character editor: Equipment, Inventory and Item details with Options, Ancient and Harmony](docs/screenshots/character-editor.png)

</div>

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

### And more
- **Economy:** a read-only census of Zen and Jewels across every character and Vault, with a 30-day trend and "who has this Item?".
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
2. In the `Studio` folder run `powershell -ExecutionPolicy Bypass -File tools/setup-local.ps1`. It asks for your OpenMU Administrator user without echoing the password.
3. Run `bun run console/server.ts` and open <http://127.0.0.1:8091/studio/>.

Full guide: [English](Studio/docs/local-setup.en.md) · [Español](Studio/docs/local-setup.md).

## Security and privacy

Studio is meant to run on the same PC as your server and listens only on loopback. Read [SECURITY.md](SECURITY.md) and the [privacy notes](Studio/docs/privacy.md) before exposing anything to a network. Never commit `state/local.json`: it holds your local emergency access.

## More documentation

- [Panel code and tests](Studio/README.md)
- [Release resources and optional resources](Studio/docs/resources.md)

## Licenses and credits

- Studio: [MIT](LICENSE).
- OpenMU, and therefore the server patch, is the work of MUnique, sven-n and contributors, also under MIT: [OpenMU/LICENSE](OpenMU/LICENSE).
- Cinzel font: [SIL Open Font License](Studio/licenses/Cinzel-OFL.txt).
- MU Online is a trademark of Webzen. Game client art is **not** included, which is why the screenshots show placeholder Item icons. Each installation can add its own.
