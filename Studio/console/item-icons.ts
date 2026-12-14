import {itemPlaceholderSvg} from './item-icon-glyphs';
type Lookup = (name: string) => Promise<Blob|null>;
const itemIconName=/^\/item-icons\/(item_([0-9]|1[0-5])_(0|[1-9][0-9]{0,3})_(?:[0-9]|1[0-5])(_e)?\.png)$/;

/** Serves only installed item thumbnails; no arbitrary filesystem path is accepted. */
export async function itemIconResponse(pathname: string, headers: Record<string,string>, lookup: Lookup = async name => {
  const file=Bun.file(new URL('../runtime/client/items/'+name,import.meta.url));
  return await file.exists()?file:null;
}): Promise<Response|null> {
  const match=pathname.match(itemIconName);
  if(!match||Number(match[3])>1023)return null;
  let file: Blob|null=null;
  try {file=await lookup(match[1]);}catch{}
  return new Response(file??itemPlaceholderSvg(Number(match[2]),Number(match[3]),!!match[4]),{headers:{...headers,'Content-Type':file?'image/png':'image/svg+xml; charset=utf-8'}});
}