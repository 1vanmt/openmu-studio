// Turns OpenMU's engine option text ("Excellent Option: 0.1 Excellent Damage Chance (6)")
// into the wording MU players know ("Excellent Damage rate +10%"). Display only:
// the raw text stays the source of truth for previews, reconciliation and audits.

const pattern=/^(.*?Option|Luck(?: \([^)]*\))?):\s*(.+?)\s*\((\d+)\)\s*$/;
const percent=value=>{const n=Math.round(value*1000)/10;return (Number.isInteger(n)?n:n.toFixed(1))+'%';};
const number=value=>Number.isInteger(value)?String(value):String(Math.round(value*1000)/1000);
const signed=text=>text.startsWith('-')?text:'+'+text;

// Season 6 base Option step per Option level (Additional Damage/Defense +4 per level, jewelry +1%).
const perLevel={
 'Physical Base Damage (min and max)':[4,'Additional Damage'],
 'Wizardry Base Damage (min and max)':[4,'Additional Wizardry Damage'],
 'Curse Base Damage (min and max)':[4,'Additional Curse Damage'],
 'Base Damage Bonus (physical and wizardry, min and max)':[4,'Additional Damage'],
 'Base Defense':[4,'Additional Defense'],
 'Defense Rate (PvM)':[5,'Additional Defense rate'],
 'Health Recovery Multiplier':[1,'Automatic HP Recovery','%'],
};

// Known attribute wording, keyed by OpenMU attribute name. fmt receives the parsed value.
const known={
 'Mana recover after Monster kill, multiplier of max mana':v=>'Increase Mana after monster kill +Mana/'+number(1/v),
 'Health recover after Monster kill, multiplier of max health':v=>'Increase Life after monster kill +Life/'+number(1/v),
 'Attack Speed Any':v=>'Increase Attacking (Wizardry) speed '+signed(number(v)),
 'Physical Base Damage Increase':v=>'Increase Damage '+signed(percent(v-1)),
 'Wizardry Base Damage Increase':v=>'Increase Wizardry Damage '+signed(percent(v-1)),
 'Excellent Damage Chance':v=>'Excellent Damage rate '+signed(percent(v)),
 'Excellent Damage Bonus':v=>'Excellent Damage '+signed(number(v)),
 'Critical Damage Chance':v=>'Critical Damage rate '+signed(percent(v)),
 'Money Drop Amount Rate':v=>'Increase Zen after hunt '+signed(percent(v-1)),
 'Defense Rate (PvM)':v=>'Defense success rate '+signed(v>1?percent(v-1):number(v)),
 'Damage Reflection':v=>'Reflect damage '+signed(percent(v)),
 'Armor Damage Decrease':v=>'Damage Decrease '+signed(percent(v)),
 'Maximum Mana':v=>'Increase Max Mana '+signed(v>1&&v<2?percent(v-1):number(v)),
 'Maximum Health':v=>'Increase Max HP '+signed(v>1&&v<2?percent(v-1):number(v)),
 'Defense Ignore Chance':v=>'Ignore opponent\'s defense '+percent(v),
 'Chance to fully recover health when getting hit':v=>percent(v)+' chance to fully recover Life',
 'Chance to fully recover mana when getting hit':v=>percent(v)+' chance to fully recover Mana',
 'Total Leadership':v=>'Command '+signed(number(v)),
 'Damage Receive Multiplier':v=>'Absorb damage '+percent(1-v),
 'Attack Damage Increase Multiplier':v=>'Increase final damage '+signed(percent(v-1)),
};
const relatedTargets={
 'Physical Base Damage (min and max)':'Increase Damage',
 'Wizardry Base Damage (min and max)':'Increase Wizardry Damage',
 'Maximum Health':'Increase Max HP',
 'Maximum Mana':'Increase Max Mana',
};
const kinds=[[/^Excellent/,'excellent'],[/^Luck/,'luck'],[/^Ancient/,'ancient'],[/^Socket Bonus/,'socket'],[/^Socket/,'socket'],[/^Harmony/,'harmony'],[/Wing/,'wing'],[/Fenrir|Dark Horse|Dinorant|Pet/,'pet'],[/^Option$/,'option']];
const kindOf=prefix=>kinds.find(([re])=>re.test(prefix))?.[1]??'other';
const prefixLabel={luck:'Luck',ancient:'Ancient Bonus',socket:'Socket',harmony:'Harmony',wing:'Wings',pet:'Pet',excellent:'Excellent',option:'Option',other:''};

/**
 * @param {string} raw OpenMU option text.
 * @param {number} [level] Saved option level, when OpenMU reports one.
 * @returns {{label:string,kind:string,raw:string}}
 */
export function friendlyOption(raw,level=0){
 const source=String(raw??'').trim(),match=pattern.exec(source);
 if(!match)return {label:source,kind:'other',raw:source};
 const prefix=match[1],body=match[2],kind=kindOf(prefix);
 if(kind==='luck'){const pct=/(\d+(?:\.\d+)?)%/.exec(prefix);return {label:'Luck · Critical Damage rate +'+(pct?pct[1]:'5')+'%',kind,raw:source};}
 const related=/^(.+?) Level\*(-?\d+(?:\.\d+)?) (.+)$/.exec(body);
 if(related){
  const [,base,factor,attr]=related,f=Number(factor),who=base==='Total'?'':base+' ';
  const inverse=Math.abs(f)>0?1/Math.abs(f):0,per=inverse>=1&&Math.abs(inverse-Math.round(inverse))<1e-6?who+'Level/'+Math.round(inverse):who+'Level×'+number(Math.abs(f));
  const lead=kind==='pet'?prefix.replace(/ Option$/,'')+' · ':'';
  if(attr.startsWith('Damage Receive')&&f<0)return {label:lead+'Absorb damage '+number(Math.abs(f)*100)+'% × '+who+'Level',kind,raw:source};
  return {label:lead+(relatedTargets[attr]??attr)+' '+(f<0?'-':'+')+per,kind,raw:source};
 }
 const simple=/^(-?\d+(?:\.\d+)?) (.+)$/.exec(body);
 if(!simple)return {label:(prefixLabel[kind]?prefixLabel[kind]+' · ':'')+body,kind,raw:source};
 const value=Number(simple[1]),attr=simple[2];
 if(kind==='option'&&perLevel[attr]&&Number.isInteger(level)&&level>0){const [step,name,unit='']=perLevel[attr];return {label:name+' +'+step*level+unit,kind,raw:source};}
 if(kind==='ancient'){const stat=attr.replace(/^Total /,'');return {label:'Ancient Bonus · '+stat+' +'+(level>0?level*5:number(value)),kind,raw:source};}
 const text=known[attr]?known[attr](value):attr+' '+signed(number(value));
 const lead=kind==='excellent'||kind==='option'?'':kind==='pet'?prefix.replace(/ Option$/,'')+' · ':prefixLabel[kind]?prefixLabel[kind]+' · ':'';
 return {label:lead+text,kind,raw:source};
}

/** Label for choosing Option level n, based on the Item's saved normal Option (if any). */
export function optionLevelLabel(savedOptions,n){
 if(n===0)return null;
 for(const option of savedOptions??[]){const raw=typeof option?.name==='string'?option.name.split('||')[0]:'',match=/^Option:\s*-?\d+(?:\.\d+)?\s+(.+?)\s*\(\d+\)$/.exec(raw);if(match&&perLevel[match[1]]){const [step,name,unit='']=perLevel[match[1]];return name+' +'+step*n+unit;}}
 return null;
}

export const friendlyOptionLabel=(raw,level)=>friendlyOption(raw,level).label;
