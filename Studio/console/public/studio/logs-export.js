// Pure helpers of the Logs page shared by the browser and Studio's server: a second redaction pass,
// the plain-text export of a view or file, and the follow-mode backoff.

/** Lines with any of these markers are replaced whole. OpenMU applies the same rules (StudioLogOperations) before its text filter; this is the second pass. */
const SENSITIVE=['password','passwd','pwd=','authorization','api-key','apikey','api_key','secret','recovery','securitycode',
 'connectionstring','connection string','user id=','userid=','bearer ','omu_','$2a$','$2b$','$2y$','cookie','private key','-----begin'];
// Password keys with optional spaces ("Pwd = x", pass=, pw=), "Host=…;Database=…" connection strings even without a password key,
// credentials in URLs (scheme://user:pass@) and JWTs (eyJ…). "token" only counts with a value (token=, Token:, "access_token": …),
// so stack frames naming CancellationToken stay readable.
const SENSITIVE_PATTERN=/(?<![a-z0-9_.-])[a-z0-9_.-]*token["']?\s*[=:]\s*\S|\b(?:pwd|pw|pass|passwd|user\s*id)\s*=|\b(?:host|server|data\s+source|database|username)\s*=\s*[^;\s]+\s*;|(?<![a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]*@|\beyJ[a-z0-9_-]{8,}/i;
const EMAIL=/(?<![a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const IPV4=/\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const CONTROL=/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

export const LOG_REDACTED_LINE='[sensitive log line redacted]';
/** The largest export, in UTF-8 bytes; the oldest entries are left out beyond it. */
export const LOG_EXPORT_LIMIT=1048576;
export const FOLLOW_BASE_MS=5000;
export const FOLLOW_MAX_MS=60000;

/** Redacts each line again in Studio: a credential-looking line is replaced, IPv4 and e-mail addresses are hidden. */
export function redactLogText(text){
 return String(text??'').split('\n').map(line=>{
  const lower=line.toLowerCase();
  if(SENSITIVE.some(marker=>lower.includes(marker))||SENSITIVE_PATTERN.test(line))return LOG_REDACTED_LINE;
  return line.replace(IPV4,'[address redacted]').replace(EMAIL,'[email redacted]').replace(CONTROL,' ');
 }).join('\n');
}

/** The UTF-8 size of a string, without encoding it. */
export function utf8Length(text){
 let size=0;
 for(let i=0;i<text.length;i++){
  const code=text.charCodeAt(i);
  if(code<0x80)size+=1;
  else if(code<0x800)size+=2;
  else if(code>=0xd800&&code<=0xdbff&&i+1<text.length&&(text.charCodeAt(i+1)&0xfc00)===0xdc00){size+=4;i++;}
  else size+=3;
 }
 return size;
}

/**
 * Plain text of entries (newest first, as shown) written oldest first, with a header describing the scope.
 * Bounded to LOG_EXPORT_LIMIT UTF-8 bytes: the newest entries are kept.
 */
export function logsAsText(entries,{scope='',filters='',generatedAt=new Date().toISOString()}={}){
 const header=['# OpenMU logs exported by Studio','# Generated: '+generatedAt,...(scope?['# Scope: '+scope]:[]),...(filters?['# Filters: '+filters]:[]),
  '# Credential-like lines and addresses are redacted.',''];
 // 96 bytes are reserved for the omission line added below.
 let size=utf8Length(header.join('\n'))+96,kept=[],omitted=0;
 for(const entry of entries??[]){
  const line=(entry.timestamp??'-')+' ['+entry.level+'] '+entry.file+' '+redactLogText(entry.text).replace(/\n/g,'\n    ');
  const bytes=utf8Length(line)+1;
  if(size+bytes>LOG_EXPORT_LIMIT){omitted++;continue;}
  size+=bytes;kept.push(line);
 }
 if(omitted)header.splice(header.length-1,0,'# Omitted: '+omitted+' older entries beyond '+LOG_EXPORT_LIMIT+' bytes.');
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
