/* Progress sync across devices (Firebase email/password login).
   One login (shared by all pages on the site) syncs Medicine, Surgery and Community. */
(function(){
const CFG={apiKey:"AIzaSyCyO3MNryLtkCnguR9giTevPYzJagFjm8w",authDomain:"practicee-f98cc.firebaseapp.com",projectId:"practicee-f98cc"};
const HERE=window.SYNC_LS||null;           // the subject open on this page (null on the home page)
const ALL=['med-gift-v1','surg-v1','com-gift-v1','rad-gift-v1','med341'];   // one login syncs every subject
const SUF=['','-wrong','-mark','-notes','-ticks','-hl'];
const KS=ls=>SUF.map(x=>ls+x);
const KEYS=ALL.flatMap(KS);
const lsOf=k=>ALL.find(l=>KS(l).includes(k));
const V='10.12.2',BASE='https://www.gstatic.com/firebasejs/'+V+'/';
const g=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const rawSet=Storage.prototype.setItem,rawDel=Storage.prototype.removeItem;
const s=(k,v)=>{try{rawSet.call(localStorage,k,v)}catch(e){}};
let user=null,db=null,timers={},ready=false;

/* ---------- UI ---------- */
const css=`.sy-btn{margin-inline-start:auto;font:600 12.5px Inter,system-ui,sans-serif;color:var(--accent,#075b9e);background:none;border:1px solid var(--line,#d6e6ee);border-radius:6px;padding:4px 10px;cursor:pointer;white-space:nowrap}
.xnav{align-items:center;flex-wrap:wrap;row-gap:6px}.sy-st{font-size:11px;color:var(--muted,#667);margin-inline-start:6px}
#sy-m{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}
#sy-m .bx{background:var(--panel,#fff);color:var(--text,#102538);border:1px solid var(--line,#ccc);border-radius:10px;padding:20px;width:100%;max-width:360px;font-family:Tajawal,Inter,system-ui,sans-serif}
#sy-m h3{margin:0 0 6px;font-size:18px}#sy-m p{margin:0 0 12px;font-size:13.5px;color:var(--muted,#667);line-height:1.6}
#sy-m input{width:100%;box-sizing:border-box;padding:10px;margin:0 0 10px;border:1px solid var(--line,#ccc);border-radius:7px;font-size:15px;background:var(--page,#fff);color:inherit;direction:ltr}
#sy-m .row{display:flex;gap:8px;flex-wrap:wrap}#sy-m button{flex:1;padding:10px;border-radius:7px;border:1px solid var(--accent,#075b9e);background:var(--accent,#075b9e);color:#fff;font:700 14px Tajawal,Inter,sans-serif;cursor:pointer}
#sy-m button.o{background:none;color:var(--accent,#075b9e)}#sy-m .lnk{display:block;margin-top:10px;background:none;border:0;color:var(--muted,#667);font-size:12.5px;text-decoration:underline;padding:0}
#sy-m .er{color:#b0453a;font-size:13px;min-height:18px;margin:0 0 6px}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const btn=document.createElement('button');btn.className='sy-btn';btn.type='button';
const stat=document.createElement('span');stat.className='sy-st';
function mount(){const n=document.querySelector('.xnav');if(n){n.appendChild(btn)}else{btn.style.cssText='position:fixed;top:8px;right:8px;z-index:50';document.body.appendChild(btn)}}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',mount):mount();
let mark='';function paint(){btn.textContent=user?'حسابي'+(mark?' '+mark:''):'تسجيل دخول';btn.dir='rtl'}
const say=t=>{mark=t==='محفوظ ✓'?'✓':t?'…':'';btn.title=t;paint()};
paint();
const AR={'auth/invalid-email':'الإيميل مكتوب غلط','auth/missing-password':'اكتبي الباسورد','auth/weak-password':'الباسورد لازم ٦ أحرف أو أكثر','auth/email-already-in-use':'هذا الإيميل له حساب، اضغطي «دخول»','auth/invalid-credential':'الإيميل أو الباسورد غلط','auth/wrong-password':'الباسورد غلط','auth/user-not-found':'ما فيه حساب بهالإيميل، اضغطي «حساب جديد»','auth/too-many-requests':'محاولات كثيرة، جربي بعد شوي','auth/network-request-failed':'ما فيه إنترنت'};
function modal(){
  const m=document.createElement('div');m.id='sy-m';m.dir='rtl';
  if(user){m.innerHTML=`<div class="bx"><h3>حسابك</h3><p>مسجّلة باسم <b dir="ltr">${user.email}</b>. تقدّمك ينحفظ في حسابك ويطلع لك في أي جهاز تدخلين منه.</p><div class="row"><button class="o" id="sy-x">إغلاق</button><button id="sy-out">تسجيل خروج</button></div></div>`}
  else{m.innerHTML=`<div class="bx"><h3>تسجيل دخول</h3><p>ادخلي بإيميلك عشان تقدّمك (الإجابات، الأخطاء، العلامات، النوت، التراكر) ينحفظ ويطلع لك في الجوال والكمبيوتر.</p>
  <input id="sy-e" type="email" placeholder="Email" autocomplete="email"><input id="sy-p" type="password" placeholder="Password" autocomplete="current-password"><div class="er" id="sy-er"></div>
  <div class="row"><button id="sy-in">دخول</button><button class="o" id="sy-up">حساب جديد</button></div><button class="lnk" id="sy-fg">نسيت الباسورد</button><button class="lnk" id="sy-x">إغلاق</button></div>`}
  document.body.appendChild(m);
  const $=i=>m.querySelector('#'+i),close=()=>m.remove();
  m.onclick=e=>{if(e.target===m)close()};$('sy-x').onclick=close;
  if(user){$('sy-out').onclick=async()=>{await pushAll();await firebase.auth().signOut();close()};return}
  const er=t=>{$('sy-er').textContent=t};
  const go=async up=>{const e=$('sy-e').value.trim(),p=$('sy-p').value;er('...');
    try{await load();const a=firebase.auth();up?await a.createUserWithEmailAndPassword(e,p):await a.signInWithEmailAndPassword(e,p);close()}
    catch(x){er(AR[x.code]||('صار خطأ: '+(x.code||x.message)))}};
  $('sy-in').onclick=()=>go(false);$('sy-up').onclick=()=>go(true);
  $('sy-p').onkeydown=e=>{if(e.key==='Enter')go(false)};
  $('sy-fg').onclick=async()=>{const e=$('sy-e').value.trim();if(!e)return er('اكتبي إيميلك فوق أول');
    try{await load();await firebase.auth().sendPasswordResetEmail(e);er('أرسلنا لك رابط تغيير الباسورد على الإيميل')}catch(x){er(AR[x.code]||x.code)}};
  setTimeout(()=>$('sy-e').focus(),50);
}
btn.onclick=modal;

/* ---------- Firebase ---------- */
let loading=null;
function script(u){return new Promise((ok,no)=>{const x=document.createElement('script');x.src=u;x.onload=ok;x.onerror=no;document.head.appendChild(x)})}
function load(){if(!loading)loading=script(BASE+'firebase-app-compat.js').then(()=>Promise.all([script(BASE+'firebase-auth-compat.js'),script(BASE+'firebase-firestore-compat.js')])).then(()=>{firebase.initializeApp(CFG);db=firebase.firestore()});return loading}

const local=ls=>{const o={};KS(ls).forEach(k=>{const v=g(k);if(v!=null)o[k]=v});return o};
const ref=ls=>db.collection('users').doc(user.uid).collection('sites').doc(ls);
function merge(a,b){ // union of two JSON object strings; keep local values on conflict, max for counts
  let x={},y={};try{x=JSON.parse(a||'{}')||{}}catch(e){}try{y=JSON.parse(b||'{}')||{}}catch(e){}
  const o={...y,...x};Object.keys(y).forEach(k=>{if(typeof x[k]==='number'&&typeof y[k]==='number')o[k]=Math.max(x[k],y[k])});return JSON.stringify(o)}
async function push(ls){clearTimeout(timers[ls]);delete timers[ls];if(!user||!ready)return;
  say('يحفظ…');try{await ref(ls).set({d:local(ls),t:Date.now()});s(ls+'-sync-dirty','');say('محفوظ ✓')}catch(e){say('ما انحفظ، بيحاول مرة ثانية');s(ls+'-sync-dirty','1')}}
const pushAll=()=>Promise.all(ALL.map(push));
function schedule(k){const ls=lsOf(k);s(ls+'-sync-dirty','1');if(!user||!ready)return;clearTimeout(timers[ls]);timers[ls]=setTimeout(()=>push(ls),1500)}
Storage.prototype.setItem=function(k,v){rawSet.call(this,k,v);if(this===localStorage&&KEYS.includes(k))schedule(k)};
Storage.prototype.removeItem=function(k){rawDel.call(this,k);if(this===localStorage&&KEYS.includes(k))schedule(k)};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')Object.keys(timers).forEach(push)});

async function pull(){
  say('يجيب تقدّمك…');let reload=false;
  for(const ls of ALL){const c=await pullOne(ls);if(c===null)return;if(c&&ls===HERE)reload=true}
  ready=true;if(reload)location.reload();
}
async function pullOne(LS){
  const KEYS=KS(LS),WHO=LS+'-sync-uid',DIRTY=LS+'-sync-dirty';
  let r=null;try{const d=await ref(LS).get();r=d.exists?(d.data().d||{}):null}catch(e){say('ما قدر يوصل للحساب');return null}
  const L=local(LS),first=g(WHO)!==user.uid,dirty=g(DIRTY)==='1';
  let out;
  if(!r)out=L;                                   // nothing saved yet: upload this device
  else if(first)out=Object.fromEntries(KEYS.map(k=>[k,merge(L[k],r[k])]).filter(([k,v])=>v!=='{}'||L[k]||r[k])); // first login here: combine both
  else if(dirty)out=L;                           // this device has unsaved changes
  else out=r;                                    // account is the latest
  s(WHO,user.uid);
  const changed=KEYS.some(k=>(out[k]||null)!==(L[k]||null));
  KEYS.forEach(k=>{if(out[k]!=null)s(k,out[k]);else{try{rawDel.call(localStorage,k)}catch(e){}}});
  if(!r||first||dirty||JSON.stringify(out)!==JSON.stringify(r)){
    if(!Object.keys(out).length&&!r){}else{say('يحفظ…');try{await ref(LS).set({d:out,t:Date.now()});s(DIRTY,'')}catch(e){}}}
  say('محفوظ ✓');return changed;
}
// only load Firebase when this browser has signed in before (keeps the page light otherwise)
const signedBefore=g('sync-signed')==='1';
function start(){load().then(()=>firebase.auth().onAuthStateChanged(u=>{user=u;paint();if(u){s('sync-signed','1');pull()}else{ready=false;say('');try{rawDel.call(localStorage,'sync-signed')}catch(e){}}}))}
if(signedBefore)start();else btn.addEventListener('click',()=>load().then(()=>{if(!window._syS){window._syS=1;firebase.auth().onAuthStateChanged(u=>{user=u;paint();if(u){s('sync-signed','1');pull()}else{ready=false;say('');try{rawDel.call(localStorage,'sync-signed')}catch(e){}}})}}),{once:true});
})();
