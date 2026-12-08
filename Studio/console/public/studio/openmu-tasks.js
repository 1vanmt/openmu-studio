// Rare tasks that stay in OpenMU's own panel, with one line on when each is needed.
export const OPENMU_TASKS=[
 ['/servers',['Arrancar o parar servidores','Start or stop servers'],['Canales, Connect Server y reinicios completos.','Channels, Connect Server and full restarts.']],
 ['/castle-siege',['Cambiar Castle Siege','Change Castle Siege'],['Forzar etapa, dueño, impuestos o reiniciar el ciclo. Studio lo muestra en solo lectura.','Force a stage, owner, taxes or reset the cycle. Studio shows it read-only.']],
 ['/config-updates',['Actualizaciones de datos','Data updates'],['Aplicar actualizaciones pendientes de la configuración.','Apply pending configuration updates.']],
 ['/network-analyzer',['Analizador de red','Network analyzer'],['Ver paquetes de una conexión para depurar el cliente.','Inspect a connection’s packets to debug the client.']],
];

export function openMuTasksPanel(language,original,esc){
 const l=(es,en)=>language==='en'?en:es;
 return `<section class="home-panel home-openmu-tasks" aria-labelledby="home-openmu-title"><h2 id="home-openmu-title">${l('Tareas poco frecuentes en OpenMU','Rare tasks in OpenMU')}</h2>
  <p class="muted small">${l('Studio cubre el día a día. Esto se hace en el panel de OpenMU, que se abre en otra pestaña.','Studio covers daily work. These are done in the OpenMU panel, which opens in another tab.')}</p>
  <ul class="home-task-list">${OPENMU_TASKS.map(([path,title,note])=>`<li><a class="plain-link" href="${esc(original+path)}" target="_blank" rel="noopener">${esc(l(...title))} ↗</a><small>${esc(l(...note))}</small></li>`).join('')}</ul></section>`;
}
