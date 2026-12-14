# Visual resources and credits

[Versión en español abajo](#versión-en-español)

Studio draws its headers, the Lorencia grid and the Equipment, Inventory and Vault controls with HTML, CSS and JavaScript. The browser uses the fonts installed on the system. All of this works with the files in the repository.

| View | Resource and origin |
| --- | --- |
| NPC Shops | The grid steps 16 tiles per division. Markers show the merchants OpenMU returns. Y grows to the right and X grows downwards. |
| Catalog, Equipment, Inventory and Vault | If Studio finds a PNG in `runtime/client/items/`, it can show that installation's thumbnail. Otherwise Studio draws its own icon for that kind of Item (sword, helm, wings, jewel…) and keeps the Item name. |
| Studio maps | Studio accepts local images in `console/public/maps/<number>.png`. Without one, it draws the grid and the position on a canvas. |
| Spawn terrain | OpenMU provides the terrain flags for the selected map when it has them. This is independent of the client minimaps. |

Thumbnails, minimaps, prototype illustrations and client files are not part of the release. To use them in your installation:

- Item thumbnails: copy the client PNGs to `Studio/runtime/client/items/`.
- Maps: copy `<number>.png` to `Studio/console/public/maps/`.
- Header illustrations and Lorencia terrain: create `Studio/local-art/` with your images and a `local-art.css` that uses them from `/studio/local-art/<name>.jpg`. Studio loads it when it exists and otherwise keeps the gradients.

All three folders are in `.gitignore`. Anyone adding resources to their installation must have permission for that use.

OpenMU is the work of MUnique and its contributors. The integration package keeps OpenMU's MIT notice next to the server patch. [License text](../licenses/OpenMU-MIT.txt) · [License at the source revision](https://github.com/MUnique/OpenMU/blob/83a0d956f19e1d87a384312e5bf92279c0daada1/LICENSE)

---

## Versión en español

Studio utiliza HTML, CSS y JavaScript para dibujar las cabeceras, la cuadrícula de Lorencia y los controles de Equipment, Inventory y Vault. El navegador usa las fuentes instaladas en el sistema. Estos elementos funcionan con los archivos del repositorio.

| Vista | Recurso y procedencia |
| --- | --- |
| Tiendas NPC | La cuadrícula avanza 16 casillas por división. Los marcadores muestran los vendedores que devuelve OpenMU. Y aumenta hacia la derecha y X hacia abajo. |
| Catálogo, Equipment, Inventory y Vault | Si encuentra un PNG en `runtime/client/items/`, Studio puede mostrar la miniatura de esa instalación. Si falta, Studio dibuja su propio icono según el tipo de Item (espada, casco, alas, joya…) y conserva el nombre del Item. |
| Mapas de Studio | Studio admite imágenes locales en `console/public/maps/<número>.png`. Sin imagen, dibuja la cuadrícula y la posición sobre un lienzo. |
| Terreno de Spawns | OpenMU aporta los indicadores de terreno para el mapa seleccionado cuando los tiene disponibles. Esta lectura es independiente de los minimapas del cliente. |

Las miniaturas, minimapas, ilustraciones del prototipo y archivos del cliente quedan fuera de la distribución. Para usarlos en tu instalación:

- Miniaturas de Items: copia los PNG del cliente a `Studio/runtime/client/items/`.
- Mapas: copia `<número>.png` a `Studio/console/public/maps/`.
- Ilustraciones de cabecera y terreno de Lorencia: crea `Studio/local-art/` con tus imágenes y un `local-art.css` que las use desde `/studio/local-art/<nombre>.jpg`. Studio lo carga si existe y, si no, mantiene los degradados.

Las tres carpetas están en `.gitignore`. Quien incorpore recursos a su instalación debe contar con permiso para ese uso.

OpenMU es obra de MUnique y sus colaboradores. El paquete de integración conserva el aviso MIT de OpenMU junto al parche del servidor. [Texto de la licencia](../licenses/OpenMU-MIT.txt) · [Licencia en la revisión de origen](https://github.com/MUnique/OpenMU/blob/83a0d956f19e1d87a384312e5bf92279c0daada1/LICENSE)
