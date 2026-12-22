// Test „Personen einladen“ der Urlaubs-Checkliste mit gemocktem Supabase (inkl. vereinfachter RLS).
// Start: python3 -m http.server 8765 (im Repo-Root), dann: SP=<Ordner mit Flugdaten.pdf> node tests/urlaub-teilen-mock.js
const {chromium}=require('playwright');
const SP=process.env.SP||'/tmp/';const APPURL='http://localhost:8765/urlaub/';
const DB={app:[],sh:[],mem:[],files:[],missing:false};const U={};let seq=1;
const uidOf=mail=>U[mail]||(U[mail]='00000000-0000-0000-0000-'+String(seq++).padStart(12,'0'));
const access=(uid,sid)=>DB.sh.some(s=>s.id===sid&&s.owner===uid)||DB.mem.some(m=>m.urlaub_id===sid&&m.user_id===uid);
function flt(rows,q){for(const [k,v] of q.entries()){if(['select','order','on_conflict'].includes(k))continue;
  if(v.startsWith('eq.'))rows=rows.filter(r=>String(r[k])===decodeURIComponent(v.slice(3)));
  else if(v.startsWith('like.')){const re=new RegExp('^'+v.slice(5).replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')+'$');rows=rows.filter(r=>re.test(r[k]))}}return rows}
async function mock(ctx){await ctx.route(/supabase\.co/,async r=>{const u=new URL(r.request().url()),m=r.request().method(),p=u.pathname,q=u.searchParams;
  const J=(b,s)=>r.fulfill({status:s||200,contentType:'application/json',body:JSON.stringify(b)});
  const tok=(r.request().headers()['authorization']||'').replace('Bearer ','');const me=tok.startsWith('tok:')?tok.slice(4):null;
  const body=()=>JSON.parse(r.request().postData()||'{}');
  if(p.startsWith('/auth/v1/token')){const b=body();const id=uidOf(b.email);return J({access_token:'tok:'+id,refresh_token:'r',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:{id,email:b.email}})}
  if(p==='/auth/v1/user')return J({id:me,email:Object.keys(U).find(k=>U[k]===me)});
  if(p==='/rest/v1/app_data'){const mine=DB.app.filter(x=>x.user_id===me);
    if(m==='GET')return J(flt(mine,q).map(x=>({data:x.data,app:x.app})));
    if(m==='POST'){const b=body();DB.app=DB.app.filter(x=>!(x.user_id===me&&x.app===b.app));DB.app.push(Object.assign(b,{user_id:me}));return r.fulfill({status:201,body:''})}
    if(m==='DELETE'){const del=flt(mine,q);DB.app=DB.app.filter(x=>!del.includes(x));return r.fulfill({status:204,body:''})}}
  if(DB.missing&&/urlaub_|join_urlaub/.test(p))return J({code:'PGRST205',message:"Could not find the table 'public.urlaub_shared'"},404);
  if(p==='/rest/v1/urlaub_shared'){const vis=DB.sh.filter(s=>access(me,s.id));
    if(m==='GET')return J(flt(vis,q).map(s=>({id:s.id,data:s.data,version:s.version,code:s.code,owner:s.owner})));
    if(m==='POST'){const b=body();const s={id:'5'+String(seq++).padStart(7,'0')+'-0000-0000-0000-000000000000',code:b.code,owner:me,data:b.data||{},version:1};DB.sh.push(s);return J([s],201)}
    if(m==='PATCH'){const b=body();const hit=flt(vis,q);hit.forEach(s=>Object.assign(s,{data:b.data,version:b.version}));return J(hit)}
    if(m==='DELETE'){const hit=flt(vis,q).filter(s=>s.owner===me);DB.sh=DB.sh.filter(s=>!hit.includes(s));DB.mem=DB.mem.filter(x=>!hit.some(s=>s.id===x.urlaub_id));DB.files=DB.files.filter(x=>!hit.some(s=>s.id===x.urlaub_id));return r.fulfill({status:204,body:''})}}
  if(p==='/rest/v1/urlaub_members'){const vis=DB.mem.filter(x=>access(me,x.urlaub_id));
    if(m==='GET')return J(flt(vis,q));
    if(m==='DELETE'){const hit=flt(vis,q).filter(x=>x.user_id===me||DB.sh.some(s=>s.id===x.urlaub_id&&s.owner===me));DB.mem=DB.mem.filter(x=>!hit.includes(x));return r.fulfill({status:204,body:''})}}
  if(p==='/rest/v1/urlaub_files'){const vis=DB.files.filter(x=>access(me,x.urlaub_id));
    if(m==='GET')return J(flt(vis,q).sort((a,b)=>a.part-b.part));
    if(m==='POST'){const b=body();if(!access(me,b.urlaub_id))return J({message:'rls'},403);DB.files=DB.files.filter(x=>!(x.urlaub_id===b.urlaub_id&&x.doc_id===b.doc_id&&x.part===b.part));DB.files.push(b);return r.fulfill({status:201,body:''})}
    if(m==='DELETE'){const hit=flt(vis,q);DB.files=DB.files.filter(x=>!hit.includes(x));return r.fulfill({status:204,body:''})}}
  if(p==='/rest/v1/rpc/join_urlaub'){const b=body();const s=DB.sh.find(x=>x.code===b.p_code.toUpperCase().trim());if(!s)return J({message:'code_not_found'},400);
    DB.mem=DB.mem.filter(x=>!(x.urlaub_id===s.id&&x.user_id===me));DB.mem.push({urlaub_id:s.id,user_id:me,name:b.p_name});return J(s.id)}
  if(/shared_missions|team_|mission_members/.test(p))return J({message:'VERBOTEN – Einsatz-Tabellen'},500);
  return J({message:'nf '+p},404)})}
const ok=(c,t)=>{console.log((c?'✔ ':'✘ ')+t);if(!c)fails.push(t)};const fails=[];
(async()=>{const br=await chromium.launch();const errors=[];
  const dev=async()=>{const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});await mock(ctx);const pg=await ctx.newPage();pg.on('pageerror',e=>errors.push(String(e)));return {ctx,pg}};
  const login=async(pg,mail)=>{await pg.fill('#aMail',mail);await pg.fill('#aPw','12345678');await pg.click('#aLogin');await pg.waitForTimeout(1200)};
  // --- Gerhard: SQL fehlt → Hinweis
  const A=await dev();DB.missing=true;
  await A.pg.goto(APPURL);await login(A.pg,'g@x.at');
  await A.pg.click('[data-a="newm"]');await A.pg.fill('#fName','Kroatien 2027');await A.pg.click('[data-a="fsave"]');await A.pg.waitForTimeout(300);
  await A.pg.click('[data-a="addtog"]');await A.pg.fill('#accCatNew','Badesachen');await A.pg.press('#accCatNew','Enter');await A.pg.fill('#addIn','Badehose');await A.pg.press('#addIn','Enter');await A.pg.waitForTimeout(200);
  await A.pg.goto(APPURL+'#urlaube');await A.pg.click('[data-a="editm"]');await A.pg.click('[data-a="shshare"]');await A.pg.waitForTimeout(800);
  ok(await A.pg.$('[data-a="sqlcopy"]'),'Ohne SQL: Einrichtungs-Hinweis mit „SQL kopieren“');
  await A.pg.screenshot({path:SP+'u1-setup.png',fullPage:true});
  // --- SQL „ausgeführt“
  DB.missing=false;await A.pg.click('[data-a="sqlretry"]');await A.pg.click('[data-a="shshare"]');await A.pg.waitForTimeout(1200);
  const code=(await A.pg.textContent('.code')||'').trim();ok(/^[A-Z0-9]{6}$/.test(code),'Code erzeugt: '+code);
  ok(DB.mem.length===1&&DB.mem[0].name==='g','Ersteller ist Mitglied');
  await A.pg.screenshot({path:SP+'u2-invite.png',fullPage:true});
  await A.pg.goto(APPURL+'#dokumente');await A.pg.waitForTimeout(300);await A.pg.setInputFiles('#docIn',[SP+'Flugdaten.pdf']);await A.pg.waitForTimeout(2000);
  ok(DB.files.length===1,'Dokument in gemeinsamer Tabelle');ok(!DB.app.some(x=>x.app.startsWith('urlaub_doc:')),'nicht mehr privat abgelegt');
  // --- Gerhard: persönliche To-do und persönlicher Gegenstand
  await A.pg.goto(APPURL+'#todo');await A.pg.click('[data-a="todofor"][data-v="mine"]');await A.pg.fill('#tdText','Geheimes Geschenk kaufen');await A.pg.click('[data-a="tdadd"]');
  await A.pg.click('[data-a="todofor"][data-v="gemeinsam"]');ok(!(await A.pg.textContent('#view')).includes('Geheimes Geschenk'),'Persönliches To-do nicht in gemeinsamer Liste');
  await A.pg.evaluate(()=>{const S=JSON.parse(localStorage.getItem('ul_data'));const m=S.missions.find(x=>x.id===S.cur);m.pitems=(m.pitems||[]).concat([{id:'pp1',cat:'Kleidung',sub:'',name:'Meine Brille',qty:1,st:'offen'}]);localStorage.setItem('ul_data',JSON.stringify(S))});
  await A.pg.reload();await A.pg.waitForTimeout(1500);
  await A.pg.goto(APPURL+'#packliste');ok(await A.pg.$('[data-a="packfor"][data-v="mine"]'),'Packliste: Auswahl Gemeinsam/Meine Liste');
  await A.pg.click('[data-a="packfor"][data-v="mine"]');ok((await A.pg.textContent('#view')).includes('Meine Brille'),'Meine Liste zeigt persönlichen Gegenstand');await A.pg.click('[data-a="packfor"][data-v="gemeinsam"]');
  await A.pg.waitForTimeout(2500);
  ok(!JSON.stringify(DB.sh).includes('Geheimes Geschenk')&&!JSON.stringify(DB.sh).includes('Meine Brille'),'Persönliches nie auf dem Server geteilt');
  // --- Anna: Link öffnen
  const B=await dev();await B.pg.goto(APPURL+'#join='+code);await B.pg.waitForTimeout(300);
  ok(!(await B.pg.isHidden('#auth')),'Einladungslink zeigt Anmeldung');
  await login(B.pg,'anna@x.at');
  ok((await B.pg.inputValue('#jCode'))===code,'Code vorausgefüllt');
  await B.pg.screenshot({path:SP+'u3-join.png',fullPage:true});
  await B.pg.fill('#jName','Anna');await B.pg.click('[data-a="joingo"]');await B.pg.waitForTimeout(1500);
  ok((await B.pg.textContent('#view')).includes('Kroatien 2027'),'Anna sieht den Urlaub');
  ok((await B.pg.$$eval('.irow .nm',e=>e.map(x=>x.textContent))).includes('Badehose'),'Anna sieht die Packliste');
  await B.pg.goto(APPURL+'#todo');await B.pg.fill('#tdText','Sonnencreme kaufen');await B.pg.click('[data-a="tdadd"]');await B.pg.waitForTimeout(2500);
  await B.pg.goto(APPURL+'#dokumente');await B.pg.waitForTimeout(400);await B.pg.click('.dmain');await B.pg.waitForTimeout(800);
  ok(await B.pg.$('#docv iframe'),'Anna öffnet Gerhards Dokument');await B.pg.click('[data-dv="close"]');
  // --- Gerhard sieht Annas To-do und Mitglieder
  await B.pg.goto(APPURL+'#todo');await B.pg.waitForTimeout(300);ok(!(await B.pg.textContent('#view')).includes('Geheimes Geschenk'),'Anna sieht Gerhards persönliches To-do nicht');await B.pg.click('[data-a="todofor"][data-v="mine"]');ok(!(await B.pg.textContent('#view')).includes('Geheimes Geschenk'),'auch nicht in ihren eigenen');
  await A.pg.reload();await A.pg.waitForTimeout(2000);await A.pg.goto(APPURL+'#todo');await A.pg.waitForTimeout(300);
  ok((await A.pg.textContent('#view')).includes('Sonnencreme kaufen'),'Gerhard sieht Annas To-do');
  await A.pg.goto(APPURL+'#urlaube');await A.pg.click('[data-a="editm"]');await A.pg.waitForTimeout(200);
  const mem=await A.pg.$$eval('.arow .an',e=>e.map(x=>x.textContent));ok(mem.some(x=>x.includes('Anna')),'Mitglieder: '+mem.join(', '));
  await A.pg.screenshot({path:SP+'u4-members.png',fullPage:true});
  // --- Fremder sieht nichts
  // --- Stückweise übernehmen: 4 Badehosen, Gerhard und Anna nehmen je 1
  await A.pg.goto(APPURL+'#packliste');await A.pg.waitForTimeout(300);await A.pg.click('.iname:has-text("Badehose")');
    await A.pg.fill('[data-iq]','4');await A.pg.dispatchEvent('[data-iq]','change');await A.pg.waitForTimeout(300);
  await A.pg.click('[data-a="itake"]');await A.pg.waitForTimeout(2500);
  await B.pg.reload();await B.pg.waitForTimeout(2000);await B.pg.goto(APPURL+'#packliste');await B.pg.waitForTimeout(300);
  ok((await B.pg.textContent('#view')).includes('3 noch frei · g 1'),'Anna sieht: 3 noch frei · g 1');
  await B.pg.click('.iname:has-text("Badehose")');await B.pg.fill('#tk_'+(await B.pg.getAttribute('[data-a="itake"]','data-v')),'2');await B.pg.click('[data-a="itake"]');await B.pg.waitForTimeout(2500);
  await A.pg.reload();await A.pg.waitForTimeout(2000);await A.pg.evaluate(()=>{location.hash='#packliste'});await A.pg.waitForTimeout(300);
  const tv=await A.pg.textContent('#view');ok(tv.includes('4× Badehose'),'Gemeinsam weiterhin 4× Badehose');ok(tv.includes('1 noch frei · Anna 2 · du 1'),'Vermerk: 1 noch frei · Anna 2 · du 1');
  await A.pg.screenshot({path:SP+'u3-takes.png',fullPage:true});
  await A.pg.click('[data-a="packfor"][data-v="mine"]');const mv=await A.pg.textContent('#view');ok(mv.includes('Badehose')&&mv.includes('aus der gemeinsamen Liste'),'Meine Liste: 1 Badehose aus gemeinsamer Liste');
  await A.pg.click('.iname:has-text("Badehose")');await A.pg.click('[data-a="iback"]');await A.pg.click('[data-a="packfor"][data-v="gemeinsam"]');
  ok((await A.pg.textContent('#view')).includes('2 noch frei · Anna 2'),'Zurückgelegt: 2 noch frei · Anna 2');await A.pg.waitForTimeout(2500);
  const C=await dev();await C.pg.goto(APPURL);await login(C.pg,'fremd@x.at');ok(!(await C.pg.textContent('#view')).includes('Kroatien'),'Fremder sieht nichts');
  // --- Gerhard entfernt Anna
  await A.pg.goto(APPURL+'#urlaube');await A.pg.click('[data-a="editm"]');await A.pg.waitForTimeout(200);  await A.pg.click('[data-a="memrm"]');await A.pg.click('[data-a="memrm"]');await A.pg.waitForTimeout(800);
  ok(DB.mem.length===1,'Anna entfernt');
  await B.pg.reload();await B.pg.waitForTimeout(2000);ok(!(await B.pg.textContent('#view')).includes('Kroatien 2027'),'Anna hat keinen Zugriff mehr');
  console.log('fails',fails,'errors',errors);await br.close();process.exit(fails.length||errors.length?1:0)})();
