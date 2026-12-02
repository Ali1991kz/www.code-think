'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto;
const root=path.resolve(__dirname,'..');
function fixture(file='firebase-direct.js'){
 const accounts=new Map(),db=new Map(),calls=[],storage=new Map(),base='projects/demo-code-think/databases/(default)/documents';let failInitialization=false;
 const val=v=>typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:v&&typeof v==='object'?Array.isArray(v)?{arrayValue:{values:v.map(val)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,v])=>[k,val(v)]))}}:{stringValue:String(v)};
 const plain=v=>'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'integerValue'in v?+v.integerValue:'arrayValue'in v?(v.arrayValue.values||[]).map(plain):Object.fromEntries(Object.entries(v.mapValue.fields).map(([k,v])=>[k,plain(v)]));
 const doc=(key,row)=>({name:base+'/'+key,fields:Object.fromEntries(Object.entries(row).map(([k,v])=>[k,val(v)])),updateTime:'2026-01-01T00:00:00Z'});
 const session=a=>({localId:a.localId,idToken:a.localId+':'+a.emailVerified,refreshToken:a.localId,expiresIn:'3600'});
 const win={CODE_THINK_CONFIG:{firebase:{projectId:'demo-code-think',apiKey:'test'}},CT_CREDENTIAL_VAULT:{lock(){}}};
 const fetch=async(url,opts={})=>{
  const body=opts.body?opts.body.startsWith('grant_type=')?Object.fromEntries(new URLSearchParams(opts.body)):JSON.parse(opts.body):null;calls.push({url,body,headers:opts.headers});let status=200,data;
  if(url.includes('identitytoolkit')){
   const action=url.match(/accounts:([^?]+)/)[1];
   if(action==='signUp'){
    if(accounts.has(body.email)){status=400;data={error:{message:'EMAIL_EXISTS'}};}
    else{const a={localId:'reg-'+(accounts.size+1),email:body.email,password:body.password,emailVerified:false};accounts.set(a.email,a);data=session(a);}
   }else if(action==='signInWithPassword'){
    const a=accounts.get(body.email);if(!a||a.password!==body.password){status=400;data={error:{message:'INVALID_LOGIN_CREDENTIALS'}};}else data=session(a);
   }else if(action==='lookup'){const a=[...accounts.values()].find(a=>a.localId===body.idToken.split(':')[0]);data={users:a?[{localId:a.localId,email:a.email,emailVerified:a.emailVerified}]:[]};}
   else if(action==='sendOobCode')data={email:'sent'};
   else throw Error('Unexpected Auth '+action);
  }else if(url.includes('securetoken')){
   const a=[...accounts.values()].find(a=>a.localId===body.refresh_token);data={user_id:a.localId,id_token:a.localId+':'+a.emailVerified,refresh_token:a.localId,expires_in:'3600'};
  }else if(url.endsWith(':commit')){
   if(failInitialization&&body.writes.some(w=>w.update.name.includes('/Tasks/'))){failInitialization=false;status=503;data={error:{message:'UNAVAILABLE'}};}
   else{
    for(const w of body.writes){const key=w.update.name.split('/documents/')[1];assert.ok(!db.has(key),'must not overwrite '+key);}
    data={writeResults:body.writes.map(w=>{const key=w.update.name.split('/documents/')[1];db.set(key,Object.fromEntries(Object.entries(w.update.fields).map(([k,v])=>[k,plain(v)])));return {updateTime:'2026-01-01T00:00:00Z',transformResults:w.updateTransforms.map(()=>({timestampValue:'2026-01-01T00:00:00Z'}))};})};
   }
  }else{
   const key=url.split('/documents/')[1],row=db.get(key);if(row)data=doc(key,row);else{status=404;data={error:{message:'NOT_FOUND'}};}
  }
  return {ok:status===200,status,json:async()=>data};
 };
 const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const ctx=vm.createContext({window:win,console,crypto,fetch,location:{hostname:'localhost'},AbortController,setTimeout,clearTimeout,sessionStorage:store,TextEncoder,URLSearchParams,Intl});
 for(const f of ['content.js','learning-core.js','error-passport-examples.js',file])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 return {api:win.CT_FIREBASE,accounts,db,calls,storage,failInitialization:()=>{failInitialization=true;}};
}
const details={name:'Test Teacher',login:'teacher@example.test',password:'Test!Password123'};
for(const file of ['firebase-direct.js','new-project/firebase-direct.js']){
 test(file+': verification then isolated workspace, 31 tasks and published tests, no saved password',async()=>{
  const f=fixture(file);const r=await f.api.call('registerTeacher',details);assert.equal(r.needsVerification,true);assert.equal(f.db.size,0);
  assert.equal(f.calls.filter(c=>c.body?.requestType==='VERIFY_EMAIL').length,1);
  assert.equal((await f.api.call('finishTeacherRegistration',{name:details.name})).needsVerification,true);assert.equal(f.db.size,0);
  f.accounts.get(details.login).emailVerified=true;
  const done=await f.api.call('finishTeacherRegistration',{name:details.name});assert.equal(done.registered,true);assert.equal(f.api.status().signedIn,false);
  assert.equal([...f.db.keys()].filter(k=>k.includes('/Tasks/')).length,31);assert.equal([...f.db.keys()].filter(k=>k.includes('/TaskChecks/')).length,31);
  assert.equal(f.db.get('identities/reg-1').schoolId,'reg-1');assert.equal(f.db.get('schools/reg-1/Users/reg-1').role,'teacher');
  assert.ok([...f.db.keys()].every(k=>k==='teacherAccess/reg-1'||k==='identities/reg-1'||k.startsWith('schools/reg-1/')));
  assert.ok(!JSON.stringify([...f.db.values()]).includes(details.password));assert.ok(!JSON.stringify([...f.storage]).includes(details.password));
  const snapshot=JSON.stringify([...f.db]);assert.equal((await f.api.call('registerTeacher',details)).exists,true);assert.equal(JSON.stringify([...f.db]),snapshot);
 });
 test(file+': recovers an interrupted initialization without resetting another workspace',async()=>{
  const f=fixture(file);await f.api.call('registerTeacher',details);f.accounts.get(details.login).emailVerified=true;f.failInitialization();
  await assert.rejects(f.api.call('finishTeacherRegistration',{name:details.name}),/UNAVAILABLE/);assert.equal(f.db.size,1);
  assert.equal((await f.api.call('finishTeacherRegistration',{name:details.name})).registered,true);assert.equal(f.db.size,64+1);
 });
 test(file+': invalid details, wrong password, pupil identity and disabled teacher cannot register',async()=>{
  const f=fixture(file);
  for(const overrides of [{login:'pupil@code-think.invalid'},{login:'not-email'},{password:'short'},{name:''}])await assert.rejects(f.api.call('registerTeacher',{...details,...overrides}));
  assert.equal(f.calls.length,0);await f.api.call('registerTeacher',details);
  await assert.rejects(f.api.call('registerTeacher',{...details,password:'Wrong!Password123'}));
  f.db.set('identities/reg-1',{schoolId:'someone-else',userId:'pupil'});const snapshot=JSON.stringify([...f.db]);
  await assert.rejects(f.api.call('registerTeacher',details),/оқушы аккаунты/);assert.equal(JSON.stringify([...f.db]),snapshot);
  f.db.clear();f.accounts.get(details.login).emailVerified=true;f.db.set('teacherAccess/reg-1',{enabled:false});
  await assert.rejects(f.api.call('registerTeacher',details),/қолжетімсіз/);assert.equal(f.db.size,1);
 });
}
test('registration entry points use the correct project and never store form credentials',()=>{
 for(const prefix of ['', 'new-project/']){
  const page=fs.readFileSync(path.join(root,prefix+'register.html'),'utf8'),login=fs.readFileSync(path.join(root,prefix+'platform.js'),'utf8');
  assert.ok(page.includes(`src="${prefix}config.js"`));assert.ok(page.includes(`src="${prefix}firebase-direct.js?v=12.11.1"`));assert.ok(page.includes('type="email"'));assert.ok(login.includes(`href="${prefix}register.html"`));
 }
 const ui=fs.readFileSync(path.join(root,'teacher-register.js'),'utf8');assert.ok(!/setItem\([^\n]*(password|confirm)/.test(ui));
});
