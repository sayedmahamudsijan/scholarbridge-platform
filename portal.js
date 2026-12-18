'use strict';
const $=s=>document.querySelector(s);
const elem=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const add=(parent,...children)=>{children.forEach(n=>parent.append(n));return parent};
const section=(title,sub)=>{const n=elem('section',undefined,'card');add(n,elem('h2',title));if(sub)add(n,elem('p',sub,'subtle'));return n};
const btn=(text,fn,secondary=false)=>{const b=elem('button',text,secondary?'secondary':'');b.type='button';b.addEventListener('click',fn);return b};
const input=(type,name,required=true)=>{const n=elem('input');n.type=type;n.name=name;n.required=required;return n};
const textarea=name=>{const n=elem('textarea');n.name=name;n.required=true;n.maxLength=5000;return n};
const select=(name,options)=>{const n=elem('select');n.name=name;n.required=true;options.forEach(([v,label])=>{const o=elem('option',label);o.value=v;n.append(o)});return n};
const field=(label,control)=>add(elem('label',label),control);
const status=(message,error=false)=>{$('#status').replaceChildren(elem('p',message,error?'error':'success'))};
const badge=s=>elem('span',String(s||'').replaceAll('_',' '),'pill');
const bdt=n=>new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT'}).format(Number(n)/100);
const when=s=>s?new Date(s).toLocaleDateString('en-GB',{timeZone:'Asia/Dhaka'}):'Not set';
const fmt=s=>String(s||'').replaceAll('_',' ');
const stages=['Not Started','In Progress','Completed','Under Internal Review','Under Client Review','Revision Required','Approved'];
let me=null,data={},services=[],active='Overview',pending=false;
const qs=new URLSearchParams(location.search);
const ADMIN=document.body.dataset.admin==='true';const adminRoles=['admin','super_admin'];let ownerEmail='';
async function api(action,body){const res=await fetch('/api/portal?action='+encodeURIComponent(action),{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});const result=await res.json();if(!res.ok)throw Error(result.error||'Request failed.');return result}
async function work(fn){if(pending)return;pending=true;try{await fn()}catch(e){status(e.message,true)}finally{pending=false}}
const form=(controls,label,fn)=>{const f=elem('form');add(f,...controls);const submit=elem('button',label);submit.type='submit';f.append(submit);f.onsubmit=e=>{e.preventDefault();if(pending)return;const fields=Object.fromEntries(new FormData(f));work(async()=>{submit.disabled=true;try{await fn(fields);f.reset()}finally{submit.disabled=false}})};return f};
function empty(parent,message){parent.append(elem('p',message,'subtle'))}
function heading(title,sub){$('#heading').textContent=title;$('#subtitle').textContent=sub}
function item(title,details,state){const n=elem('article',undefined,'item');add(n,add(elem('div',undefined,'row'),elem('h3',title),badge(state)));for(const d of details)if(d)add(n,elem('p',d,'subtle'));return n}
const isManager=()=>['super_admin','admin','research_manager'].includes(me?.role);
function metric(label,n){return add(elem('div',undefined,'metric'),elem('small',label),elem('strong',n))}
function requestName(id){return data.requests?.find(x=>x.id===id)?.title||'Research quotation'}
function projectName(id){return data.projects?.find(x=>x.id===id)?.title||'Project '+id.slice(0,8)}
function serviceName(id){return services.find(x=>x.id===id)?.title||id}
function tabs(){const names=['Overview','Requests','Quotations','Projects','Messages','Payments','Notifications'];if(['admin','super_admin'].includes(me.role))names.push('Website');if(me.role==='super_admin'||me.role==='admin')names.push('Accounts');if(me.role==='super_admin')names.push('Audit');if(!names.includes(active))active='Overview';$('#tabs').replaceChildren(...names.map(name=>{const b=btn(name,()=>{active=name;tabs();render()});b.setAttribute('aria-current',String(active===name));return b}))}
async function refresh(message){const result=await api(ADMIN?'admin-data':'data');me=result.me;data=result.data;tabs();render();if(message)status(message)}
function render(){const view=$('#view');view.replaceChildren();if(!me)return;
 if(active==='Overview'){
  const root=section('Workspace overview','Information shown here is restricted to your authorized records.');add(root,add(elem('div',undefined,'grid'),metric('Requests',data.requests.length),metric('Quotations',data.quotations.length),metric('Projects',data.projects.length),metric('Verified payments',bdt(data.payments.filter(p=>p.status==='verified').reduce((n,p)=>n+Number(p.amount_minor)-Number(p.refunded_minor),0)))));
  if(me.role==='client'&&!data.projects.length){add(root,elem('p','No research projects yet. Start your research journey by exploring our professional services.'),btn('Explore Research Services',()=>location.assign('/#services'),true),btn('Submit research request',()=>{active='Requests';tabs();render()}))}
  view.append(root);return
 }
 if(active==='Requests'){
  if(me.role==='client'){
   const root=section('Submit a research request','ScholarBridge offers ethical mentoring, editing and methodological guidance. Do not include confidential raw data or upload research documents at this stage.');
   const svc=select('service',services.map(s=>[s.id,s.title]));const pre=qs.get('service');if(services.some(s=>s.id===pre))svc.value=pre;
   const title=input('text','title');title.minLength=3;title.maxLength=300;
   const details=textarea('details');details.minLength=10;
   const due=input('date','due',false),check=input('checkbox','declaration');check.value='yes';
   add(root,form([field('Service',svc),field('Research title or topic',title),field('Scope and requirements',details),field('Requested deadline (optional)',due),add(elem('label',undefined,'check'),check,elem('span','I confirm the research and data are genuine and mine to use, and I remain responsible for following institutional and publication rules.'))],'Submit request',async f=>{await api('request',{service:f.service,title:f.title,details:f.details,due:f.due||null,declaration:f.declaration==='yes'});await refresh('Request submitted.')}));view.append(root)
  }
  const root=section(me.role==='client'?'My requests':'Research requests');if(!data.requests.length)empty(root,'No requests to display.');
  for(const r of data.requests){const n=item(r.title,[serviceName(r.service_id),r.requirements,'Requested deadline: '+when(r.deadline),'Submitted: '+when(r.created_at)],r.status);
   if(isManager()&&['submitted','quoted','needs_information'].includes(r.status)){
    const scope=textarea('scope');scope.minLength=10;const amount=input('number','amount');amount.min='0.01';amount.step='0.01';amount.max='90000000000';const valid=input('number','validDays');valid.min='1';valid.max='30';valid.value='7';
    const d=elem('details');add(d,elem('summary','Prepare quotation'),form([field('Agreed deliverables and scope',scope),field('Total BDT',amount),field('Estimated completion',input('date','due')),field('Validity (days)',valid)],'Send quotation',async f=>{await api('quote',{requestId:r.id,scope:f.scope,amountMinor:Math.round(Number(f.amount)*100),due:f.due,validDays:Number(f.validDays)});await refresh('Quotation issued.')}));n.append(d)
    n.append(add(elem('div',undefined,'row'),btn('Request more information',()=>work(async()=>{await api('decision',{requestId:r.id,decision:'needs_information'});await refresh('Request updated.')}),true),btn('Reject request',()=>work(async()=>{if(!confirm('Reject this request?'))return;await api('decision',{requestId:r.id,decision:'rejected'});await refresh('Request rejected.')}),true)));
   }root.append(n)
  }view.append(root);return
 }
 if(active==='Quotations'){
  const root=section('Quotations','Versioned scope and financial terms. Acceptance freezes the agreed price and milestones.');
  if(!data.quotations.length)empty(root,'No quotations to display.');
  for(const q of data.quotations){const newest=!data.quotations.some(o=>o.request_id===q.request_id&&o.version>q.version);
   const request=data.requests.find(r=>r.id===q.request_id);
   const allowed=me.role==='client'&&newest&&!q.accepted_at&&request?.status==='quoted'&&new Date(q.valid_until)>new Date();
   const n=item(requestName(q.request_id),[q.scope,'Total: '+bdt(q.total_minor),'Milestones: '+q.milestones.join('% / ')+'%','Expected completion: '+when(q.estimated_completion),'Valid until: '+when(q.valid_until)],q.accepted_at?'Accepted':newest?'Version '+q.version:'Superseded');
   if(allowed)n.append(btn('Accept quotation',()=>work(async()=>{if(!window.confirm('Accept this scope, amount and milestone schedule?'))return;await api('accept',{quoteId:q.id});active='Projects';await refresh('Quotation accepted and research project created.')})));root.append(n)
  }view.append(root);return
 }
 if(active==='Projects'){
  const root=section('Research projects','Project progress, payment ledger and document visibility are governed by database permissions. Online payment and file release are not yet enabled.');
  if(!data.projects.length)empty(root,'No research projects available.');
  for(const p of data.projects){const paid=data.payments.filter(x=>x.project_id===p.id&&x.status==='verified').reduce((n,x)=>n+Number(x.amount_minor)-Number(x.refunded_minor),0);
   const n=item(p.title,[p.code,'Expected completion: '+when(p.expected_completion),'Agreed price: '+bdt(p.total_minor),'Verified paid: '+bdt(paid)+' · Balance: '+bdt(Math.max(0,Number(p.total_minor)-paid))],p.status);
   const sections=data.sections.filter(s=>s.project_id===p.id);if(sections.length){const progress=elem('progress');progress.max=sections.length;progress.value=sections.filter(s=>['Completed','Approved'].includes(s.status)).length;progress.setAttribute('aria-label','Completed research stages');add(n,elem('h3','Research stages'),progress);
    for(const s of sections){const row=add(elem('div',undefined,'row line'),elem('span',s.title),badge(s.status));if(isManager()||me.role==='researcher'){const sel=select('status',(isManager()?stages:stages.filter(v=>!['Under Client Review','Approved'].includes(v))).map(v=>[v,v]));sel.value=s.status;const f=form([field('Update stage',sel)],'Save',async f=>{await api('section',{sectionId:s.id,status:f.status});await refresh('Stage updated.')});row.append(f)}n.append(row)}
   }else empty(n,'Stage visibility is subject to your payment threshold and permissions.');
   const authors=data.authors.filter(a=>a.project_id===p.id);if(authors.length){n.append(elem('h3','Authorship'));authors.forEach(a=>n.append(elem('p',a.name+' · '+(a.affiliation||'')+' · '+(a.contribution||''))))}
   const files=data.files.filter(f=>f.project_id===p.id);if(files.length){n.append(elem('h3','Deliverable records'));files.forEach(f=>n.append(elem('p',f.label+' · Version '+f.version+' · '+f.scan_state+' · '+(f.released&&!f.locked?'Released':'Locked'))))}
   projectControls(n,p);
   root.append(n)
  }view.append(root);return
 }
 if(active==='Messages'){
  const root=section('Project communication','Client-visible discussions are separated from internal staff messages.');
  if(data.projects.length){const body=textarea('body');body.maxLength=4000;const ctr=[field('Project',select('projectId',data.projects.map(p=>[p.id,p.title+' ('+p.code+')']))),field('Message',body)];if(me.role!=='client'){const c=input('checkbox','internal',false);c.value='yes';ctr.push(add(elem('label',undefined,'check'),c,elem('span','Internal staff message')))}root.append(form(ctr,'Send message',async f=>{await api('message',{projectId:f.projectId,body:f.body,internal:f.internal==='yes'});await refresh('Message sent.')}))}
  if(!data.messages.length)empty(root,'No messages to display.');for(const m of data.messages)root.append(item(projectName(m.project_id),[m.body,when(m.created_at)],m.internal?'Internal':'Client-visible'));view.append(root);return
 }
 
if(active==='Payments'){
  const root=section('Payments and bank verification','Bank transfers require verified business banking details. This portal records confirmed transactions; it never sends money or processes a card payment.');
  const finance=['super_admin','finance'].includes(me.role), bank=data.bankSettings?.[0], instructions=data.bankInstructions?.[0];
  if(me.role==='super_admin'){
   const fields=[field('Bank name',textField('bank',bank?.bank_name||'','text',false)),field('Business account holder',textField('holder',bank?.account_name||'','text',false)),field('Business account number',textField('account',bank?.account_number||'','text',false)),field('Branch',textField('branch',bank?.branch||'','text',false)),field('Transfer instructions',textField('notes',bank?.instructions||'','text',false)),checkField('enabled','I have verified these business banking details and authorize showing them to clients with accepted projects.',bank?.enabled===true)];
   detail(root,'Configure bank transfer',form(fields,'Save bank settings',async f=>{await api('bank-config',{bank:f.bank,holder:f.holder,account:f.account,branch:f.branch,notes:f.notes,enabled:f.enabled==='yes'});await refresh('Bank transfer settings saved.')}));
  }
  if(finance)root.append(elem('p',bank?.enabled?'Bank transfers enabled. Verify actual deposits against your bank statement.':'Bank transfer instructions are disabled until the owner configures them.','subtle'));
  if(me.role==='client'){
   if(instructions?.enabled){
    const n=item('Business bank transfer',[instructions.bank_name,instructions.account_name,'Account: '+instructions.account_number,instructions.branch,instructions.instructions],'Owner configured');
    const open=(data.projects||[]).filter(p=>!['closed','archived','approved'].includes(p.status));
    if(open.length)detail(n,'Report a completed bank transfer',form([field('Project',select('projectId',open.map(p=>[p.id,p.title]))),field('Amount transferred (BDT)',textField('amount','','number')),field('Bank transaction reference',textField('reference')),field('Transfer date',textField('date','','date'))],'Submit for verification',async f=>{await api('bank-claim',{projectId:f.projectId,amountMinor:Math.round(Number(f.amount)*100),reference:f.reference,date:f.date});await refresh('Transfer claim received; it is not verified yet.')}));
    root.append(n);
   }else empty(root,'Bank transfers are not enabled for your account. Do not send money until official instructions appear.');
  }
  for(const c of data.bankClaims||[]){
   const n=item(projectName(c.project_id),[bdt(c.amount_minor),'Reference: '+c.bank_reference,'Transfer date: '+c.transfer_date,c.review_note||''],c.status);
   if(finance&&c.status==='pending')detail(n,'Review transfer claim',form([field('Decision',select('decision',[['rejected','Reject'],['verified','Verify actual deposit']])),field('Review note / statement reconciliation',textarea('note')),checkField('confirmed','I checked the actual bank statement and confirmed the amount and transaction reference.')],'Record review',async f=>{if(f.decision==='verified'&&!confirm('Record this actual verified deposit?'))return;await api('bank-review',{id:c.id,decision:f.decision,note:f.note,confirmed:f.confirmed==='yes'});await refresh('Bank transfer review recorded.')}));
   root.append(n);
  }
  if(!data.payments?.length)empty(root,'No ledger records.');
  for(const p of data.payments||[]){
   const n=item(projectName(p.project_id),[bdt(p.amount_minor),'Refunded: '+bdt(p.refunded_minor),fmt(p.method),when(p.created_at)],p.status);
   if(finance&&p.method==='bank'&&p.status==='verified'&&Number(p.refunded_minor)<Number(p.amount_minor))detail(n,'Record completed external refund',form([field('Refund amount (BDT)',textField('amount','','number')),field('Actual bank refund reference',textField('reference')),checkField('confirmed','The refund has already been sent externally and reconciled.')],'Record refund',async f=>{if(!confirm('Record an already completed external refund? This does not send funds.'))return;await api('bank-refund',{paymentId:p.id,amountMinor:Math.round(Number(f.amount)*100),reference:f.reference,confirmed:f.confirmed==='yes'});await refresh('Refund recorded and access recalculated.')}));
   root.append(n);
  }
  for(const r of data.bankRefunds||[])root.append(item('Bank refund',[projectName(r.project_id),bdt(r.amount_minor),r.transfer_reference,when(r.created_at)],'Recorded'));
  view.append(root);return
 }
 if(active==='Accounts'){
  const root=section('Accounts and staff','Staff access is granted only after a verified Google sign-in and TOTP MFA. Invitations here are database invitations, not emailed invitations.');
  if(me.role==='super_admin'){const email=input('email','email');email.maxLength=254;root.append(form([field('Staff Google email',email),field('Role',select('role',['admin','research_manager','researcher','reviewer','finance','support'].map(r=>[r,fmt(r)])))],'Create staff invitation',async f=>{await api('invite',f);status('Staff invitation saved for seven days.')}))}
  for(const p of data.profiles||[]){const n=item(p.email,[p.display_name||''],p.active?'Active':'Suspended');if(me.role==='super_admin')n.append(btn(p.active?'Suspend':'Restore',()=>work(async()=>{if(!confirm((p.active?'Suspend ':'Restore ')+p.email+'?'))return;await api('active',{userId:p.id,active:!p.active});await refresh('Account status updated.')}),true));root.append(n)}view.append(root);return
 }
 if(active==='Notifications'){
  const root=section('Notifications','Project, quotation and assignment updates.');if(!data.notifications?.length)empty(root,'No notifications yet.');for(const n of data.notifications||[]){const card=item(fmt(n.kind),[n.body,when(n.created_at)],n.read_at?'Read':'New');if(!n.read_at)card.append(btn('Mark read',()=>work(async()=>{await api('notice',{id:n.id});await refresh('Notification marked read.')}),true));root.append(card)}view.append(root);return
 }
 if(active==='Website'){websiteControls(view);return}
 if(active==='Audit'){const root=section('Audit activity','Latest authorized entries; the underlying ledger is append-only.');if(!data.audit?.length)empty(root,'No audit records.');for(const a of data.audit||[])root.append(item(a.action,[fmt(a.actor_role),when(a.created_at)],'Event '+a.id));view.append(root)}
}

