// Pure helpers of the Logs page shared by the browser and Studio's server: a second redaction pass,
// the plain-text export of a view or file, and the follow-mode backoff.

/** Lines with any of these markers are replaced whole, like OpenMU's own log redaction, plus common connection string keys. */
const SENSITIVE=['password','passwd','pwd=','authorization','api-key','apikey','api_key','secret','token','recovery','securitycode',
 'connectionstring','connection string','user id=','userid=','bearer ','omu_','$2a$','$2b$','$2y$','cookie','private key','-----begin'];
// "Host=…;Port=…;Database=…" style connection strings, even without a password key.
const CONNECTION=/\b(?:host|server|data source|database|username)\s*=\s*[^;\s]+\s*;/i;
const IPV4=/\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const CONTROL=/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

export const LOG_REDACTED_LINE='[sensitive log line redacted]';
/** The largest export, in characters; the oldest entries are left out beyond it. */
export const LOG_EXPORT_LIMIT=1048576;
export const FOLLOW_BASE_MS=5000;
export const FOLLOW_MAX_MS=60000;

/** Redacts each line again in Studio: a credential-looking line is replaced, IPv4 addresses are hidden. */
export function redactLogText(text){
 return String(text??'').split('\n').map(line=>{
  const lower=line.toLowerCase();
  if(SENSITIVE.some(marker=>lower.includes(marker))||CONNECTION.test(line))return LOG_REDACTED_LINE;
  return line.replace(IPV4,'[address redacted]').replace(CONTROL,' ');
 }).join('\n');
}

/**
 * Plain text of entries (newest first, as shown) written oldest first, with a header describing the scope.
 * Bounded to LOG_EXPORT_LIMIT characters: the newest entries are kept.
 */
export function logsAsText(entries,{scope='',filters='',generatedAt=new Date().toISOString()}={}){
 const header=['# OpenMU logs exported by Studio','# Generated: '+generatedAt,...(scope?['# Scope: '+scope]:[]),...(filters?['# Filters: '+filters]:[]),
  '# Credential-like lines and addresses are redacted.',''];
 let size=header.join('\n').length+64,kept=[],omitted=0;
 for(const entry of entries??[]){
  const line=(entry.timestamp??'-')+' ['+entry.level+'] '+entry.file+' '+redactLogText(entry.text).replace(/\n/g,'\n    ');
  if(size+line.length+1>LOG_EXPORT_LIMIT){omitted++;continue;}
  size+=line.length+1;kept.push(line);
 }
 if(omitted)header.splice(header.length-1,0,'# Omitted: '+omitted+' older entries beyond '+LOG_EXPORT_LIMIT+' characters.');
 return header.join('\n')+'\n'+kept.reverse().join('\n')+'\n';
}

/** A safe download name for a view or a file. */
export function logsFileName(file,now=new Date()){
 const stamp=now.toISOString().slice(0,19).replace(/[:T]/g,'-');
 const base=typeof file==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(file)?file.replace(/\.(txt|log)$/i,''):'view';
 return 'openmu-logs-'+base+'-'+stamp+'.txt';
}

/** The next follow poll: 5 s, doubled after each failure, at most 60 s. */
export function followDelay(failures){
 const count=Number.isSafeInteger(failures)&&failures>0?Math.min(failures,10):0;
 return Math.min(FOLLOW_BASE_MS*2**count,FOLLOW_MAX_MS);
}
