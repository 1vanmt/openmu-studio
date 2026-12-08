import {backupPanelModel,exportKinds} from './backup-model.js';
function sizeLabel(bytes,language){
 if(!Number.isSafeInteger(bytes)||bytes<=0)return '—';
 const [value,unit]=bytes>=1048576?[bytes/1048576,'MiB']:bytes>=1024?[bytes/1024,'KiB']:[bytes,'B'];
 return new Intl.NumberFormat(language,{maximumFractionDigits:1}).format(value)+' '+unit;
}

function renderUpdates(diagnostics,loading,{t,esc,dateLabel}){
 if(loading)return '<p role="status">'+t('Consultando actualizaciones…','Loading updates…')+'</p>';
 if(!diagnostics?.configurationUpdates)return '<p>'+t('Consulta el diagnóstico para comprobar el acceso y la conexión.','Check diagnostics for access and connection status.')+'</p>';
 const rows=diagnostics.configurationUpdates;
 if(!rows.length)return '<p>'+t('OpenMU está al día con las actualizaciones de configuración.','OpenMU has no pending configuration updates.')+'</p>';
 const total=diagnostics.pendingConfigurationUpdates;
 const visible=rows.length===total?'':t('Se muestran las primeras '+rows.length+' de '+total+'.','Showing the first '+rows.length+' of '+total+'.');
 return (visible?'<p>'+esc(visible)+'</p>':'')+'<ol class="ops-update-list">'+rows.map(update=>{
  const previous=update.installedVersion===null?'':'v'+update.installedVersion+' → ';
  const updated=t('Publicada','Published')+' '+dateLabel(update.updatedAt);
  const installed=update.installedAt?' · '+t('Versión anterior instalada','Previous version installed')+' '+dateLabel(update.installedAt):'';
  const dependencies=update.dependencies.length
   ?'<dt>'+t('Requiere','Requires')+'</dt><dd>'+update.dependencies.map(dependency=>esc(dependency.name??dependency.key)
    +(dependency.minimumVersion===null?'':' ≥ v'+dependency.minimumVersion)
    +(dependency.installedVersion===null?'':' ('+t('instalada','installed')+' v'+dependency.installedVersion+')')).join('<br>')+'</dd>':'';
  return '<li><div class="ops-update-head"><strong>'+esc(update.name)+'</strong><small>'+esc(previous+'v'+update.version)+' · '
   +(update.isMandatory?t('Obligatoria','Mandatory'):t('Opcional','Optional'))+'</small></div><p>'+esc(update.description)+'</p>'
   +'<small class="muted">'+esc(updated+installed)+'</small>'+(dependencies?'<dl class="ops-update-dependencies">'+dependencies+'</dl>':'')+'</li>';
 }).join('')+'</ol>';
}

