# OpenMU Studio

Panel de administración de escritorio para nuestra instalación local de OpenMU Season 6. Basado en el trabajo de sven-n, MUnique y todos los colaboradores de [OpenMU](https://github.com/MUnique/OpenMU). Su licencia MIT se conserva con los componentes que proceden de OpenMU.

## Consultas y operaciones en Studio

- En **Catálogo del juego → Items**, el diagnóstico muestra ofertas guardadas de NPC, Drops explícitos, cajas por variante, Ancient Sets y Recipes relacionadas. Abre la tienda exacta o sigue cada variante de Box hasta sus fuentes guardadas. **Por fuente** abre el catálogo inverso, con resultados paginados y filtro de variante. Se muestra la probabilidad por apertura, kill o evento elegible cuando los datos y el motor permiten calcular la tirada completa.
- En **Cuentas → Equipment & Inventory → Ancient Sets**, selecciona un Set para ver sus piezas equipadas, las copias localizadas y las piezas pendientes. La vista indica cuándo faltan datos de algún almacén.
- En **Comunidad → Guilds**, abre la Guild y elige al sucesor en su fila. Studio muestra ambos cargos antes de confirmar. El sucesor debe tener Level 100 y ambos participantes deben estar desconectados. La Guild debe estar descargada en OpenMU. La transferencia se registra en **Auditoría**.

## Base local

El directorio `console/` contiene Studio. El antiguo panel clásico se retiró: su dirección abre Studio. El servidor del panel usa Bun y la interfaz se sirve directamente desde archivos HTML, JavaScript y CSS. En el despliegue local, Studio abre en `http://127.0.0.1:8091/studio/` y utiliza funciones de OpenMU en `127.0.0.1:8090`.

Los contratos administrativos de Studio están en el fork local de OpenMU, sobre la base de MUnique `83a0d956f19e1d87a384312e5bf92279c0daada1`. El `manifest.json` del paquete identifica la revisión exacta del fork. El [arranque desde una copia limpia](docs/local-setup.md) documenta las dependencias de ambos procesos, los datos de prueba y la configuración de ejemplo.

La entrega incluye pruebas autocontenidas de Tiendas, recursos opcionales, Recipes, Guilds, Eventos y terreno de Spawns. Desde la raíz de Studio, ejecuta `bun test ./console`. Los recursos gráficos del juego se pueden agregar desde tu propia instalación. [Inventario de recursos](docs/resources.md)

Qué datos privados usa Studio y qué ejemplos incluye: [Datos locales](docs/privacy.md)

Para instalar desde la entrega, sigue [Arranque local](docs/local-setup.md). El manifiesto fija las revisiones y el árbol resultante de aplicar el parche de OpenMU. Studio se distribuye con [licencia MIT](LICENSE); la [licencia de OpenMU](licenses/OpenMU-MIT.txt) acompaña los componentes que proceden de OpenMU.
