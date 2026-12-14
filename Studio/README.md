# OpenMU Studio

[Versión en español abajo](#versión-en-español)

Admin panel for OpenMU Season 6 Episode 3. Built on the work of sven-n, MUnique and every contributor to [OpenMU](https://github.com/MUnique/OpenMU); its MIT license is kept with the components that come from OpenMU.

## Highlights

- In **Game catalog → Items**, the diagnosis shows saved NPC offers, explicit Drops, Boxes per variant, Ancient Sets and related Recipes. Open the exact shop or follow each Box variant to its saved sources. **By source** opens the reverse catalog, with paged results and a variant filter. The chance per opening, kill or eligible event appears when the data and the engine allow computing the full roll.
- In **Accounts → Equipment & Inventory → Ancient Sets**, pick a Set to see its equipped pieces, the copies found elsewhere and the missing pieces. The view says when data from a storage is missing.
- In **Guilds and Rankings → Guilds**, open the Guild and pick the successor in their row. Studio shows both roles before you confirm. The successor needs Level 100, both players must be offline and the Guild must be unloaded in OpenMU. The transfer is recorded in the **Audit**.

## How it is built

The `console/` folder holds Studio. The old classic panel was retired: its address opens Studio. The panel server runs on Bun and the interface is served straight from HTML, JavaScript and CSS files. Studio opens at `http://127.0.0.1:8091/studio/` and uses OpenMU features at `127.0.0.1:8090`.

Studio's admin contracts live in the OpenMU patch, on top of MUnique base `83a0d956f19e1d87a384312e5bf92279c0daada1`. The release `manifest.json` names the exact revision. [Installing from a clean copy](docs/local-setup.en.md) covers the dependencies of both processes, the test data and the example configuration.

The release includes self-contained tests for Shops, optional resources, Recipes, Guilds, Events and Spawn terrain. From the Studio folder, run `bun test ./console`. Game art can be added from your own installation: [resources](docs/resources.md).

Private data Studio uses and the examples it ships: [local data and security](docs/privacy.md).

To install from the release, follow [Installing Studio locally](docs/local-setup.en.md). The manifest pins the revisions and the tree that results from applying the OpenMU patch. Studio is released under the [MIT license](LICENSE); the [OpenMU license](licenses/OpenMU-MIT.txt) comes with the components taken from OpenMU.

---

## Versión en español

Panel de administración para OpenMU Season 6 Episode 3. Basado en el trabajo de sven-n, MUnique y todos los colaboradores de [OpenMU](https://github.com/MUnique/OpenMU). Su licencia MIT se conserva con los componentes que proceden de OpenMU.

### Funciones destacadas

- En **Catálogo del juego → Items**, el diagnóstico muestra ofertas guardadas de NPC, Drops explícitos, cajas por variante, Ancient Sets y Recipes relacionadas. Abre la tienda exacta o sigue cada variante de Box hasta sus fuentes guardadas. **Por fuente** abre el catálogo inverso, con resultados paginados y filtro de variante. Se muestra la probabilidad por apertura, kill o evento elegible cuando los datos y el motor permiten calcular la tirada completa.
- En **Cuentas → Equipment & Inventory → Ancient Sets**, selecciona un Set para ver sus piezas equipadas, las copias localizadas y las piezas pendientes. La vista indica cuándo faltan datos de algún almacén.
- En **Guilds y Rankings → Guilds**, abre la Guild y elige al sucesor en su fila. Studio muestra ambos cargos antes de confirmar. El sucesor debe tener Level 100, ambos participantes deben estar desconectados y la Guild debe estar descargada en OpenMU. La transferencia se registra en **Auditoría**.

### Cómo está hecho

El directorio `console/` contiene Studio. El antiguo panel clásico se retiró: su dirección abre Studio. El servidor del panel usa Bun y la interfaz se sirve directamente desde archivos HTML, JavaScript y CSS. Studio abre en `http://127.0.0.1:8091/studio/` y utiliza funciones de OpenMU en `127.0.0.1:8090`.

Los contratos administrativos de Studio están en el parche de OpenMU, sobre la base de MUnique `83a0d956f19e1d87a384312e5bf92279c0daada1`. El `manifest.json` de la entrega identifica la revisión exacta. El [arranque desde una copia limpia](docs/local-setup.md) documenta las dependencias de ambos procesos, los datos de prueba y la configuración de ejemplo.

La entrega incluye pruebas autocontenidas de Tiendas, recursos opcionales, Recipes, Guilds, Eventos y terreno de Spawns. Desde la carpeta de Studio, ejecuta `bun test ./console`. El arte del juego se puede agregar desde tu propia instalación: [recursos](docs/resources.md#versión-en-español).

Qué datos privados usa Studio y qué ejemplos incluye: [datos locales y seguridad](docs/privacy.md#versión-en-español).

Para instalar desde la entrega, sigue el [arranque local](docs/local-setup.md). El manifiesto fija las revisiones y el árbol resultante de aplicar el parche de OpenMU. Studio se distribuye con [licencia MIT](LICENSE); la [licencia de OpenMU](licenses/OpenMU-MIT.txt) acompaña los componentes que proceden de OpenMU.
