'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const host=process.env.FIRESTORE_EMULATOR_HOST;
test('a pupil can save a first conclusion and finish it under real Firestore rules without exposing another pupil',{skip:!host},async()=>{
 assert.match(host,/^(127\.0\.0\.1|localhost):\d+$/);
 const project='demo-code-think',root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`,prefix='cq-'+Date.now(),teacher=prefix+'-t',pupil=prefix+'-p',other=prefix+'-other';
 const val=v=>typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:{stringValue:String(v)};
 const token=uid=>{const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');return enc({alg:'none',typ:'JWT'})+'.'+enc({iss:'https://securetoken.google.com/'+project,aud:project,sub:uid,user_id:uid,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'password',identities:{}}})+'.';};
 const request=(key,auth='owner',body,method=body?'PATCH':'GET')=>fetch(base+'/'+key,{method,headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 const seed=async(key,row)=>{const r=await request(key,'owner',{fields:Object.fromEntries(Object.entries(row).map(([k,v])=>[k,val(v)]))});assert.equal(r.status,200,await r.text());};
 const school=`schools/${teacher}/`;
 for(const actor of [pupil,other]){
  await seed('identities/'+actor,{schoolId:teacher,userId:actor});
  await seed(school+'Users/'+actor,{id:actor,authUid:actor,__ownerId:actor,role:'student',grade:'8',active:true,mustChangePassword:false,lastLoginAt:''});
  await seed(school+'ClassStudents/'+actor,{userId:actor,classId:'8A',__ownerId:actor});
 }
 await seed(school+'Tasks/task',{id:'task',sourceKey:'guide-16',grade:'8'});
 await seed(school+'Assignments/a',{id:'a',taskId:'task',classId:'8A',status:'published'});
 function client(file,actor){
  const w={CODE_THINK_CONFIG:{firebase:{projectId:project,apiKey:'test'},emulators:{firestore:host,auth:'127.0.0.1:9099'}},CT_CREDENTIAL_VAULT:{lock(){}}};
  const storage=new Map([[file.startsWith('new-project')?'ct11-firebase-session:code-think-new':'ct11-firebase-session',JSON.stringify({uid:actor,idToken:token(actor),expiresAt:Date.now()+3600000})]]);
  const context=vm.createContext({window:w,console,fetch,location:{hostname:'localhost'},AbortController,setTimeout,clearTimeout,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
  for(const f of ['content.js','learning-core.js','conclusion-bank.js','conclusion-engine.js',file])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
  return w.CT_FIREBASE;
 }
 for(const [index,file]of ['firebase-direct.js','new-project/firebase-direct.js'].entries()){
  const id=prefix+'-work-'+index,evidence=school+'LearningEvidence/'+id+':INK',step=school+'TaskSteps/'+id+'__INK__5';
  await seed(school+'TaskAttempts/'+id,{id,assignmentId:'a',userId:pupil,__ownerId:pupil,status:'in_progress',code:'original',inputData:'14'});
  await seed(school+'TaskSteps/'+id+'__TH__5',{attemptId:id,stepCode:'TH',modelVersion:5,response:'saved check',__ownerId:pupil});
  // Missing documents are permission-denied for a pupil, rather than not-found.
  assert.equal((await request(evidence,token(pupil))).status,403);
  assert.equal((await request(step,token(pupil))).status,403);
  const api=client(file,pupil),answer=(question,choice)=>api.call('saveConclusionQuiz',{attemptId:id,question,choice});
  let result=await answer(0,1);assert.equal(result.results.complete,false);assert.equal((await request(step)).status,404);
  result=await answer(1,1);assert.equal(result.results.complete,true);assert.equal((await request(step,token(pupil))).status,200);
  result=await answer(0,0);assert.equal(result.quiz.firstAnswers[0],1);assert.equal(result.quiz.answers[0],0);
  assert.equal((await request(evidence,token(other))).status,403);
  await assert.rejects(client(file,other).call('saveConclusionQuiz',{attemptId:id,question:0,choice:0}));
  const attempt=await(await request(school+'TaskAttempts/'+id)).json();assert.equal(attempt.fields.status.stringValue,'in_progress');assert.equal(attempt.fields.code.stringValue,'original');assert.ok(!attempt.fields.score);
  await seed(school+'TaskAttempts/'+id,{id,assignmentId:'a',userId:pupil,__ownerId:pupil,status:'submitted'});
  await assert.rejects(answer(0,0));
 }
});
