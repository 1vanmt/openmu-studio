import {WorldAccessError} from './world-bridge';
import {exactResetIdentity,verifyResetStatus} from './public/studio/character-reset-panel.js';

export async function readCharacterReset(query:URLSearchParams,invoke:(operation:string,args:Record<string,unknown>)=>Promise<unknown>){
 const identity=exactResetIdentity(query);
 if(!identity)throw new WorldAccessError('Elige una cuenta y un personaje válidos para consultar Resets.',400);
 const result=verifyResetStatus(await invoke('studio_character_reset',identity),identity);
 if(!result)throw new WorldAccessError('OpenMU no confirmó los Resets del personaje elegido.',503);
 return result;
}
