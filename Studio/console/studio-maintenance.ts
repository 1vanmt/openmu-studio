import {createWorldBridge,WorldAccessError} from './world-bridge';

const versionPattern=/^\d{1,9}(?:\.\d{1,9}){1,3}$/;
const updateKey=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const maximumRows=100;
const positive=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
const date=(value:unknown):value is string=>typeof value==='string'&&value.length<=40&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value));
const text=(value:unknown,maximum:number):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=maximum;
const key=(value:unknown):value is string=>typeof value==='string'&&updateKey.test(value);
const diagnosticFailure=()=>new WorldAccessError('OpenMU no confirmó el diagnóstico.',503);

function readDependency(row:any){
 if(!key(row?.key)||!(row.name===null||text(row.name,240))
   ||!(row.minimumVersion===null||positive(row.minimumVersion))||!(row.installedVersion===null||positive(row.installedVersion)))throw diagnosticFailure();
 return {key:row.key.toLowerCase(),name:row.name,minimumVersion:row.minimumVersion,installedVersion:row.installedVersion};
}

function readUpdate(row:any){
 if(!key(row?.key)||!text(row.name,240)||!text(row.description,6000)||typeof row.isMandatory!=='boolean'
   ||!positive(row.version)||!date(row.updatedAt)||!Array.isArray(row.dependencies)||row.dependencies.length>maximumRows
   ||!(row.installedVersion===null&&row.installedAt===null||positive(row.installedVersion)&&row.installedVersion<row.version&&date(row.installedAt)))throw diagnosticFailure();
 const dependencies=row.dependencies.map(readDependency);
 const id=row.key.toLowerCase();
 if(dependencies.some(dependency=>dependency.key===id))throw diagnosticFailure();
 return {key:id,name:row.name,description:row.description,isMandatory:row.isMandatory,
  version:row.version,updatedAt:row.updatedAt,installedVersion:row.installedVersion,installedAt:row.installedAt,dependencies};
}

export async function studioMaintenance(request:Request,query:URLSearchParams,fetcher:typeof fetch=fetch){
 if(query.size!==0)throw new WorldAccessError('El diagnóstico de OpenMU no admite filtros.',400);
 const {invoke}=createWorldBridge(request,fetcher);
 const {version,databaseReachable,pendingConfigurationUpdates,configurationUpdates}=await invoke('maintenance_read');
 if(!(version===null||typeof version==='string'&&versionPattern.test(version))||typeof databaseReachable!=='boolean')throw diagnosticFailure();
 if(!databaseReachable){
  if(pendingConfigurationUpdates!==null||configurationUpdates!==null)throw diagnosticFailure();
  return {version,databaseReachable,pendingConfigurationUpdates:null,configurationUpdates:null};
 }

 if(!Number.isSafeInteger(pendingConfigurationUpdates)||pendingConfigurationUpdates<0||!Array.isArray(configurationUpdates)
   ||configurationUpdates.length!==Math.min(pendingConfigurationUpdates,maximumRows))throw diagnosticFailure();
 const items=configurationUpdates.map(readUpdate);
 if(new Set(items.map(item=>item.key)).size!==items.length)throw diagnosticFailure();
 return {version,databaseReachable,pendingConfigurationUpdates,configurationUpdates:items};
}
