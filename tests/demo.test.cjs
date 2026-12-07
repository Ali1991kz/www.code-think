'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto,path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
function demo(search='',saved=new Map()){
 const production=new Map([['ct11-token','REAL_SESSION'],['ct11-token:code-think-new','OTHER_SESSION'],['ct11-drafts:real-pupil','REAL_DRAFT']]);
 const storage={getItem:k=>saved.get(k)||production.get(k)||null,setItem:(k,v)=>{assert.ok(k.startsWith('ct-demo:v1:'));saved.set(k,String(v));},removeItem:k=>{assert.ok(k.startsWith('ct-demo:v1:'));saved.delete(k);}};
 const w={sessionStorage:storage},network=()=>{throw Error('NETWORK FORBIDDEN');},ctx=vm.createContext({window:w,location:{search},URLSearchParams,crypto,fetch:network,XMLHttpRequest:network,WebSocket:network,navigator:{sendBeacon:network}});
 for(const f of ['demo-config.js','content.js','pedagogy.js','learning-core.js','profile-engine.js','conclusion-bank.js','conclusion-engine.js','mission-bank.js','mission-engine.js','olympiad-bank.js','olympiad-model.js','debug-lab-model.js','ranking-model.js','demo-example.js','demo-learning.js','demo-adapter.js'])vm.runInContext(read(f),ctx,{filename:f});
 return {api:w.CT_FIREBASE,store:saved,production,sample:w.CT_DEMO_SAMPLE,olympiad:w.CT_OLYMPIAD_BANK,lab:w.CT_DEBUG_LAB_MODEL.bank};
}
test('demo entry has no real adapter/config and denies Firebase endpoints via CSP',()=>{
 const html=read('demo.html'),srcs=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(srcs.some(s=>s.startsWith('demo-config.js')));assert.ok(srcs.some(s=>s.startsWith('demo-adapter.js')));
 assert.ok(srcs.findIndex(s=>s.startsWith('demo-example.js'))>=0);
 assert.ok(srcs.findIndex(s=>s.startsWith('demo-example.js'))<srcs.findIndex(s=>s.startsWith('demo-learning.js')));
 assert.ok(srcs.findIndex(s=>s.startsWith('demo-learning.js'))<srcs.findIndex(s=>s.startsWith('demo-adapter.js')));
 assert.ok(!srcs.some(s=>/^(?:new-project\/)?(?:config|firebase-direct)\.js/.test(s)));
 assert.match(html,/connect-src 'self' https:\/\/cdn\.jsdelivr\.net;/);assert.doesNotMatch(html,/googleapis\.com|firebaseapp\.com|apiKey/);
 for(const f of ['index.html','new-project/index.html'])assert.match(read(f),/platform.js\?v=12.11.0/);
 for(const f of ['platform.js','new-project/platform.js'])assert.match(read(f),/href="demo.html"/);
});
test('a fresh demo visitor has matching Blockly code, input and prediction before running',async()=>{
 const d=demo(),example=d.sample;
 const {workspace}=await d.api.call('schoolWorkspace');
 const {attempt}=workspace.assignments.find(a=>a.id===example.assignmentId);
 assert.equal(attempt.id,example.attemptId);
 assert.equal(attempt.code,example.code);
 assert.equal(attempt.inputData,example.input);
 assert.equal(attempt.output,'');
 const ctx=vm.createContext({console,setTimeout,clearTimeout});vm.runInContext('window=globalThis',ctx);
 for(const f of ['vendor/blockly/blockly_compressed.js','vendor/blockly/blocks_compressed.js','vendor/blockly/python_compressed.js','vendor/blockly/msg/en.js','block-model.js'])vm.runInContext(read(f),ctx,{filename:f});
 const blockly=ctx.Blockly,generator=ctx.python.pythonGenerator,model=ctx.CT_BLOCK_MODEL,blocks=new blockly.Workspace();
 model.install(blockly,generator,'kk');
 try{
  blockly.serialization.workspaces.load(example.workspace,blocks);
  const report=model.generate(blocks,generator,'kk');
  assert.equal(report.issues.length,0);
  assert.equal(report.code,example.code);
 }finally{blocks.dispose();}
 const values=example.input.split('\n').map(Number),total=values.reduce((a,b)=>a+b,0);
 assert.equal(values.length,7);
 assert.equal(example.prediction,`Жалпы: ${total.toFixed(2)}\nОрташа: ${(total/7).toFixed(2)}`);
});
test('pupil local save, reload, teacher review, grading and corrections have no transport',async()=>{
 const d=demo();assert.equal((await d.api.call('sessionUser')).user.id,'demo-pupil-0');
 const ws=await d.api.call('schoolWorkspace');assert.equal(ws.workspace.assignments.length,12);assert.ok(ws.workspace.assignments.every(a=>a.task.grade==='8'));
 await d.api.call('saveTaskCode',{attemptId:'demo-work-0',code:'print(42)',inputData:'',output:'42'});
 assert.equal((await demo('',d.store).api.call('schoolWorkspace')).workspace.assignments.find(a=>a.id==='demo-guide-05').attempt.code,'print(42)');
 const teacher=demo('?role=teacher',d.store),p={attemptId:'demo-work-1',scores:{C:3,OD:3,E:1,TH:1,INK:2},teacherComment:'Бөлгішті 7-ге өзгерт.'};
 await teacher.api.call('gradeTask',p);await teacher.api.call('releaseCorrections',{kind:'task',sourceId:p.attemptId,open:true});
 const review=await teacher.api.call('teacherReviewWorkspace',p);assert.equal(review.attempt.score,10);assert.match(review.attempt.teacherComment,/7/);
 const arm=demo('?pupil=1',d.store);assert.equal((await arm.api.call('correctionWorkspace')).items.length,1);
 await arm.api.call('submitCorrection',{kind:'task',sourceId:p.attemptId,taskIndex:-1,code:'print(200)',inputData:'',output:'200',explanation:'Дұрыс бөлгіш 7.',requestId:'demo-correction'});
 assert.equal((await demo('?role=teacher',d.store).api.call('teacherReviewWorkspace',p)).corrections.length,1);
 assert.equal(d.production.get('ct11-token'),'REAL_SESSION');assert.equal(d.production.get('ct11-drafts:real-pupil'),'REAL_DRAFT');
});
test('unsupported authentication and administration fail closed, leaving demo unchanged',async()=>{
 const d=demo(),before=d.store.get('ct-demo:v1:tables');
 for(const a of ['login','setupTeacher','installMaterials','importStudents','purgeStudents','changePassword','unknown','exportBackup'])await assert.rejects(d.api.call(a,{}),/демода/);
 assert.equal(d.store.get('ct-demo:v1:tables'),before);
 assert.doesNotMatch(read('demo-adapter.js'),/\bfetch\s*\(|XMLHttpRequest|sendBeacon|import\(/);
 assert.match(read('platform.js'),/localStorage=config.demo\?window.CT_DEMO_STORAGE:globalThis.localStorage/);
});
test('demo example checking is real sample comparison and not unconditional success',async()=>{
 const d=demo(),p={taskId:'guide-05'};assert.ok((await d.api.call('getTaskTests',p)).tests.length);
 assert.equal((await d.api.call('checkTaskOutputs',{...p,outputs:[{output:'wrong'}]})).passed,0);
 assert.equal((await d.api.call('checkTaskOutputs',{...p,outputs:[{output:'Жалпы: 2800.00\nОрташа: 400.00'}]})).passed,1);
});

test('demo monitoring contains one synthetic graded pair and keeps another pupil unpaired',async()=>{
 const teacher=demo('?role=teacher'),ws=await teacher.api.call('schoolWorkspace');
 const M=require('../monitoring.js'),r=M.build({dashboard:ws.dashboard,workspace:ws.teacherWS,timings:ws.timings});
 assert.equal(r.summary.students,4);assert.equal(r.summary.paired,1);assert.equal(r.summary.delta,3);
 assert.equal(r.rows.find(r=>r.user.id==='demo-pupil-0').final.score,null);
 assert.match(ws.dashboard.attempts.find(a=>a.attemptType==='final').teacherComment,/Демонстрациялық/);
});

test('demo conclusion quiz gives feedback, persists first/latest selections on reload and shows them in teacher review without transport',async()=>{
 const d=demo();await d.api.call('saveTaskStep',{attemptId:'demo-work-0',stepCode:'E',response:'saved code'});await d.api.call('saveTaskStep',{attemptId:'demo-work-0',stepCode:'TH',response:'saved comparison'});
 let r=await d.api.call('saveConclusionQuiz',{attemptId:'demo-work-0',question:0,choice:0});assert.equal(r.results.complete,false);
 r=await d.api.call('saveConclusionQuiz',{attemptId:'demo-work-0',question:0,choice:2});assert.equal(r.quiz.firstAnswers[0],0);
 r=await demo('',d.store).api.call('saveConclusionQuiz',{attemptId:'demo-work-0',question:1,choice:0});assert.equal(r.results.complete,true);assert.equal(r.results.firstCorrect,1);assert.equal(r.results.latestCorrect,2);
 const review=await demo('?role=teacher',d.store).api.call('teacherReviewWorkspace',{attemptId:'demo-work-0'}),details=JSON.parse(review.evidence.find(x=>x.step==='INK').detailsJson);assert.equal(details.quiz.firstAnswers[0],0);assert.equal(details.quiz.answers[0],2);assert.equal(review.attempt.score,'');assert.match(review.steps.find(x=>x.stepCode==='INK').response,/700/);
 await assert.rejects(d.api.call('saveConclusionQuiz',{attemptId:'demo-work-1',question:0,choice:0}));
});

test('both grade catalogs are complete and a visitor can finish the baseline and open the final diagnostic',async()=>{
 const d=demo('?grade=7');
 const grade7=(await d.api.call('schoolWorkspace')).workspace.assignments;
 assert.equal(grade7.length,19);assert.ok(grade7.every(a=>a.task.grade==='7'));
 const grade8=(await demo('',d.store).api.call('schoolWorkspace')).workspace.assignments;
 assert.equal(grade8.length,12);assert.ok(grade8.every(a=>a.task.grade==='8'));
 const fresh=demo('?pupil=diagnostic',d.store).api;
 await assert.rejects(fresh.call('startAttempt',{attemptType:'final'}),/бастапқы диагностиканы/);
 const {id:attemptId}=await fresh.call('startAttempt',{attemptType:'baseline'});
 for(let taskIndex=0;taskIndex<7;taskIndex++)await fresh.call('saveAnswer',{attemptId,taskIndex,answer:'Үлгі жауап'});
 assert.equal((await fresh.call('submitAttempt',{attemptId})).answerCount,7);
 assert.equal((await fresh.call('startAttempt',{attemptType:'final'})).attemptType,'final');
});

test('transfer, lab work, olympiad and class ranking use only local demo learners',async()=>{
 const d=demo('?grade=7'),api=d.api;
 const teacher=()=>demo('?role=teacher',d.store).api;
 const assignment=(await api.call('schoolWorkspace')).workspace.assignments.find(a=>a.attempt?.status==='graded');
 const probe=await api.call('startTransfer',{attemptId:assignment.attempt.id});
 await api.call('saveTransfer',{id:probe.id,answer:'print(7)',reason:'Деректерді қостым.',help:'Көмек алмадым.',submit:true});
 assert.equal((await teacher().call('pedagogyWorkspace')).probes.find(x=>x.id===probe.id).status,'submitted');
 const rank=await api.call('rankingWorkspace');
 assert.deepEqual(Array.from(rank.classes,c=>c.id),['demo-class-7']);assert.ok(rank.rows.some(r=>r.userId==='demo-pupil-7'));
 assert.ok(rank.rows.every(r=>r.classId==='demo-class-7'));

 const lab=d.lab.find(t=>t.grade==='7');
 const work=await api.call('saveDebugLabWork',{labId:lab.id,inputData:lab.example});
 assert.equal(work.status,'draft');
 const reviewLab=await teacher().call('debugLabWorkspace');
 assert.ok(reviewLab.users.some(u=>u.id===work.userId));assert.equal(reviewLab.work[0].id,work.id);
 assert.equal((await demo('',d.store).api.call('debugLabWorkspace')).work.length,0);

 const task=d.olympiad[0],code='print(1)';
 assert.equal((await api.call('olympiadWorkspace')).allowed,true);
 const olymp=await api.call('saveOlympiadWork',{taskId:task.id,code,submit:true,verdict:'accepted',passed:task.tests.length});
 assert.equal(olymp.solved,true);
 const check={workId:olymp.id,code,verdict:'accepted',passed:task.tests.length};
 await assert.rejects(teacher().call('reviewOlympiadWork',{...check,expectedUpdatedAt:'stale'}),/Жұмыс өзгерді/);
 const confirmed=await teacher().call('reviewOlympiadWork',{...check,expectedUpdatedAt:olymp.__updatedAt});
 assert.equal(confirmed.verdict,'accepted');
 await teacher().call('setOlympiadAccess',{userId:olymp.userId,mode:'manual',allowed:false});
 assert.equal((await demo('?grade=7',d.store).api.call('olympiadWorkspace')).allowed,false);
});
