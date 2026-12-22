// Playwright-Test mit gemocktem Supabase (3 Benutzer: Gertsch=Admin, Mario, Dixi). Start: node tests/team-mock.js – am Ende muss 'errors []' stehen.
const {chromium}=require('playwright');const crypto=require('crypto');
const KEY='sb_publishable_g10YcvUwLLCIu_V5TKDpqQ_qF-5uYl7';
const users={},rows={},SM={};let tok=0;let ADM=[];const LOGINS={};
const POOL=['Mario','Dixi','HP','Junior','Geisi','Gecko','Robert','Bozo','Gertsch','Amti','Heichi','Jenny'].map((n,i)=>({name:n,user_id:null,sort:i+1}));
async function mock(ctx){await ctx.route('https://fonts.googleapis.com/**',r=>r.abort());
 await ctx.route('https://nglnsybapnukpmqgwwxo.supabase.co/**',async r=>{
  const q=r.request(),u=new URL(q.url()),h=q.headers();const body=q.postData()?JSON.parse(q.postData()):null;
  const J=(s,o)=>r.fulfill({status:s,contentType:'application/json',body:JSON.stringify(o)});
  if(h.apikey!==KEY)return J(401,{message:'Invalid API key'});
  const who=()=>{const a=(h.authorization||'').replace('Bearer ','');return Object.values(users).find(x=>x.tok===a)};
  const sess=x=>{x.tok='t'+(++tok);return {access_token:x.tok,refresh_token:'r'+tok,expires_in:3600,user:{id:x.id,email:x.email}}};
  const p=u.pathname,sp=u.searchParams,eq=k=>(sp.get(k)||'').replace(/^eq\./,'');
  if(p==='/auth/v1/signup'){users[body.email]={email:body.email,pw:body.password,id:'id-'+body.email};return J(200,sess(users[body.email]))}
  if(p==='/auth/v1/token'){const x=users[body.email];if(!x||x.pw!==body.password)return J(400,{error_description:'Invalid login credentials'});return J(200,sess(x))}
  const x=who();if(!x)return J(401,{message:'JWT'});
  const myName=()=>{const r0=POOL.find(p=>p.user_id===x.id);return r0?r0.name:null};const isAdm=()=>ADM.includes(x.id);const isTeam=()=>!!myName()||isAdm();
  const canUpd=row=>row.owner===x.id||(myName()&&(row.data.team||[]).some(t=>t.name===myName()));
  const m=q.method();
  if(p==='/rest/v1/app_data'){if(m==='GET')return J(200,rows[x.id]?[{data:rows[x.id]}]:[]);rows[x.id]=body.data;return r.fulfill({status:201,body:''})}
  if(p==='/rest/v1/team_logins'){if(m==='POST'){LOGINS[x.id]={user_id:x.id,email:body.email,seen_at:body.seen_at};return r.fulfill({status:201,body:''})}
    return J(200,Object.values(LOGINS).filter(l=>l.user_id===x.id||isAdm()))}
  if(p==='/rest/v1/team_pool')return J(200,POOL.filter(r0=>isTeam()||r0.user_id===x.id));
  if(p==='/rest/v1/team_admins')return J(200,ADM.filter(a=>a===x.id||isAdm()).map(a=>({user_id:a})));
  if(p==='/rest/v1/rpc/team_has_admin')return J(200,ADM.length>0);
  if(p==='/rest/v1/rpc/claim_admin'){if(ADM.length)return J(400,{message:'admin_exists'});ADM.push(x.id);const g=POOL.find(p=>p.name==='Gertsch');if(!g.user_id&&!myName())g.user_id=x.id;return J(200,true)}
  if(p==='/rest/v1/rpc/admin_assign'){if(!isAdm())return J(400,{message:'not_admin'});if(body.p_user)POOL.forEach(p=>{if(p.user_id===body.p_user&&p.name!==body.p_name)p.user_id=null});POOL.find(p=>p.name===body.p_name).user_id=body.p_user;return J(200,true)}
  if(p==='/rest/v1/shared_missions'){
    if(m==='POST'){const id=crypto.randomUUID();SM[id]={id,code:body.code,owner:x.id,data:body.data||{},version:1};return J(201,[SM[id]])}
    const vis=row=>row.owner===x.id||isTeam();
    if(m==='GET'&&!sp.get('id'))return J(200,Object.values(SM).filter(vis).map(r0=>({id:r0.id})));
    const id=eq('id');const row=SM[id];if(!row||!vis(row))return J(200,[]);
    if(m==='GET')return J(200,[{data:row.data,version:row.version,code:row.code,owner:row.owner}]);
    if(m==='PATCH'){if(String(row.version)!==eq('version')||!canUpd(row))return J(200,[]);row.data=body.data;row.version=body.version;return J(200,[row])}
    if(m==='DELETE'){if(row.owner!==x.id)return J(200,[]);delete SM[id];return r.fulfill({status:204,body:''})}}
  if(p==='/auth/v1/logout')return r.fulfill({status:204,body:''});
  J(404,{message:'not found '+p})})}
