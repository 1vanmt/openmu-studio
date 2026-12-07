import {renderStudioSidebar} from './studio-sidebar.js';
import {bindStudioLanguage,renderStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
import {escapeHistory as escape} from './history-model.js';
import {definitionItemCode,definitionRequest,definitionTypes,definitionsGridPath,labeledItemReference,linkedRecipeTarget,verifyDefinitionResponse} from './definitions-model.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {openRecipeEditor} from './recipe-settings-editor.js';
import {mountRecipePlanner} from './recipe-attempt-planner.js';
import {bindItemIconFallback,itemIconMarkup} from '../item-icons.js';
import {variantName} from '../item-variants.js';

const root=document.querySelector('#definitions-root');
const original='http://'+(location.hostname==='localhost'?'localhost':'127.0.0.1')+':8090';
const t=(es,en)=>studioLanguage(document)==='en'?en:es;
const format=number=>new Intl.NumberFormat(t('es-PE','en-US')).format(number);
const label=key=>t(...definitionTypes[key].name);
const categoryGroups=[
 {name:['Juego','Game'],types:['items','sources','skills','classes']},
 {name:['Equipamiento','Equipment'],types:['options','option-types','sets']},
 {name:['Mezclas','Crafting'],types:['recipes','jewel-mixes']},
];
const linkedParams=new URLSearchParams(location.search);
let initialTarget=linkedCatalogTarget(linkedParams);
const itemQuery=linkedParams.get('item');
const initialCode=!initialTarget&&definitionItemCode(itemQuery)?itemQuery:'';
const state={kind:initialTarget?.kind??'items',text:initialCode,draft:initialCode,npcId:initialTarget?.npcId??'',sourceType:'',offset:0,page:null,owners:[],selected:null,detail:null,working:'',status:0};
let access=null;
let pending;
let recipeReceipt=null;
let renderedPage=null;
const nativeLink=(path,label)=>'<a class="button" href="'+escape(original+path)+'" target="_blank" rel="noopener">'+label+' ↗</a>';
const text=value=>escape(value||t('Sin nombre','Unnamed'));
const numeric=value=>escape(format(value));
const fact=(key,value)=>'<div><dt>'+key+'</dt><dd>'+value+'</dd></div>';
const check=value=>value?t('Sí','Yes'):t('No','No');
const empty=tValue=>tValue?escape(tValue):'—';
const stats=pairs=>'<dl class="definitions-facts">'+pairs.map(([name,value])=>fact(name,value)).join('')+'</dl>';
const well=(name,body)=>'<section class="definitions-section"><h3>'+name+'</h3>'+body+'</section>';
const continuation=(total,shown)=>total>shown?'<p class="muted">'+t('Mostrando','Showing')+' '+numeric(shown)+' / '+numeric(total)+'</p>':'';
const tag=row=>row.active===null?'':'<span class="history-badge'+(row.active?' good':'')+'">'+(row.active?t('Activo','Active'):t('Inactivo','Inactive'))+'</span>';
const yes=(es,en,value)=>[t(es,en),check(value)];
const glyphs={items:'◇',skills:'✦',classes:'◉',options:'⊕','option-types':'☷',sets:'◈','jewel-mixes':'◆',recipes:'⚒'};
const definitionArt=(kind,code)=>itemIconMarkup(kind==='items'?definitionItemCode(code):null,glyphs[kind]);
const itemLink=item=>'<a href="/studio/definitions/?item='+encodeURIComponent(item.code)+'" target="_blank" rel="noopener">'+text(item.name)
 +'<span class="history-visually-hidden"> · '+t('nueva pestaña','new tab')+'</span></a>';

function linkedCatalogTarget(params){
 const keys=['recipeId','itemId','sourceId'].filter(key=>params.has(key));
 if(keys.length!==1)return null;
 const [key]=keys;
 if(key==='recipeId'){
  const recipe=linkedRecipeTarget(params);
  return recipe?{...recipe,kind:'recipes'}:null;
 }
 if([key,'configurationId'].some(name=>params.getAll(name).length!==1))return null;
 const query=new URLSearchParams({configurationId:params.get('configurationId'),kind:key==='itemId'?'items':'sources',id:params.get(key)});
 if(params.has('boxLevel')){
  const level=params.get('boxLevel');
  if(key!=='sourceId'||params.getAll('boxLevel').length!==1||!/^(0|[1-9][0-9]{0,2})$/.test(level)||Number(level)>255)return null;
  query.set('text','level:'+level);
 }
 try{return definitionRequest(query);}catch{return null;}
}

function itemHeading(value,fallback){
 const item=labeledItemReference(value);
 return '<div class="definitions-part-heading">'+itemIconMarkup(item,'◇')
  +'<h4>'+(item?itemLink(item):fallback)+(item?'<small>#'+escape(item.code)+'</small>':'')+'</h4></div>';
}

function renderNames(title,list,{itemChoices=false}={}){
 if(!list.total)return '';
 const names=list.names.map(name=>{
  const item=itemChoices?labeledItemReference(name):null;
  return '<li>'+(item?itemIconMarkup(item)+itemLink(item):text(name))+'</li>';
 });
 return well(title,'<ul class="definitions-tokens">'+names.join('')+'</ul>'+continuation(list.total,list.names.length));
}

function materialOutcome(value){
 switch(value){
  case 'Disappear': return t('Se consume','Consumed');
  case 'StaysAsIs': return t('Se conserva','Kept');
  case 'ChaosWeaponAndFirstWingsDowngradedRandom': return t('Baja de Level y puede perder Skill u Option','Downgraded and may lose Skill or Option');
  case 'ThirdWingsDowngradedRandom': return t('Pierde 2 o 3 Levels y su Option','Loses 2 or 3 Levels and its Option');
  default: return text(value);
 }
}

function levelRange(minimum,maximum){
 return minimum===maximum?'+'+numeric(minimum):'+'+numeric(minimum)+' – +'+numeric(maximum);
}

function renderRecipe(content,canEdit){
 const settings=content.settings;
 const scope={
  'unconfigured':[t('Sin reglas guardadas','No saved rules'),t('OpenMU no tiene reglas de mezcla guardadas para esta Recipe.','OpenMU has no saved crafting rules for this Recipe.')],
  'handler':[t('Handler de OpenMU · Consulta','OpenMU handler · Read only'),t('El servidor aplica reglas propias de esta mezcla. Los valores guardados, si existen, sirven de referencia.','The server applies its own rules for this craft. Any saved values shown are for reference.')],
  'variable':[t('Cálculo variable · Consulta','Variable calculation · Read only'),t('Los materiales y su valor pueden cambiar el cálculo. Aquí se muestran los valores base guardados.','The materials and their value can affect the calculation. These are the saved base values.')],
  'static':[canEdit?t('Zen y probabilidad base editables','Editable base Zen and chance'):t('Reglas guardadas · Consulta','Saved rules · Read only'),
   t('El bono del personaje y el impuesto de Castle Siege pueden cambiar los valores finales.','Character bonuses and Castle Siege tax can affect the final values.')]
 }[content.mode];
 const scopeNotice='<div class="definitions-recipe-scope" data-recipe-mode="'+escape(content.mode)+'"><strong>'+scope[0]+'</strong><p>'+scope[1]+'</p>'
  +(content.handler?'<p class="muted">'+text(content.handler)+'</p>':'')+'</div>';
 if(!settings)return scopeNotice;
 const maximum=settings.maximumSuccessPercent||100;
 const keyValues=stats([
  [t('Zen base','Base Zen'),numeric(settings.money)+' Zen'],
  [t('Probabilidad base guardada','Saved base chance'),numeric(settings.successPercent)+'%']
 ]);
 const resultSelection=settings.resultSelection==='All'?t('Todos los resultados','All results')
  :settings.resultSelection==='Any'?t('Un resultado al azar','One random result'):text(settings.resultSelection);
 const rules=[
  [t('Tope guardado','Saved cap'),settings.maximumSuccessPercent>0?numeric(maximum)+'%':t('Sin tope específico','No specific cap')],
  [t('Mezcla múltiple','Multiple crafts'),check(settings.multipleAllowed)]
 ];
 if(content.mode==='static')rules.push([t('Probabilidad antes del bono','Chance before bonus'),numeric(Math.min(100,settings.successPercent,maximum))+'%']);
 if(settings.moneyPerFinalSuccessPercentage)rules.push([t('Zen por punto de probabilidad final','Zen per point of final success chance'),numeric(settings.moneyPerFinalSuccessPercentage)]);
 const inputs=settings.ingredients.map((row,index)=>{
  const quantity=numeric(row.minimumAmount)+(row.maximumAmount>0&&row.maximumAmount!==row.minimumAmount?'–'+numeric(row.maximumAmount):row.maximumAmount===0?' '+t('o más','or more'):'');
  const level=levelRange(row.minimumItemLevel,row.maximumItemLevel),single=row.choices.total===1;
  const name=single?text(row.choices.names[0]):t('Ingrediente','Ingredient')+' '+numeric(index+1);
  return '<li>'+itemHeading(single?row.choices.names[0]:null,name)+'<p>'+t('Cantidad','Quantity')+' '+quantity+' · Level '+level
   +(row.reference>0?' · '+t('Referencia','Reference')+' '+numeric(row.reference):'')+'</p>'
   +(row.choices.total===0?'<p>'+(content.mode==='handler'?t('Sin lista fija guardada.','No saved fixed list.'):t('Cualquier Item que cumpla el Level y las Options.','Any Item matching the Level and Options.'))+'</p>':single?'':renderNames(t('Items válidos','Eligible Items'),row.choices,{itemChoices:true}))
   +renderNames(t('Options requeridas','Required Options'),row.options)
   +'<dl class="definitions-material-outcomes">'+fact(t('Éxito','Success'),materialOutcome(row.successResult))
   +fact(t('Fallo','Failure'),materialOutcome(row.failResult))+'</dl></li>';
 }).join('');
 const outputs=settings.outputs.map(row=>{
  const references=row.reference>0?settings.ingredients.filter(ingredient=>ingredient.reference===row.reference):[];
  const referenced=references.length>0;
  const matchedItem=references.length===1&&references[0].choices.total===1?references[0].choices.names[0]:null;
  const name=referenced?matchedItem?text(matchedItem):t('Item del material','Ingredient Item'):row.name?text(row.name):t('Sin Item de resultado definido','No result Item defined');
  const details=referenced?t('Referencia','Reference')+' '+numeric(row.reference)+' · '+t('Level añadido','Added Level')+' +'+numeric(row.addLevel)
   :row.reference>0&&settings.ingredientsTotal>settings.ingredients.length?t('Referencia guardada','Saved reference')+' '+numeric(row.reference)
   :row.name?t('Level del resultado','Result Level')+' '+levelRange(row.randomMinimumLevel,row.randomMaximumLevel):'';
  return '<li>'+itemHeading(referenced?matchedItem:row.name,name)+(details?'<p>'+details+'</p>':'')+'</li>';
 }).join('');
 return keyValues+scopeNotice
  +'<div class="definitions-recipe-overview">'+well(t('Materiales','Ingredients'),inputs?'<ol class="definitions-recipe-parts">'+inputs+'</ol>'+continuation(settings.ingredientsTotal,settings.ingredients.length)
  +(content.mode==='handler'?'':'<p class="muted definitions-recipe-hint">'+t('Para Items apilables, la cantidad cuenta por unidades.','For stackable Items, quantities count individual units.')+'</p>'):'<p>'+t('Sin materiales listados.','No ingredients listed.')+'</p>')
  +'<span class="definitions-recipe-arrow" aria-hidden="true">→</span>'
  +well(t('Resultados configurados','Configured results'),'<p class="definitions-result-mode">'+resultSelection+'</p>'
   +(outputs?'<ul class="definitions-recipe-parts">'+outputs+'</ul>'+continuation(settings.outputsTotal,settings.outputs.length):'<p>'+t('Sin Items de resultado listados.','No result Items listed.')+'</p>'))+'</div>'
  +'<details class="definitions-recipe-rules"><summary>'+t('Reglas de cálculo','Calculation rules')+'</summary>'+stats(rules)+'</details>'
  +(content.mode==='static'?'<div data-recipe-planner-slot></div>':'');
}

function renderContent(kind,value,canEdit,diagnostic){
 switch(kind){
  case 'items':
   return stats([[t('Level máximo','Maximum Level'),numeric(value.maximumItemLevel)],[t('Drop Level','Drop Level'),numeric(value.dropLevel)],
    [t('Sockets máximos','Maximum Sockets'),numeric(value.maximumSockets)],[t('Tamaño en Inventory','Inventory footprint'),numeric(value.width)+' × '+numeric(value.height)],['Skill',empty(value.skill)]])
    +diagnostic+renderNames(t('Clases','Classes'),value.classes)+renderNames('Options',value.options)+renderNames('Sets',value.sets);
  case 'skills':
   return stats([[t('Daño base guardado','Saved base damage'),numeric(value.attackDamage)],[t('Alcance','Range'),numeric(value.range)],
    [t('Golpes','Hits'),numeric(value.numberOfHitsPerAttack)],[t('Tipo de daño','Damage type'),empty(value.damageType)],
    [t('Tipo de Skill','Skill type'),empty(value.skillType)],[t('Objetivo','Target'),empty(value.target)]])
    +renderNames(t('Clases permitidas','Qualified classes'),value.classes)+renderNames(t('Requisitos','Requirements'),value.requirements);
  case 'classes':
   return stats([yes('Creación habilitada','Creation enabled',value.canGetCreated),[t('Level para crear','Level to create'),numeric(value.levelRequirementByCreation)],
    yes('Master Class','Master Class',value.isMasterClass),[t('Mapa inicial','Starting map'),empty(value.homeMap)],[t('Siguiente clase','Next class'),empty(value.nextClass)]]);
  case 'options':
   return stats([yes('Adición aleatoria','Randomly added',value.addsRandomly),[t('Probabilidad de adición','Addition chance'),value.addChance===null?'—':numeric(value.addChance*100)+'%'],
    [t('Options máximas por Item','Maximum Options per Item'),numeric(value.maximumOptionsPerItem)]])+renderNames(t('Options posibles','Possible Options'),value.options);
  case 'option-types':
   return stats([yes('Visible','Visible',value.isVisible),[t('Descripción','Description'),empty(value.description)]]);
  case 'sets':
   return stats([[t('Items mínimos','Minimum Items'),numeric(value.minimumItemCount)],['Level',numeric(value.setLevel)],
    yes('Cuenta piezas distintas','Counts distinct pieces',value.countDistinct),yes('Siempre aplica','Always applies',value.alwaysApplies),['Options',empty(value.optionGroup)]])
    +renderNames(t('Piezas','Pieces'),value.items,{itemChoices:true});
  case 'jewel-mixes':
   return stats([[t('Jewel individual','Single Jewel'),empty(value.singleJewel)],[t('Paquete','Bundle'),empty(value.mixedJewel)]]);
  case 'recipes':return renderRecipe(value,canEdit);
  case 'sources':return sourceDetail(value,diagnostic);
  default:return '';
 }
}

function recipeRelation(title,group,configurationId){
 const links=group.rows.map(({recipe,handler})=>{
  const query=new URLSearchParams({configurationId,recipeId:recipe.id,npcId:recipe.owner.id});
  return '<li><a href="/studio/definitions/?'+escape(query.toString())+'">'+text(recipe.name)+'</a>'
   +'<small>'+text(recipe.owner.name)+' · NPC #'+escape(recipe.owner.code)+'</small>'
   +(handler?'<small>'+t('Referencia guardada · Handler','Saved reference · Handler')+'</small>':'')
   +(recipe.active===false?tag(recipe):'')+'</li>';
 });
 return '<section class="definitions-recipe-relation"><h4>'+title+' <span>'+numeric(group.total)+'</span></h4>'
  +(links.length?'<ul>'+links.join('')+'</ul>'+continuation(group.total,links.length)
   :'<p class="muted">'+t('Sin coincidencias explícitas.','No explicit matches.')+'</p>')+'</section>';
}

function renderRelatedRecipes(links,configurationId){
 const heading=t('Recipes por Item','Recipes by Item');
 if(!links)return well(heading,'<p class="muted">'+t('OpenMU debe proporcionar las relaciones guardadas para esta ficha.',
  'OpenMU must provide the saved relationships for this entry.')+'</p>');
 const {coverage,ingredients,outputs,referencedResults}=links;
 const coverageRows=[
  [coverage.recipes,t('Recipes consultadas','Recipes checked')],
  [coverage.handlers,t('con Handler propio','with a custom handler')],
  [coverage.withoutSettings,t('sin configuración simple','without simple settings')],
  [coverage.genericIngredients,t('con ingredientes genéricos','with generic ingredients')],
  [coverage.unresolvedResults,t('con resultados sin Item exacto','with unresolved result items')],
 ];
 return well(heading,
  '<div class="definitions-recipe-relations">'
  +recipeRelation(t('Lo usan como material','Uses as an ingredient'),ingredients,configurationId)
  +recipeRelation(t('Lo crean como resultado','Creates as a result'),outputs,configurationId)
  +recipeRelation(t('Reutilizan el Item de entrada','Reuses the input item'),referencedResults,configurationId)
  +'</div><details class="definitions-recipe-rules"><summary>'+t('Cobertura de los enlaces','Link coverage')+'</summary>'
  +'<p>'+t('Cada enlace usa el Item y la Recipe guardados en esta configuración. El Level, las Options, las reglas genéricas y los Handlers pueden limitar la mezcla.',
   'Each link uses the saved Item and Recipe from this configuration. Level, Options, generic rules and handlers can restrict a mix.')+'</p>'
  +'<ul>'+coverageRows.map(([amount,label])=>'<li>'+numeric(amount)+' '+label+'</li>').join('')+'</ul></details>');
}

const nativeTypePrefix='/edit-config/MUnique.OpenMU.DataModel.Configuration.';
const sourceKinds={
 npc:['Tienda NPC','NPC shop'],monster:['Monster','Monster'],map:['Mapa','Map'],
 quest:['Quest','Quest'],eventReward:['Evento','Event'],box:['Box','Box'],
};
const sourceName=kind=>t(...sourceKinds[kind]);
const catalogHref=(configurationId,key,id,boxLevel=null)=>{
 const params=new URLSearchParams({configurationId,[key]:id});
 if(key==='sourceId'&&boxLevel!==null)params.set('boxLevel',String(boxLevel));
 return '/studio/definitions/?'+params;
};
const catalogSourceLink=(configurationId,id,caption,boxLevel=null)=>'<a href="'+escape(catalogHref(configurationId,'sourceId',id,boxLevel))+'">'+caption+'</a>';

function sourceDetail(value,{configurationId,code}){
 const boxCode=value.sourceKind==='box'?definitionItemCode(code):null;
 const type=sourceName(value.sourceKind);
 const boxLabel=level=>boxCode&&variantName(boxCode,level)
  ||t('Box guardada como Item Level','Box stored as Item Level')+' +'+format(level);
 const chooser=value.variantLevels.length?'<label class="definitions-box-variant">'+t('Variante de Box','Box variant')
  +'<select name="sourceBoxLevel"><option value="">'+t('Todas las variantes','All variants')+'</option>'
  +value.variantLevels.map(level=>'<option value="'+level+'"'+(value.boxLevel===level?' selected':'')+'>'
    +escape(boxLabel(level))+'</option>').join('')+'</select></label>':'';
 const description=value.sourceKind==='npc'
  ?t('Ofertas guardadas del surtido. Su precio y disponibilidad pueden variar en juego.','Saved shop offers. Price and availability can vary in game.')
  :t('Items vinculados por reglas guardadas. La lista no comprueba la disponibilidad durante una partida.',
    'Items linked by saved rules. The list does not verify availability in a live game.');
 const {offset,limit,total}=value.items;
 const rows=value.items.rows.map(row=>{
  const variant=row.boxLevel===null?'':boxLabel(row.boxLevel);
  const resultCode=definitionItemCode(row.code);
  const resultVariant=resultCode&&row.level!==null?variantName(resultCode,row.level):null;
  return '<li><div class="definitions-source-item">'+definitionArt('items',row.code)+'<div><a href="'
   +escape(catalogHref(configurationId,'itemId',row.id))+'">'+text(resultVariant??row.name)+'</a>'
   +'<span class="definitions-source-code">#'+escape(row.code)+'</span>'+inactive(row.active)
   +sourceLine([variant?escape(variant):'',row.level!==null?(resultVariant?t('Guardado como Item Level','Stored as Item Level'):'Item Level')+' +'+numeric(row.level)
    :value.sourceKind==='box'?t('Item Level sin valor fijo','No fixed Item Level'):''])
   +'</div></div></li>';
 });
 const paging=offset||total>limit?'<div class="history-pagination definitions-source-pagination"><span>'
  +(rows.length?numeric(offset+1)+'–'+numeric(offset+rows.length)+' / ': '')+numeric(total)
  +'</span><div><button type="button" class="button" data-source-page="'+Math.max(0,offset-limit)+'"'
  +(offset===0?' disabled':'')+'>'+t('Anterior','Previous')+'</button>'
  +'<button type="button" class="button" data-source-page="'+(offset+limit)+'"'
  +(offset+limit>=total?' disabled':'')+'>'+t('Siguiente','Next')+'</button></div></div>':'';
 return '<section class="definitions-section definitions-source-detail" aria-labelledby="definitions-source-items-title"><p class="definitions-source-scope">'
  +type+(value.boxLevel===null?'':' · '+escape(boxLabel(value.boxLevel)))+'</p><p>'+description+'</p>'+chooser
  +'<h3 id="definitions-source-items-title" tabindex="-1">'+t('Items de esta fuente','Items from this source')+' <span>'
  +numeric(value.items.total)+'</span></h3>'+(rows.length?'<ul>'+rows.join('')+'</ul>'
   :'<p>'+t('Sin Items explícitos en esta consulta.','No explicit Items in this lookup.')+'</p>')
  +paging+(value.unresolvedRules?'<p class="definitions-source-note">'+numeric(value.unresolvedRules)+' '
   +t('reglas sin un resultado de Item comprobable desde la configuración.','rules without an Item result verifiable from the configuration.')+'</p>':'')
  +'</section>';
}
const diagnosticLink=(href,caption)=>'<a href="'+escape(href)+'" target="_blank" rel="noopener">'+caption
 +'<span aria-hidden="true"> ↗</span><span class="history-visually-hidden"> · '+t('nueva pestaña','new tab')+'</span></a>';
const sourceLine=parts=>{const visible=parts.filter(Boolean);return visible.length?'<p>'+visible.join(' · ')+'</p>':'';};
const limitedRows=(key,group,render)=>{
 const count=3;
 const rows=group.rows.map(render);
 const list=items=>'<ul class="item-diagnostic-rows">'+items.join('')+'</ul>';
 return list(rows.slice(0,count))+(rows.length>count
  ?'<details class="item-diagnostic-more" data-item-diagnostic-expand="'+key+'"><summary>'+t('Ver más','Show more')+' ('+numeric(rows.length-count)+')</summary>'+list(rows.slice(count))+'</details>'
  :'')+continuation(group.total,rows.length);
};
const levelBounds=(minimum,maximum)=>{
 if(minimum===null)return maximum===null?'':'≤ '+numeric(maximum);
 if(maximum===null)return '≥ '+numeric(minimum);
 return minimum===maximum?numeric(minimum):numeric(minimum)+'–'+numeric(maximum);
};
const groupChance=chance=>chance===null?'':t('Chance guardada del grupo','Saved group chance')+' '
 +escape(new Intl.NumberFormat(t('es-PE','en-US'),{style:'percent',maximumFractionDigits:4}).format(chance));
const choicesLabel=count=>numeric(count)+' '+t(count===1?'Item configurado':'Items configurados',count===1?'configured Item':'configured Items');
const inactive=active=>active===false?' <span class="item-diagnostic-inactive">'+t('Inactivo','Inactive')+'</span>':'';

const probabilityUnits={
 opening:['por apertura válida','per eligible opening'],
 kill:['por kill elegible','per eligible kill'],
 event:['por evento elegible','per eligible event'],
};
const probabilityReasons={
 'inactive-source':['Fuente inactiva en OpenMU.','Source is inactive in OpenMU.'],
 'inactive-item':['Item inactivo en OpenMU.','Item is inactive in OpenMU.'],
 'invalid-variant':['La variante no tiene una apertura comprobable.','This variant has no verifiable opening.'],
 'invalid-chance':['La Chance guardada requiere revisión.','The saved chance needs review.'],
 'dynamic-item-pool':['La selección de Items depende del generador.','The item pool depends on the generator.'],
 'runtime-kill-context':['El mapa, canal o estado del personaje puede cambiar la tirada.','The map, channel or character state can change the roll.'],
 'runtime-event-context':['El resultado o estado del evento puede cambiar el premio.','The event outcome or state can change the reward.'],
 'ambiguous-source':['La regla tiene usos que requieren revisar su contexto.','The rule has uses whose context needs review.'],
 'runtime-modifiers':['El servidor puede aplicar otro generador o cancelar esta tirada.','The server can use another generator or cancel this roll.'],
 'zero-threshold':['El umbral mínimo necesita interpretar la inclusión del límite.','The minimum threshold requires interpreting the inclusive boundary.'],
};
function confirmedProbability(probability){
 if(!probability)return '';
 if(probability.value===null){
  const reason=probabilityReasons[probability.reason];
  return '<p class="item-probability-unverified">'+t('Chance final sin verificar.','Final chance unverified.')
   +(reason?' '+t(...reason):'')+'</p>';
 }
 const amount=new Intl.NumberFormat(t('es-PE','en-US'),{style:'percent',maximumSignificantDigits:5}).format(probability.value);
 return '<p class="item-probability" data-item-probability="'+escape(probability.unit)+'"><strong>'+escape(amount)+'</strong> '
  +t(...probabilityUnits[probability.unit])+' · '+t('calculado para este Item','calculated for this Item')+'</p>';
}

function diagnosticMaps(group,configurationId){
 if(!group?.total)return '';
 const shown=group.rows.map(map=>catalogSourceLink(configurationId,map.id,text(map.name)
  +(map.discriminator?' ('+numeric(map.discriminator)+')':''))+inactive(map.active));
 const more=group.total-shown.length;
 return '<p>'+t('Mapas vinculados','Linked maps')+' · '+shown.join(', ')+(more>0?' · +'+numeric(more):'')+'</p>';
}

function diagnosticShop(row,configurationId){
 const map=row.maps.total===1?row.maps.rows[0]:null;
 const query=new URLSearchParams({configurationId,merchantId:row.npcId,storageId:row.storageId,
  ...(map?{mapDefinitionId:map.id}:{mapScope:'all'})});
 const price={
  'fixed-by-level':row.basePrice===null?t('Precio base fijo configurado','Configured fixed base price'):numeric(row.basePrice)+' Zen · '+t('precio base guardado','saved base price'),
  formula:t('Precio por fórmula','Formula pricing'),
  automatic:t('Precio automático','Automatic pricing'),
  ambiguous:t('Precio fijo ambiguo','Ambiguous fixed price'),
 }[row.priceMode];
 return '<li><div class="item-diagnostic-row-heading"><strong>'+text(row.npcName)+'</strong>'+inactive(row.npcActive)+'</div>'
  +sourceLine(['NPC #'+numeric(row.npcNumber),'Slot '+numeric(row.itemSlot),text(row.name)+' · Level +'+numeric(row.level)])
  +sourceLine([price])+diagnosticMaps(row.maps,configurationId)
  +'<p class="item-diagnostic-links">'+diagnosticLink('/studio/shops/?'+query,t('Abrir tienda','Open shop'))
  +catalogSourceLink(configurationId,row.npcId,t('Items de la tienda','Shop Items'))+'</p></li>';
}

function diagnosticDrop(row,configurationId){
 const type={map:t('Mapa','Map'),monster:t('Monster directo','Direct Monster'),quest:'Quest',eventReward:t('Evento','Event')};
 const consumers=row.consumers.rows.map(source=>{
  const repeat=source.references>1?' ×'+numeric(source.references):'';
  return type[source.kind]+' · '+catalogSourceLink(configurationId,source.id,text(source.name)
   +(source.number===null?'':' #'+numeric(source.number)))+repeat+confirmedProbability(source.probability);
 });
 const more=row.consumers.total-consumers.length;
 const limit=levelBounds(row.minimumMonsterLevel,row.maximumMonsterLevel);
 return '<li><strong>'+text(row.name)+'</strong>'
  +sourceLine([text(row.itemType),row.itemLevel===null?'':t('Item Level guardado','Saved Item Level')+' +'+numeric(row.itemLevel),choicesLabel(row.choices)])
  +sourceLine([limit?t('Monster Level guardado','Saved Monster Level')+' '+limit:'',row.restrictedMonster
   ?t('Monster requerido','Required Monster')+' '+text(row.restrictedMonster.name)+' #'+numeric(row.restrictedMonster.number):''])
  +sourceLine([groupChance(row.chance)])
  +(consumers.length?'<ul class="item-diagnostic-references">'+consumers.map(value=>'<li>'+value+'</li>').join('')
     +(more>0?'<li>+'+numeric(more)+' '+t('referencias','references')+'</li>':'')+'</ul>'
   :'<p>'+t('Sin uso vinculado en la configuración.','No linked use in this configuration.')+'</p>')
  +diagnosticMaps(row.maps,configurationId)
  +diagnosticLink(original+nativeTypePrefix+'DropItemGroup/'+row.id,t('Abrir grupo en OpenMU','Open group in OpenMU'))+'</li>';
}

function diagnosticBox(row,configurationId,includeSources=true){
 const code=definitionItemCode(row.boxCode);
 const variant=code?variantName(code,row.sourceItemLevel):null;
 const itemLevel=levelBounds(row.minimumItemLevel,row.maximumItemLevel);
 return '<li><div class="item-diagnostic-row-heading"><strong>'+text(variant??row.boxName)+'</strong>'+inactive(row.boxActive)+'</div>'
  +sourceLine([
   '#'+escape(row.boxCode),
   row.sourceItemLevel===null?'':t('Box guardada como Item Level','Box stored as Item Level')+' +'+numeric(row.sourceItemLevel),
   row.requiredCharacterLevel>0?t('Level del personaje','Character Level')+' ≥ '+numeric(row.requiredCharacterLevel):'',
  ])
  +sourceLine([itemLevel?t('Item Level guardado del premio','Saved reward Item Level')+' '+itemLevel:'',text(row.itemType),choicesLabel(row.choices)])
  +sourceLine([groupChance(row.chance)])+confirmedProbability(row.probability)
  +'<p class="item-diagnostic-links">'+diagnosticLink(original+nativeTypePrefix+'Items.ItemDefinition/'+row.boxId,t('Abrir Box en OpenMU','Open Box in OpenMU'))
  +catalogSourceLink(configurationId,row.boxId,t('Ver premios','View rewards'),row.sourceItemLevel)+'</p>'
  +(includeSources?boxSourceTrace(row,configurationId):'')+'</li>';
}

function boxSourceTrace(box,configurationId){
 if(!box.sources)return '';
 const {shops,drops,boxes,quests,unresolvedRules}=box.sources;
 const groups=[
  [shops,t('Tiendas NPC','NPC shops'),row=>diagnosticShop(row,configurationId)],
  [drops,t('Monsters, mapas y eventos','Monsters, maps and events'),row=>diagnosticDrop(row,configurationId)],
  [quests,'Quest',row=>{
   const levels=levelBounds(row.minimumCharacterLevel,row.maximumCharacterLevel);
   return '<li>'+catalogSourceLink(configurationId,row.questId,text(row.name))
    +(levels?sourceLine([t('Level del personaje','Character Level')+' '+levels]):'')+'</li>';
  }],
  [boxes,t('Premios de otras Boxes','Rewards from other Boxes'),row=>diagnosticBox(row,configurationId,false)],
 ];
 const paths=groups.filter(([group])=>group?.total).map(([group,heading,render])=>
  '<div class="item-box-source"><h5>'+heading+' <span>'+numeric(group.total)+'</span></h5><ul class="item-diagnostic-rows">'
  +group.rows.map(render).join('')+'</ul>'+continuation(group.total,group.rows.length)+'</div>');
 const notice=paths.length?'':'<p>'+t('Sin vínculos guardados para este Level exacto de la Box.',
  'No saved links for this exact Box Level.')+'</p>';
 return '<details class="item-box-trace" data-item-diagnostic-expand="box-'+escape(box.boxId+'|'+box.id)+'"><summary>'
  +t('Dónde conseguir esta Box','Where to get this Box')+'</summary><p>'
  +t('La cadena sigue el Level exacto de esta variante en la configuración de OpenMU.',
    'The chain follows this variant’s exact Level in the OpenMU configuration.')+'</p>'
  +paths.join('')+notice+(unresolvedRules?'<p>'+numeric(unresolvedRules)+' '
  +t('reglas relacionadas requieren comprobar condiciones o Levels durante la partida.',
    'related rules require checking conditions or Levels during play.')+'</p>':'')+'</details>';
}

function diagnosticAncient(row){
 return '<li><strong>'+text(row.name)+'</strong>'
  +sourceLine([
   t('Variante','Variant')+' '+numeric(row.discriminator),
   t('Level mínimo del set','Minimum Set Level')+' +'+numeric(row.setLevel),
   numeric(row.memberCount)+' '+t(row.memberCount===1?'pieza configurada':'piezas configuradas',row.memberCount===1?'configured piece':'configured pieces'),
  ])
  +diagnosticLink(original+nativeTypePrefix+'Items.ItemSetGroup/'+row.id,t('Abrir Set en OpenMU','Open Set in OpenMU'))+'</li>';
}

function renderItemDiagnostic(value,configurationId,hasRecipes,itemActive){
 const heading='<h3 id="item-diagnostic-title">'+t('Diagnóstico del Item','Item Diagnostic')+'</h3>';
 const warning=itemActive===false?'<p class="item-diagnostic-warning"><strong>'+t('Item inactivo en OpenMU.','Item is inactive in OpenMU.')+'</strong> '
  +t('Consulta los vínculos guardados para revisar la configuración. La disponibilidad en el juego depende del estado activo.',
   'Review the saved links to inspect the configuration. In-game availability depends on the active state.')+'</p>':'';
 if(!value)return '<section class="definitions-section item-diagnostic" id="item-diagnostic" aria-labelledby="item-diagnostic-title">'+heading+warning
  +'<p>'+t('Esta versión de OpenMU todavía no proporciona las fuentes de esta ficha.','This version of OpenMU does not provide sources for this entry yet.')+'</p></section>';
 const groups=[
  ['shops',t('Tiendas NPC','NPC shops'),value.shops,row=>diagnosticShop(row,configurationId),t('Sin ofertas guardadas.','No saved offers.')],
  ['drops','Drops',value.drops,row=>diagnosticDrop(row,configurationId),t('Sin reglas explícitas para este Item.','No explicit rules for this Item.')],
  ['ancient','Ancient Sets',value.ancientSets,diagnosticAncient,t('Sin vínculos a Ancient Sets.','No links to Ancient Sets.')],
  ['boxes',t('Cajas y recompensas','Boxes and rewards'),value.boxes,row=>diagnosticBox(row,configurationId),t('Sin premios explícitos en Boxes.','No explicit Box rewards.')],
 ];
 const cards=groups.map(([key,label,group,render,emptyLabel])=>'<div class="item-diagnostic-card" data-item-diagnostic-group="'+key+'"><h4>'+label+' <span>'+numeric(group.total)+'</span></h4>'
  +(group.total?limitedRows(key,group,render):'<p>'+emptyLabel+'</p>')+'</div>').join('');
 const coverage='<details class="item-diagnostic-coverage" data-item-diagnostic-expand="coverage"><summary>'+t('Alcance de la consulta','Lookup coverage')+'</summary>'
  +'<p>'+t('Se consultan las reglas guardadas del Item exacto. Los Drops genéricos, Handlers y condiciones de la partida pueden generar otras fuentes. La Chance guardada corresponde al grupo.',
   'This reads saved rules for the exact Item. Generic Drops, handlers and in-game conditions can add other sources. The saved chance belongs to the group.')+'</p>'
  +'<p>'+t('El motor aplica los filtros de Monster a reglas de mapa, personaje y Quest. Los grupos propios de un Monster se evalúan por su vínculo directo.',
   'The game applies Monster filters to map, character and Quest rules. It evaluates Monster-owned groups by their direct link.')+'</p>'
  +'<p>'+t('Las Chances calculadas corresponden al Item durante una oportunidad elegible. La Chance guardada del grupo sigue disponible para revisar la regla.',
    'Calculated chances apply to the Item in an eligible opportunity. The saved group chance remains available for inspecting the rule.')+'</p>'
  +'<p>'+t('El Level final de un premio de Box está sujeto al máximo de su Item.',
   'The final Level of a Box reward is subject to the Item maximum.')+'</p>'
  +(value.coverage.unresolvedRules>0?'<p>'+numeric(value.coverage.unresolvedRules)+' '+t('reglas guardadas sin un vínculo explícito verificado.','saved rules without a verified explicit link.')+'</p>':'')
  +'</details>';
 return '<section class="definitions-section item-diagnostic" id="item-diagnostic" aria-labelledby="item-diagnostic-title">'
  +'<header class="item-diagnostic-heading"><div>'+heading
  +'<p>'+t('Fuentes guardadas en OpenMU. El Drop real depende del canal y del juego.','Saved OpenMU sources. Actual Drops depend on the channel and in-game conditions.')+'</p></div>'
  +(hasRecipes?'<a href="#item-related-recipes">'+t('Recipes relacionadas','Related Recipes')+' ↓</a>':'')+'</header>'
  +warning+'<div class="item-diagnostic-grid">'+cards+'</div>'+coverage+'</section>';
}

function detailPanel(){
 if(!state.detail){
  const loading=state.working==='detail',row=state.page?.items[state.selected];
  const prompt=loading?t('Consultando la ficha…','Loading the entry…'):state.status
   ?t('Vuelve a seleccionar para consultar esta ficha.','Select a result to load its entry again.')
   :t('Selecciona un resultado','Select a result');
  return '<section class="history-card definitions-detail definitions-detail-empty" id="definition-detail" aria-label="'+t('Ficha del catálogo','Catalog entry')+'">'
   +definitionArt(state.kind,row?.code)+'<h2>'+prompt+'</h2></section>';
 }
 const {detail,content,recipeEdit,recipeLinks,itemDiagnostic,configurationId}=state.detail;
 const saved=recipeEdit?.state.fingerprint===recipeReceipt?.after.fingerprint&&recipeReceipt?.recipeId===detail.id&&recipeReceipt?.npcId===detail.owner?.id;
 const recipeActions=recipeEdit?'<button type="button" class="button primary" data-def-recipe-edit>'+t('Editar Zen y probabilidad','Edit Zen and chance')+'</button>':'';
 const recipeFeedback=saved?'<section class="definitions-section"><p role="status">'+t('Recipe guardada. Reinicia el servidor para confirmar que el juego usa los cambios.','Recipe saved. Restart the server to ensure the game uses the changes.')+'</p>'
  +'<button type="button" class="button" data-def-recipe-restore>'+t('Restaurar valores anteriores','Restore previous values')+'</button> '
  +'<a class="button" href="/studio/audit/">'+t('Abrir Auditoría','Open Audit')+'</a></section>':'';
 const owner=detail.owner?text(detail.owner.name)+' · NPC #'+escape(detail.owner.code):'';
 const diagnostic=state.kind==='items'?renderItemDiagnostic(itemDiagnostic,configurationId,Boolean(recipeLinks),detail.active):'';
 return '<section class="history-card definitions-detail" id="definition-detail" data-def-detail-id="'+escape(detail.id)+'" aria-labelledby="definition-title">'
  +'<button type="button" class="button definitions-return" data-def-return>← '+t('Volver a resultados','Back to results')+'</button>'
  +'<header><div class="definitions-detail-title">'+definitionArt(state.kind,detail.code)+'<div><h2 id="definition-title" tabindex="-1">'+text(detail.name)+'</h2>'
  +'<div class="definitions-meta">'+(detail.code?'<code>#'+escape(detail.code)+'</code>':'')+(owner?'<span>'+owner+'</span>':'')+tag(detail)+'</div></div>'
  +'</div><div class="definitions-actions">'+recipeActions+(state.kind==='items'&&detail.code?'<a class="button" href="/studio/economy/?item='+encodeURIComponent(detail.code)+'">'+t('¿Quién lo tiene?','Who has it?')+'</a>':'')+nativeLink(detail.nativePath,owner?t('Abrir NPC en OpenMU','Open NPC in OpenMU'):t('Abrir registro en OpenMU','Open record in OpenMU'))+'</div></header>'
  +recipeFeedback+renderContent(state.kind,content,Boolean(recipeEdit),state.kind==='sources'?{configurationId,code:detail.code}:diagnostic)
  +(state.kind==='items'?'<div id="item-related-recipes" tabindex="-1">'+renderRelatedRecipes(recipeLinks,configurationId)+'</div>':'')+'</section>';
}

function resultList(items){
 const rows=items.map((row,index)=>'<li><button type="button" class="button definitions-row" data-def-row="'+index+'" aria-controls="definition-detail" aria-pressed="'+(state.selected===index)+'">'
  +definitionArt(state.kind,row.code)+'<span class="definitions-row-name"><strong>'
  +text(row.name)+'</strong>'+(row.code||row.sourceKind?'<small>'+(row.sourceKind?sourceName(row.sourceKind):'')
   +(row.sourceKind&&row.code?' · ':'')+(row.code?'#'+escape(row.code):'')+'</small>':'')+'</span>'
  +(row.active===false?tag(row):'')+'<span class="definitions-row-arrow" aria-hidden="true">›</span></button></li>');
 const list=entries=>'<ul class="definitions-list">'+entries.join('')+'</ul>';
 if(state.kind!=='recipes')return list(rows);
 const byNpc=new Map();
 items.forEach(({owner},index)=>{
  if(!byNpc.has(owner.id))byNpc.set(owner.id,{owner,rows:[]});
  byNpc.get(owner.id).rows.push(rows[index]);
 });
 return [...byNpc.values()].map(({owner,rows})=>'<section class="definitions-npc-group" aria-label="'+text(owner.name)+'">'
  +'<h3>'+text(owner.name)+' <small>NPC #'+escape(owner.code)+'</small></h3>'+list(rows)+'</section>').join('');
}

function rules(){
 const page=state.page;
 if(!page)return '';
 const heading=state.kind==='recipes'?t('Recipes por NPC','Recipes by NPC'):state.kind==='sources'?t('Fuentes','Sources'):t('Resultados','Results');
 const shown=page.items.length;
 const pagination='<div class="history-pagination"><span>'+(shown?numeric(page.offset+1)+'–'+numeric(page.offset+shown)+' / '+numeric(page.total):numeric(page.total))
  +'</span><div><button type="button" class="button" data-def-page="'+Math.max(0,page.offset-page.limit)+'"'+(page.offset===0?' disabled':'')+'>'+t('Anterior','Previous')+'</button>'
  +'<button type="button" class="button" data-def-page="'+(page.offset+page.limit)+'"'+(page.offset+page.limit>=page.total?' disabled':'')+'>'+t('Siguiente','Next')+'</button></div></div>';
 return '<div class="definitions-grid'+(shown?'':' definitions-grid-empty')+'"><section class="history-card definitions-results" aria-labelledby="definitions-results-title">'
  +'<header><h2 id="definitions-results-title">'+heading+'</h2><strong>'+numeric(page.total)+'</strong></header><div class="definitions-result-scroll">'
  +(shown?resultList(page.items):'<p class="definitions-empty">'+t('No hay resultados con estos filtros.','No results match these filters.')+'</p>')
  +'</div>'+pagination+'</section>'+(shown?detailPanel():'')+'</div>';
}

function filters(){
 const cats=categoryGroups.map(({name,types})=>'<div class="definitions-category-group" role="group" aria-label="'+t(...name)+'">'
  +'<span>'+t(...name)+'</span>'+types.filter(key=>Object.hasOwn(definitionTypes,key)).map(key=>'<button type="button" class="button" data-def-kind="'+key+'" aria-pressed="'+(key===state.kind)+'">'+label(key)+'</button>').join('')+'</div>').join('');
 const owners=state.kind==='recipes'?'<label>'+t('NPC con Recipes','NPC with Recipes')+'<select name="npcId"><option value="">'+t('Todos los NPC','All NPCs')+'</option>'
  +state.owners.map(row=>'<option value="'+row.id+'"'+(state.npcId===row.id?' selected':'')+'>'+text(row.name)+' · #'+escape(row.code)+'</option>').join('')+'</select></label>':'';
 const bySource=state.kind==='sources';
 const search=state.kind==='recipes'?t('Nombre o código de la Recipe','Recipe name or code'):bySource?t('Nombre o código de la fuente','Source name or code'):t('Nombre o código','Name or code');
 const sources=bySource?'<label>'+t('Tipo de fuente','Source type')+'<select name="sourceType"><option value="">'
  +t('Todas las fuentes','All sources')+'</option>'+Object.keys(sourceKinds).map(kind=>'<option value="'+kind+'"'
  +(state.sourceType===kind?' selected':'')+'>'+sourceName(kind)+'</option>').join('')+'</select></label>':'';
 return '<div class="definitions-controls"><nav class="definitions-categories" aria-label="'+t('Categorías del catálogo','Catalog categories')+'">'+cats+'</nav>'
  +'<form class="definitions-filters" role="search"><label>'+search+'<input type="search" name="text" maxlength="'+(bySource?63:80)
  +'" value="'+escape(state.draft)+'"></label>'+owners+sources
  +'<button type="submit" class="button primary">'+t('Buscar','Search')+'</button>'
  +(state.text||state.npcId||state.sourceType?'<button type="button" class="button ghost" data-def-clear>'+t('Quitar filtros','Clear filters')+'</button>':'')+'</form></div>';
}

function statusText(){
 if(state.status===401||state.status===428)return '';
 if(state.status===409)return t('La configuración activa cambió. Actualiza esta vista.','The active configuration changed. Refresh this view.');
 if(state.kind==='sources'&&(state.status===400||state.status===404)){
  return t('OpenMU no pudo consultar esta fuente. Actualiza la lista o revisa la versión de OpenMU.',
   'OpenMU could not look up this source. Refresh the list or check the OpenMU version.');
 }
 if(state.status)return t('No se pudo consultar OpenMU. Actualiza para reintentar.','OpenMU could not be reached. Refresh to retry.');
 return state.working?t('Consultando OpenMU…','Loading from OpenMU…'):'';
}

function render(focus=''){
 const language=studioLanguage(document);
 const title=t('Catálogo del juego','Game catalog');
 const signIn=studioSignInNotice(state.status,location.hostname,t),feedback=statusText();
 const previousScroll=renderedPage===state.page?root.querySelector('.definitions-result-scroll')?.scrollTop:0;
 const previousDetail=state.detail?.detail.id;
 const oldPlanner=root.querySelector('[data-recipe-planner]');
 const sameRecipe=oldPlanner&&oldPlanner.closest('[data-def-detail-id]')?.dataset.defDetailId===previousDetail;
 const openRules=root.querySelector('.definitions-recipe-rules[open]')?.closest('[data-def-detail-id]')?.dataset.defDetailId===previousDetail;
 const openDiagnostic=[...root.querySelectorAll('details[open][data-item-diagnostic-expand]')]
  .filter(node=>node.closest('[data-def-detail-id]')?.dataset.defDetailId===previousDetail)
  .map(node=>node.dataset.itemDiagnosticExpand);
 document.title='Mi MU Studio · '+title;
 root.innerHTML='<div class="history-shell">'+renderStudioSidebar({active:'definitions',hostname:location.hostname,language})
  +'<main class="history-main"><header class="history-topbar"><span>Studio / '+title+'</span><span>'+t('OpenMU · Configuración guardada','OpenMU · Saved configuration')+'</span></header>'
  +'<div class="history-content definitions-content"><header class="history-heading studio-cover definitions-cover"><div><h1>'+title+'</h1>'
  +'<p>'+t('Items, clases, Skills y reglas de Crafting.','Items, character classes, Skills and crafting rules.')+'</p></div>'
  +'<div class="definitions-actions">'+(state.kind==='sources'?'':nativeLink(definitionsGridPath(state.kind),t('Abrir en OpenMU','Open in OpenMU')))+'<button type="button" class="button" data-def-refresh>'+t('Actualizar','Refresh')+'</button></div></header>'
  +signIn+filters()+(feedback?'<div class="history-feedback'+(state.status?' error':'')+'" role="status">'+feedback+'</div>':'')+'<div aria-busy="'+Boolean(state.working)+'">'+rules()+'</div></div></main></div>';
 const resultScroll=root.querySelector('.definitions-result-scroll');
 if(resultScroll&&previousScroll)resultScroll.scrollTop=previousScroll;
 const recipeRules=root.querySelector('.definitions-recipe-rules');
 if(openRules&&recipeRules)recipeRules.open=true;
 for(const node of root.querySelectorAll('details[data-item-diagnostic-expand]')){
  if(openDiagnostic.includes(node.dataset.itemDiagnosticExpand))node.open=true;
 }
 mountRecipePlanner(root.querySelector('[data-recipe-planner-slot]'),state.detail?.content,language,sameRecipe?oldPlanner:null);
 renderedPage=state.page;
 renderStudioLanguage(document);
 if(focus)root.querySelector(focus)?.focus({preventScroll:true});
}

async function read(url,controller){
 const response=await fetch(url,{cache:'no-store',signal:controller.signal});
 if(!response.ok)throw Object.assign(Error('OpenMU'),{status:response.status});
 return response.json();
}

async function load(focus='',wantDetail=false,linkedTarget=null){
 pending?.abort();
 const controller=new AbortController();
 pending=controller;
 state.working=wantDetail?'detail':'page';
 state.status=0;
 if(wantDetail)state.detail=null;
 else {
  Object.assign(state,{page:null,detail:null,selected:null});
  recipeReceipt=null;
 }
 render(focus);
 try{
  if(!access){
   const auth=await read('/api/world/access',controller);
   if(controller.signal.aborted)return;
   access=auth.configurationId;
  }
  if(linkedTarget&&access!==linkedTarget.configurationId)throw Object.assign(Error('Configuration changed'),{status:409});
  const query=new URLSearchParams({configurationId:access,kind:state.kind});
  if(wantDetail){
   if(linkedTarget){
    query.set('id',linkedTarget.id);
    if(linkedTarget.npcId)query.set('npcId',linkedTarget.npcId);
    if(linkedTarget.text)query.set('text',linkedTarget.text);
    if(linkedTarget.offset)query.set('offset',String(linkedTarget.offset));
   }else{
    const row=state.page.items[state.selected];
    query.set('id',row.id);
    if(row.owner)query.set('npcId',row.owner.id);
   }
  }else{
   query.set('offset',String(state.offset));
   const search=state.kind==='sources'&&state.sourceType?'type:'+state.sourceType+' '+state.text:state.text;
   if(search)query.set('text',search);
   if(state.npcId)query.set('npcId',state.npcId);
  }
  const request=definitionRequest(query);
  const result=await read('/api/studio-definitions?'+query,controller);
  if(controller.signal.aborted)return;
  if(wantDetail)state.detail=verifyDefinitionResponse(result,request);
  else {
   state.page=verifyDefinitionResponse(result,request);
   state.owners=state.page.owners;
  }
 }catch(error){
  if(controller.signal.aborted)return;
  state.status=error.status??503;
  if(state.status===409){
   if(linkedTarget)initialTarget=null;
   access=null;
   state.owners=[];
   state.npcId='';
  }
 }
 state.working='';
 const active=document.activeElement;
 if(wantDetail&&state.detail&&focus.startsWith('[data-def-row=')&&active?.matches(focus)&&matchMedia('(max-width: 880px)').matches){
  render('#definition-title');
  root.querySelector('#definition-detail')?.scrollIntoView({block:'start'});
 }
 else if(active?.name==='text')render('input[name="text"]');
 else if(active?.name==='npcId'||active?.name==='sourceType')render('select[name="'+active.name+'"]');
 else if(!focus||!root.contains(active)||active.matches(focus))render(focus);
 else render();
}

function applyFilters(form,focus){
 const data=new FormData(form);
 const text=String(data.get('text')??'').trim();
 const sourceType=String(data.get('sourceType')??'');
 Object.assign(state,{text,draft:text,npcId:String(data.get('npcId')??''),sourceType:Object.hasOwn(sourceKinds,sourceType)?sourceType:'',offset:0});
 void load(focus);
}
root.addEventListener('submit',event=>{
 if(!event.target.matches('.definitions-filters'))return;
 event.preventDefault();
 applyFilters(event.target,'input[name="text"]');
});
root.addEventListener('input',event=>{
 if(event.target.matches('input[name="text"]'))state.draft=event.target.value;
});
function loadSourceDetail(boxLevel,offset,focus){
 if(state.kind!=='sources'||!state.detail||state.working)return;
 const {configurationId,detail,content}=state.detail;
 if(boxLevel!==null&&!content.variantLevels.includes(boxLevel))return;
 const text=boxLevel===null?'':'level:'+boxLevel;
 void load(focus,true,{configurationId,id:detail.id,text,offset}).then(()=>{
  if(document.activeElement?.matches(focus))document.activeElement.scrollIntoView({block:'nearest'});
 });
}
root.addEventListener('change',event=>{
 const selector='select[name="sourceBoxLevel"]';
 if(event.target.matches(selector)){
  const level=event.target.value;
  loadSourceDetail(level===''?null:Number(level),0,selector);
 }else if(event.target.matches('select[name="npcId"],select[name="sourceType"]')){
  applyFilters(event.target.form,'select[name="'+event.target.name+'"]');
 }
});
root.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.hasAttribute('data-def-recipe-edit')||button.hasAttribute('data-def-recipe-restore')){
  const selected=state.detail;
  if(state.working||!selected?.recipeEdit)return;
  const {detail,recipeEdit:editor}=selected;
  const restore=button.hasAttribute('data-def-recipe-restore');
  if(restore&&(recipeReceipt?.after.fingerprint!==editor.state.fingerprint||recipeReceipt.recipeId!==detail.id||recipeReceipt.npcId!==detail.owner.id))return;
  openRecipeEditor({document,configurationId:access,detail,editor,initial:restore?recipeReceipt.before:editor.state,t,onSaved:change=>{
   if(state.detail!==selected)return;
   recipeReceipt=change;
   return load('[data-def-recipe-edit]',true);
  }});
 }else if(button.hasAttribute('data-def-refresh')||button.hasAttribute('data-studio-recheck')){
  if(state.kind==='sources'&&state.working)return;
  access=null;
  const focus='[data-def-refresh]';
  if(state.kind==='sources'&&state.detail){
   const {boxLevel,items}=state.detail.content;
   loadSourceDetail(boxLevel,items.offset,focus);
  }else void loadLinkedDefinition(focus);
 }else if(button.hasAttribute('data-def-kind')){
  const kind=button.dataset.defKind;
  if(kind===state.kind)return;
  Object.assign(state,{kind,text:'',draft:'',npcId:'',sourceType:'',offset:0,owners:[]});
  void load('[data-def-kind="'+kind+'"]');
 }else if(button.hasAttribute('data-def-clear')){
  Object.assign(state,{text:'',draft:'',npcId:'',sourceType:'',offset:0});
  void load('input[name="text"]');
 }else if(button.hasAttribute('data-def-return')){
  const selected=root.querySelector('[data-def-row][aria-pressed="true"]')??root.querySelector('[data-def-row]');
  selected?.focus();
 }else if(button.hasAttribute('data-source-page')&&state.detail){
  loadSourceDetail(state.detail.content.boxLevel,Number(button.dataset.sourcePage),'#definitions-source-items-title');
 }else if(button.hasAttribute('data-def-page')){
  state.offset=Number(button.dataset.defPage);
  void load('[data-def-row="0"]');
 }else if(button.hasAttribute('data-def-row')&&state.page){
  state.selected=Number(button.dataset.defRow);
  void load('[data-def-row="'+state.selected+'"]',true);
 }
});
bindStudioLanguage(document);
bindItemIconFallback(root);
document.addEventListener(STUDIO_LANGUAGE_EVENT,()=>render('[data-studio-language="'+studioLanguage(document)+'"]'));
async function loadLinkedDefinition(focus=''){
 const linked=initialTarget&&state.kind===initialTarget.kind&&state.npcId===(initialTarget.npcId??'')&&!state.text&&!state.sourceType&&state.offset===0?initialTarget:null;
 const reading=load(focus,false,linked);
 const controller=pending;
 await reading;
 if(controller!==pending||state.working||state.status)return;
 if(linked){
  const index=state.page.items.findIndex(row=>row.id===linked.id&&(!linked.npcId||row.owner?.id===linked.npcId));
  state.selected=index>=0?index:null;
  await load(focus||'#definition-title',true,linked);
  if(document.activeElement?.id==='definition-title'&&matchMedia('(max-width: 880px)').matches){
   root.querySelector('#definition-detail')?.scrollIntoView({block:'start'});
  }
  return;
 }
 if(!initialCode||state.text!==initialCode||state.kind!=='items')return;
 const matched=(state.page?.items??[]).filter(row=>row.code===initialCode);
 if(matched.length!==1)return;
 state.selected=state.page.items.indexOf(matched[0]);
 await load(focus,true);
}
void loadLinkedDefinition();
