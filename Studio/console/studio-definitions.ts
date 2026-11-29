import {WorldAccessError} from './world-bridge';
import {definitionRequest,verifyDefinitionResponse} from './public/studio/definitions-model.js';
import {recipeSettingsCommand,verifyRecipeSettingsChange} from './public/studio/recipe-settings-model.js';

/** Accept only known parameters and a matching normalized projection from the native Administrator service. */
export async function readDefinitions(query:URLSearchParams,invoke:(tool:string,args:Record<string,unknown>)=>Promise<unknown>){
 let request;
 try{request=definitionRequest(query);}
 catch{throw new WorldAccessError('Consulta de definiciones inválida.',400);}
 const response=await invoke('definitions_read',request);
 try{return verifyDefinitionResponse(response,request);}
 catch{throw new WorldAccessError('OpenMU no confirmó la definición seleccionada.',503);}
}

/** Check the exact applied or reviewed values before releasing the dispatch receipt. */
export async function editRecipeSettings(command:ReturnType<typeof recipeSettingsCommand>,invoke:(tool:string,args:Record<string,unknown>)=>Promise<unknown>){
 const result=await invoke('definitions_recipe_edit',command);
 try{return verifyRecipeSettingsChange(result,command);}
 catch{throw new WorldAccessError('OpenMU no confirmó la Recipe. Consulta Auditoría antes de repetir.',503);}
}
