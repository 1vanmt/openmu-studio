import {call} from './mcp';
const fields = 'Name,Group,Number,Width,Height,MaximumItemLevel,IsActive';
export function text(value:any):string {return typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??value?.value?.split('||')[0]??'';}
let loading:Promise<any> | undefined;
export function catalog() {return loading ??= load().catch(error=>{loading=undefined;throw error;});}
async function load() {
  const file = Bun.file(new URL('../state/console-catalog.json',import.meta.url));
  if (await file.exists()) return file.json();
  const items:any[]=[];
  for(let offset=0;;offset+=100) {
    const page=await call('config_query',{type:'ItemDefinition',fields,limit:100,offset});
    items.push(...page.items.filter((i:any)=>i.IsActive).map((i:any)=>({id:i.id,name:text(i.Name)||i.caption,group:i.Group,number:i.Number,width:i.Width,height:i.Height,maxLevel:i.MaximumItemLevel})));
    if(offset+page.items.length>=page.total || !page.items.length)break;
  }
  const maps=await call('config_query',{type:'GameMapDefinition',fields:'Name,Number,IsActive',limit:100});
  const result={items,maps:maps.items.filter((m:any)=>m.IsActive).map((m:any)=>({id:m.id,name:text(m.Name)||m.caption,number:m.Number}))};
  await Bun.write(file,JSON.stringify(result));
  return result;
}
if(import.meta.main){const result=await catalog();console.info(`Catalogo listo: ${result.items.length} objetos y ${result.maps.length} mapas.`);}
