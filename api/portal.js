const crypto = require('node:crypto');
const ORIGIN=process.env.SITE_URL;
const BASE=process.env.SUPABASE_URL;
const KEY=process.env.SUPABASE_PUBLISHABLE_KEY;
const ACCESS='__Host-sb_access',VERIFIER='__Host-sb_pkce';
const cookie=(name,value,age)=>name+'='+encodeURIComponent(value)+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
const clear=n=>cookie(n,'',0);
const parse=req=>Object.fromEntries((req.headers.cookie||'').split(';').filter(s=>s.includes('=')).map(s=>{const i=s.indexOf('=');return [s.slice(0,i).trim(),decodeURIComponent(s.slice(i+1))]}));
function response(res,status,data){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data))}
function redirect(res,path){res.statusCode=303;res.setHeader('Location',ORIGIN+path);res.end()}
async function remote(path,token,method='GET',data){const headers={apikey:KEY,Accept:'application/json'};if(token)headers.Authorization='Bearer '+token;if(data!==undefined)headers['Content-Type']='application/json';const r=await fetch(BASE+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(12000)});const raw=await r.text();let val;try{val=raw?JSON.parse(raw):null}catch{val=null}if(!r.ok){const e=new Error('Operation rejected by authentication or database service.');e.status=r.status===401?401:r.status===403?403:400;throw e}return val}
const rpc=(name,args,token)=>remote('/rest/v1/rpc/'+name,token,'POST',args);
const read=(name,select,token,order='')=>remote('/rest/v1/'+name+'?select='+encodeURIComponent(select)+'&limit=100'+(order?'&order='+encodeURIComponent(order):''),token);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const str=(x,min,max)=>typeof x==='string'&&x.trim().length>=min&&x.length<=max;
const bad=()=>{const e=new Error('Invalid input. Check the form fields.');e.status=400;throw e};
async function state(token){
 if(!token)return {authenticated:false};
 const user=await remote('/auth/v1/user',token);
 const role=await rpc('effective_role',{},token);
 if(role)return {authenticated:true,role,email:user.email,mfaRequired:false};
 const registered=await rpc('provision_google_profile',{},token);
 if(registered==='client')throw Object.assign(new Error('Account unavailable.'),{status:403});
 return {authenticated:true,role:registered,email:user.email,mfaRequired:true,factors:(user.factors||[]).filter(f=>f.factor_type==='totp'&&f.status==='verified').map(f=>({id:f.id,name:f.friendly_name||'Authenticator'}))};
}
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(!ORIGIN||!BASE||!KEY)return response(res,503,{error:'Backend configuration incomplete.'});
 const u=new URL(req.url,ORIGIN),action=u.searchParams.get('action')||'state';
 try{
  const c=parse(req),token=c[ACCESS];
  if(req.method==='GET'&&action==='health'){
   const s=await read('services','id,title',null,'sort_order.asc');
   let google=false;try{const settings=await remote('/auth/v1/settings',null);google=settings?.external?.google===true}catch{}
   return response(res,200,{database:true,services:s.length,googleConfigured:google,paymentsEnabled:false,filesEnabled:false});
  }
  if(req.method==='GET'&&action==='services')return response(res,200,await read('services','id,title,description',null,'sort_order.asc'));
  if(req.method==='GET'&&action==='login'){
   const settings=await remote('/auth/v1/settings',null);
   if(settings?.external?.google!==true)return redirect(res,'/portal.html?notice=google');
   const verifier=crypto.randomBytes(48).toString('base64url'),challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
   const p=new URLSearchParams({provider:'google',redirect_to:ORIGIN+'/api/portal?action=callback',code_challenge:challenge,code_challenge_method:'s256'});
   res.setHeader('Set-Cookie',cookie(VERIFIER,verifier,600));res.statusCode=303;res.setHeader('Location',BASE+'/auth/v1/authorize?'+p.toString());return res.end()
  }
  if(req.method==='GET'&&action==='callback'){
   try{
    const code=u.searchParams.get('code');
    if(!code||!c[VERIFIER])throw Error('Missing authorization code');
    const session=await remote('/auth/v1/token?grant_type=pkce',null,'POST',{auth_code:code,code_verifier:c[VERIFIER]});
    await rpc('provision_google_profile',{},session.access_token);
    res.setHeader('Set-Cookie',[clear(VERIFIER),cookie(ACCESS,session.access_token,Math.min(1800,session.expires_in||1800))]);
    return redirect(res,'/portal.html')
   }catch{res.setHeader('Set-Cookie',[clear(VERIFIER),clear(ACCESS)]);return redirect(res,'/portal.html?notice=auth')}
  }
  if(req.method==='GET'&&action==='state'){
   if(!token)return response(res,200,{authenticated:false});
   try{return response(res,200,await state(token))}catch{res.setHeader('Set-Cookie',clear(ACCESS));return response(res,200,{authenticated:false})}
  }
  if(!token)return response(res,401,{error:'Sign in required.'});
  if(req.method==='GET'&&action==='data'){
   const me=await state(token);if(me.mfaRequired)return response(res,403,{error:'Complete staff MFA.'});
   const tables={requests:['client_requests','id,client_id,service_id,title,requirements,deadline,status,created_at','created_at.desc'],quotations:['quotations','id,request_id,version,scope,total_minor,currency,milestones,valid_until,estimated_completion,accepted_at','version.desc'],projects:['projects','id,code,title,status,total_minor,currency,milestones,expected_completion','created_at.desc'],sections:['research_sections','id,project_id,title,status,sort_order','sort_order.asc'],messages:['messages','id,project_id,body,internal,created_at,sender_id','created_at.desc'],payments:['payments','id,project_id,amount_minor,refunded_minor,status,method,created_at','created_at.desc'],authors:['project_authors','id,project_id,name,affiliation,contribution,sort_order','sort_order.asc'],files:['project_files','id,project_id,label,version,released,locked,required_pct,scan_state','created_at.desc']};
   if(['admin','super_admin'].includes(me.role))tables.profiles=['profiles','id,email,display_name,active','created_at.desc'];
   if(me.role==='super_admin')tables.audit=['audit_logs','id,actor_role,action,created_at,project_id','created_at.desc'];
   const data=Object.fromEntries(await Promise.all(Object.entries(tables).map(async([k,[t,s,o]])=>[k,await read(t,s,token,o)])));
   return response(res,200,{me,data})
  }
  if(req.method!=='POST')return response(res,405,{error:'Method not allowed.'});
  if(req.headers.origin!==ORIGIN||!String(req.headers['content-type']||'').startsWith('application/json'))return response(res,403,{error:'Invalid request origin.'});
  if(Number(req.headers['content-length']||0)>20000)return response(res,413,{error:'Request too large.'});
  let b=req.body;if(typeof b==='string')b=JSON.parse(b);if(!b||typeof b!=='object'||Array.isArray(b))bad();
  if(action==='logout'){try{await remote('/auth/v1/logout',token,'POST',{})}catch{}res.setHeader('Set-Cookie',clear(ACCESS));return response(res,200,{ok:true})}
  const me=await state(token);
  if(action==='mfa-enroll'){
   if(!me.mfaRequired||me.factors?.length)return response(res,403,{error:'Enrollment unavailable.'});
   const f=await remote('/auth/v1/factors',token,'POST',{factor_type:'totp',friendly_name:'ScholarBridge staff'});
   return response(res,200,{factorId:f.id,secret:f.totp?.secret});
  }
  if(action==='mfa-verify'){
   if(!me.mfaRequired||!UUID.test(b.factorId||'')||!/^\d{6}$/.test(b.code||''))bad();
   const f=await remote('/auth/v1/factors/'+b.factorId+'/challenge',token,'POST',{});
   const session=await remote('/auth/v1/factors/'+b.factorId+'/verify',token,'POST',{challenge_id:f.id,code:b.code});
   if(!session.access_token)throw Error('Verification incomplete');
   if(!(await rpc('effective_role',{},session.access_token)))return response(res,403,{error:'MFA assurance not established.'});
   res.setHeader('Set-Cookie',cookie(ACCESS,session.access_token,Math.min(1800,session.expires_in||1800)));return response(res,200,{ok:true})
  }
  if(me.mfaRequired)return response(res,403,{error:'Staff MFA required.'});
  let name,args;
  switch(action){
   case 'request':
    if(me.role!=='client'||!str(b.service,1,50)||!str(b.title,3,300)||!str(b.details,10,5000)||b.declaration!==true||(b.due&&!date(b.due)))bad();
    name='submit_request';args={service:b.service,project_title:b.title,details:b.details,due:b.due||null,declaration:true};break;
   case 'quote':
    if(!UUID.test(b.requestId||'')||!str(b.scope,10,5000)||!Number.isSafeInteger(b.amountMinor)||b.amountMinor<1||b.amountMinor>9000000000000||!date(b.due)||!Number.isInteger(b.validDays)||b.validDays<1||b.validDays>30)bad();
    name='issue_quote';args={rid:b.requestId,scope_text:b.scope,amount:b.amountMinor,due:b.due,valid_days:b.validDays};break;
   case 'accept':
    if(!UUID.test(b.quoteId||''))bad();name='accept_quote';args={qid:b.quoteId};break;
   case 'section':
    if(!UUID.test(b.sectionId||'')||!['Not Started','In Progress','Completed','Under Internal Review','Under Client Review','Revision Required','Approved'].includes(b.status))bad();name='update_section';args={sid:b.sectionId,new_status:b.status};break;
   case 'message':
    if(!UUID.test(b.projectId||'')||!str(b.body,1,4000))bad();name='send_message';args={pid:b.projectId,message:b.body,staff_only:b.internal===true};break;
   case 'invite':
    if(!str(b.email,3,254)||!b.email.includes('@')||!['admin','research_manager','researcher','reviewer','finance','support'].includes(b.role))bad();name='invite_staff';args={em:b.email,requested:b.role};break;
   case 'active':
    if(!UUID.test(b.userId||'')||typeof b.active!=='boolean')bad();name='set_account_active';args={target:b.userId,enabled:b.active};break;
   default:return response(res,404,{error:'Unknown operation.'})
  }
  const result=await rpc(name,args,token);return response(res,200,{ok:true,result})
 }catch(e){return response(res,e.status||503,{error:e.status?e.message:'Service unavailable. No changes were confirmed.'})}
};