function renderBackups(services,loading,{t,esc,dateLabel}){
 if(loading)return '<p role="status">'+t('Consultando copias locales…','Loading local backups…')+'</p>';
 if(!services)return '<p>'+t('No se pudo consultar el inventario local.','Local backup inventory unavailable.')+'</p>';
 const verification=services.restoreVerification;
 const headers=[t('Archivo local','Local file'),t('Fecha','Date'),t('Tamaño','Size'),t('Restauración','Restore')];
 const rows=services.backups.map(backup=>{
  const verified=verification?.status==='verified'&&backup.name===verification.backupName;
  return '<tr><td>'+esc(backup.name)+'</td><td>'+esc(dateLabel(backup.createdAt))+'</td><td>'+esc(sizeLabel(backup.sizeBytes,t('es-PE','en-US')))
   +'</td><td>'+ (verified?t('Verificada','Verified'):t('Sin verificación vigente','No current verification'))+'</td></tr>';
 });
 const table=rows.length?'<div class="ops-table"><table><thead><tr>'+headers.map(label=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'
  +rows.join('')+'</tbody></table></div>':'<p>'+t('No hay copias locales disponibles.','No local backups available.')+'</p>';
 if(verification?.status!=='verified'){
  const note=verification?.reason==='unconfirmed_file'?t('Studio no pudo confirmar que la copia local coincide con la restaurada.','Studio could not confirm that the retained backup matches the restored file.')
   :verification?.reason==='restore_failed'?t('La última prueba de restauración falló.','The last restore check failed.'):t('Aún no hay evidencia de restauración.','Restore evidence is unavailable.');
  return '<p role="status">'+note+'</p>'+table;
 }
 const compare=verification.comparison==='all_saved_rows'
  ?t('Coincidieron los conteos y huellas de todas las filas guardadas.','Counts and hashes matched for every saved row.'):'';
 return '<div class="ops-recovery-evidence"><p>'+esc(verification.backupName)+' · '+esc(dateLabel(verification.checkedAt))+' · '
  +esc(sizeLabel(verification.sizeBytes,t('es-PE','en-US')))+' · '+esc(verification.tableCount)+' '+t('tablas','tables')+'</p>'
  +(compare?'<p>'+esc(compare)+'</p>':'')
  +(verification.cleanupComplete===true?'<p>'+t('La base temporal se eliminó al terminar.','The temporary database was removed after verification.')+'</p>':'')
  +'<dl><dt>SHA-256</dt><dd><code>'+esc(verification.sha256)+'</code></dd></dl></div>'+table;
}

function renderBackupExport(services,{t,esc,exportState}){
 const model=backupPanelModel(services);
 const busy=exportState?.busy===true;
 const buttons=exportKinds.map(kind=>'<button type="button" class="button'+(kind.id==='accounts'?' primary':'')+'" data-action="backup-export" data-kind="'+kind.id+'"'+(busy?' disabled':'')+'>'+esc(t(kind.es,kind.en))+'</button>').join(' ');
 const notice=exportState?.message?'<p role="status" data-backup-export-status>'+esc(exportState.message)+'</p>':'<p role="status" data-backup-export-status hidden></p>';
 return '<div class="ops-backup-export"><p>'+esc(t(model.sourceEs,model.sourceEn))+'</p><p class="ops-backup-buttons">'+buttons+'</p>'+notice+'</div>';
}
function renderRecoveryDrill(services,{t,esc}){
 const model=backupPanelModel(services);
 if(model.drillAvailable)return '<p><a class="button secondary" href="/studio/recovery/">'+t('Abrir ensayo de recuperación','Open recovery drill')+'</a></p>';
 return '<p class="muted" data-recovery-drill="unavailable">'+esc(t(model.drillEs,model.drillEn))+'</p><p><button type="button" class="button secondary" disabled>'+t('Abrir ensayo de recuperación','Open recovery drill')+'</button></p>';
}

export function renderMaintenanceDetails({diagnostics,services,loading,open,exportState},{t,esc,dateLabel,originalAdmin='http://127.0.0.1:8090'}){
 const tools={t,esc,dateLabel};
 const panel=(id,label,content)=>'<details class="ops-panel ops-maintenance-detail" data-maintenance-detail="'+id+'"'+(open[id]?' open':'')+'>'
  +'<summary data-maintenance-summary="'+id+'">'+label+'</summary><div class="ops-maintenance-body">'+content+'</div></details>';
 return '<div class="ops-maintenance-details">'+panel('updates',t('Ver actualizaciones de configuración','Review configuration updates'),renderUpdates(diagnostics,loading,tools))
  +panel('backups',t('Ver copias y evidencia de restauración','Review backups and restore evidence'),renderBackupExport(services,{t,esc,exportState})+renderBackups(services,loading,tools)
   +'<p><a class="plain-link" href="'+originalAdmin+'/setup" target="_blank" rel="noopener">'+t('Restaurar desde Setup en OpenMU ↗','Restore from Setup in OpenMU ↗')+'</a></p>'
   +renderRecoveryDrill(services,tools))+'</div>';
}

