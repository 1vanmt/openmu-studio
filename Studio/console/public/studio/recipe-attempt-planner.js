const maxAttempts=100;
const integerInRange=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
// OpenMU Rand.NextRandomBool(int) accepts rolls 0..rate, with explicit 0% and 100% endpoints.
const effectivePercent=rate=>rate===0?0:Math.min(100,rate+1);

export function fixedRecipeTerms(content){
 const settings=content?.settings;
 if(content?.mode!=='static'||content.handler||!settings||settings.moneyPerFinalSuccessPercentage!==0
    ||!integerInRange(settings.money,2147483647)||!integerInRange(settings.successPercent,255)
    ||!integerInRange(settings.maximumSuccessPercent,255)
    ||!Number.isInteger(settings.ingredientsTotal)||settings.ingredientsTotal<1
    ||!Number.isInteger(settings.outputsTotal)||settings.outputsTotal<1)return null;
 return {rate:Math.min(100,settings.successPercent,settings.maximumSuccessPercent||100),zen:settings.money};
}

export function estimateRecipeAttempts(terms,attempts){
 if(!terms||!integerInRange(terms.rate,100)||!integerInRange(terms.zen,2147483647)
    ||!integerInRange(attempts,maxAttempts)||attempts===0)return null;
 const rate=effectivePercent(terms.rate)/100;
 const chance=rate===0||rate===1?rate:-Math.expm1(attempts*Math.log1p(-rate));
 return {chance,zen:terms.zen*attempts};
}

export function displayRecipeChance(estimate,terms,language){
 const percent=new Intl.NumberFormat(language==='en'?'en-US':'es-PE',{style:'percent',maximumFractionDigits:2});
 // A rounded 100% would imply certainty even when each roll can still fail.
 if(effectivePercent(terms.rate)<100&&estimate.chance>=0.99995)return '> '+percent.format(0.9999);
 return percent.format(estimate.chance);
}

export function mountRecipePlanner(slot,content,language,previous){
 if(!slot)return;
 const terms=fixedRecipeTerms(content);
 if(!terms)return;
 const t=(es,en)=>language==='en'?en:es;
 const number=new Intl.NumberFormat(language==='en'?'en-US':'es-PE');
 const percent=new Intl.NumberFormat(language==='en'?'en-US':'es-PE',{style:'percent'});
 slot.innerHTML=`<details class="definitions-section" data-recipe-planner><summary>${t('Estimar varios intentos','Estimate multiple attempts')}</summary>
 <p>${t('Porcentaje configurado tras el tope','Configured rate after the cap')} <strong>${percent.format(terms.rate/100)}</strong>. ${t('Probabilidad efectiva por tirada','Effective chance per roll')} <strong>${percent.format(effectivePercent(terms.rate)/100)}</strong>.</p>
 <p>${t('El cálculo supone tiradas independientes y excluye bonos del personaje, materiales e impuesto de Castle Siege.','The estimate assumes independent rolls and excludes character bonuses, materials and Castle Siege tax.')}</p>
 <label for="recipe-attempt-count">${t('Número de intentos','Number of attempts')} (1–${maxAttempts})</label>
 <input id="recipe-attempt-count" type="number" min="1" max="${maxAttempts}" step="1" value="1">
 <p><output for="recipe-attempt-count" aria-live="polite"></output></p></details>`;
 const details=slot.querySelector('details'),input=slot.querySelector('input'),output=slot.querySelector('output');
 if(previous){
  input.value=previous.querySelector('input').value;
  details.open=previous.open;
 }
 function update(){
  const attempts=input.valueAsNumber;
  const estimate=estimateRecipeAttempts(terms,attempts);
  input.setAttribute('aria-invalid',String(!estimate));
  if(!estimate){
   output.textContent=t('Introduce un entero de 1 a 100.','Enter a whole number from 1 to 100.');
   return;
  }
  const chance=displayRecipeChance(estimate,terms,language);
  const budget=number.format(estimate.zen)+' Zen';
  const count=number.format(attempts);
  output.textContent=t(`${chance} de probabilidad de al menos una tirada favorable. ${count} ${attempts===1?'intento cuesta':'intentos cuestan'} ${budget} en total.`,
   `${chance} chance of at least one favorable roll. ${count} ${attempts===1?'attempt costs':'attempts cost'} ${budget} in total.`);
 }
 input.addEventListener('input',update);
 update();
}
