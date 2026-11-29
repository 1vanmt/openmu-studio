/** All administrative mutations use one local-origin guard, including future routes. */
export function mutationPolicy(request:Request,{previewMode,port}:{previewMode:boolean,port:number}):{allowed:boolean,status?:number,error?:string}{
 if(request.method==='GET'||request.method==='HEAD')return {allowed:true};
 const host=request.headers.get('host'),origin=request.headers.get('origin'),url=new URL(request.url);
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(host??'')||origin!=='http://'+host)return {allowed:false,status:403,error:'Solicitud de otro origen rechazada.'};
 if(previewMode&&!['/api/login','/api/logout'].includes(url.pathname))return {allowed:false,status:403,error:'Esta candidata permite consultar. Los cambios están deshabilitados.'};
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return {allowed:false,status:415,error:'La operación requiere una solicitud JSON.'};
 return {allowed:true};
}
