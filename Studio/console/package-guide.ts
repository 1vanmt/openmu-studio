import {openMuUrl} from './openmu-endpoint';
/** Editorial inventory, verified against local code. It does not query or change the world. */
export function packageGuide() {
  const advanced = openMuUrl();
  const grid = (type: string) => `${advanced}/edit-config-grid/MUnique.OpenMU.DataModel.Configuration.${type}/`;
  const visibility: Record<string, {visibility: string; reason: string; requires: string[]; location: string}> = {
    helper: {visibility: 'conditional', reason: 'Ajustes en el cliente; su plugin y configuración deben permitir iniciarlo. Activación actual no consultada.', requires: ['Personaje dentro del mundo', 'Módulo y plugin habilitados', 'Zen y Level válidos'], location: 'Cliente web'},
    events: {visibility: 'conditional', reason: 'El horario, ticket, Level y cupo condicionan la entrada. Ver una definición no prueba una partida.', requires: ['Respuesta del servidor', 'Horario y requisitos del evento'], location: 'Cliente web y panel avanzado'},
    party: {visibility: 'conditional', reason: 'Invitar depende del objetivo, liderazgo y cupo. Autoaceptar es una preferencia del cliente.', requires: ['Otro jugador cercano', 'Cupo y permiso de líder'], location: 'Cliente web'},
    follow: {visibility: 'conditional', reason: 'El objetivo debe seguir visible en el mismo mapa; un movimiento manual detiene Follow.', requires: ['Jugador visible', 'Movimiento válido'], location: 'Cliente web'},
    warp: {visibility: 'conditional', reason: 'Favoritos se guardan localmente; el servidor decide si permite cada viaje.', requires: ['Personaje en el mundo', 'Level, Zen y demás requisitos'], location: 'Cliente web y panel avanzado'},
    quests: {visibility: 'conditional', reason: 'Las Quests disponibles dependen de clase, Level, NPC y progreso; no todas se muestran a todos los personajes.', requires: ['Clase y progreso válidos', 'NPC y configuración compatibles'], location: 'Cliente web'},
    items: {visibility: 'editor', reason: 'Hay catálogo administrativo y editor; la consulta integrada para jugadores no se identificó en esta revisión.', requires: ['Sesión del panel avanzado para consultar configuración'], location: 'Panel amigable y panel avanzado'},
    skills: {visibility: 'editor', reason: 'Hay editor y lista de Skills aprendidas. La clave limitada no permite aprender o editar Skills desde el panel amigable.', requires: ['Sesión del panel avanzado', 'Requisitos de clase para usar cada Skill'], location: 'Panel amigable y panel avanzado'},
    recipes: {visibility: 'not_verified', reason: 'La receta se reconoce en Chaos Machine; costo y resultado dependen del servidor. Falta contrastar la receta real.', requires: ['NPC y tipo de mezcla correctos', 'Materiales y Zen'], location: 'Cliente web y panel avanzado'},
    lahap: {visibility: 'conditional', reason: 'El servidor normal exige diálogo con Lahap; agrupar desde Inventory necesita soporte adicional.', requires: ['Lahap abierto', 'Jewels, Zen y espacio'], location: 'Cliente web y panel avanzado'},
  };
  return {
    reviewedAt: '2026-10-31',
    source: 'Revisión del código local',
    message: 'Estas funciones existen en el paquete. Su activación y su prueba dentro del juego se revisan por separado.',
    identity: {
      status: 'Propuesta editorial',
      title: 'Season 6 para disfrutar con amigos',
      description: 'Aventura clásica, progreso comprensible y comodidad para sesiones tranquilas. Primero en tu PC, gratis y sin microtransacciones.',
    },
    features: [
      {id: 'helper', title: 'MU Helper', status: 'Código disponible', description: 'Ataque, buffs, potions, recogida y repair. End abre ajustes; Home inicia o pausa, salvo cambios en Options / Keys.', next: 'Revisar el plugin y probar guardado, consumo de Zen y parada en zona segura.', editor: `${advanced}/plugins`},
      {id: 'events', title: 'Eventos clásicos', status: 'Código disponible; prueba pendiente', description: 'Hay entradas y estados de eventos. El timer de BC, DS y CC consulta al servidor; no garantiza acceso ni premios.', next: 'Comprobar horario, entrada, partida y premio de un evento.', editor: grid('MiniGameDefinition')},
      {id: 'party', title: 'Party y respuesta a invitaciones', status: 'Código disponible', description: 'P abre Party. /re on muestra la solicitud, /re off rechaza y /re auto acepta invitaciones.', next: 'Probar invitación, salida y desconexión con dos jugadores cuando corresponda.', editor: `${advanced}/`},
      {id: 'follow', title: 'Seguir a otro jugador', status: 'Código disponible', description: 'D abre Commands; Follow permite elegir un jugador cercano. El movimiento manual, un ataque o un cast detienen el seguimiento.', next: 'Probar parada manual y pérdida de alcance; no es búsqueda de Party ni viaje entre mapas.', editor: `${advanced}/`},
      {id: 'warp', title: 'Warp con favoritos', status: 'Código disponible', description: 'M abre Move. Las estrellas guardan favoritos en este navegador; se muestran Level y Zen requeridos.', next: 'Verificar recarga y un rechazo por requisitos. Los favoritos actuales se comparten en este navegador.', editor: grid('WarpInfo')},
      {id: 'quests', title: 'Quests y objetivos', status: 'Código disponible', description: 'T abre el log. Hay diálogo con NPC, objetivos y seguimiento de Quests de Season 6.', next: 'Comprobar una Quest con sus requisitos y recompensa, usando progresión normal.', editor: `${advanced}/content-activation`},
      {id: 'items', title: 'Items y Drops', status: 'Editores existentes', description: 'El editor permite consultar definiciones de Items; Drops y tiendas tienen sus propias pantallas.', next: 'Relacionar estos datos en un atlas de consulta. Una probabilidad de grupo no garantiza un objeto.', editor: grid('Items.ItemDefinition')},
      {id: 'skills', title: 'Skills', status: 'Editor existente', description: 'Hay definiciones con requisitos de aprendizaje y uso. Todavía falta unirlas en un atlas para jugadores.', next: 'Comprobar requisitos y procedencia de una Skill sin editar al personaje.', editor: grid('Skill')},
      {id: 'recipes', title: 'Recipes de Chaos Machine', status: 'Código disponible', description: 'La ventana reconoce recetas del cliente y el servidor decide el resultado. Todavía falta un atlas integrado.', next: 'Contrastar una receta, su costo y probabilidad con la configuración del servidor.', editor: `${advanced}/`},
      {id: 'lahap', title: 'Lahap: agrupar Jewels', status: 'Código disponible', description: 'Hay combinación y separación de paquetes de Jewels mediante Lahap. Esto no es un JewelBank de saldo virtual.', next: 'Verificar costos, espacio y guardado antes de probar una operación.', editor: grid('JewelMix')},
    ].map(feature => ({...feature, ...visibility[feature.id]})),
    editors: [
      {title: 'Monstruos y mapas', url: `${advanced}/map-editor`},
      {title: 'Tiendas de NPC', url: `${advanced}/merchants/`},
      {title: 'Drops y premios configurados', url: `${advanced}/edit-item-drops`},
      {title: 'Plugins', url: `${advanced}/plugins`},
    ],
    pending: ['JewelBank de saldo virtual: no se localizó implementación.', 'Party Search: no se localizó un buscador; aceptar invitaciones automáticamente es otra función.'],
    visibilityGuide: [
      {title: 'Según estado del personaje', reason: 'Las operaciones online y offline tienen condiciones distintas. Master Skills exige clase Master; las clases evolucionadas no se crean directamente.'},
      {title: 'Según configuración', reason: 'El módulo del cliente puede estar excluido por el mundo. Reset jugable figura desactivado en la revisión guardada; el contador Resets es independiente.'},
      {title: 'Según permisos', reason: 'El panel amigable usa una lista limitada de operaciones. Que un editor exista en el panel avanzado no lo convierte en una acción del panel amigable.'},
      {title: 'Según versión y prueba', reason: 'Esta guía revisa principalmente el cliente web Season 6. El código disponible no certifica la misma pantalla en MuMain ni una prueba jugable completada.'},
    ],
  };
}
