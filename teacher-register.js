(() => {
 'use strict';
 const $=id=>document.getElementById(id),scope=document.body.dataset.projectPath||'';
 let lang=localStorage.getItem('ct-language')==='ru'?'ru':'kk',busy=false,pending=false,complete=false,resendAt=0;
 const t=(kk,ru)=>lang==='ru'?ru:kk,api=window.CT_FIREBASE;
 function render(){
  document.documentElement.lang=lang;
  const labels={title:t('Мұғалім болып тіркелу','Регистрация учителя'),intro:t('Өз email-ыңызды растаңыз. Кабинет әкімші бекітуінсіз ашылады.','Подтвердите свою почту. Кабинет откроется без одобрения администратора.'),privacy:t('Сіздің кабинетіңізде тек өзіңіз тіркеген оқушылар мен сыныптар болады.','В вашем кабинете будут только созданные вами ученики и классы.'),nameLabel:t('Аты-жөніңіз','Ваше имя'),emailLabel:t('Өзіңіз кіре алатын email','Доступный вам email'),passwordLabel:t('Құпиясөз (12–128 таңба)','Пароль (12–128 символов)'),confirmLabel:t('Құпиясөзді қайталаңыз','Повторите пароль'),create:t('Тіркелу','Зарегистрироваться'),verifyTitle:t('Email-ыңызды растаңыз','Подтвердите почту'),verifyHelp:t('Поштадағы хаттың сілтемесін ашыңыз. Содан кейін осы бетке оралып, төмендегі батырманы басыңыз. Хат келмесе, «Спам» бумасын тексеріңіз.','Откройте ссылку из письма. Затем вернитесь сюда и нажмите кнопку ниже. Если письма нет, проверьте папку «Спам».'),check:t('Email-ды растадым, кабинетті ашу','Почта подтверждена, создать кабинет'),resend:t('Хатты қайта жіберу','Отправить письмо ещё раз'),open:t('Кіру бетіне өту','Перейти ко входу'),back:t('Негізгі бетке оралу','На главную')};
  for(const [id,value]of Object.entries(labels))$(id).textContent=value;
  $('passwords').hidden=pending||complete;$('create').hidden=pending||complete;$('verification').hidden=!pending||complete;
  $('open').hidden=!complete;$('open').href=scope+'index.html';$('back').href=scope+'index.html';$('brand').href=scope+'index.html';
  for(const id of ['password','confirm'])$(id).required=!pending&&!complete;
  for(const b of document.querySelectorAll('button'))b.disabled=busy;
  $('resend').disabled=busy||Date.now()<resendAt;
  if(complete)$('status').textContent=t('Кабинет дайын. Кіру бетінде «Мұғалім» бөлімін таңдап, өз email-ыңыз бен құпиясөзіңізді енгізіңіз.','Кабинет готов. На странице входа выберите «Учитель» и введите свою почту и пароль.');
 }
 function accept(result){
  pending=!!result.needsVerification;complete=!!result.registered;
  $('password').value='';$('confirm').value='';
  if(pending)$('status').textContent=t('Email әлі расталмаған. Поштадағы сілтемені ашып, қайта тексеріңіз.','Почта ещё не подтверждена. Откройте ссылку из письма и проверьте снова.');
 }
 async function run(fn){
  if(busy)return;busy=true;$('status').textContent=t('Орындалуда…','Выполняется…');render();
  try{await fn();}catch(e){$('status').textContent=e.message||t('Қайта көріңіз.','Попробуйте снова.');}
  finally{busy=false;render();}
 }
 $('register').onsubmit=e=>{e.preventDefault();run(async()=>{
  if(complete)return;
  if(pending){accept(await api.call('finishTeacherRegistration',{name:$('name').value}));return;}
  if($('password').value!==$('confirm').value)throw Error(t('Құпиясөздер сәйкес емес.','Пароли не совпадают.'));
  const result=await api.call('registerTeacher',{name:$('name').value,login:$('email').value,password:$('password').value});
  accept(result);if(pending){resendAt=Date.now()+60000;$('status').textContent=t('Растау хаты жіберілді. Email-ыңызды тексеріңіз.','Письмо отправлено. Проверьте свою почту.');}
 });};
 $('check').onclick=()=>run(async()=>accept(await api.call('finishTeacherRegistration',{name:$('name').value})));
 $('resend').onclick=()=>run(async()=>{if(Date.now()<resendAt)return;accept(await api.call('resendTeacherVerification',{name:$('name').value}));resendAt=Date.now()+60000;if(pending)$('status').textContent=t('Растау хаты қайта жіберілді.','Письмо отправлено повторно.');});
 $('showPassword').onclick=()=>{const show=$('password').type==='password';for(const id of ['password','confirm'])$(id).type=show?'text':'password';$('showPassword').setAttribute('aria-pressed',String(show));};
 for(const locale of ['kk','ru'])$(locale).onclick=()=>{lang=locale;localStorage.setItem('ct-language',lang);render();};
 setInterval(()=>{if(!busy&&pending)$('resend').disabled=Date.now()<resendAt;},1000);
 render();
})();
