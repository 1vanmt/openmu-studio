// Original placeholder icons, drawn for Studio, used when an installation has no client thumbnails.
// One simple glyph per Item category; Excellent Items get a green glow. No game art is involved.

const defs=(excellent:boolean)=>`<defs>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4ecd6"/><stop offset=".55" stop-color="#c9b27a"/><stop offset="1" stop-color="#8a6f3a"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef2f6"/><stop offset=".5" stop-color="#a9b4c2"/><stop offset="1" stop-color="#5d6878"/></linearGradient>
<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a2b"/><stop offset="1" stop-color="#3b2716"/></linearGradient>
<radialGradient id="g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#7fd3ff"/><stop offset="1" stop-color="#1d5f9c"/></radialGradient>
<filter id="x"><feDropShadow dx="0" dy="0" stdDeviation="${excellent?2.6:0}" flood-color="#5cff8a" flood-opacity="${excellent?.9:0}"/></filter>
</defs>`;
const line='stroke="#2b2218" stroke-width="1.5" stroke-linejoin="round"';

const sword=`<path d="M32 4l5 6v30h-10V10z" fill="url(#s)" ${line}/><path d="M32 8v30" stroke="#ffffff" stroke-opacity=".6"/><rect x="20" y="40" width="24" height="5" rx="2" fill="url(#m)" ${line}/><rect x="29" y="45" width="6" height="11" fill="url(#d)" ${line}/><circle cx="32" cy="58" r="3.5" fill="url(#m)" ${line}/>`;
const axe=`<rect x="29" y="10" width="6" height="48" rx="2" fill="url(#d)" ${line}/><path d="M35 12c12 0 19 6 21 16-6-2-13-2-21 2z" fill="url(#s)" ${line}/><path d="M29 14c-7 1-11 5-12 11 4-2 8-2 12 0z" fill="url(#s)" ${line}/>`;
const mace=`<rect x="29" y="24" width="6" height="34" rx="2" fill="url(#d)" ${line}/><circle cx="32" cy="17" r="11" fill="url(#m)" ${line}/><path d="M32 2v6M32 26v2M18 17h-3M49 17h-3M22 7l2 2M42 7l-2 2" stroke="#8a6f3a" stroke-width="3" stroke-linecap="round"/>`;
const spear=`<rect x="30" y="18" width="4" height="42" rx="1.5" fill="url(#d)" ${line}/><path d="M32 2l7 14-7 5-7-5z" fill="url(#s)" ${line}/><rect x="27" y="19" width="10" height="3" rx="1" fill="url(#m)" ${line}/>`;
const bow=`<path d="M22 6c20 8 20 44 0 52" fill="none" stroke="url(#d)" stroke-width="5" stroke-linecap="round"/><path d="M22 6c20 8 20 44 0 52" fill="none" stroke="#2b2218" stroke-width="1"/><path d="M22 6v52" stroke="#e9e2cf" stroke-width="1.2"/><path d="M14 32h30" stroke="url(#s)" stroke-width="2.5"/><path d="M44 28l6 4-6 4z" fill="url(#s)" ${line}/>`;
const staff=`<rect x="29" y="22" width="6" height="38" rx="2" fill="url(#d)" ${line}/><path d="M24 22c0-6 3-8 8-8s8 2 8 8" fill="none" stroke="url(#m)" stroke-width="3"/><circle cx="32" cy="12" r="8" fill="url(#g)" ${line}/>`;
const shield=`<path d="M32 6l20 7v15c0 14-9 23-20 30C21 51 12 42 12 28V13z" fill="url(#s)" ${line}/><path d="M32 12l14 5v11c0 10-6 17-14 22-8-5-14-12-14-22V17z" fill="url(#m)" opacity=".85"/><path d="M32 18v26M22 28h20" stroke="#2b2218" stroke-width="2"/>`;
const helm=`<path d="M12 40c0-17 9-28 20-28s20 11 20 28v10H12z" fill="url(#s)" ${line}/><path d="M18 34h28v6H36v12h-8V40H18z" fill="#1c1712"/><path d="M32 12v-6" stroke="url(#m)" stroke-width="4" stroke-linecap="round"/>`;
const armor=`<path d="M20 8h24l12 8-6 12-4-2v32H18V26l-4 2-6-12z" fill="url(#s)" ${line}/><path d="M26 8c2 5 10 5 12 0" fill="none" stroke="#2b2218" stroke-width="1.5"/><path d="M24 22h16v14H24z" fill="url(#m)" opacity=".85" ${line}/><path d="M18 46h28" stroke="#2b2218" stroke-width="1.5"/>`;
const pants=`<path d="M18 6h28l4 52H36l-4-34-4 34H14z" fill="url(#s)" ${line}/><rect x="18" y="6" width="28" height="7" fill="url(#m)" ${line}/>`;
const gloves=`<path d="M20 58V30l-6-8 4-3 7 6V8h5v16V5h5v19V7h5v18l2-9h5l-3 16v26z" fill="url(#s)" ${line}/><rect x="19" y="48" width="27" height="10" fill="url(#m)" ${line}/>`;
const boots=`<path d="M20 6h16v32l18 8v12H14V40l6-2z" fill="url(#s)" ${line}/><rect x="18" y="6" width="20" height="7" fill="url(#m)" ${line}/><path d="M14 52h40" stroke="#2b2218" stroke-width="1.5"/>`;
const wings=`<path d="M31 18C24 6 8 4 2 10c6 2 8 6 8 10-4 0-7 2-7 6 5-1 9 1 9 5-3 1-4 4-3 7 6-3 14-2 22-10z" fill="url(#m)" ${line}/><path d="M33 18c7-12 23-14 29-8-6 2-8 6-8 10 4 0 7 2 7 6-5-1-9 1-9 5 3 1 4 4 3 7-6-3-14-2-22-10z" fill="url(#m)" ${line}/><path d="M12 14c6 2 12 6 18 10M52 14c-6 2-12 6-18 10" stroke="#8a6f3a" fill="none"/>`;
const ring=`<ellipse cx="32" cy="38" rx="17" ry="17" fill="none" stroke="url(#m)" stroke-width="7"/><ellipse cx="32" cy="38" rx="17" ry="17" fill="none" stroke="#2b2218" stroke-width="1"/><path d="M32 8l9 9-9 9-9-9z" fill="url(#g)" ${line}/>`;
const pendant=`<path d="M12 6c4 18 36 18 40 0" fill="none" stroke="url(#m)" stroke-width="2.5"/><path d="M32 22l12 14-12 20-12-20z" fill="url(#g)" ${line}/><circle cx="32" cy="22" r="4" fill="url(#m)" ${line}/>`;
const pet=`<circle cx="32" cy="40" r="12" fill="url(#m)" ${line}/><circle cx="18" cy="24" r="6" fill="url(#m)" ${line}/><circle cx="28" cy="16" r="6" fill="url(#m)" ${line}/><circle cx="40" cy="17" r="6" fill="url(#m)" ${line}/><circle cx="48" cy="26" r="6" fill="url(#m)" ${line}/>`;
const jewel=`<path d="M20 12h24l10 14-22 30L10 26z" fill="url(#g)" ${line}/><path d="M10 26h44M20 12l6 14 6-14 6 14 6-14M26 26l6 30 6-30" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.2"/>`;
const potion=`<rect x="26" y="6" width="12" height="8" rx="2" fill="url(#d)" ${line}/><path d="M27 14h10v8c9 4 13 11 13 18 0 10-8 18-18 18s-18-8-18-18c0-7 4-14 13-18z" fill="#c4423a" ${line}/><path d="M18 38c4 2 24 2 28 0" stroke="#ffffff" stroke-opacity=".5" fill="none"/>`;
const scroll=`<path d="M16 12h30c4 0 6 3 6 6v34c0 3-2 6-6 6H18c4 0 6-3 6-6V18c0-3-3-6-8-6z" fill="#efe3c2" ${line}/><circle cx="16" cy="16" r="5" fill="url(#d)" ${line}/><path d="M30 26h16M30 32h16M30 38h12" stroke="#8a6f3a" stroke-width="2"/>`;
const orb=`<circle cx="32" cy="32" r="18" fill="url(#g)" ${line}/><path d="M22 24c4-5 10-6 14-5" stroke="#ffffff" stroke-opacity=".7" stroke-width="2" fill="none"/>`;

