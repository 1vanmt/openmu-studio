# OpenMU Studio

Panel local de administración para OpenMU Season 6 Episode 3.

- [Instalación desde cero](Studio/docs/local-setup.md)
- [Código del panel y pruebas](Studio/README.md)
- [Recursos de entrega y recursos opcionales](Studio/docs/resources.md)
- [Licencia MIT y aviso de OpenMU](OpenMU/LICENSE)

El manifiesto identifica la versión de Studio, la base de MUnique y el árbol exacto de OpenMU que genera el parche. La entrega contiene fuentes y pruebas autocontenidas. Los recursos del cliente se administran desde cada instalación local.

## English

OpenMU Studio is a local admin panel for OpenMU Season 6 Episode 3 that game masters can use day to day: global search, accounts and moderation (timed bans, disconnect), character sheets with Equipment, Inventory and Vault, moving characters to any map point, mass Zen or Item compensation, an Economy view (total Zen and Jewels over time, "who has this Item?" with duplicate warnings), Castle Siege, world settings (Rates, Drops, Spawns, NPC Shops, events), activity history and server health. Every change is previewed, confirmed and journaled.

Studio needs OpenMU built from the patch in `OpenMU/studio-openmu.patch` on top of the MUnique base named in `manifest.json`; stock OpenMU only offers a small part of the tools Studio uses. Setup steps (Spanish): [Studio/docs/local-setup.md](Studio/docs/local-setup.md).

OpenMU is developed by MUnique, sven-n and contributors under the MIT license (`OpenMU/LICENSE`). Game client art is not included.
