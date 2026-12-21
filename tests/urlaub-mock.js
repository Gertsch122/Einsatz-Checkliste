const {chromium}=require('playwright');
// Start: python3 -m http.server 8765 (im Repo-Root), dann: node tests/urlaub-mock.js
// Erwartet Testdateien Flugdaten.pdf und Hotel.png im Ordner von SP.
const SP=process.env.SP||'/tmp/';
const APPURL='http://localhost:8765/urlaub/';
const DB={rows:[],calls:[]};
async function mock(ctx){await ctx.route(/supabase\.co/,async r=>{const u=new URL(r.request().url()),m=r.request().method(),p=u.pathname;DB.calls.push(m+' '+p+u.search);
  const J=(b,s)=>r.fulfill({status:s||200,contentType:'application/json',body:JSON.stringify(b)});
  if(p.startsWith('/auth/v1/token'))return J({access_token:'t',refresh_token:'r',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'u1',email:'a@b.at'}});
  if(p==='/auth/v1/user')return J({id:'u1',email:'a@b.at'});
  if(p==='/rest/v1/app_data'){const q=u.searchParams.get('app');
    const match=x=>!q?true:q.startsWith('eq.')?x.app===q.slice(3):q.startsWith('like.')?new RegExp('^'+q.slice(5).replace(/[.*+?^${}()|[\]\\]/g,c=>c==='*'?'.*':'\\'+c)+'$').test(x.app):true;
    if(m==='GET')return J(DB.rows.filter(match).map(x=>({data:x.data,app:x.app})));
    if(m==='POST'){const b=JSON.parse(r.request().postData());DB.rows=DB.rows.filter(x=>x.app!==b.app);DB.rows.push(b);return r.fulfill({status:201,body:''})}
    if(m==='DELETE'){DB.rows=DB.rows.filter(x=>!match(x));return r.fulfill({status:204,body:''})}}
  return J({message:'not found'},404)})}
(async()=>{const br=await chromium.launch();const errors=[];
  // ---- 1: ohne Anmeldung
  let ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});await mock(ctx);
  let pg=await ctx.newPage();pg.on('pageerror',e=>errors.push(String(e)));
  await pg.goto(APPURL);await pg.click('#aLocal');
  await pg.screenshot({path:SP+'s1-leer.png'});
  await pg.click('[data-a="newm"]');await pg.fill('#fName','Sommerurlaub Kroatien');
  await pg.selectOption('#fC','Kroatien');await pg.click('[data-a="dadd"]');
  await pg.fill('#fFrom','2027-07-10');await pg.fill('#fTo','2027-07-24');
  await pg.fill('#fTeam','Anna');await pg.click('[data-a="tmadd"]');
  await pg.click('[data-a="tdacc"][data-v="more"]');
  console.log('Weitere To-dos:',await pg.$$eval('[data-a="tdpick"]',e=>e.map(x=>x.dataset.v)));
  await pg.screenshot({path:SP+'s2-form.png',fullPage:true});
  await pg.click('[data-a="tdpick"][data-v="Reisepass-Gültigkeit prüfen"]');
  await pg.click('[data-a="fsave"]');await pg.waitForTimeout(300);
  console.log('hash',await pg.evaluate(()=>location.hash));
  await pg.click('[data-a="addtog"]');await pg.waitForTimeout(200);
  console.log('Katalog-Kategorien:',await pg.$$eval('.acch',e=>e.map(x=>x.textContent)));
  await pg.screenshot({path:SP+'s3-pack.png',fullPage:true});
  await pg.goto(APPURL+'#todo');await pg.waitForTimeout(300);await pg.screenshot({path:SP+'s4-todo.png',fullPage:true});
  await pg.goto(APPURL+'#dokumente');await pg.waitForTimeout(300);
  await pg.setInputFiles('#docIn',[SP+'Flugdaten.pdf',SP+'Hotel.png']);await pg.waitForTimeout(800);
  console.log('Docs:',await pg.$$eval('.dcard',e=>e.map(x=>x.innerText.replace(/\s+/g,' '))));
  await pg.screenshot({path:SP+'s5-docs.png',fullPage:true});
  await pg.click('.dmain >> text=Hotel.png');await pg.waitForTimeout(500);
  console.log('viewer img',await pg.$$eval('#docv img',e=>e.length));await pg.screenshot({path:SP+'s6-view.png'});
  await pg.click('[data-dv="close"]');
  await pg.goto(APPURL+'#urlaube');await pg.waitForTimeout(300);await pg.screenshot({path:SP+'s7-urlaube.png',fullPage:true});
  await pg.click('#modeBtn');await pg.click('#modeBtn');await pg.waitForTimeout(500);await pg.screenshot({path:SP+'s8-nacht.png'});
  console.log('LS keys',await pg.evaluate(()=>Object.keys(localStorage)));
  await ctx.close();
  // ---- 2: mit Anmeldung, Upload + Download auf zweitem Gerät
  ctx=await br.newContext({viewport:{width:390,height:844}});await mock(ctx);pg=await ctx.newPage();pg.on('pageerror',e=>errors.push(String(e)));
  await pg.goto(APPURL);await pg.fill('#aMail','a@b.at');await pg.fill('#aPw','12345678');await pg.click('#aLogin');await pg.waitForTimeout(800);
  await pg.click('[data-a="newm"]');await pg.fill('#fName','Rom');await pg.click('[data-a="fsave"]');await pg.waitForTimeout(300);
  await pg.goto(APPURL+'#dokumente');await pg.waitForTimeout(200);await pg.setInputFiles('#docIn',[SP+'Flugdaten.pdf']);await pg.waitForTimeout(2000);
  console.log('Docs2:',await pg.$$eval('.dcard',e=>e.map(x=>x.innerText.replace(/\s+/g,' '))));
  console.log('rows',DB.rows.map(r=>r.app));
  await ctx.close();
  ctx=await br.newContext({viewport:{width:390,height:844}});await mock(ctx);pg=await ctx.newPage();pg.on('pageerror',e=>errors.push(String(e)));
  await pg.goto(APPURL);await pg.fill('#aMail','a@b.at');await pg.fill('#aPw','12345678');await pg.click('#aLogin');await pg.waitForTimeout(1000);
  await pg.goto(APPURL+'#dokumente');await pg.waitForTimeout(300);
  console.log('Gerät2:',await pg.$$eval('.dcard',e=>e.map(x=>x.innerText.replace(/\s+/g,' '))));
  await pg.click('.dmain');await pg.waitForTimeout(800);console.log('viewer iframe',await pg.$$eval('#docv iframe',e=>e.length));
  await pg.click('[data-dv="close"]');
  await pg.click('[data-a="docrm"]');await pg.click('[data-a="docrm"]');await pg.waitForTimeout(500);
  console.log('nach Löschen rows',DB.rows.map(r=>r.app),'cards',await pg.$$eval('.dcard',e=>e.length));
  console.log('fremde Aufrufe',DB.calls.filter(c=>!/app_data|auth\/v1/.test(c)));
  console.log('errors',errors);await br.close()})();