const wingIndexes=new Set([0,1,2,3,4,5,6,36,37,38,39,40,41,42,43,49,50,130,131,132,133,134,135]);
const petIndexes=new Set([0,1,2,3,4,5,37,64,65,66,67,80,106,123]);
const jewelIds=new Set(['12_15','14_13','14_14','14_16','14_22','14_31','14_41','14_42','12_30','12_31','14_43','14_44']);

/** Picks the glyph for an Item by group and number. */
export function itemGlyph(group:number,index:number):string{
  if(jewelIds.has(group+'_'+index))return jewel;
  switch(group){
    case 0:return sword; case 1:return axe; case 2:return mace; case 3:return spear; case 4:return bow; case 5:return staff;
    case 6:return shield; case 7:return helm; case 8:return armor; case 9:return pants; case 10:return gloves; case 11:return boots;
    case 12:return wingIndexes.has(index)?wings:(index>=21&&index<=29)||index===35||(index>=44&&index<=48)?scroll:orb;
    case 13:return index===30?wings:[8,9,20,21,22,23,24,38,39,40,41].includes(index)?ring:[12,13,25,26,27,28].includes(index)?pendant:petIndexes.has(index)?pet:scroll;
    case 14:return index<=9||[35,36,37,38,39,40].includes(index)?potion:scroll;
    default:return scroll;
  }
}

/** Builds the full placeholder SVG for an Item; Excellent Items glow green. */
export function itemPlaceholderSvg(group:number,index:number,excellent:boolean):string{
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${defs(excellent)}<g filter="url(#x)">${itemGlyph(group,index)}</g></svg>`;
}
