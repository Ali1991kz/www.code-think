'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const host=process.env.FIRESTORE_EMULATOR_HOST;
test('self-service teacher registration requires verified real email and isolates every tenant',{skip:!host},async()=>{
 assert.match(host,/^(127\.0\.0\.1|localhost):\d+$/);
 const project='demo-code-think',base=`http://${host}/v1/projects/${project}/databases/(default)/documents`;
 const val=v=>typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(val)}}:{stringValue:v};
 const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,val(v)]));
 const token=(uid,{verified=true,email=uid+'@example.test'}={})=>{const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');return enc({alg:'none',typ:'JWT'})+'.'+enc({iss:'https://securetoken.google.com/'+project,aud:project,sub:uid,user_id:uid,email,email_verified:verified,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'password',identities:{}}})+'.';};
 const request=(suffix,auth,body,method=body?'POST':'GET')=>fetch(base+suffix,{method,headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:body?JSON.stringify(body):undefined});
 const seed=async(key,row)=>assert.equal((await request('/'+key,'owner',{fields:fields(row)},'PATCH')).status,200);
 const put=(key,row)=>({update:{name:base.replace('http://'+host+'/v1/','')+'/'+key,fields:fields(row)},currentDocument:{exists:false},updateTransforms:['__createdAt','__updatedAt'].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
 const commit=(actor,writes,claims)=>request(':commit',token(actor,claims),{writes});
 const grant=(uid,row={})=>put('teacherAccess/'+uid,{enabled:true,registration:'self-service',...row});
 // A signed-in pupil, even with a verified email, cannot promote themselves.
 await seed('identities/tr-pupil',{schoolId:'tr-legacy',userId:'p1'});
 assert.equal((await commit('tr-pupil',[grant('tr-pupil')])).status,403);
 assert.equal((await commit('tr-unverified',[grant('tr-unverified')],{verified:false})).status,403);
 assert.equal((await commit('tr-alias',[grant('tr-alias')],{email:'pupil@code-think.invalid'})).status,403);
 assert.equal((await commit('tr-a',[grant('tr-b')])).status,403);
 assert.equal((await commit('tr-extra',[grant('tr-extra',{admin:true})])).status,403);
 assert.equal((await request(':commit',null,{writes:[grant('tr-anon')]})).status,403);
 for(const uid of ['tr-a','tr-b']){
  const response=await commit(uid,[grant(uid)]);assert.equal(response.status,200,await response.text());
  const u={id:uid,authUid:uid,__ownerId:uid,login:uid+'@example.test',name:uid,role:'teacher',active:true,mustChangePassword:false};
  const tasks=Array.from({length:31},(_,i)=>put(`schools/${uid}/Tasks/task-${i}`,{id:'task-'+i,grade:'7'}));
  const checks=Array.from({length:31},(_,i)=>put(`schools/${uid}/TaskChecks/task-${i}`,{sourceKey:'task-'+i,sampleInput:'1',expected:'1'}));
  const initialized=await commit(uid,[put(`schools/${uid}/Users/${uid}`,u),put('identities/'+uid,{schoolId:uid,userId:uid}),...tasks,...checks]);
  assert.equal(initialized.status,200,await initialized.text());
  assert.equal((await commit(uid,[put(`schools/${uid}/Users/student`,{id:'student',authUid:uid+'-pupil',__ownerId:'student',login:uid+'p',role:'student',active:true,mustChangePassword:true})])).status,200);
 }
 const read=(actor,key)=>request('/'+key,token(actor));
 assert.equal((await read('tr-a','schools/tr-a/Users/student')).status,200);
 assert.equal((await read('tr-b','schools/tr-b/Users/student')).status,200);
 for(const table of ['Users','Classes','Attempts','TaskAttempts','LearningEvidence','RegistrationJobs','TeacherSolutions']){
  await seed(`schools/tr-a/${table}/private`,{id:'private',__ownerId:'student',private:'keep'});
  assert.equal((await read('tr-b',`schools/tr-a/${table}/private`)).status,403,table+' read');
  assert.equal((await commit('tr-b',[put(`schools/tr-a/${table}/new`,{id:'new'})])).status,403,table+' write');
  const q=await request('/schools/tr-a:runQuery',token('tr-b'),{structuredQuery:{from:[{collectionId:table}]}});
  assert.equal(q.status,403,table+' list');
 }
 assert.equal((await commit('tr-b',[put('identities/tr-a',{schoolId:'tr-b',userId:'tr-b'})])).status,403);
 assert.equal((await request('/teacherAccess/tr-a',token('tr-b'))).status,403);
 assert.equal((await request('/teacherAccess/tr-a',token('tr-a'),{fields:fields({enabled:true,registration:'self-service'})},'PATCH')).status,403);
 // New teachers can reset only their own pupil's login route. Existing owner routes survive.
 const hash='a'.repeat(64),authLogin='s7-'+'a'.repeat(14);
 await seed('schools/tr-a/Users/student',{id:'student',authUid:'tr-a-pupil',role:'student',loginHash:hash,authLogin});
 assert.equal((await commit('tr-a',[put('loginRoutes/'+hash,{version:1,schoolId:'tr-a',userId:'student',authLogin})])).status,200);
 const route=await request('/loginRoutes/'+hash,token('tr-b'),{fields:fields({version:1,schoolId:'tr-b',userId:'student',authLogin})},'PATCH');
 assert.equal(route.status,403);
 await seed('teacherAccess/tr-legacy',{enabled:true});
 assert.equal((await commit('tr-legacy',[put('schools/tr-legacy/Classes/legacy',{id:'legacy',name:'7A'})],{verified:false})).status,200);
});
