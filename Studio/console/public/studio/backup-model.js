// Pure helpers for the Backups panel: what can be exported, where copies come from, and why the recovery drill may be off.
export const exportKinds=[
 {id:'accounts',es:'Exportar copia con cuentas',en:'Export backup with accounts'},
 {id:'no-accounts',es:'Exportar copia sin cuentas',en:'Export backup without accounts'},
 {id:'snapshot',es:'Exportar snapshot',en:'Export snapshot'},
];

export function backupPanelModel(services){
 const drillAvailable=services?.recoveryDrill?.available===true;
 const localCount=Array.isArray(services?.backups)?services.backups.length:0;
 return {
  localCount,drillAvailable,
  sourceEs:'Las copias salen de OpenMU: la copia (zip de JSON) se restaura desde Setup, el snapshot solo en una base con el mismo esquema. Studio no guarda copias propias; guarda el archivo descargado en un lugar seguro. '
   +(localCount?'Abajo también se listan los archivos .dump locales que existen en state/backups.':'No hay archivos .dump locales en state/backups (es normal en instalaciones nuevas).'),
  sourceEn:'Copies come from OpenMU: the backup (zip of JSON) is restored from Setup, the snapshot only into a database with the same schema. Studio keeps no copies of its own; store the downloaded file somewhere safe. '
   +(localCount?'Local .dump files found in state/backups are also listed below.':'No local .dump files in state/backups (normal for new installations).'),
  drillEs:'El ensayo de recuperación necesita PostgreSQL portátil en runtime/postgresql, que esta instalación no tiene. Para restaurar usa Setup en OpenMU.',
  drillEn:'The recovery drill needs portable PostgreSQL in runtime/postgresql, which this installation does not have. To restore, use Setup in OpenMU.',
 };
}

export function exportKind(id){return exportKinds.find(kind=>kind.id===id)??null;}

/** Message for a failed export start, from the HTTP status and the bilingual text the server sent. */
export function exportFailure(status,body,language){
 const text=language==='en'&&typeof body?.errorEn==='string'?body.errorEn:typeof body?.error==='string'?body.error:null;
 if(text)return text;
 if(status===428||status===401)return language==='en'?'Sign in to OpenMU as Administrator to export backups.':'Inicia sesión como Administrator en OpenMU para exportar copias.';
 if(status===403)return language==='en'?'Only an OpenMU Administrator can export backups.':'Solo un Administrator de OpenMU puede exportar copias.';
 if(status===503)return language==='en'?'OpenMU is not responding.':'OpenMU no responde.';
 return language==='en'?'The export could not start.':'No se pudo iniciar la exportación.';
}