const reviewKeys=['originality','objectives','literature','research_gap','methodology','statistics','interpretation','writing','citations','formatting','venue_suitability','integrity'];
function detail(parent,title,contents){const d=elem('details');add(d,elem('summary',title),contents);parent.append(d)}
function textField(name,value='',type='text',required=true){const n=input(type,name,required);n.value=value;return n}
function checkField(name,label,checked=false){const c=input('checkbox',name,false);c.value='yes';c.checked=checked;return add(elem('label',undefined,'check'),c,elem('span',label))}
function projectControls(n,p){
 if(isManager()&&!['closed','archived'].includes(p.status)){
  if(data.staff?.length)detail(n,'Assign research team',form([field('Staff member',select('staff',data.staff.map(s=>[s.id,s.email+' · '+fmt(s.role)])))],'Assign',async f=>{const s=data.staff.find(s=>s.id===f.staff);await api('assign',{projectId:p.id,userId:s.id,kind:s.role});await refresh('Research team assignment saved.')}));
  detail(n,'Record verified authorship',form([field('Author name',textField('authorName')),field('Affiliation (optional)',textField('affiliation','','text',false)),field('Contribution',textarea('credit')),field('Written consent reference (private)',textField('consent')),field('Author order',textField('order',String((data.authors||[]).filter(a=>a.project_id===p.id).length+1),'number'))],'Record author',async f=>{await api('author',{projectId:p.id,...f,order:Number(f.order)});await refresh('Authorship recorded.')}));
  if(p.status==='in_progress')n.append(btn('Start independent review',()=>work(async()=>{await api('start-review',{projectId:p.id});await refresh('Internal review started.')})));
  if(p.status==='approved')n.append(btn('Close approved project',()=>work(async()=>{if(!confirm('Close this approved project?'))return;await api('close',{projectId:p.id});await refresh('Project closed.')})));
 }
 if(me.role==='reviewer'&&p.status==='internal_review'){
  const fields=reviewKeys.map(k=>checkField(k,fmt(k)));fields.push(field('Decision',select('decision',[['approved','Approve'],['revision_required','Require revision']])),field('Review notes',textarea('notes')));
  detail(n,'Independent review checklist',form(fields,'Submit review',async f=>{await api('review',{projectId:p.id,checks:Object.fromEntries(reviewKeys.map(k=>[k,f[k]==='yes'])),decision:f.decision,notes:f.notes});await refresh('Review recorded.')}));
 }
 if(me.role==='client'){
  detail(n,'Request authorship correction',form([field('Correction details',textarea('details'))],'Send correction request',async f=>{await api('author-correction',{projectId:p.id,details:f.details});await refresh('Correction request submitted.')}));
  if(p.status==='client_review')n.append(btn('Approve final deliverables',()=>work(async()=>{if(!confirm('Confirm final review and approval?'))return;await api('approve',{projectId:p.id});await refresh('Project approved.')})));
  if(p.status==='closed'&&!data.feedback?.some(f=>f.project_id===p.id))detail(n,'Project feedback',form([field('Rating',select('stars',[[5,'5 — Excellent'],[4,'4 — Good'],[3,'3 — Average'],[2,'2 — Fair'],[1,'1 — Poor']])),field('Feedback',textarea('feedback')),checkField('consent','I consent to consideration of my feedback for publication.')],'Submit feedback',async f=>{await api('feedback',{projectId:p.id,stars:Number(f.stars),feedback:f.feedback,consent:f.consent==='yes'});await refresh('Feedback recorded.')}));
 }
 for(const r of (data.authorRequests||[]).filter(r=>r.project_id===p.id))n.append(item('Authorship correction',[r.details,when(r.created_at)],r.status));
 for(const r of (data.reviews||[]).filter(r=>r.project_id===p.id))n.append(item('Independent review',[r.notes,when(r.created_at)],r.decision));
 if(['admin','super_admin'].includes(me.role)&&p.status==='closed')detail(n,'Publish consented portfolio entry',form([field('Public title',textField('title')),field('Public summary',textarea('summary')),field('Venue (optional)',textField('venue','','text',false)),field('DOI URL (optional)',textField('doi','','url',false)),field('Written client consent reference',textField('consent'))],'Publish entry',async f=>{if(!confirm('Publish this approved public content?'))return;await api('portfolio',{projectId:p.id,...f});await refresh('Portfolio entry published.')}));
}
function websiteControls(view){
 const root=section('Website content','Edit public copy and service information. Only publish approved, non-confidential business information.');
 for(const x of data.website||[]){const v=textarea('value');v.value=x.value;detail(root,fmt(x.key),form([field('Public text',v)],'Save copy',async f=>{await api('website',{key:x.key,value:f.value});await refresh('Public copy updated.')}))}
 for(const s of data.services||[]){const desc=textarea('description');desc.value=s.description;detail(root,s.title,form([field('Title',textField('title',s.title)),field('Description',desc),checkField('enabled','Service visible to visitors',s.enabled)],'Save service',async f=>{await api('service-update',{serviceId:s.id,title:f.title,description:f.description,enabled:f.enabled==='yes'});await refresh('Service updated.')}))}
 if(data.services?.length)detail(root,'Create a service package',form([field('Service',select('serviceId',data.services.map(s=>[s.id,s.title]))),field('Package name',textField('name')),field('Description',textarea('description')),field('Minimum BDT',textField('min','','number')),field('Maximum BDT',textField('max','','number')),field('Turnaround days',textField('days','','number')),field('Revisions included',textField('revisions','0','number')),checkField('published','Publish this approved pricing range')],'Create package',async f=>{await api('package',{serviceId:f.serviceId,name:f.name,description:f.description,min:Math.round(Number(f.min)*100),max:Math.round(Number(f.max)*100),days:Number(f.days),revisions:Number(f.revisions),published:f.published==='yes'});await refresh('Package saved.')}));
 for(const p of data.packages||[])root.append(item(p.name,[p.description,bdt(p.min_minor)+' – '+bdt(p.max_minor),p.turnaround_days+' days · '+p.revisions+' revisions'],p.published?'Published':'Draft'));
 for(const p of data.portfolio||[]){const n=item(p.public_title,[p.public_abstract,p.venue||''],p.published?'Published':'Unpublished');if(p.published)n.append(btn('Unpublish',()=>work(async()=>{if(!confirm('Remove this entry from public view?'))return;await api('unpublish',{id:p.id});await refresh('Entry unpublished.')}),true));root.append(n)}
 view.append(root)
}

