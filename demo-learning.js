/* Local projections and practice evidence for the public demo. */
(() => {
 'use strict';

 function initialize(tables){
  if(tables.DemoLearningVersion===1)return;
  const grade7={id:'demo-class-7',name:'7А · ДЕМО',grade:'7',teacherId:'demo-teacher',active:true};
  tables.Classes.push(grade7);
  for(const [id,name] of [['demo-pupil-7','Мирас · демо'],['demo-pupil-diagnostic','Дана · демо']]){
   tables.Users.push({id,name,login:id,role:'student',grade:'7',className:grade7.name,active:true,mustChangePassword:false});
   tables.ClassStudents.push({classId:grade7.id,userId:id});
  }
  for(const task of tables.Tasks.filter(t=>String(t.grade)==='7')){
   tables.Assignments.push({id:'demo-'+task.id,taskId:task.id,classId:grade7.id,title:task.title,status:'published',createdBy:grade7.teacherId});
  }
  tables.Attempts.push({id:'demo-pupil-7-baseline',userId:'demo-pupil-7',grade:'7',status:'graded',attemptType:'baseline',totalScore:14,teacherComment:'Демонстрациялық бастапқы нәтиже.'});
  tables.Settings||=[];
  if(!tables.Settings.some(row=>row.key==='finalDiagnosticOpen'))tables.Settings.push({key:'finalDiagnosticOpen',value:'true'});

  // One finished synthetic work per class makes transfer and ranking visible.
  for(const [userId,classId] of [['demo-pupil-0','demo-class'],['demo-pupil-7',grade7.id]]){
   const assignment=tables.Assignments.find(a=>a.classId===classId&&a.id!==window.CT_DEMO_SAMPLE.assignmentId);
   if(!assignment||tables.TaskAttempts.some(a=>a.userId===userId&&a.assignmentId===assignment.id))continue;
   tables.TaskAttempts.push({id:'demo-transfer-'+userId,assignmentId:assignment.id,userId,status:'graded',pedagogyVersion:9,score:12,teacherComment:'Демо жұмыс. Шешімді жаңа жағдайда қолданып көр.'});
  }
  tables.DemoLearningVersion=1;
 }

 const pupils=tables=>tables.Users.filter(u=>u.role==='student'&&String(u.active)==='true');
 const text=(payload,key,max)=>{
  const value=String(payload[key]||'');
  if(value.length>max)throw Error('Код немесе жауап тым ұзын. / Код или ответ слишком длинный.');
  return value;
 };
 function saveRow(tables,name,row){
  const rows=tables[name]||=[],index=rows.findIndex(r=>r.id===row.id);
  const previous=index<0?0:Date.parse(rows[index].__updatedAt)||0;
  row.__updatedAt=new Date(Math.max(Date.now(),previous+1)).toISOString();
  if(index<0)rows.push(row);else rows[index]=row;
  return row;
 }

 function debugWorkspace(tables,user){
  const work=tables.DemoDebugWork||[];
  if(user.role==='teacher')return {allowed:true,users:pupils(tables),work};
  const allowed=tables.Attempts.some(a=>a.userId===user.id&&a.attemptType==='baseline'&&['submitted','graded'].includes(a.status));
  return {allowed,grade:String(user.grade),work:allowed?work.filter(w=>w.userId===user.id):[]};
 }
 function saveDebugWork(tables,user,p){
  if(user.role!=='student'||!debugWorkspace(tables,user).allowed)throw Error('Алдымен бастапқы диагностиканы аяқтаңыз. / Сначала завершите диагностику.');
  const model=window.CT_DEBUG_LAB_MODEL,task=model.bank.find(t=>t.id===p.labId&&t.grade===String(user.grade));
  if(!task)throw Error('Зертхана тапсырмасы табылмады. / Задание лаборатории не найдено.');
  const inputData=text(p,'inputData',1000),prediction=text(p,'prediction',100),buggyOutput=text(p,'buggyOutput',2000),explanation=text(p,'explanation',4000),fixedCode=text(p,'fixedCode',20000),fixedOutput=text(p,'fixedOutput',4000);
  const valid=model.parse(task,inputData).ok,expectedOutput=valid?model.expected(task,inputData):'';
  const found=p.found===true&&valid&&model.equal(prediction,expectedOutput)&&!model.equal(buggyOutput,expectedOutput);
  const total=found?task.tests.length+1:0,passed=Number(p.passed||0);
  if(!Number.isInteger(passed)||passed<0||passed>total)throw Error('Тексеру дерегі жарамсыз. / Некорректные данные проверки.');
  const status=found&&explanation.trim()&&fixedCode.trim()&&passed===total?'practiced':found?'witness':'draft';
  return saveRow(tables,'DemoDebugWork',{id:user.id+'__'+task.id,userId:user.id,labId:task.id,inputData,prediction,buggyOutput,expectedOutput,explanation,fixedCode,fixedOutput,found,passed,total,status,hintUsed:p.hintUsed===true,selfReported:true});
 }

 function olympiadAccess(tables,user){
  const ready=window.CT_OLYMPIAD_MODEL.readiness(tables,user),manual=(tables.DemoOlympiadAccess||[]).find(a=>a.userId===user.id);
  return {userId:user.id,...ready,allowed:manual?.allowed??true,manual:!!manual};
 }
 function olympiadWorkspace(tables,user){
  const work=tables.DemoOlympiadWork||[];
  if(user.role==='teacher'){
   const users=pupils(tables).map(u=>({...u,...window.CT_OLYMPIAD_MODEL.readiness(tables,u)}));
   return {allowed:true,users,access:users.map(u=>olympiadAccess(tables,u)),work};
  }
  const access=olympiadAccess(tables,user);
  return {...access,work:access.allowed?work.filter(w=>w.userId===user.id):[]};
 }
 function setOlympiadAccess(tables,user,p){
  if(user.role!=='teacher'||!pupils(tables).some(u=>u.id===p.userId))throw Error('Демо оқушыны таңдаңыз. / Выберите демо-ученика.');
  tables.DemoOlympiadAccess=(tables.DemoOlympiadAccess||[]).filter(a=>a.userId!==p.userId);
  if(p.mode!=='auto')tables.DemoOlympiadAccess.push({userId:p.userId,allowed:p.allowed===true});
  return olympiadWorkspace(tables,user);
 }
 function saveOlympiadWork(tables,user,p){
  if(user.role!=='student'||!olympiadAccess(tables,user).allowed)throw Error('Олимпиада бөлімі әлі ашылмаған. / Раздел олимпиады ещё не открыт.');
  const task=window.CT_OLYMPIAD_BANK.find(t=>t.id===p.taskId);
  if(!task)throw Error('Есеп табылмады. / Задача не найдена.');
  const id=user.id+'__'+task.id,prior=(tables.DemoOlympiadWork||[]).find(w=>w.id===id)||{};
  const code=text(p,'code',20000),inputData=text(p,'inputData',200000),lastOutput=text(p,'lastOutput',12000);
  const result=window.CT_OLYMPIAD_MODEL.resultForSave(prior,{...p,code},task.tests.length);
  return saveRow(tables,'DemoOlympiadWork',{id,userId:user.id,taskId:task.id,code,inputData,lastOutput,...result,submissions:(Number(prior.submissions)||0)+(p.submit===true?1:0),solved:prior.solved===true||result.verdict==='accepted',selfReported:true});
 }
 function reviewOlympiadWork(tables,user,p){
  if(user.role!=='teacher')throw Error('Мұғалім демосын ашыңыз. / Откройте демо учителя.');
  const row=(tables.DemoOlympiadWork||[]).find(w=>w.id===p.workId),task=row&&window.CT_OLYMPIAD_BANK.find(t=>t.id===row.taskId);
  if(!task||row.__updatedAt!==p.expectedUpdatedAt||row.code!==p.code)throw Error('Жұмыс өзгерді. Тізімді жаңартыңыз. / Работа изменилась. Обновите список.');
  const result=window.CT_OLYMPIAD_MODEL.resultForSave(row,{...p,submit:true},task.tests.length);
  return saveRow(tables,'DemoOlympiadWork',{...row,...result,solved:row.solved||result.verdict==='accepted'});
 }

 function ranking(tables,user){
  const generated=new Date().toISOString(),classId=tables.ClassStudents.find(m=>m.userId===user.id)?.classId;
  const StudentProfiles=pupils(tables).map(u=>({userId:u.id,...(tables.DemoProfiles?.[u.id]||(u.id==='demo-pupil-0'&&tables.DemoProfiles?.student)||{})}));
  tables.DemoRanking=window.CT_RANKING_MODEL.project({...tables,StudentProfiles},window.CT_PROFILE.compute,tables.DemoRanking||[],Date.parse(generated));
  const teacher=user.role==='teacher';
  return {rows:tables.DemoRanking.filter(r=>teacher||r.classId===classId),classes:tables.Classes.filter(c=>teacher||c.id===classId),serverNow:generated,updatedAt:generated};
 }

 window.CT_DEMO_LEARNING={initialize,debugWorkspace,saveDebugWork,olympiadWorkspace,setOlympiadAccess,saveOlympiadWork,reviewOlympiadWork,ranking};
})();
