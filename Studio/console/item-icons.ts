type Lookup = (name: string) => Promise<Blob|null>;
const itemIconName=/^\/item-icons\/(item_(?:[0-9]|1[0-5])_(0|[1-9][0-9]{0,3})_(?:[0-9]|1[0-5])(?:_e)?\.png)$/;
const fallback='<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 10 49 23v18L32 54 15 41V23Z" fill="#e9e2cf" stroke="#b59a5e" stroke-width="2"/><path d="m22 35 10-12 10 12-10 9Z" fill="#275c50"/></svg>';

/** Serves only installed item thumbnails; no arbitrary filesystem path is accepted. */
export async function itemIconResponse(pathname: string, headers: Record<string,string>, lookup: Lookup = async name => {
  const file=Bun.file(new URL('../runtime/client/items/'+name,import.meta.url));
  return await file.exists()?file:null;
}): Promise<Response|null> {
  const match=pathname.match(itemIconName);
  if(!match||Number(match[2])>1023)return null;
  let file: Blob|null=null;
  try {file=await lookup(match[1]);}catch{}
  return new Response(file??fallback,{headers:{...headers,'Content-Type':file?'image/png':'image/svg+xml; charset=utf-8'}});
}