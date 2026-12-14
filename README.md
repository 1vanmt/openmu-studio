# OpenMU Studio

Panel local de administración para OpenMU Season 6 Episode 3, pensado para el día a día de un administrador. Cada cambio se revisa antes de aplicarse, se confirma y queda en la Auditoría.

**Qué incluye**

- **Día a día:** Inicio con el estado de los servidores, Operación (arrancar y detener servidores, anuncios a todos los canales), Cuentas y personajes (Equipment, Inventory, Vault, Stats, Skills, baneos, desconexión, datos de cuenta), Actividad, Auditoría, Registros del servidor (seguir en vivo, descargar) y Administradores del panel.
- **Jugadores:** Compensación masiva de Zen o Items, Guilds y Rankings (miembros, cargos, alianzas, rivalidades, disolver), Castle Siege y Economía (Zen y Jewels en el tiempo, «¿quién tiene este Item?»).
- **Mundo y reglas:** Rates, Drops, Spawns y Monsters, Reglas del juego, Catálogo del juego, Tiendas NPC, Cash Shop, Plugins e Historial.

- [Instalación desde cero](Studio/docs/local-setup.md) ([English](Studio/docs/local-setup.en.md))
- [Código del panel y pruebas](Studio/README.md)
- [Recursos de entrega y recursos opcionales](Studio/docs/resources.md)
- [Datos locales y privacidad](Studio/docs/privacy.md)

Studio necesita OpenMU compilado con el parche `OpenMU/studio-openmu.patch` sobre la base de MUnique indicada en `manifest.json`; OpenMU sin el parche solo ofrece una parte pequeña de lo que Studio usa. El manifiesto fija la versión de Studio, la base de MUnique y el árbol exacto que resulta de aplicar el parche.

## Licencias

- Studio: [MIT](LICENSE) (copia en `Studio/LICENSE` para la entrega).
- OpenMU, y por tanto el parche del servidor, es obra de MUnique, sven-n y sus colaboradores, también bajo MIT: [OpenMU/LICENSE](OpenMU/LICENSE).
- La fuente Cinzel: [SIL Open Font License](Studio/licenses/Cinzel-OFL.txt).
- No se incluye arte del cliente del juego; cada instalación puede añadir el suyo.

## English

OpenMU Studio is a local admin panel for OpenMU Season 6 Episode 3 for day-to-day game mastering. Every change is reviewed, confirmed and recorded in the Audit log.

- **Day to day:** Home with server status, Operations (start and stop servers, announcements to every channel), Accounts and characters (Equipment, Inventory, Vault, Stats, Skills, bans, disconnect, account details), Activity, Audit, Server logs (follow live, download) and panel Admin users.
- **Players:** mass Zen or Item Compensation, Guilds and Rankings (members, roles, alliances, rivalries, disband), Castle Siege and Economy (Zen and Jewels over time, "who has this Item?").
- **World and rules:** Rates, Drops, Spawns and Monsters, Game rules, Game catalog, NPC Shops, Cash Shop, Plugins and History.

Studio needs OpenMU built with `OpenMU/studio-openmu.patch` on top of the MUnique base named in `manifest.json`. Setup: [Studio/docs/local-setup.en.md](Studio/docs/local-setup.en.md).

Studio is MIT licensed ([LICENSE](LICENSE)). OpenMU is developed by MUnique, sven-n and contributors under the MIT license ([OpenMU/LICENSE](OpenMU/LICENSE)). Game client art is not included.