function setupMfa(){const n=$('#mfa');n.hidden=false;$('#auth').hidden=true;n.replaceChildren(elem('h2','Verify staff identity'),elem('p','TOTP authenticator verification is mandatory for staff.'));const verify=(factorId)=>{const code=input('text','code');code.inputMode='numeric';code.pattern='[0-9]{6}';code.maxLength=6;code.autocomplete='one-time-code';n.append(form([field('Six-digit authenticator code',code)],'Verify and continue',async f=>{await api('mfa-verify',{factorId,code:f.code});await load()}))};
 if(me.factors?.length){for(const f of me.factors)n.append(btn('Use '+f.name,()=>{n.replaceChildren(elem('h2','Verify staff identity'));verify(f.id)}));return}
 n.append(btn('Set up authenticator',()=>work(async()=>{const r=await api('mfa-enroll',{});n.replaceChildren(elem('h2','Set up authenticator'),elem('p','Add a time-based account in your authenticator app using this setup key. Keep it private.'),elem('code',r.secret));verify(r.factorId)})))}
async function load(){try{const h=await api('health');$('#system').textContent=h.googleConfigured?'Database connected · Google sign-in configured · Payment and file integrations disabled':'Database connected · Google sign-in requires owner configuration · Payment and file integrations disabled';if(!h.googleConfigured){$('#login').classList.add('disabled');$('#login').setAttribute('aria-disabled','true');$('#login').tabIndex=-1;$('#login').removeAttribute('href')}if(ADMIN&&$('#ownerAccess'))$('#ownerAccess').hidden=!h.ownerEmailConfigured;services=await api('services');me=await api('state');if(!me.authenticated){$('#auth').hidden=false;$('#mfa').hidden=true;$('#workspace').hidden=true;$('#signout').hidden=true;return}$('#signout').hidden=false;$('#auth').hidden=true;if(ADMIN&&!adminRoles.includes(me.role)){$('#mfa').hidden=true;$('#workspace').hidden=true;heading('Administrator access required','This account does not have an administrator role.');status('Open the client portal or sign out and use an authorized administrator account.',true);return}if(me.mfaRequired){heading('Staff verification','Complete two-factor authentication before accessing staff data.');setupMfa();return}$('#mfa').hidden=true;$('#workspace').hidden=false;heading(ADMIN?'Administration console':me.role==='client'?'My research workspace':'Staff workspace','Signed in as '+me.email+' · '+fmt(me.role));await refresh()}catch(e){$('#system').textContent='Service unavailable. Please retry later.';status(e.message,true)}}
$('#signout').onclick=()=>work(async()=>{await api('logout',{});location.assign(ADMIN?'/admin':'/portal.html')});
if(ADMIN&&$('#ownerSend')){$('#ownerSend').onsubmit=e=>{e.preventDefault();work(async()=>{const f=Object.fromEntries(new FormData(e.target));ownerEmail=f.email.trim();await api('owner-code',{email:ownerEmail});$('#ownerVerify').hidden=false;status('Check your inbox and spam folder for the newest email from Supabase. Enter its code without clicking a confirmation link. If the email contains only a link, the owner must configure the Magic Link email template to send a code.');})};$('#ownerVerify').onsubmit=e=>{e.preventDefault();work(async()=>{const f=Object.fromEntries(new FormData(e.target));await api('owner-verify',{email:ownerEmail,code:f.code});await load()})};}
if(qs.has('notice'))status(qs.get('notice')==='google'?'Google sign-in is not yet configured.':'Sign-in was not completed. Please try again.',true);
load();