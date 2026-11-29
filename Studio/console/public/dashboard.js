const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
const finite=(value,integer=false)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&(!integer||Number.isSafeInteger(value))?value:null;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z)?$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value.slice(0,10)?value:null;
const when=value=>value?new Date(value).toLocaleString('es-PE'):'Fecha no disponible';
const number=value=>value===null?'Sin dato':new Intl.NumberFormat('es-PE',{maximumFractionDigits:4}).format(value);
const serviceNames=[['game','Mundo MU'],['proxy','Conexión del navegador'],['client','Cliente web'],['console','Panel local'],['database','Guardado de personajes']];

export function dashboardModel(maintenance,profile,accounts) {
  const local=record(maintenance),world=record(record(profile).live),accountPage=record(accounts);
  const listed=Array.isArray(local.services)?local.services:[],checkedAt=date(local.checkedAt);
  const services=serviceNames.map(([id,label])=>{
    const matches=listed.filter(item=>record(item).id===id);
    const status=checkedAt&&matches.length===1&&['running','stopped','unknown'].includes(matches[0].status)?matches[0].status:'unknown';
    return {id,label,status};
  });
  const backups=Array.isArray(local.backups)?local.backups.slice(0,1000).map(record).filter(item=>date(item.createdAt)).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)):[];
  const restore=record(local.restoreVerification),restoreDate=date(restore.checkedAt);
  const liveDate=date(world.checkedAt),liveAvailable=liveDate&&['available','partial'].includes(world.status);
  return {
    checkedAt,services,accounts:finite(accountPage.total,true),
    running:services.filter(service=>service.status==='running').length,
    unknown:services.some(service=>service.status==='unknown'),
    latestBackup:backups.length?date(backups[0].createdAt):null,
    backupCount:checkedAt&&Array.isArray(local.backups)?local.backups.length:null,
    restoreStatus:restoreDate&&['verified','failed'].includes(restore.status)?restore.status:'unknown',restoreDate,
    ratesDate:liveAvailable?liveDate:null,
    experienceRate:liveAvailable?finite(world.experienceRate):null,
    masterExperienceRate:liveAvailable?finite(world.masterExperienceRate):null,
    levelCap:liveAvailable?finite(world.maximumLevel,true):null,
    masterLevelCap:liveAvailable?finite(world.maximumMasterLevel,true):null,
    partySize:liveAvailable?finite(world.maximumPartySize,true):null,
  };
}

export function renderDashboard(model,failed=[]) {
  const status={running:'En ejecución',stopped:'Detenido',unknown:'Sin confirmar'};
  const restore={verified:'Restauración comprobada',failed:'Revisar restauración',unknown:'Sin prueba fechada'};
  const rate=value=>value===null?'Sin dato':number(value)+'x';
  const metric=(label,value,note,symbol)=>'<article class="home-metric"><span class="metric-symbol" aria-hidden="true">'+symbol+'</span><div><p>'+label+'</p><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div></article>';
  const cells=[['EXP global',rate(model.experienceRate)],['Master EXP',rate(model.masterExperienceRate)],['Max Level',number(model.levelCap)],['Max Master',number(model.masterLevelCap)],['Party',number(model.partySize)]];
  return (failed.length?'<div class="dashboard-notice" role="status">Parte de la información no está disponible. Los datos que faltan se muestran sin confirmar; puedes volver a actualizar.</div>':'')+
    '<div class="home-metrics">'+
    metric('Servicios locales',model.unknown?'Sin confirmar':model.running+' de '+model.services.length,model.unknown?'Hay lecturas pendientes':model.running===model.services.length?'Disponibles en esta consulta':'Algún servicio está detenido','◈')+
    metric('Cuentas',number(model.accounts),'Todas las cuentas del mundo','♙')+
    metric('Último respaldo',model.latestBackup?new Date(model.latestBackup).toLocaleDateString('es-PE'):'Sin dato',model.latestBackup?'Guardado el '+when(model.latestBackup):'Consulta Mundo para revisar','↺')+'</div>'+
    '<div class="home-detail-grid"><section class="panel home-services"><div class="panel-heading"><div><p class="eyebrow">EN ESTA COMPUTADORA</p><h2>Tu mundo, de un vistazo</h2></div><span class="badge">Server 0</span></div><div class="service-list">'+
    model.services.map(service=>'<div class="service-row"><div><strong>'+esc(service.label)+'</strong></div><span class="service-status service-'+service.status+'"><span aria-hidden="true">●</span> '+status[service.status]+'</span></div>').join('')+
    '</div><p class="small muted">Consulta: '+esc(when(model.checkedAt))+'. La disponibilidad no confirma una partida completa.</p><button type="button" class="text-button home-link" data-home-view="world">Ver mundo y respaldos →</button></section>'+
    '<section class="panel home-recovery"><p class="eyebrow">CUIDA TU PROGRESO</p><h2>Guardado y recuperación</h2><div class="recovery-seal" aria-hidden="true">♧</div><strong>'+restore[model.restoreStatus]+'</strong><p class="small muted">'+(model.restoreDate?'Comprobación: '+esc(when(model.restoreDate))+'.':'No se recibió una comprobación de restauración con fecha.')+'</p><p class="small muted">Tener un respaldo y haberlo restaurado son comprobaciones distintas. Aquí no se restaura ni modifica la partida.</p><span class="badge">'+esc(number(model.backupCount))+' respaldos consultados</span></section>'+
    '<section class="panel home-rates"><div class="panel-heading"><div><p class="eyebrow">REGLAS GUARDADAS</p><h2>El ritmo de tu aventura</h2></div><a class="text-link" href="/guide/#sources">Consultar la guía →</a></div><div class="home-rate-grid">'+cells.map(([name,value])=>'<div><small>'+name+'</small><strong>'+esc(value)+'</strong></div>').join('')+'</div><p class="small muted">Consulta: '+esc(when(model.ratesDate))+'. El multiplicador del canal no está incluido. No mide la EXP de combate.</p></section></div>';
}

export function createDashboard({root,api,onNavigate=()=>{}}) {
  let generation=0;
  root.addEventListener('click',event=>{
    const view=event.target.closest?.('[data-home-view]')?.dataset.homeView;
    if(['characters','world','history'].includes(view))onNavigate(view);
  });
  return {
    async load() {
      const request=++generation;
      root.setAttribute('aria-busy','true');
      root.innerHTML='<p class="loading" role="status">Consultando tu mundo…</p>';
      const paths=['maintenance','world-profile','accounts?q=&offset=0'];
      const replies=await Promise.allSettled(paths.map(path=>Promise.resolve().then(()=>api(path))));
      if(request!==generation)return;
      const values=replies.map(result=>result.status==='fulfilled'?result.value:null);
      root.innerHTML=renderDashboard(dashboardModel(...values),replies.filter(result=>result.status==='rejected'));
      root.setAttribute('aria-busy','false');
    },
    invalidate(){generation++;root.innerHTML='';root.setAttribute('aria-busy','false');},
  };
}