# Recursos visuales y créditos

Studio utiliza HTML, CSS y JavaScript para dibujar las cabeceras, la cuadrícula de Lorencia y los controles de Equipment, Inventory y Vault. El navegador usa las fuentes instaladas en el sistema. Estos elementos funcionan con los archivos del repositorio.

| Vista | Recurso y procedencia |
| --- | --- |
| Tiendas NPC | La cuadrícula avanza 16 casillas por división. Los marcadores muestran los vendedores que devuelve OpenMU. Y aumenta hacia la derecha y X hacia abajo. |
| Catálogo, Equipment, Inventory y Vault | Si encuentra un PNG en `runtime/client/items/`, Studio puede mostrar la miniatura de esa instalación. Si falta, el servidor dibuja un símbolo genérico y la interfaz conserva el nombre del Item. |
| Mapa del panel de personajes | El panel admite imágenes locales en `console/public/maps/<número>.png`. Sin imagen, dibuja la cuadrícula y la posición sobre un lienzo. |
| Terreno de Spawns | OpenMU aporta los indicadores de terreno para el mapa seleccionado cuando los tiene disponibles. Esta lectura es independiente de los minimapas del cliente. |

Las miniaturas, minimapas, ilustraciones del prototipo y archivos del cliente quedan fuera de la distribución. Para usarlos en tu instalación:

- Miniaturas de Items: copia los PNG del cliente a `Studio/runtime/client/items/`.
- Mapas: copia `<número>.png` a `Studio/console/public/maps/`.
- Ilustraciones de cabecera y terreno de Lorencia: crea `Studio/local-art/` con tus imágenes y un `local-art.css` que las use desde `/studio/local-art/<nombre>.jpg`. Studio lo carga si existe y, si no, mantiene los degradados.

Las tres carpetas están en `.gitignore`. Quien incorpore recursos a su instalación debe contar con permiso para ese uso.

OpenMU es obra de MUnique y sus colaboradores. El paquete de integración conserva el aviso MIT de OpenMU junto al parche del servidor. [Texto de la licencia](../licenses/OpenMU-MIT.txt) · [Licencia en la revisión de origen](https://github.com/MUnique/OpenMU/blob/83a0d956f19e1d87a384312e5bf92279c0daada1/LICENSE)
