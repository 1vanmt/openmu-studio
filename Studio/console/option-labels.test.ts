import {expect,test} from 'bun:test';
import {friendlyOption} from './public/studio/option-labels.js';

const cases:[string,number,string][]=[
 ['Excellent Option: 0.125 Mana recover after Monster kill, multiplier of max mana (1)',0,'Increase Mana after monster kill +Mana/8'],
 ['Excellent Option: 0.125 Health recover after Monster kill, multiplier of max health (2)',0,'Increase Life after monster kill +Life/8'],
 ['Excellent Option: 7 Attack Speed Any (3)',0,'Increase Attacking (Wizardry) speed +7'],
 ['Excellent Option: 1.02 Physical Base Damage Increase (4)',0,'Increase Damage +2%'],
 ['Excellent Option: 1.02 Wizardry Base Damage Increase (4)',0,'Increase Wizardry Damage +2%'],
 ['Excellent Option: Total Level*0.05 Physical Base Damage (min and max) (5)',0,'Increase Damage +Level/20'],
 ['Excellent Option: 0.1 Excellent Damage Chance (6)',0,'Excellent Damage rate +10%'],
 ['Excellent Option: 1.4 Money Drop Amount Rate (1)',0,'Increase Zen after hunt +40%'],
 ['Excellent Option: 1.1 Defense Rate (PvM) (2)',0,'Defense success rate +10%'],
 ['Excellent Option: 0.05 Damage Reflection (3)',0,'Reflect damage +5%'],
 ['Excellent Option: 0.04 Armor Damage Decrease (4)',0,'Damage Decrease +4%'],
 ['Excellent Option: 1.04 Maximum Mana (5)',0,'Increase Max Mana +4%'],
 ['Excellent Option: 1.04 Maximum Health (6)',0,'Increase Max HP +4%'],
 ['Luck (Critical Damage Chance 5%): 0.05 Critical Damage Chance (0)',0,'Luck · Critical Damage rate +5%'],
 ['Option: 4 Base Defense (0)',4,'Additional Defense +16'],
 ['Option: 4 Physical Base Damage (min and max) (0)',3,'Additional Damage +12'],
 ['Option: 0 Health Recovery Multiplier (0)',3,'Automatic HP Recovery +3%'],
 ['Ancient Bonus Option: 0 Total Vitality (0)',2,'Ancient Bonus · Vitality +10'],
 ['Wing Option: 50 Maximum Mana (2)',0,'Wings · Increase Max Mana +50'],
 ['Wing Option: 0.03 Defense Ignore Chance (3)',0,'Wings · Ignore opponent\'s defense 3%'],
 ['Dark Horse Option: Dark Horse Level*-0.005 Damage Receive From Dark Horse Multiplier (1)',0,'Dark Horse · Absorb damage 0.5% × Dark Horse Level'],
 ['Gold Fenrir Option: Total Level*0.5 Maximum Health (1)',0,'Gold Fenrir · Increase Max HP +Level/2'],
 ['Socket Option: 0.1 Excellent Damage Chance (6)',0,'Socket · Excellent Damage rate +10%'],
];
for(const [raw,level,label] of cases)test(label,()=>{const result=friendlyOption(raw,level);expect(result.label).toBe(label);expect(result.raw).toBe(raw);});
test('unknown text passes through unchanged',()=>{expect(friendlyOption('Something new').label).toBe('Something new');expect(friendlyOption('Option: 3 Brand New Stat (0)',1).label).toBe('Brand New Stat +3');});
test('Option level labels follow the saved normal Option',()=>{
 const {optionLevelLabel}=require('./public/studio/option-labels.js');
 const saved=[{name:'Luck (Critical Damage Chance 5%): 0.05 Critical Damage Chance (0)'},{name:'Option: 4 Physical Base Damage (min and max) (0)'}];
 expect(optionLevelLabel(saved,4)).toBe('Additional Damage +16');
 expect(optionLevelLabel(saved,0)).toBeNull();
 expect(optionLevelLabel([],2)).toBeNull();
});
