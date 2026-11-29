export const SHOP_COLUMNS=8;
export const SHOP_ROWS=15;
export const SHOP_CELLS=SHOP_COLUMNS*SHOP_ROWS;
export function requireGeometry(geometry){
 if(geometry?.columns!==SHOP_COLUMNS||geometry?.rows!==SHOP_ROWS)throw new Error('La tienda no informa una cuadrícula completa de 8 × 15. Actualiza la lectura.');
 return geometry;
}
export function itemCells(item,geometry={columns:SHOP_COLUMNS,rows:SHOP_ROWS}){
 requireGeometry(geometry);
 const {width,height,itemSlot}=item??{};
 if(!Number.isInteger(width)||width<1||width>geometry.columns||!Number.isInteger(height)||height<1||height>geometry.rows||!Number.isInteger(itemSlot)||itemSlot<0||itemSlot>=SHOP_CELLS)throw new Error('Faltan tamaño o posición válidos de un Item.');
 const x=itemSlot%geometry.columns,y=Math.floor(itemSlot/geometry.columns);
 if(x+width>geometry.columns||y+height>geometry.rows)throw new Error('El Item saldría de los límites de la tienda.');
 return Array.from({length:height},(_,dy)=>Array.from({length:width},(_,dx)=>(y+dy)*geometry.columns+x+dx)).flat();
}
export function buildOccupancy(items,geometry={columns:SHOP_COLUMNS,rows:SHOP_ROWS}){
 requireGeometry(geometry);if(!Array.isArray(items)||items.length>SHOP_CELLS)throw new Error('La lista de productos está incompleta.');
 const grid=Array(SHOP_CELLS).fill(null),ids=new Set();
 for(const item of items){if(typeof item.id!=='string'||!item.id||ids.has(item.id))throw new Error('Las ofertas no tienen identidades únicas.');ids.add(item.id);for(const cell of itemCells(item,geometry)){if(grid[cell]!==null)throw new Error('La lectura contiene productos superpuestos.');grid[cell]=item.id;}}
 return grid;
}
export function placementStatus(items,item,slot,geometry={columns:SHOP_COLUMNS,rows:SHOP_ROWS}){
 try{const grid=buildOccupancy(items.filter(row=>row.id!==item.id),geometry),cells=itemCells({...item,itemSlot:slot},geometry);if(cells.some(cell=>grid[cell]!==null))return {allowed:false,reason:'Ese espacio ya contiene otro producto.'};return {allowed:true,cells};}
 catch(error){return {allowed:false,reason:error.message};}
}
export function firstFreeSlot(items,item,geometry={columns:SHOP_COLUMNS,rows:SHOP_ROWS}){
 for(let slot=0;slot<SHOP_CELLS;slot++)if(placementStatus(items,item,slot,geometry).allowed)return slot;
 return null;
}
export function gridKeySlot(slot,key,geometry={columns:SHOP_COLUMNS,rows:SHOP_ROWS}){
 requireGeometry(geometry);if(!Number.isInteger(slot)||slot<0||slot>=SHOP_CELLS)return 0;
 const x=slot%geometry.columns,y=Math.floor(slot/geometry.columns);
 if(key==='ArrowRight')return y*geometry.columns+Math.min(x+1,geometry.columns-1);
 if(key==='ArrowLeft')return y*geometry.columns+Math.max(0,x-1);
 if(key==='ArrowDown')return Math.min(y+1,geometry.rows-1)*geometry.columns+x;
 if(key==='ArrowUp')return Math.max(0,y-1)*geometry.columns+x;
 if(key==='Home')return y*geometry.columns;
 if(key==='End')return y*geometry.columns+geometry.columns-1;
 return slot;
}