const url='file://'+require('path').resolve(__dirname,'..','index.html');
const W=ms=>new Promise(z=>setTimeout(z,ms));
(async()=>{const b=await chromium.launch();const errs=[];
 const mk=async(n,mail)=>{const C=await b.newContext({viewport:{width:400,height:900}});await mock(C);const pg=await C.newPage();pg.on('pageerror',e=>errs.push(n+':'+e.message));
   await pg.goto(url);await pg.fill('#aMail',mail);await pg.fill('#aPw','geheim123');await pg.click('#aSignup');await W(900);return pg};
 const a=await mk('G','g@x.at');
 // old private mission before team exists
 await a.goto(url+'#einsaetze');await W(200);await a.click('[data-a="newm"]');await a.fill('#fName','Alt-Einsatz');await a.selectOption('#fStart','leer');await a.click('[data-a="fsave"]');await W(400);
 await a.goto(url+'#einsaetze');await W(300);
 console.log('G box:',(await a.textContent('.sec:has([data-a="claimadm"])')).trim().slice(0,90));
 await a.click('[data-a="claimadm"]');await W(1500);
 console.log('G after claim:',String(await a.$$eval('.sec',o=>o.map(x=>x.textContent).find(t=>t.includes('Angemeldet im Team'))||'')).trim().slice(0,60));
 console.log('SM after migration',Object.values(SM).map(s=>(s.data.meta||{}).name+' team='+(s.data.team||[]).map(t=>t.name)));
 const m=await mk('M','mario@x.at');const d=await mk('D','dixi@x.at');
 await m.goto(url+'#einsaetze');await W(300);console.log('M unassigned:',(await m.$$eval('.sec',o=>o.map(x=>x.textContent).find(t=>t.includes('keinem Namen'))||'-')).trim().slice(0,70));
 // admin assigns (warten, bis alle Logins registriert sind)
 for(let i=0;i<40&&Object.keys(LOGINS).length<3;i++)await W(250);
 await a.reload();await W(800);await a.goto(url+'#einsaetze');await W(300);await a.click('[data-a="admtog"]');
await a.selectOption('[data-adm="Mario"]','id-mario@x.at');await W(800);await a.selectOption('[data-adm="Dixi"]','id-dixi@x.at');await W(800);
 console.log('POOL assigned',POOL.filter(p=>p.user_id).map(p=>p.name+'='+p.user_id).join(', '));
 
 // G new mission with Mario
 await a.click('[data-a="newm"]');console.log('pool chips',await a.$$eval('[data-a="tmpool"]',o=>o.length),'preselected',await a.$$eval('[data-a="tmpool"][aria-pressed="true"]',o=>o.map(x=>x.textContent).join()));
 await a.click('[data-a="tmpool"][data-v="HP"]');console.log('HP toast:',await a.textContent('#toast'),'| HP pressed',await a.getAttribute('[data-a="tmpool"][data-v="HP"]','aria-pressed'));
 await a.click('[data-a="tmpool"][data-v="Mario"]');await a.fill('#fName','OP Neu');await a.selectOption('#fStart','leer');
 
 await a.click('[data-a="fsave"]');await W(1500);
 console.log('SM',Object.values(SM).map(s=>(s.data.meta||{}).name+' team='+(s.data.team||[]).map(t=>t.name)).join(' | '));
 // Mario
 await m.reload();await W(2000);await m.goto(url+'#einsaetze');await W(300);
 console.log('M cards',await m.$$eval('.wcard h3',o=>o.map(x=>x.textContent).join(' | ')));
 const opNeu=await m.evaluate(()=>JSON.parse(localStorage.getItem('ck_data')).missions.find(x=>x.name==='OP Neu').id);
 const alt=await m.evaluate(()=>JSON.parse(localStorage.getItem('ck_data')).missions.find(x=>x.name==='Alt-Einsatz').id);
 await m.click(`[data-a="openm"][data-v="${opNeu}"]`);await W(300);await m.goto(url+'#todo');await W(300);
 await m.fill('#tdText','Hotel buchen');await m.click('[data-a="tdadd"]');await W(300);
 await m.fill('#tdText','Weg damit');await m.click('[data-a="tdadd"]');await W(300);
 const tid=await m.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ck_data'));return s.missions.find(x=>x.name==='OP Neu').todos.find(t=>t.text==='Weg damit').id});
 await m.click(`[data-a="tdrmq"][data-v="${tid}"]`);console.log('confirm text',await m.textContent(`[data-a="tdrmq"][data-v="${tid}"]`));await m.click(`[data-a="tdrmq"][data-v="${tid}"]`);
 // Mario adds Dixi via team box
 await m.click('[data-a="tmplus"]');await m.click('[data-a="tmpadd"][data-v="Jenny"]');console.log('Jenny toast:',await m.textContent('#toast'));await m.click('[data-a="tmpadd"][data-v="Dixi"]');await W(2500);
 const sOp=Object.values(SM).find(s=>(s.data.meta||{}).name==='OP Neu');console.log('cloud OP Neu team',sOp.data.team.map(t=>t.name),'todos',sOp.data.todos.map(t=>t.text));
 // Mario opens Alt -> read only
 await m.goto(url+'#einsaetze');await W(200);await m.click(`[data-a="openm"][data-v="${alt}"]`);await W(300);
 console.log('M Alt shbox:',(await m.textContent('.shbox')).replace(/\s+/g,' ').slice(0,120));
 console.log('M Alt addtog shown?',await m.$$eval('[data-a="addtog"]',o=>o.length));
 await m.goto(url+'#todo');await W(300);console.log('M Alt add-form hidden?',await m.$eval('#tdText',e=>e.closest('.sec').style.display));
 console.log('M Alt editm button?',await m.evaluate(a=>!!document.querySelector('[data-a="editm"][data-v="'+a+'"]'),alt));
 // Dixi now member of OP Neu, read-only on Alt
 await d.reload();await W(2000);await d.goto(url+'#einsaetze');await W(300);
 console.log('D cards',await d.$$eval('.wcard h3',o=>o.map(x=>x.textContent).join(' | ')));
 const dOp=await d.evaluate(()=>JSON.parse(localStorage.getItem('ck_data')).missions.find(x=>x.name==='OP Neu').id);
 await d.click(`[data-a="openm"][data-v="${dOp}"]`);await W(200);await d.goto(url+'#todo');await W(300);
 await d.click('.tsbtns [data-s="erledigt"]');await W(2500);
 console.log('cloud todo st after Dixi',Object.values(SM).find(s=>(s.data.meta||{}).name==='OP Neu').data.todos.map(t=>t.text+':'+(t.st||'')));
 // Stückweise übernehmen: 4 Helme, Mario nimmt 1, Dixi nimmt 2
 await m.evaluate(n=>{const S=JSON.parse(localStorage.getItem('ck_data'));const x=S.missions.find(q=>q.name===n);x.items.push({id:'helm1',cat:'Ausrüstung',sub:'',name:'Helm',qty:4,serial:'',note:'',st:'offen'});localStorage.setItem('ck_data',JSON.stringify(S));localStorage.setItem('ck_dirty','true')},'OP Neu');
 await m.reload();await W(2500);await m.goto(url+'#einsaetze');await W(200);await m.click(`[data-a="openm"][data-v="${opNeu}"]`);await W(200);await m.goto(url+'#packliste');await W(300);
 await m.click('.iname:has-text("Helm")');await m.click('[data-a="itake"][data-v="helm1"]');await W(2500);
 await d.reload();await W(2000);await d.goto(url+'#einsaetze');await W(200);await d.click(`[data-a="openm"][data-v="${dOp}"]`);await W(200);await d.goto(url+'#packliste');await W(300);
 console.log('TAKE D sieht:',(await d.textContent('#view')).includes('3 noch frei · Mario 1'));
 await d.click('.iname:has-text("Helm")');await d.fill('#tk_helm1','2');await d.click('[data-a="itake"][data-v="helm1"]');await W(2500);
 await m.reload();await W(2000);await m.goto(url+'#einsaetze');await W(200);await m.click(`[data-a="openm"][data-v="${opNeu}"]`);await W(200);await m.goto(url+'#packliste');await W(300);
 {const t=await m.textContent('#view');console.log('TAKE M sieht 4× Helm:',t.includes('4× Helm'),'| Vermerk:',t.includes('1 noch frei · Dixi 2 · du 1'));}
 await m.screenshot({path:process.env.SP+'e-takes.png',fullPage:true});
 await m.click('[data-a="packfor"][data-v="mine"]');console.log('TAKE M meine Liste:',(await m.textContent('#view')).includes('aus der gemeinsamen Liste'));await m.click('[data-a="packfor"][data-v="gemeinsam"]');
 // Dixi removed by Mario -> becomes read-only
 await m.goto(url+'#einsaetze');await W(200);await m.click(`[data-a="openm"][data-v="${opNeu}"]`);await W(200);await m.goto(url+'#packliste');await W(300);
 await m.click('[data-a="tmx"][data-v="Dixi"]');await W(2500);
 await d.evaluate(()=>window.dispatchEvent(new Event('focus')));await d.reload();await W(2000);await d.goto(url+'#todo');await W(300);
 console.log('D after removal:',(await d.textContent('.shbox')).replace(/\s+/g,' ').slice(0,70));
 const before=JSON.stringify(Object.values(SM).find(s=>(s.data.meta||{}).name==='OP Neu').data.todos);
 await d.click('.tsbtns [data-s="offen"]');await W(300);console.log('D blocked toast:',await d.textContent('#toast').catch(()=>'?'));
 await W(2000);console.log('cloud unchanged by Dixi',before===JSON.stringify(Object.values(SM).find(s=>(s.data.meta||{}).name==='OP Neu').data.todos));
 // Mario: form has no delete for OP Neu (not owner)
 await m.goto(url+'#einsaetze');await W(200);await m.click(`[data-a="editm"][data-v="${opNeu}"]`);await W(200);
 console.log('M delete btn',await m.$$eval('[data-a="fdel"]',o=>o.length),'| note',await m.$$eval('.status',o=>o.map(x=>x.textContent).find(t=>t.includes('Ersteller'))||'-'));
 await m.click('[data-a="fcancel"]');
 // G closes Alt -> Mario sees under abgeschlossen
 await a.goto(url+'#einsaetze');await W(300);const gAlt=await a.evaluate(()=>JSON.parse(localStorage.getItem('ck_data')).missions.find(x=>x.name==='Alt-Einsatz').id);
 await a.click(`[data-a="editm"][data-v="${gAlt}"]`);await a.click('[data-a="fclose"]');await W(2500);
 await m.reload();await W(2000);await m.goto(url+'#einsaetze');await W(300);console.log('M closed section',await m.$$eval('[data-a="togclosed"]',o=>o.map(x=>x.textContent).join()));
 // G deletes OP Neu -> disappears for Mario
 const gOp=await a.evaluate(()=>JSON.parse(localStorage.getItem('ck_data')).missions.find(x=>x.name==='OP Neu').id);
 await a.click(`[data-a="editm"][data-v="${gOp}"]`);await a.click('[data-a="fdel"]');await a.click('[data-a="fdelgo"]');await W(1500);
 await m.reload();await W(2500);console.log('M missions after delete',await m.evaluate(()=>JSON.parse(localStorage.getItem('ck_data')).missions.map(x=>x.name)));
 await m.goto(url+'#einsaetze');await W(300);
 console.log('errors',errs);await b.close()})();
