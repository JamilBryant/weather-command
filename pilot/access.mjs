const decode=(s)=>{
  if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error('Invalid token encoding');
  return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
};
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
const utf8=new TextEncoder();
let keyCache=null,inFlight=null;
async function keys(issuer,force=false){
 if(!force&&keyCache?.issuer===issuer&&keyCache.until>Date.now())return keyCache.keys;
 if(inFlight?.issuer===issuer)return inFlight.promise;
 const promise=(async()=>{
   const res=await fetch(issuer+'/cdn-cgi/access/certs',{signal:AbortSignal.timeout(6500),redirect:'error'});
   if(!res.ok)throw Error('Signing keys unavailable');
   const result=await res.json();
   if(!Array.isArray(result.keys)||!result.keys.length||result.keys.length>20)throw Error('Invalid signing keys');
   keyCache={issuer,keys:result.keys,until:Date.now()+600000};
   return keyCache.keys;
 })().finally(()=>{inFlight=null;});
 inFlight={issuer,promise};return promise;
}
export async function verifyAccess(token,{issuer,audience},now=Date.now()){
 try{
   if(typeof issuer!=='string'||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!/^[a-f0-9]{64}$/.test(audience||''))return false;
   if(typeof token!=='string'||token.length>12000)return false;
   const t=token.split('.');if(t.length!==3)return false;
   const [h,b,s]=t, header=json(h), claims=json(b), seconds=Math.floor(now/1000);
   if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>200)return false;
   if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(audience)||!Number.isFinite(claims.exp)||claims.exp<=seconds)return false;
   if(!Number.isFinite(claims.iat)||claims.iat>seconds+60||(claims.nbf!=null&&(!Number.isFinite(claims.nbf)||claims.nbf>seconds+60)))return false;
   if(typeof claims.sub!=='string'||!claims.sub||typeof claims.email!=='string'||!claims.email.includes('@'))return false;
   let available=await keys(issuer);
   let jwk=available.find(k=>k.kid===header.kid&&k.kty==='RSA');
   if(!jwk&&keyCache?.until<Date.now()+590000){
     available=await keys(issuer,true);jwk=available.find(k=>k.kid===header.kid&&k.kty==='RSA');
   }
   if(!jwk)return false;
   const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
   return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),utf8.encode(h+'.'+b));
 }catch{return false;}
}
