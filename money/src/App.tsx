import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import AuthScreen from './AuthScreen';
import { auth, db } from './firebase';
import {Plus, X, CalendarDays, ChevronLeft, ChevronRight, Wallet, ArrowLeftRight, List, ChartNoAxesCombined, Pencil, Trash2, Search, Grid2X2, SlidersHorizontal, Utensils, Bus, House, ShoppingBag, BookOpen, Smartphone, HeartPulse, BriefcaseBusiness, Gift, Banknote, Coffee, Shirt, MoreHorizontal, Check, ChevronDown, Tag, ClipboardList, Delete, Equal, Plane, PiggyBank, Car, GraduationCap, CreditCard, Landmark, Ticket, CircleDollarSign, Package, Settings, Sun, Moon, Monitor} from 'lucide-react';

type Currency='CNY'|'THB'; type Kind='income'|'expense'|'transfer';
type Wallet={id:string;name:string;currency:Currency;openingBalance:number;note?:string;icon?:string};
type Entry={id:string;title:string;amount:number;currency:Currency;kind:Kind;category:string;date:string;time?:string;note?:string;walletId?:string;transferToWalletId?:string;transferToAmount?:number};
type Budget={month:string;currency:Currency;category:string;amount:number};
type Recurring={id:string;title:string;amount:number;currency:Currency;kind:'income'|'expense';category:string;walletId:string;frequency:'daily'|'weekly'|'monthly';nextDate:string};
type SavingsGoal={id:string;name:string;target:number;saved:number;currency:Currency};
type AppData={entries:Entry[];opening:Record<Currency,number>;wallets:Wallet[];budgets:Budget[];recurring:Recurring[];savingsGoals:SavingsGoal[]};

const walletIconOptions=[
 {id:'wallet',label:'กระเป๋าเงิน',keywords:'wallet money',Icon:Wallet},
 {id:'plane',label:'ตั๋วเครื่องบิน',keywords:'plane flight travel airplane',Icon:Plane},
 {id:'utensils',label:'ค่าอาหาร',keywords:'food restaurant meal',Icon:Utensils},
 {id:'piggy-bank',label:'เงินเก็บ',keywords:'saving savings piggy bank',Icon:PiggyBank},
 {id:'landmark',label:'ธนาคาร',keywords:'bank finance',Icon:Landmark},
 {id:'shopping-bag',label:'ช้อปปิ้ง',keywords:'shopping shop',Icon:ShoppingBag},
 {id:'house',label:'บ้าน',keywords:'home house rent',Icon:House},
 {id:'car',label:'รถยนต์',keywords:'car vehicle transport',Icon:Car},
 {id:'smartphone',label:'โทรศัพท์',keywords:'phone mobile smartphone',Icon:Smartphone},
 {id:'graduation-cap',label:'การศึกษา',keywords:'education school study',Icon:GraduationCap},
 {id:'gift',label:'ของขวัญ',keywords:'gift present',Icon:Gift},
 {id:'credit-card',label:'บัตรเครดิต',keywords:'credit card payment',Icon:CreditCard},
 {id:'coffee',label:'เครื่องดื่ม',keywords:'coffee drink cafe',Icon:Coffee},
 {id:'ticket',label:'ตั๋ว',keywords:'ticket event',Icon:Ticket},
 {id:'circle-dollar',label:'การเงิน',keywords:'money dollar finance',Icon:CircleDollarSign},
 {id:'package',label:'พัสดุ',keywords:'package parcel delivery',Icon:Package},
 {id:'briefcase',label:'งาน',keywords:'work business job',Icon:BriefcaseBusiness},
 {id:'bus',label:'เดินทาง',keywords:'bus transport travel',Icon:Bus},
 {id:'book',label:'หนังสือ',keywords:'book learning',Icon:BookOpen},
 {id:'shirt',label:'เสื้อผ้า',keywords:'clothes fashion',Icon:Shirt}
];

function WalletIconView({name,size=18}:{name?:string;size?:number}){
 const Icon=walletIconOptions.find(item=>item.id===name)?.Icon||Wallet;
 return <Icon size={size}/>;
}
const KEY='mali-money-v2'; const symbols:Record<Currency,string>={CNY:'¥',THB:'฿'};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const fmt=(n:number,c:Currency)=>symbols[c]+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const categoryMap:Record<Kind,{name:string;Icon:any}[]>={
 income:[{name:'เงินเดือน',Icon:BriefcaseBusiness},{name:'ทุนการศึกษา',Icon:BookOpen},{name:'งานพิเศษ',Icon:Banknote},{name:'ของขวัญ',Icon:Gift},{name:'ดอกเบี้ย',Icon:Wallet},{name:'อื่น ๆ',Icon:MoreHorizontal}],
 expense:[{name:'อาหาร',Icon:Utensils},{name:'เครื่องดื่ม',Icon:Coffee},{name:'เดินทาง',Icon:Bus},{name:'ที่พัก',Icon:House},{name:'ช้อปปิ้ง',Icon:ShoppingBag},{name:'การเรียน',Icon:BookOpen},{name:'โทรศัพท์',Icon:Smartphone},{name:'สุขภาพ',Icon:HeartPulse},{name:'เสื้อผ้า',Icon:Shirt},{name:'อื่น ๆ',Icon:MoreHorizontal}],
 transfer:[]
};
function validWallet(w:any):w is Wallet{
 return !!w&&typeof w.id==='string'&&typeof w.name==='string'&&(w.currency==='CNY'||w.currency==='THB')&&Number.isFinite(w.openingBalance)&&w.openingBalance>=0;
}
function validEntry(e:any):e is Entry{
 return !!e&&typeof e.id==='string'&&typeof e.title==='string'&&Number.isFinite(e.amount)&&e.amount>0&&(e.currency==='CNY'||e.currency==='THB')&&['income','expense','transfer'].includes(e.kind)&&typeof e.category==='string'&&typeof e.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date);
}
function validBudget(b:any):b is Budget{
 return !!b&&typeof b.month==='string'&&/^\d{4}-\d{2}$/.test(b.month)&&(b.currency==='CNY'||b.currency==='THB')&&typeof b.category==='string'&&b.category.length>0&&Number.isFinite(b.amount)&&b.amount>0;
}
function validRecurring(r:any):r is Recurring{
 return !!r&&typeof r.id==='string'&&typeof r.title==='string'&&r.title.trim().length>0&&Number.isFinite(r.amount)&&r.amount>0&&(r.currency==='CNY'||r.currency==='THB')&&(r.kind==='income'||r.kind==='expense')&&typeof r.category==='string'&&typeof r.walletId==='string'&&['daily','weekly','monthly'].includes(r.frequency)&&typeof r.nextDate==='string'&&/^\\d{4}-\\d{2}-\\d{2}$/.test(r.nextDate);
}
function validSavingsGoal(g:any):g is SavingsGoal{
 return !!g&&typeof g.id==='string'&&typeof g.name==='string'&&g.name.trim().length>0&&Number.isFinite(g.target)&&g.target>0&&Number.isFinite(g.saved)&&g.saved>=0&&(g.currency==='CNY'||g.currency==='THB');
}
function defaultData():AppData{
 return {
  entries:[],
  budgets:[],
  recurring:[],
  savingsGoals:[],
  opening:{CNY:0,THB:0},
  wallets:[
   {id:'wallet-cny',name:'กระเป๋า 1',currency:'CNY',openingBalance:0},
   {id:'wallet-thb',name:'กระเป๋า 2',currency:'THB',openingBalance:0}
  ],
 };
}
function parseAppData(saved:any):AppData|null{
 try{
  const validOpening=!!saved?.opening&&Number.isFinite(saved.opening.CNY)&&saved.opening.CNY>=0&&Number.isFinite(saved.opening.THB)&&saved.opening.THB>=0;
  const validWallets=Array.isArray(saved?.wallets)&&saved.wallets.length>0&&saved.wallets.every(validWallet);
  const validEntries=Array.isArray(saved?.entries)&&saved.entries.every(validEntry);
  const validBudgets=saved?.budgets===undefined||(Array.isArray(saved.budgets)&&saved.budgets.every(validBudget));
  const recurringValid=saved?.recurring===undefined||(Array.isArray(saved.recurring)&&saved.recurring.every(validRecurring));
  const validSavingsGoals=saved?.savingsGoals===undefined||(Array.isArray(saved.savingsGoals)&&saved.savingsGoals.every(validSavingsGoal));

  if(!validOpening||!validWallets||!validEntries||!validBudgets||!recurringValid||!validSavingsGoals)return null;

  const wallets:Wallet[]=saved.wallets;
  const entries:Entry[]=saved.entries.map((e:Entry)=>({
   ...e,
   walletId:e.walletId||wallets.find(w=>w.currency===e.currency)?.id||wallets[0].id
  }));
  const recurring=(saved.recurring||[]).filter((r:Recurring)=>wallets.some(w=>w.id===r.walletId));

  return {
   entries,
   opening:saved.opening,
   wallets,
   budgets:saved.budgets||[],
   recurring,
   savingsGoals:saved.savingsGoals||[]
  };
 }catch{
  return null;
 }
}

function load(key=KEY):AppData{
 try{
  const raw=localStorage.getItem(key);
  if(!raw)return defaultData();

  const parsed=parseAppData(JSON.parse(raw));
  if(parsed)return parsed;

  try{localStorage.setItem(key+'.recovery',raw)}catch{}
  return defaultData();
 }catch{
  try{
   const raw=localStorage.getItem(key);
   if(raw)localStorage.setItem(key+'.recovery',raw);
  }catch{}
  return defaultData();
 }
}
const monthLabel=(ym:string)=>{const [y,m]=ym.split('-').map(Number);return new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric'}).format(new Date(y,m-1,1))};
type AppDialog = {
 title:string;
 message:string;
 kind:'alert'|'confirm';
 confirmText?:string;
 danger?:boolean;
 onConfirm?:()=>void;
};


type AppSession =
 | {status:'checking'}
 | {status:'signedOut'}
 | {status:'migration';uid:string;data:AppData;source:'cache'|'legacy'}
 | {status:'ready';uid:string;data:AppData;cloudVersion:number;syncOnMount:boolean}
 | {status:'loadError';message:string};

export default function App(){
 const [session,setSession]=useState<AppSession>({status:'checking'});

 // ป้องกันการซูมตลอดทั้งแอป รวมถึงหน้าเข้าสู่ระบบ
 useEffect(()=>{
  const preventGesture=(event:Event)=>event.preventDefault();
  const preventMultiTouch=(event:TouchEvent)=>{
   if(event.touches.length>1)event.preventDefault();
  };

  document.addEventListener('gesturestart',preventGesture,{passive:false});
  document.addEventListener('gesturechange',preventGesture,{passive:false});
  document.addEventListener('gestureend',preventGesture,{passive:false});
  document.addEventListener('touchmove',preventMultiTouch,{passive:false});

  return ()=>{
   document.removeEventListener('gesturestart',preventGesture);
   document.removeEventListener('gesturechange',preventGesture);
   document.removeEventListener('gestureend',preventGesture);
   document.removeEventListener('touchmove',preventMultiTouch);
  };
 },[]);

 useEffect(()=>{
  let active=true;

  const unsubscribe=onAuthStateChanged(auth,async user=>{
   if(!active)return;

   if(!user){
    setSession({status:'signedOut'});
    return;
   }

   try{
    // ตรวจสอบข้อมูลบน Cloud ก่อนเสมอ
    const cloudRef=doc(db,'users',user.uid,'appData','main');
    const cloudSnapshot=await getDoc(cloudRef);

    if(!active)return;

    if(cloudSnapshot.exists()){
     const remoteData=parseAppData(cloudSnapshot.data().data);

     if(!remoteData){
      setSession({
       status:'loadError',
       message:'พบข้อมูลบน Cloud แต่รูปแบบข้อมูลไม่ถูกต้อง ระบบจึงหยุดโหลดเพื่อป้องกันข้อมูลสูญหาย'
      });
      return;
     }

     setSession({status:'ready',uid:user.uid,data:remoteData,cloudVersion:Math.max(1,Number(cloudSnapshot.data().version)||1),syncOnMount:false});
     return;
    }

    // Cloud ยังไม่มีข้อมูล จึงตรวจสอบข้อมูลในเครื่อง
    const userKey=`${KEY}:${user.uid}`;
    let cachedRaw='';
    let legacyRaw='';

    try{
     cachedRaw=localStorage.getItem(userKey)||'';
     legacyRaw=localStorage.getItem(KEY)||'';
    }catch{}

    if(cachedRaw){
     const cachedData=parseAppData(JSON.parse(cachedRaw));

     if(!cachedData){
      setSession({
       status:'loadError',
       message:'ข้อมูลบัญชีนี้ในเครื่องมีปัญหา ระบบหยุดไว้ก่อนเพื่อป้องกันข้อมูลสูญหาย'
      });
      return;
     }

     setSession({
      status:'migration',
      uid:user.uid,
      data:cachedData,
      source:'cache'
     });
     return;
    }

    if(legacyRaw){
     const legacyData=parseAppData(JSON.parse(legacyRaw));

     if(!legacyData){
      setSession({
       status:'loadError',
       message:'พบข้อมูลเดิมในเครื่อง แต่ข้อมูลไม่สมบูรณ์ กรุณาตรวจสอบไฟล์กู้คืนก่อนดำเนินการ'
      });
      return;
     }

     setSession({
      status:'migration',
      uid:user.uid,
      data:legacyData,
      source:'legacy'
     });
     return;
    }

    // บัญชีใหม่ที่ไม่มีข้อมูลทั้งบน Cloud และในเครื่อง
    setSession({status:'ready',uid:user.uid,data:defaultData(),cloudVersion:0,syncOnMount:false});

   }catch(error){
    console.error('Firestore load error:',error);

    if(!active)return;

    // Cloud ใช้งานไม่ได้ ให้ลองเปิดข้อมูลสำรองของบัญชีนี้ก่อน
    let cachedRaw='';
    let legacyRaw='';

    try{
     cachedRaw=localStorage.getItem(`${KEY}:${user.uid}`)||'';
     legacyRaw=localStorage.getItem(KEY)||'';
    }catch(storageError){
     console.error('Local storage read error:',storageError);
     setSession({
      status:'loadError',
      message:'ไม่สามารถอ่านข้อมูลสำรองในเครื่องได้ กรุณาตรวจสอบพื้นที่จัดเก็บของเบราว์เซอร์'
     });
     return;
    }

    if(cachedRaw){
     let cachedData:AppData|null=null;

     try{
      cachedData=parseAppData(JSON.parse(cachedRaw));
     }catch{
      cachedData=null;
     }

     if(!cachedData){
      setSession({
       status:'loadError',
       message:'ข้อมูลสำรองของบัญชีนี้มีปัญหา ระบบหยุดไว้ก่อนเพื่อป้องกันข้อมูลสูญหาย'
      });
      return;
     }

     // ยังไม่ทราบเวอร์ชัน Cloud จึงห้ามอัปโหลดข้อมูลเดิมอัตโนมัติ
     setSession({
      status:'ready',
      uid:user.uid,
      data:cachedData,
      cloudVersion:0,
      syncOnMount:false
     });
     return;
    }

    if(legacyRaw){
     let legacyData:AppData|null=null;

     try{
      legacyData=parseAppData(JSON.parse(legacyRaw));
     }catch{
      legacyData=null;
     }

     if(!legacyData){
      setSession({
       status:'loadError',
       message:'พบข้อมูลเดิมในเครื่อง แต่ข้อมูลไม่สมบูรณ์ กรุณาตรวจสอบไฟล์กู้คืนก่อนดำเนินการ'
      });
      return;
     }

     setSession({
      status:'migration',
      uid:user.uid,
      data:legacyData,
      source:'legacy'
     });
     return;
    }

    // ไม่มีข้อมูลสำรอง เปิดแอปด้วยข้อมูลว่างโดยไม่อัปโหลดอัตโนมัติ
    setSession({
     status:'ready',
     uid:user.uid,
     data:defaultData(),
     cloudVersion:0,
     syncOnMount:false
    });
   }
  },()=>{
   if(active)setSession({status:'signedOut'});
  });

  return ()=>{
   active=false;
   unsubscribe();
  };
 },[]);

 if(session.status==='checking'){
  return <main className="auth-page"><section className="auth-card">
   <div className="auth-brand"><img className="auth-logo" src="/pwa-192.png" alt="Mailmoney" /><h1>Mailmoney</h1>
   <p>กำลังตรวจสอบบัญชีของคุณ...</p></div>
  </section></main>;
 }

 if(session.status==='signedOut'){
  return <AuthScreen/>;
 }

 if(session.status==='loadError'){
  return <main className="auth-page"><section className="auth-card">
   <div className="auth-brand"><img className="auth-logo" src="/pwa-192.png" alt="Mailmoney" /><h1>Mailmoney</h1>
   <p>ไม่สามารถโหลดข้อมูลได้</p></div>
   <div className="auth-heading"><p>{session.message}</p></div>
   <button className="auth-submit" type="button" onClick={()=>window.location.reload()}>
    ลองอีกครั้ง
   </button>
  </section></main>;
 }

 if(session.status==='migration'){
  return <main className="auth-page"><section className="auth-card">
   <div className="auth-brand"><img className="auth-logo" src="/pwa-192.png" alt="Mailmoney" /><h1>Mailmoney</h1>
   <p>เตรียมข้อมูลสำหรับบัญชีใหม่</p></div>
   <div className="auth-heading">
    <h2>พบข้อมูลเดิมในเครื่อง</h2>
    <p>
     {session.source==='cache'
      ?'พบข้อมูลที่เคยบันทึกไว้ในบัญชีนี้ แต่ยังไม่มีข้อมูลบน Cloud'
      :'พบข้อมูลเดิมในเครื่อง คุณต้องการนำข้อมูลนี้มาใช้กับบัญชีนี้หรือไม่?'}
     {' '}ข้อมูลเดิมจะไม่ถูกลบออกจากเครื่อง
    </p>
   </div>
   <button className="auth-submit" type="button"
    onClick={()=>setSession({status:'ready',uid:session.uid,data:session.data,cloudVersion:0,syncOnMount:true})}>
    นำเข้าข้อมูลเดิม
   </button>
   <button className="auth-google" type="button"
    onClick={()=>setSession({status:'ready',uid:session.uid,data:defaultData(),cloudVersion:0,syncOnMount:true})}>
    เริ่มต้นใช้งานด้วยข้อมูลว่าง
   </button>
  </section></main>;
 }

 return <MoneyApp key={session.uid} uid={session.uid} initialData={session.data} cloudVersion={session.cloudVersion} syncOnMount={session.syncOnMount}/>;
}

function MoneyApp({uid,initialData,cloudVersion,syncOnMount}:{uid:string;initialData:AppData;cloudVersion:number;syncOnMount:boolean}){
 const userKey=`${KEY}:${uid}`;
 const [data,setData]=useState<AppData>(initialData);
 const [syncStatus,setSyncStatus]=useState<'synced'|'syncing'|'conflict'|'error'>('synced');
 const [onlineRevision,setOnlineRevision]=useState(0);
 const [syncMessage,setSyncMessage]=useState('ข้อมูลอยู่ในเครื่อง');
 const cloudVersionRef=useRef(cloudVersion);
 const syncQueue=useRef<Promise<void>>(Promise.resolve());
 const syncBlocked=useRef(false);
 const clientIdRef=useRef(crypto.randomUUID());
 const latestDataRef=useRef(initialData);
 latestDataRef.current=data;
 const lastLocalPayloadRef=useRef(JSON.stringify(initialData));
 const localPendingRef=useRef(false);
 const applyingRemoteRef=useRef(false);
 const [appDialog,setAppDialog]=useState<AppDialog|null>(null);
 const [conflictOpen,setConflictOpen]=useState(false);
 const [conflictBusy,setConflictBusy]=useState(false);
 const showAlert=(message:string,title='แจ้งเตือน')=>setAppDialog({title,message,kind:'alert',confirmText:'ตกลง'});
 const showConfirm=(message:string,onConfirm:()=>void,title='ยืนยันการดำเนินการ',confirmText='ยืนยัน',danger=false)=>setAppDialog({title,message,kind:'confirm',confirmText,danger,onConfirm});

 useEffect(()=>{
  const openUpdateDialog=()=>{
   (window as any).__malimoneyUpdatePending=false;
   setAppDialog({
    title:'มีเวอร์ชันใหม่',
    message:'Mailmoney มีเวอร์ชันใหม่พร้อมใช้งาน ต้องการอัปเดตตอนนี้หรือไม่?',
    kind:'confirm',
    confirmText:'อัปเดต',
    onConfirm:()=>{void (window as any).__malimoneyApplyUpdate?.()}
   });
  };

  window.addEventListener('malimoney:pwa-update',openUpdateDialog);

  if((window as any).__malimoneyUpdatePending){
   openUpdateDialog();
  }

  return ()=>window.removeEventListener('malimoney:pwa-update',openUpdateDialog);
 },[]);

 const resolveConflict=async(choice:'local'|'cloud')=>{
  if(conflictBusy)return;

  if(!navigator.onLine){
   setSyncMessage('ขณะนี้ออฟไลน์ กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนแก้ไข Conflict');
   return;
  }

  setConflictBusy(true);

  try{
   await syncQueue.current;

   const cloudRef=doc(db,'users',uid,'appData','main');
   const snapshot=await getDocFromServer(cloudRef);

   let remoteVersion=0;
   let remoteData:AppData=defaultData();
   let remoteRaw:any=null;

   if(snapshot.exists()){
    remoteRaw=snapshot.data();
    remoteVersion=Number(remoteRaw.version);

    if(!Number.isSafeInteger(remoteVersion)||remoteVersion<1){
     throw new Error('เวอร์ชันข้อมูล Cloud ไม่ถูกต้อง');
    }

    const parsed=parseAppData(remoteRaw.data);
    if(!parsed)throw new Error('ข้อมูลบน Cloud ไม่ผ่านการตรวจสอบ');
    remoteData=parsed;
   }

   const localData=latestDataRef.current;
   const backup={
    backupVersion:1,
    type:'malimoney-conflict-backup',
    uid,
    savedAt:new Date().toISOString(),
    local:localData,
    cloud:remoteData,
    cloudVersion:remoteVersion
   };

   // ต้องสำรองข้อมูลทั้งสองฝั่งให้สำเร็จก่อนดำเนินการ
   localStorage.setItem(userKey+'.conflict-backup',JSON.stringify(backup));

   if(choice==='cloud'){
    cloudVersionRef.current=remoteVersion;
    lastLocalPayloadRef.current=JSON.stringify(remoteData);
    localPendingRef.current=false;
    syncBlocked.current=false;
    applyingRemoteRef.current=true;

    setData(remoteData);
    setSyncStatus('synced');
    setSyncMessage('เลือกใช้ข้อมูลจาก Cloud แล้ว และสำรองข้อมูลทั้งสองฝั่งไว้ในเครื่อง');
    setConflictOpen(false);
    return;
   }

   const localPayload=JSON.stringify(localData);

   const nextVersion=await runTransaction(db,async transaction=>{
    const current=await transaction.get(cloudRef);

    // ตรวจว่า Cloud ยังเป็นเวอร์ชันเดิมที่ผู้ใช้เห็นตอนตัดสินใจ
    if(remoteRaw===null){
     if(current.exists())throw new Error('MALI_SYNC_CONFLICT');
    }else{
     if(!current.exists())throw new Error('MALI_SYNC_CONFLICT');

     const latest=current.data();
     if(Number(latest.version)!==remoteVersion
        ||JSON.stringify(latest.data)!==JSON.stringify(remoteRaw.data)){
      throw new Error('MALI_SYNC_CONFLICT');
     }
    }

    const version=remoteVersion+1;

    transaction.set(cloudRef,{
     data:JSON.parse(localPayload),
     version,
     clientId:clientIdRef.current,
     updatedAt:serverTimestamp()
    });

    return version;
   });

   cloudVersionRef.current=nextVersion;
   lastLocalPayloadRef.current=localPayload;
   localPendingRef.current=false;
   syncBlocked.current=false;
   applyingRemoteRef.current=false;

   setSyncStatus('synced');
   setSyncMessage('นำข้อมูลจากอุปกรณ์นี้ขึ้น Cloud แล้ว และสำรองข้อมูลทั้งสองฝั่งไว้ในเครื่อง');
   setConflictOpen(false);

  }catch(error){
   console.error('Conflict resolution error:',error);

   if(error instanceof Error&&error.message==='MALI_SYNC_CONFLICT'){
    syncBlocked.current=true;
    setSyncStatus('conflict');
    setSyncMessage('ข้อมูล Cloud เปลี่ยนอีกครั้งระหว่างดำเนินการ กรุณาตรวจสอบและเลือกใหม่');
    setConflictOpen(true);
   }else{
    syncBlocked.current=true;
    setSyncStatus('conflict');
    setSyncMessage(
     error instanceof Error
      ?'แก้ไข Conflict ไม่สำเร็จ: '+error.message
      :'แก้ไข Conflict ไม่สำเร็จ กรุณาลองอีกครั้ง'
    );
    setConflictOpen(true);
   }
  }finally{
   setConflictBusy(false);
  }
 };
 const [backupMessage,setBackupMessage]=useState('');
 const [hasRecovery,setHasRecovery]=useState(()=>{
  try{return !!localStorage.getItem(userKey+'.recovery')}catch{return false}
 });const [deleteEntryId,setDeleteEntryId]=useState<string|null>(null);const [currency,setCurrency]=useState<Currency>(()=>{try{const v=localStorage.getItem(userKey+'.pref.currency');return v==='CNY'||v==='THB'?v:'CNY'}catch{return 'CNY'}});const [month,setMonth]=useState(today().slice(0,7));const [selected,setSelected]=useState(today());const [page,setPage]=useState<'calendar'|'list'|'finance'|'account'|'settings'>('calendar');
const [themeMode,setThemeMode]=useState<'light'|'dark'|'system'>(()=>{try{const v=localStorage.getItem('mailmoney.themeMode');return v==='light'||v==='dark'||v==='system'?v:'light'}catch{return 'light'}});
const [modal,setModal]=useState(false);const [kind,setKind]=useState<Kind>('expense');const [editing,setEditing]=useState<Entry|null>(null);const [query,setQuery]=useState('');const [monthPickerOpen,setMonthPickerOpen]=useState(false);const [currencyPickerOpen,setCurrencyPickerOpen]=useState(false);const [totalCurrency,setTotalCurrency]=useState<Currency>(()=>{try{const v=localStorage.getItem(userKey+'.pref.totalCurrency');return v==='CNY'||v==='THB'?v:'THB'}catch{return 'THB'}});const [totalCurrencyPickerOpen,setTotalCurrencyPickerOpen]=useState(false);
 const [walletDrawerOpen,setWalletDrawerOpen]=useState(false);
 const [walletDraftCurrency,setWalletDraftCurrency]=useState<Currency>('CNY');
 const [walletName,setWalletName]=useState('');
 const [walletOpeningBalance,setWalletOpeningBalance]=useState('0');
 const [walletNote,setWalletNote]=useState('');
 const [walletIcon,setWalletIcon]=useState('wallet');
 const [walletIconQuery,setWalletIconQuery]=useState('');
 const [walletDetailId,setWalletDetailId]=useState<string|null>(null);
 const [walletDetailMonth,setWalletDetailMonth]=useState(today().slice(0,7));
 const [walletEditMode,setWalletEditMode]=useState(false);
 const [storageMessage,setStorageMessage]=useState('');
 const [budgetCategory,setBudgetCategory]=useState(categoryMap.expense[0].name);
 const [budgetAccordionOpen,setBudgetAccordionOpen]=useState(false);
 const [budgetAmount,setBudgetAmount]=useState('');
 const [recTitle,setRecTitle]=useState('');
 const [recAmount,setRecAmount]=useState('');
 const [recKind,setRecKind]=useState<'income'|'expense'>('expense');
 const [recCategory,setRecCategory]=useState('อาหาร');
 const [recWalletId,setRecWalletId]=useState('');
 const [manageAccordionOpen,setManageAccordionOpen]=useState<'category'|'wallet'|'frequency'|null>(null);
 const [recFrequency,setRecFrequency]=useState<'daily'|'weekly'|'monthly'>('monthly');
 const [recDate,setRecDate]=useState(today());
 const [recDatePickerOpen,setRecDatePickerOpen]=useState(false);
 const [recCalendarMonth,setRecCalendarMonth]=useState(today().slice(0,7));
 const [goalName,setGoalName]=useState('');
 const [goalTarget,setGoalTarget]=useState('');
 const [goalCurrency,setGoalCurrency]=useState<Currency>(()=>{try{const v=localStorage.getItem(userKey+'.pref.goalCurrency');return v==='CNY'||v==='THB'?v:'CNY'}catch{return 'CNY'}});
 const [goalAdd,setGoalAdd]=useState<Record<string,string>>({});
 // ตรวจจับการกลับมาออนไลน์ เพื่อให้ลองซิงก์ข้อมูลที่ค้างอีกครั้ง
 useEffect(()=>{
  const handleOnline=()=>{
   setOnlineRevision(value=>value+1);
   if(localPendingRef.current){
    setSyncStatus('syncing');
    setSyncMessage('กลับมาออนไลน์แล้ว กำลังลองซิงก์ข้อมูลอีกครั้ง...');
   }
  };

  const handleOffline=()=>{
   if(localPendingRef.current){
    setSyncStatus('error');
    setSyncMessage('ออฟไลน์อยู่ ข้อมูลยังบันทึกในเครื่องและจะลองซิงก์เมื่อกลับมาออนไลน์');
   }
  };

  window.addEventListener('online',handleOnline);
  window.addEventListener('offline',handleOffline);

  return ()=>{
   window.removeEventListener('online',handleOnline);
   window.removeEventListener('offline',handleOffline);
  };
 },[]);

 // จำสกุลเงินล่าสุดแยกตามตัวเลือกและบัญชีผู้ใช้
 useEffect(()=>{
  try{
   localStorage.setItem(userKey+'.pref.currency',currency);
   localStorage.setItem(userKey+'.pref.totalCurrency',totalCurrency);
   localStorage.setItem(userKey+'.pref.goalCurrency',goalCurrency);
  }catch{}
 },[currency,totalCurrency,goalCurrency,userKey]);

 // บันทึกและใช้งานโหมดธีม Lavender
 useEffect(()=>{
  try{
   localStorage.setItem('mailmoney.themeMode',themeMode);
  }catch{}
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  const root=document.documentElement;
  const apply=()=>{
   const dark=themeMode==='dark'||(themeMode==='system'&&media.matches);
   root.dataset.theme=dark?'dark':'light';
   const accent=dark?'#c2a4f0':'#9873d3';
   const values={
    '--primary':accent,
    '--mm-accent':accent,
    '--mm-accent-soft':`color-mix(in srgb, ${accent} 14%, ${dark?'#25212d':'#ffffff'})`,
    '--mm-page':dark?'#19171e':'#f7f6f8',
    '--mm-card':dark?'#25212d':'#ffffff',
    '--mm-surface':dark?'#302a39':'#faf9fc',
    '--mm-text':dark?'#eee9f5':'#51465f',
    '--mm-muted':dark?'#b5aabe':'#93899d',
    '--mm-border':dark?'#484052':'#efedf2',
    '--mm-grid':dark?'rgba(190,160,230,.07)':'rgba(170,135,215,.16)'
   };
   Object.entries(values).forEach(([key,value])=>root.style.setProperty(key,value));
  };
  apply();
  media.addEventListener('change',apply);
  return ()=>media.removeEventListener('change',apply);
 },[themeMode]);

 // บันทึก LocalStorage เป็นข้อมูลสำรองเสมอ
 useEffect(()=>{
  try{
   localStorage.setItem(userKey,JSON.stringify(data));
   setStorageMessage('');
  }catch{
   setStorageMessage('บันทึกข้อมูลไม่สำเร็จ พื้นที่จัดเก็บอาจเต็ม กรุณาสำรองข้อมูล');
  }
 },[data,userKey]);

 // รับการเปลี่ยนแปลงจาก Firestore แบบเรียลไทม์
 useEffect(()=>{
  const cloudRef=doc(db,'users',uid,'appData','main');

  const unsubscribe=onSnapshot(cloudRef,snapshot=>{
   if(!snapshot.exists()){
    setSyncMessage('เชื่อมต่อ Cloud แล้ว · รอการบันทึกข้อมูลครั้งแรก');
    return;
   }

   const remote=snapshot.data();
   const remoteVersion=Number(remote.version);

   if(!Number.isSafeInteger(remoteVersion)||remoteVersion<1){
    syncBlocked.current=true;
    setSyncStatus('error');
    setSyncMessage('เวอร์ชันข้อมูล Cloud ไม่ถูกต้อง ระบบหยุดรับข้อมูลเพื่อความปลอดภัย');
    return;
   }

   // ข้อมูลที่อุปกรณ์นี้เป็นผู้ส่งเอง ไม่ต้องนำกลับมาโหลดซ้ำ
   if(remote.clientId===clientIdRef.current){
    cloudVersionRef.current=Math.max(cloudVersionRef.current,remoteVersion);
    return;
   }

   // ข้อมูลเก่าหรือเวอร์ชันที่เครื่องนี้ทราบแล้ว
   if(remoteVersion<=cloudVersionRef.current)return;

   // มีการแก้ไขในเครื่องที่ยังไม่ได้บันทึก ห้ามเขียนทับ
   if(localPendingRef.current){
    syncBlocked.current=true;
    setSyncStatus('conflict');
    setSyncMessage('มีการเปลี่ยนแปลงจากอุปกรณ์อื่น ขณะที่เครื่องนี้มีข้อมูลที่ยังไม่ได้ซิงก์ ข้อมูลในเครื่องยังคงอยู่');
    setConflictOpen(true);
    return;
   }

   const remoteData=parseAppData(remote.data);

   if(!remoteData){
    syncBlocked.current=true;
    setSyncStatus('error');
    setSyncMessage('ข้อมูลที่ได้รับจาก Cloud ไม่ถูกต้อง ระบบเก็บข้อมูลในเครื่องไว้ก่อน');
    return;
   }

   // ป้องกัน Sync Effect ส่งข้อมูลที่เพิ่งรับกลับขึ้นไปอีกครั้ง
   const remotePayload=JSON.stringify(remoteData);
   applyingRemoteRef.current=true;
   cloudVersionRef.current=remoteVersion;
   lastLocalPayloadRef.current=remotePayload;
   localPendingRef.current=false;

   setData(remoteData);
   setSyncStatus('synced');
   setSyncMessage('รับข้อมูลล่าสุดจาก Cloud แล้ว');

  },error=>{
   console.error('Firestore realtime listener error:',error);
   setSyncStatus('error');
   setSyncMessage('การเชื่อมต่อ Cloud ขัดข้อง ข้อมูลที่บันทึกในเครื่องยังคงอยู่');
  });

  return ()=>unsubscribe();
 },[uid]);

 // ซิงก์ Cloud หลังข้อมูลเปลี่ยน และหลังผู้ใช้ยืนยันการนำเข้าข้อมูล
 useEffect(()=>{
  const payload=JSON.stringify(data);

  // รับข้อมูลจาก Cloud แล้ว ไม่ต้องส่งกลับซ้ำ
  if(applyingRemoteRef.current){
   applyingRemoteRef.current=false;
   localPendingRef.current=false;
   lastLocalPayloadRef.current=payload;
   return;
  }

  // ไม่อัปโหลดข้อมูลเริ่มต้นโดยอัตโนมัติ
  if(!syncOnMount && payload===lastLocalPayloadRef.current)return;
  if(syncBlocked.current)return;

  localPendingRef.current=true;

  const timer=window.setTimeout(()=>{
   const byteSize=new TextEncoder().encode(payload).length;

   if(byteSize>900*1024){
    setSyncStatus('error');
    setSyncMessage('ข้อมูลมีขนาดเกิน 900 KB กรุณาส่งออกไฟล์สำรองและลดขนาดข้อมูล');
    return;
   }

   setSyncStatus('syncing');
   setSyncMessage('กำลังบันทึกข้อมูลบน Cloud...');

   syncQueue.current=syncQueue.current.then(async()=>{
    if(syncBlocked.current)return;

    try{
     const expectedVersion=cloudVersionRef.current;
     const cloudRef=doc(db,'users',uid,'appData','main');
     const nextVersion=await runTransaction(db,async transaction=>{
      const snapshot=await transaction.get(cloudRef);

      if(snapshot.exists()){
       const remote=snapshot.data();
       const remoteVersion=Math.max(1,Number(remote.version)||1);

       // ตรวจว่าการเขียนครั้งก่อนจากอุปกรณ์เดียวกันสำเร็จแล้วหรือไม่
       if(remoteVersion===expectedVersion+1
          && remote.clientId===clientIdRef.current
          && JSON.stringify(remote.data)===payload){
        return remoteVersion;
       }

       if(remoteVersion!==expectedVersion){
        throw new Error('MALI_SYNC_CONFLICT');
       }
      }else if(expectedVersion!==0){
       throw new Error('MALI_SYNC_CONFLICT');
      }

      transaction.set(cloudRef,{
       data:JSON.parse(payload),
       version:expectedVersion+1,
       clientId:clientIdRef.current,
       updatedAt:serverTimestamp()
      });

      return expectedVersion+1;
     });

     cloudVersionRef.current=nextVersion;

     // ถ้ามีการแก้ข้อมูลใหม่ระหว่างรอ Transaction ให้คงสถานะ pending
     if(JSON.stringify(latestDataRef.current)===payload){
      lastLocalPayloadRef.current=payload;
      localPendingRef.current=false;
      setSyncStatus('synced');
      setSyncMessage('บันทึกบน Cloud แล้ว');
     }

    }catch(error){
     console.error('Firestore sync error:',error);

     if(error instanceof Error && error.message==='MALI_SYNC_CONFLICT'){
      syncBlocked.current=true;
      setSyncStatus('conflict');
      setSyncMessage('ข้อมูลบน Cloud ถูกแก้ไขจากอุปกรณ์อื่น ข้อมูลในเครื่องยังคงอยู่และหยุดซิงก์เพื่อป้องกันการเขียนทับ');
      setConflictOpen(true);
     }else{
      setSyncStatus('error');
      setSyncMessage('ซิงก์ไม่สำเร็จ ข้อมูลยังเก็บอยู่ในเครื่อง กรุณาตรวจสอบอินเทอร์เน็ตและสิทธิ์ Firestore');
     }
    }
   });
  },700);

  return ()=>window.clearTimeout(timer);
 },[data,initialData,syncOnMount,uid,onlineRevision]);
 useEffect(()=>{
  if(!walletDrawerOpen&&!walletDetailId)return;
  const viewport=window.visualViewport;
  const updateViewport=()=>{
   document.documentElement.style.setProperty('--wallet-vv-height',`${viewport?.height||window.innerHeight}px`);
   document.documentElement.style.setProperty('--wallet-vv-top',`${viewport?.offsetTop||0}px`);
  };
  updateViewport();
  viewport?.addEventListener('resize',updateViewport);
  viewport?.addEventListener('scroll',updateViewport);
  window.addEventListener('resize',updateViewport);
  const scrollY=window.scrollY;
  const body=document.body;
  const previous={
   position:body.style.position,
   top:body.style.top,
   left:body.style.left,
   right:body.style.right,
   width:body.style.width,
   overflow:body.style.overflow
  };
  body.style.position='fixed';
  body.style.top=`-${scrollY}px`;
  body.style.left='0';
  body.style.right='0';
  body.style.width='100%';
  body.style.overflow='hidden';
  return ()=>{
   body.style.position=previous.position;
   body.style.top=previous.top;
   body.style.left=previous.left;
   body.style.right=previous.right;
   body.style.width=previous.width;
   body.style.overflow=previous.overflow;
   window.scrollTo(0,scrollY);
   viewport?.removeEventListener('resize',updateViewport);
   viewport?.removeEventListener('scroll',updateViewport);
   window.removeEventListener('resize',updateViewport);
   document.documentElement.style.removeProperty('--wallet-vv-height');
   document.documentElement.style.removeProperty('--wallet-vv-top');
  };
 },[walletDrawerOpen,walletDetailId]);

 const entries=data.entries.filter(e=>{
  if(e.kind!=='transfer')return e.currency===currency;
  const from=data.wallets.find(w=>w.id===e.walletId);
  const to=data.wallets.find(w=>w.id===e.transferToWalletId);
  return from?.currency===currency||to?.currency===currency;
 });
 const monthEntries=entries.filter(e=>e.date.startsWith(month));
 const walletBalance=(wallet:Wallet)=>wallet.openingBalance+data.entries.reduce((sum,e)=>{
  if(e.kind==='transfer'){
   if(e.walletId===wallet.id)return sum-e.amount;
   if(e.transferToWalletId===wallet.id)return sum+(e.transferToAmount||0);
   return sum;
  }
  if(e.walletId!==wallet.id)return sum;
  return sum+(e.kind==='income'?e.amount:e.kind==='expense'?-e.amount:0);
 },0);
 const balance=data.wallets.filter(w=>w.currency===currency).reduce((sum,w)=>sum+walletBalance(w),0)+data.entries.reduce((sum,e)=>{
  if(e.walletId||e.kind==='transfer')return sum;
  if(e.currency!==currency)return sum;
  return sum+(e.kind==='income'?e.amount:e.kind==='expense'?-e.amount:0);
 },0);
 const totalWalletBalance=data.wallets.filter(w=>w.currency===totalCurrency).reduce((sum,w)=>sum+walletBalance(w),0);
 const selectedWallet=data.wallets.find(w=>w.id===walletDetailId);
 const walletDetailEntries=data.entries.filter(e=>(e.walletId===walletDetailId||e.transferToWalletId===walletDetailId)&&e.date.startsWith(walletDetailMonth)).sort((a,b)=>b.date.localeCompare(a.date));
 const walletDetailIncome=walletDetailEntries.filter(e=>e.kind==='income').reduce((s,e)=>s+e.amount,0);
 const walletDetailExpense=walletDetailEntries.filter(e=>e.kind==='expense').reduce((s,e)=>s+e.amount,0);
 const income=monthEntries.filter(e=>e.kind==='income').reduce((s,e)=>s+e.amount,0);const expense=monthEntries.filter(e=>e.kind==='expense').reduce((s,e)=>s+e.amount,0);
 const [reportYear,reportMonth]=month.split('-').map(Number);
 const previousDate=new Date(reportYear,reportMonth-2,1);
 const previousMonthKey=`${previousDate.getFullYear()}-${String(previousDate.getMonth()+1).padStart(2,'0')}`;
 const previousEntries=data.entries.filter(e=>e.currency===currency&&e.kind!=='transfer'&&e.date.startsWith(previousMonthKey));
 const previousIncome=previousEntries.filter(e=>e.kind==='income').reduce((sum,e)=>sum+e.amount,0);
 const previousExpense=previousEntries.filter(e=>e.kind==='expense').reduce((sum,e)=>sum+e.amount,0);
 const expenseByCategory=monthEntries.filter(e=>e.kind==='expense').reduce((result,e)=>({...result,[e.category]:(result[e.category]||0)+e.amount}),{} as Record<string,number>);
 const rankedCategories=Object.entries(expenseByCategory).sort((a,b)=>b[1]-a[1]);
 const topCategory=rankedCategories[0];
 const compareAmount=(current:number,previous:number)=>previous===0?(current===0?'ไม่มีการเปลี่ยนแปลง':'เริ่มมีรายการ'):`${current>=previous?'+':''}${((current-previous)/previous*100).toFixed(1)}%`;
 const days=useMemo(()=>{const [y,m]=month.split('-').map(Number);const first=new Date(y,m-1,1).getDay();const count=new Date(y,m,0).getDate();return [...Array(first).fill(null),...Array.from({length:count},(_,i)=>i+1)]},[month]);
 const latest=[...entries].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);const visible=(page==='calendar'?latest:page==='list'?entries.filter(e=>(e.title+' '+e.category+' '+(e.note||'')).toLowerCase().includes(query.toLowerCase())):monthEntries).sort((a,b)=>b.date.localeCompare(a.date));
 const openAdd=(k:Kind='expense',entry:Entry|null=null)=>{setKind(entry?.kind||k);setEditing(entry);setModal(true)};
 const addWallet=(currency:Currency)=>{
  setWalletDraftCurrency(currency);
  setWalletName('');
  setWalletOpeningBalance('0');
  setWalletNote('');
  setWalletIcon('wallet');
  setWalletIconQuery('');
  setWalletDrawerOpen(true);
 };
 const saveWallet=()=>{
  const name=walletName.trim();
  const amount=Number(walletOpeningBalance);
  if(!name){showAlert('กรุณากรอกชื่อกระเป๋า');return}
  if(!Number.isFinite(amount)||amount<0){showAlert('กรุณากรอกจำนวนเงินเริ่มต้นให้ถูกต้อง');return}
  setData(d=>({...d,wallets:[...d.wallets,{id:crypto.randomUUID(),name,currency:walletDraftCurrency,openingBalance:amount,note:walletNote.trim(),icon:walletIcon}]}));
  setWalletDrawerOpen(false);
 };
 const openWalletDetail=(wallet:Wallet)=>{
  setWalletDetailId(wallet.id);
  setWalletDetailMonth(today().slice(0,7));
  setWalletEditMode(false);
  setWalletName(wallet.name);
  setWalletOpeningBalance(String(wallet.openingBalance));
  setWalletNote(wallet.note||'');
  setWalletIcon(wallet.icon||'wallet');
  setWalletIconQuery('');
 };
 const saveWalletEdit=()=>{
  const name=walletName.trim();
  const amount=Number(walletOpeningBalance);
  if(!walletDetailId)return;
  if(!name){showAlert('กรุณากรอกชื่อกระเป๋า');return}
  if(!Number.isFinite(amount)||amount<0){showAlert('กรุณากรอกจำนวนเงินเริ่มต้นให้ถูกต้อง');return}
  setData(d=>({...d,wallets:d.wallets.map(w=>w.id===walletDetailId?{...w,name,openingBalance:amount,note:walletNote.trim(),icon:walletIcon}:w)}));
  setWalletEditMode(false);
 };
 const deleteWallet=()=>{
  if(!walletDetailId)return;
  showConfirm('ลบกระเป๋านี้หรือไม่? รายการโอนที่เกี่ยวข้องจะถูกลบด้วย',()=>{
   setData(d=>({...d,wallets:d.wallets.filter(w=>w.id!==walletDetailId),entries:d.entries.filter(e=>e.kind!=='transfer'||(e.walletId!==walletDetailId&&e.transferToWalletId!==walletDetailId)).map(e=>e.walletId===walletDetailId?{...e,walletId:undefined}:e)}));
   setWalletDetailId(null);
   setWalletEditMode(false);
  },'ลบกระเป๋า','ลบกระเป๋า',true);
 };
 const save=(e:Entry)=>{setData(d=>({...d,entries:editing?d.entries.map(x=>x.id===e.id?e:x):[e,...d.entries]}));setModal(false);setEditing(null)};
 const remove=(id:string)=>setDeleteEntryId(id);
 const saveBudget=()=>{
  const amount=Number(budgetAmount);
  if(!Number.isFinite(amount)||amount<=0){showAlert('กรุณากรอกงบประมาณมากกว่า 0');return}
  setData(d=>{
   const existing=d.budgets.filter(b=>!(b.month===month&&b.currency===currency&&b.category===budgetCategory));
   return {...d,budgets:[...existing,{month,currency,category:budgetCategory,amount}]};
  });
  setBudgetAmount('');
 };
 const removeBudget=(category:string)=>{
  showConfirm(`ลบงบประมาณหมวด${category}ของเดือนนี้หรือไม่?`,()=>{
   setData(d=>({...d,budgets:d.budgets.filter(b=>!(b.month===month&&b.currency===currency&&b.category===category))}));
  },'ลบงบประมาณ','ลบงบประมาณ',true);
 };
 const saveRecurring=()=>{
  const amount=Number(recAmount);
  const wallet=data.wallets.find(w=>w.id===recWalletId)||data.wallets.find(w=>w.currency===currency);
  if(!recTitle.trim()||!Number.isFinite(amount)||amount<=0||!wallet){showAlert('กรุณากรอกชื่อ จำนวนเงิน และเลือกกระเป๋าที่ถูกต้อง');return}
  if(wallet.currency!==currency){showAlert('กรุณาเลือกกระเป๋าที่ตรงกับสกุลเงินปัจจุบัน');return}
  const item:Recurring={id:crypto.randomUUID(),title:recTitle.trim(),amount,currency:wallet.currency,kind:recKind,category:recCategory,walletId:wallet.id,frequency:recFrequency,nextDate:recDate};
  setData(d=>({...d,recurring:[...d.recurring,item]}));
  setRecTitle('');setRecAmount('');
 };
 const completeRecurring=(item:Recurring)=>{
  const next=new Date(item.nextDate+'T12:00:00');
  if(item.frequency==='daily')next.setDate(next.getDate()+1);
  if(item.frequency==='weekly')next.setDate(next.getDate()+7);
  if(item.frequency==='monthly')next.setMonth(next.getMonth()+1);
  const nextDate=`${next.getFullYear()}-${String(next.getMonth()+1).padStart(2,'0')}-${String(next.getDate()).padStart(2,'0')}`;
  const entry:Entry={id:crypto.randomUUID(),title:item.title,amount:item.amount,currency:item.currency,kind:item.kind,category:item.category,date:item.nextDate,walletId:item.walletId};
  setData(d=>({...d,entries:[entry,...d.entries],recurring:d.recurring.map(r=>r.id===item.id?{...r,nextDate}:r)}));
 };
 const removeRecurring=(id:string)=>{
  showConfirm('ลบรายการประจำนี้หรือไม่?',()=>{
   setData(d=>({...d,recurring:d.recurring.filter(r=>r.id!==id)}));
  },'ลบรายการประจำ','ลบรายการ',true);
 };
 const saveGoal=()=>{
  const target=Number(goalTarget);
  if(!goalName.trim()||!Number.isFinite(target)||target<=0){showAlert('กรุณากรอกชื่อเป้าหมายและยอดเงินให้ถูกต้อง');return}
  setData(d=>({...d,savingsGoals:[...d.savingsGoals,{id:crypto.randomUUID(),name:goalName.trim(),target,saved:0,currency:goalCurrency}]}));
  setGoalName('');setGoalTarget('');
 };
 const addGoalSavings=(id:string)=>{
  const amount=Number(goalAdd[id]);
  if(!Number.isFinite(amount)||amount<=0){showAlert('กรุณากรอกยอดเงินที่ต้องการเพิ่ม');return}
  setData(d=>({...d,savingsGoals:d.savingsGoals.map(g=>g.id===id?{...g,saved:g.saved+amount}:g)}));
  setGoalAdd(v=>({...v,[id]:''}));
 };
 const removeGoal=(id:string)=>{
  showConfirm('ลบเป้าหมายการออมนี้หรือไม่?',()=>{
   setData(d=>({...d,savingsGoals:d.savingsGoals.filter(g=>g.id!==id)}));
  },'ลบเป้าหมายการออม','ลบเป้าหมาย',true);
 };
 const exportRecovery=()=>{
  try{
   const raw=localStorage.getItem(userKey+'.recovery');
   if(!raw){
    setHasRecovery(false);
    setBackupMessage('ไม่พบข้อมูลกู้คืนในเครื่อง');
    return;
   }
   const parsed=JSON.parse(raw);
   const blob=new Blob([JSON.stringify(parsed,null,2)],{type:'application/json'});
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');
   link.href=url;
   link.download=`mali-money-recovery-${today()}.json`;
   document.body.appendChild(link);
   link.click();
   link.remove();
   URL.revokeObjectURL(url);
   setBackupMessage('ดาวน์โหลดข้อมูลกู้คืนแล้ว');
  }catch{
   setBackupMessage('ไม่สามารถดาวน์โหลดข้อมูลกู้คืนได้');
  }
 };
 const exportBackup=()=>{
  try{
   const backup={...data,backupVersion:1,exportedAt:new Date().toISOString(),app:'mali-money'};
   const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');
   link.href=url;
   link.download=`mali-money-backup-${today()}.json`;
   document.body.appendChild(link);
   link.click();
   link.remove();
   URL.revokeObjectURL(url);
   setBackupMessage('สร้างไฟล์สำรองข้อมูลแล้ว');
  }catch{
   setBackupMessage('ไม่สามารถสำรองข้อมูลได้');
  }
 };
 const importBackup=async(event:{target:HTMLInputElement})=>{
  const file=event.target.files?.[0];
  if(!file)return;
  try{
   if(file.size>10*1024*1024)throw new Error('ไฟล์มีขนาดใหญ่เกิน 10 MB');
   const backup=JSON.parse(await file.text());
   const validWallets=Array.isArray(backup.wallets)&&backup.wallets.length>0&&backup.wallets.every((w:Wallet)=>w&&typeof w.id==='string'&&w.id.length>0&&typeof w.name==='string'&&w.name.trim().length>0&&(w.currency==='CNY'||w.currency==='THB')&&Number.isFinite(w.openingBalance)&&w.openingBalance>=0);
   const walletIds=new Set((Array.isArray(backup.wallets)?backup.wallets:[]).map((w:Wallet)=>w?.id));
   const validDate=(value:string)=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const [y,m,d]=value.split('-').map(Number);
    const date=new Date(y,m-1,d);
    return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d;
   };
   const validEntries=Array.isArray(backup.entries)&&backup.entries.every((e:Entry)=>{
    if(!e||typeof e.id!=='string'||!e.id||typeof e.title!=='string'||!Number.isFinite(e.amount)||e.amount<=0||!['CNY','THB'].includes(e.currency)||!['income','expense','transfer'].includes(e.kind)||typeof e.category!=='string'||!validDate(e.date))return false;
    if(e.kind==='transfer')return typeof e.walletId==='string'&&walletIds.has(e.walletId)&&typeof e.transferToWalletId==='string'&&walletIds.has(e.transferToWalletId)&&e.walletId!==e.transferToWalletId&&Number.isFinite(e.transferToAmount)&&Number(e.transferToAmount)>0;
    return !e.walletId||walletIds.has(e.walletId);
   });
   const validOpening=backup.opening&&Number.isFinite(backup.opening.CNY)&&backup.opening.CNY>=0&&Number.isFinite(backup.opening.THB)&&backup.opening.THB>=0;
   const validBudgets=backup.budgets===undefined||(Array.isArray(backup.budgets)&&backup.budgets.every(validBudget));
   const recurringValid=backup.recurring===undefined||(Array.isArray(backup.recurring)&&backup.recurring.every(validRecurring)&&backup.recurring.every((r:Recurring)=>walletIds.has(r.walletId)));
   const validSavingsGoals=backup.savingsGoals===undefined||(Array.isArray(backup.savingsGoals)&&backup.savingsGoals.every(validSavingsGoal));
   if(!validWallets||!validEntries||!validOpening||!validBudgets||!recurringValid||!validSavingsGoals)throw new Error('รูปแบบข้อมูลไม่ถูกต้อง');
   showConfirm('การนำเข้าจะเขียนทับข้อมูลปัจจุบันทั้งหมด ต้องการดำเนินการต่อหรือไม่?',()=>{
    setData({entries:backup.entries,opening:backup.opening,wallets:backup.wallets,budgets:backup.budgets||[],recurring:backup.recurring||[],savingsGoals:backup.savingsGoals||[]});
    setBackupMessage('นำเข้าข้อมูลสำเร็จ');
   },'ยืนยันนำเข้าข้อมูล','นำเข้าข้อมูล',true);
  }catch{
   showAlert('ไม่สามารถนำเข้าไฟล์นี้ได้ กรุณาเลือกไฟล์สำรองข้อมูลของ Mailmoney','นำเข้าข้อมูลไม่สำเร็จ');
   setBackupMessage('นำเข้าข้อมูลไม่สำเร็จ');
  }finally{
   event.target.value='';
  }
 };
 const changeMonth=(step:number)=>{const [y,m]=month.split('-').map(Number);const d=new Date(y,m-1+step,1);const v=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;setMonth(v);setSelected(v+'-01')};
 const dayTotals=(day:number)=>{const date=`${month}-${String(day).padStart(2,'0')}`;const es=entries.filter(e=>e.date===date);return {income:es.filter(e=>e.kind==='income').reduce((s,e)=>s+e.amount,0),expense:es.filter(e=>e.kind==='expense').reduce((s,e)=>s+e.amount,0)}};
 return <div className="app">
  <nav className="tabs">
  <button className={page==='calendar'?'chosen':''} onClick={()=>setPage('calendar')}>
    <svg className="nav-art" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 4 A16 16 0 0 0 20 36 Z" fill="#F4D66D" stroke="#76645A" strokeWidth="1.2"/>
      <path d="M20 4 A16 16 0 0 1 34 12 L20 20 Z" fill="#E9A8A5" stroke="#76645A" strokeWidth="1.2"/>
      <path d="M34 12 A16 16 0 0 1 34 28 L20 20 Z" fill="#B9A3D9" stroke="#76645A" strokeWidth="1.2"/>
      <path d="M34 28 A16 16 0 0 1 20 36 L20 20 Z" fill="#F2C18B" stroke="#76645A" strokeWidth="1.2"/>
      <circle cx="20" cy="20" r="2" fill="#fff" stroke="#76645A" strokeWidth="1"/>
    </svg>
    <span>ภาพรวม</span>
  </button>
  <button className={page==='list'?'chosen':''} onClick={()=>setPage('list')}>
    <svg className="nav-art" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="8" y="7" width="24" height="29" rx="4" fill="#F5E5B8" stroke="#82705D" strokeWidth="1.3"/>
      <rect x="14" y="4" width="12" height="6" rx="2" fill="#D97875" stroke="#82705D" strokeWidth="1.1"/>
      <path d="M13 17 l2 2 3-4 M21 17 h7 M13 25 l2 2 3-4 M21 25 h7 M13 32 l2 1 3-3 M21 32 h7" fill="none" stroke="#8D9B77" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    <span>ธุรกรรม</span>
  </button>
  <button className="add-tab" onClick={()=>openAdd()} aria-label="เพิ่มรายการ"><Plus/></button>
  <button className={page==='finance'?'chosen':''} onClick={()=>setPage('finance')}>
    <svg className="nav-art" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M7 14 h26 v20 H7 Z" fill="#A9C99E" stroke="#6F826D" strokeWidth="1.3"/>
      <path d="M7 14 l5-7 h8 l4 7 M20 14 l4-9 h7 l3 9" fill="#EACB73" stroke="#82745B" strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M7 18 h26" stroke="#6F826D" strokeWidth="1"/>
      <rect x="23" y="22" width="10" height="7" rx="3" fill="#D7E5B8" stroke="#6F826D" strokeWidth="1"/>
      <circle cx="26" cy="25.5" r="1" fill="#6F826D"/>
    </svg>
    <span>จัดการ</span>
  </button>
  <button className={page==='account'?'chosen':''} onClick={()=>setPage('account')}>
    <svg className="nav-art" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="5" y="5" width="13" height="13" rx="4" fill="#F2C85F"/>
      <rect x="22" y="5" width="13" height="13" rx="4" fill="#F5B94F"/>
      <rect x="5" y="22" width="13" height="13" rx="4" fill="#F4B84D"/>
      <rect x="22" y="22" width="13" height="13" rx="4" fill="#E9A94C"/>
      <path d="M8 8 h5 M25 8 h5 M8 25 h5 M25 25 h5" stroke="#FFE7A1" strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
    <span>เมนู</span>
  </button>
</nav>
  {storageMessage&&<div role="alert" className="storage-warning">{storageMessage}</div>}
  <main className="page-wrap">
{page!=='account'&&page!=='settings'&&(
   <section className="month-head month-tabs-head page-header-panel">
    <div className="month-tabs-area">
     <div className="month-tabs-year">
      <button onClick={()=>{const y=Number(month.slice(0,4))-1;const v=`${y}-${month.slice(5,7)}`;setMonth(v);setSelected(v+'-01')}} aria-label="ปีก่อน"><ChevronLeft size={16}/></button>
      <strong>{Number(month.slice(0,4))+543}</strong>
      <button onClick={()=>{const y=Number(month.slice(0,4))+1;const v=`${y}-${month.slice(5,7)}`;setMonth(v);setSelected(v+'-01')}} aria-label="ปีถัดไป"><ChevronRight size={16}/></button>
     </div>
     <div className="month-tabs">
      {Array.from({length:12},(_,i)=>{
       const v=`${month.slice(0,4)}-${String(i+1).padStart(2,'0')}`;
       const label=new Intl.DateTimeFormat('th-TH',{month:'short'}).format(new Date(Number(month.slice(0,4)),i,1));
       return <button key={v} className={month===v?'active':''} onClick={()=>{setMonth(v);setSelected(v+'-01')}}>{label}</button>;
      })}
     </div>
    </div>
    <div className="month-arrows"><div className="currency-picker-wrap">
     <button className="currency-picker" onClick={()=>setCurrencyPickerOpen(v=>!v)} aria-expanded={currencyPickerOpen}>
      {currency}<ChevronDown size={16} strokeWidth={1.8}/>
     </button>
     {currencyPickerOpen&&<div className="currency-picker-menu">
      {(['CNY','THB'] as Currency[]).map(c=><button key={c} className={currency===c?'active':''} onClick={()=>{setCurrency(c);setCurrencyPickerOpen(false)}}>{c}{c==='CNY'?' · หยวนจีน':' · บาทไทย'}</button>)}
     </div>}
    </div></div>
   </section>
)}
   {page==='account'&&<section className="account-page">
    <div className="account-profile">
     <div className="account-avatar">M</div>
     <div>
      <small>บัญชีที่กำลังใช้งาน</small>
      <strong>{auth.currentUser?.email||'บัญชีของฉัน'}</strong>
     </div>
    </div>
    <div className="account-info">
     <span>สถานะ Cloud Sync</span>
     <strong className={`sync-status ${syncStatus}`}>
      {syncStatus==='synced'?'ซิงก์แล้ว':syncStatus==='syncing'?'กำลังซิงก์':syncStatus==='conflict'?'พบข้อมูลขัดแย้ง':'ซิงก์ไม่สำเร็จ'}
     </strong>
    </div>
    <p className={`sync-message ${syncStatus}`}>{syncMessage}</p>
    {syncStatus==='conflict'&&<button
     type="button"
     className="conflict-open-btn"
     onClick={()=>setConflictOpen(true)}
    >ตรวจสอบและแก้ไขข้อมูลที่ขัดแย้ง</button>}
    <button type="button" className="account-signout" onClick={()=>{void signOut(auth)}}>
     ออกจากระบบ
    </button>
   </section>}

   {page==='account'&&<section className="settings-entry">
    <button type="button" className="settings-entry-button" onClick={()=>setPage('settings')}>
     <span className="settings-entry-icon"><Settings size={20} strokeWidth={1.8} /></span>
     <span className="settings-entry-text">
      <strong>การตั้งค่า</strong>
      <small>ธีมและรูปแบบการแสดงผล</small>
     </span>
     <span className="settings-entry-arrow">›</span>
    </button>
   </section>}

   {page==='settings'&&<section className="settings-page">
    <div className="settings-page-heading">
     <button type="button" onClick={()=>setPage('account')}>‹ กลับ</button>
     <h2>การตั้งค่า</h2>
    </div>
    <div className="settings-group">
     <h3>โหมดการแสดงผล</h3>
     <p>เลือกความสว่างของแอป</p>
     <div className="settings-mode-options">
      <button type="button" className={themeMode==='light'?'active':''} onClick={()=>setThemeMode('light')}><Sun size={18}/>สว่าง</button>
      <button type="button" className={themeMode==='dark'?'active':''} onClick={()=>setThemeMode('dark')}><Moon size={18}/>มืด</button>
      <button type="button" className={themeMode==='system'?'active':''} onClick={()=>setThemeMode('system')}><Monitor size={18}/>ตามระบบ</button>
     </div>
    </div>
   </section>}

   {page==='calendar'&&<><section className="calendar-card">
<div className="calendar-summary">
  <div className="calendar-stat"><small>รายจ่ายรวม</small><b className="expense">-{fmt(expense,currency)}</b></div>
  <div className="calendar-stat"><small>รายรับรวม</small><b className="income">+{fmt(income,currency)}</b></div>
  <div className="calendar-stat"><small>ยอดคงเหลือ</small><b className="neutral">{fmt(balance,currency)}</b></div>
</div>
<div className="weekdays">{['อา','จ','อ','พ','พฤ','ศ','ส'].map(x=><span key={x}>{x}</span>)}</div><div className="calendar-grid">{days.map((day,i)=>{if(!day)return <div key={'blank'+i}/>;const date=`${month}-${String(day).padStart(2,'0')}`;const t=dayTotals(day);return <button key={date} className={`day ${selected===date?'selected':''} ${date===today()?'today':''}`} onClick={()=>setSelected(date)}><span>{day}</span><i className="day-amounts">{t.income>0&&<b className="day-income">+{new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(t.income)}</b>}{t.expense>0&&<b className="day-expense">-{new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(t.expense)}</b>}</i></button>})}</div><div className="calendar-legend"><span><i className="in-dot"/> รายรับ</span><span><i className="out-dot"/> รายจ่าย</span></div></section>
   
   <section className="wallet-card">
    <div className="wallet-heading">
     <strong>ยอดคงเหลือ</strong>
     <div className="wallet-total-controls">
      <div className="wallet-total-picker-wrap">
       <button className="wallet-total-picker" onClick={()=>setTotalCurrencyPickerOpen(v=>!v)} aria-expanded={totalCurrencyPickerOpen}>
        รวมเป็น {totalCurrency} <ChevronDown size={16} strokeWidth={1.8}/>
       </button>
       {totalCurrencyPickerOpen&&<div className="currency-picker-menu wallet-total-picker-menu">
        {(['CNY','THB'] as Currency[]).map(c=><button key={c} className={totalCurrency===c?'active':''} onClick={()=>{setTotalCurrency(c);setTotalCurrencyPickerOpen(false)}}>{c}{c==='CNY'?' · หยวนจีน':' · บาทไทย'}</button>)}
       </div>}
      </div>
     </div>
    </div>
    <div className="wallet-total">
     <small>ทั้งหมด</small>
     <b>{fmt(totalWalletBalance,totalCurrency)}</b>
    </div>
    <div className="wallet-grid">
     {data.wallets.filter(w=>w.currency===totalCurrency).map(w=><button type="button" className="wallet-item" key={w.id} onClick={()=>openWalletDetail(w)}>
      <span className="wallet-item-icon"><WalletIconView name={w.icon}/></span>
      <b className="wallet-item-name">{w.name}</b>
      <strong>{fmt(walletBalance(w),w.currency)}</strong>
      <small>{w.currency==='CNY'?'หยวนจีน':'บาทไทย'}</small>
     </button>)}
     <button className="wallet-add" onClick={()=>addWallet(totalCurrency)}><Plus size={22}/><span>เพิ่มกระเป๋า {totalCurrency==='CNY'?'หยวน':'บาท'}</span></button>
    </div>
    </section>

<section className="entries-section"><div className="section-title transaction-capsule"><div><h2>ทั้งหมด</h2><small>ธุรกรรมล่าสุด</small></div><span>{visible.length} รายการ</span></div><EntryList entries={visible} currency={currency} wallets={data.wallets} onEdit={e=>openAdd(e.kind,e)} onDelete={remove}/></section></>}
   {page==='list'&&<TransactionPage entries={entries} currency={currency} wallets={data.wallets} month={month} netTotal={income-expense} income={income} expense={expense} previousIncome={previousIncome} previousExpense={previousExpense} topCategory={topCategory} rankedCategories={rankedCategories} compareAmount={compareAmount} onEdit={e=>openAdd(e.kind,e)} onDelete={remove}/> }
   {page==='finance'&&<section className="budget-section">
    <div className="budget-heading"><div><h2>งบประมาณรายเดือน</h2><small>ตั้งงบแยกตามหมวดหมู่ · {currency}</small></div></div>
    <div className="budget-form">
     <div className={`entry-wallet-accordion budget-category-accordion ${budgetAccordionOpen?'expanded':''}`}>
      <button type="button" className="capsule-option" onClick={()=>setBudgetAccordionOpen(v=>!v)}>
       <span>{budgetCategory}</span><ChevronDown size={15} className="entry-wallet-chevron"/>
      </button>
      {budgetAccordionOpen&&<div className="entry-wallet-options">
       {categoryMap.expense.map(c=><button type="button" key={c.name} className={`entry-wallet-option ${budgetCategory===c.name?'active':''}`} onClick={()=>{setBudgetCategory(c.name);setBudgetAccordionOpen(false)}}>
        <b>{c.name}</b>{budgetCategory===c.name&&<Check size={16}/>}
       </button>)}
      </div>}
     </div>
     <div className="budget-input-row">
      <input className="text-field" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="จำนวนงบประมาณ" value={budgetAmount} onChange={e=>setBudgetAmount(e.target.value)}/>
      <button type="button" onClick={saveBudget}>บันทึกงบ</button>
     </div>
    </div>
    {data.budgets.filter(b=>b.month===month&&b.currency===currency).length===0?<p className="empty budget-empty">ยังไม่ได้ตั้งงบประมาณในเดือนนี้</p>:
     data.budgets.filter(b=>b.month===month&&b.currency===currency).map(b=>{
      const spent=monthEntries.filter(e=>e.kind==='expense'&&e.category===b.category).reduce((sum,e)=>sum+e.amount,0);
      const percent=spent/b.amount*100;
      const remaining=b.amount-spent;
      return <div className="budget-item" key={`${b.month}-${b.currency}-${b.category}`}>
       <div className="budget-item-top"><strong>{b.category}</strong><b className={remaining<0?'expense':'neutral'}>{remaining<0?'เกินงบ ':'เหลือ '}{fmt(Math.abs(remaining),currency)}</b></div>
       <div className="budget-track"><i className={percent>=100?'over':percent>=80?'near':''} style={{width:`${Math.min(percent,100)}%`}}/></div>
       <div className="budget-item-bottom"><span>ใช้ไป {fmt(spent,currency)} / {fmt(b.amount,currency)}</span><span>{percent.toFixed(1)}%</span></div>
       {percent>=100?<small className="budget-alert">ใช้เกินงบประมาณแล้ว</small>:percent>=80?<small className="budget-alert">ใกล้ถึงงบประมาณที่ตั้งไว้</small>:null}
       <button type="button" className="budget-delete" onClick={()=>removeBudget(b.category)}>ลบงบประมาณ</button>
      </div>;
     })}
   </section>}
   {page==='finance'&&<section className="phase5-page">
    <section className="phase5-card">
     <h2>รายการประจำ</h2>
     <p>ตั้งรายการที่เกิดซ้ำ แล้วกดยืนยันเมื่อถึงกำหนดเพื่อเพิ่มลงธุรกรรม</p>
     <div className="phase5-form">
      <input value={recTitle} onChange={e=>setRecTitle(e.target.value)} placeholder="ชื่อรายการ เช่น ค่าโทรศัพท์"/>
      <div className="phase5-row">
       <button type="button" className={recKind==='expense'?'active':''} onClick={()=>setRecKind('expense')}>รายจ่าย</button>
       <button type="button" className={recKind==='income'?'active':''} onClick={()=>setRecKind('income')}>รายรับ</button>
      </div>
      <input type="number" min="0" value={recAmount} onChange={e=>setRecAmount(e.target.value)} placeholder="จำนวนเงิน"/>
      <div className="phase5-row phase5-selector-row">
       <label>หมวดหมู่</label>
       <div className={`entry-wallet-accordion phase5-accordion ${manageAccordionOpen==='category'?'expanded':''}`}>
        <button type="button" className="capsule-option" onClick={()=>setManageAccordionOpen(v=>v==='category'?null:'category')}>
         <span>{categoryMap[recKind].some(c=>c.name===recCategory)?recCategory:(categoryMap[recKind][0]?.name||'เลือกหมวดหมู่')}</span>
         <ChevronDown size={15} className="entry-wallet-chevron"/>
        </button>
        {manageAccordionOpen==='category'&&<div className="entry-wallet-options">
         {categoryMap[recKind].map(c=><button type="button" key={c.name} className={`entry-wallet-option ${recCategory===c.name?'active':''}`} onClick={()=>{setRecCategory(c.name);setManageAccordionOpen(null)}}>
          <b>{c.name}</b>{recCategory===c.name&&<Check size={16}/>}
         </button>)}
        </div>}
       </div>
      </div>
      <div className="phase5-row phase5-selector-row">
       <label>กระเป๋า</label>
       <div className={`entry-wallet-accordion phase5-accordion ${manageAccordionOpen==='wallet'?'expanded':''}`}>
        <button type="button" className="capsule-option" onClick={()=>setManageAccordionOpen(v=>v==='wallet'?null:'wallet')}>
         <span>{data.wallets.find(w=>w.id===(recWalletId||data.wallets.find(x=>x.currency===currency)?.id))?.name||'เลือกกระเป๋า'}</span>
         <ChevronDown size={15} className="entry-wallet-chevron"/>
        </button>
        {manageAccordionOpen==='wallet'&&<div className="entry-wallet-options">
         {data.wallets.filter(w=>w.currency===currency).map(w=><button type="button" key={w.id} className={`entry-wallet-option ${(recWalletId||data.wallets.find(x=>x.currency===currency)?.id)===w.id?'active':''}`} onClick={()=>{setRecWalletId(w.id);setManageAccordionOpen(null)}}>
          <b>{w.name}</b>{(recWalletId||data.wallets.find(x=>x.currency===currency)?.id)===w.id&&<Check size={16}/>}
         </button>)}
         {data.wallets.filter(w=>w.currency===currency).length===0&&<div className="entry-wallet-option">ยังไม่มีกระเป๋าสกุลเงินนี้</div>}
        </div>}
       </div>
      </div>
      <div className="phase5-row phase5-selector-row">
       <label>ความถี่</label>
       <div className={`entry-wallet-accordion phase5-accordion ${manageAccordionOpen==='frequency'?'expanded':''}`}>
        <button type="button" className="capsule-option" onClick={()=>setManageAccordionOpen(v=>v==='frequency'?null:'frequency')}>
         <span>{recFrequency==='daily'?'ทุกวัน':recFrequency==='weekly'?'ทุกสัปดาห์':'ทุกเดือน'}</span>
         <ChevronDown size={15} className="entry-wallet-chevron"/>
        </button>
        {manageAccordionOpen==='frequency'&&<div className="entry-wallet-options">
         {[{value:'daily',label:'ทุกวัน'},{value:'weekly',label:'ทุกสัปดาห์'},{value:'monthly',label:'ทุกเดือน'}].map(option=><button type="button" key={option.value} className={`entry-wallet-option ${recFrequency===option.value?'active':''}`} onClick={()=>{setRecFrequency(option.value as Recurring['frequency']);setManageAccordionOpen(null)}}>
          <b>{option.label}</b>{recFrequency===option.value&&<Check size={16}/>}
         </button>)}
        </div>}
       </div>
      </div>
      <div className="phase5-date-field">
       <label>วันที่เริ่มรายการ</label>
       <div className="phase5-date-picker">
        <button type="button" className="phase5-date-trigger" onClick={()=>{
         setRecCalendarMonth(recDate.slice(0,7));
         setRecDatePickerOpen(v=>!v);
        }}>
         <CalendarDays size={17}/>
         <span>{new Date(recDate+'T12:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric'})}</span>
         <ChevronDown size={16}/>
        </button>
        {recDatePickerOpen&&<div className="phase5-calendar">
         <div className="phase5-calendar-header">
          <button type="button" aria-label="เดือนก่อน" onClick={()=>{
           const [y,m]=recCalendarMonth.split('-').map(Number);
           const d=new Date(y,m-2,1);
           setRecCalendarMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
          }}><ChevronLeft size={18}/></button>
          <strong>{(()=>{
           const [y,m]=recCalendarMonth.split('-').map(Number);
           return new Date(y,m-1,1).toLocaleDateString('th-TH',{month:'long',year:'numeric'});
          })()}</strong>
          <button type="button" aria-label="เดือนถัดไป" onClick={()=>{
           const [y,m]=recCalendarMonth.split('-').map(Number);
           const d=new Date(y,m,1);
           setRecCalendarMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
          }}><ChevronRight size={18}/></button>
         </div>
         <div className="phase5-calendar-grid">
          {['จ','อ','พ','พฤ','ศ','ส','อา'].map((d,i)=><span className="phase5-calendar-weekday" key={i}>{d}</span>)}
          {(()=>{
           const [y,m]=recCalendarMonth.split('-').map(Number);
           const offset=(new Date(y,m-1,1).getDay()+6)%7;
           const days=new Date(y,m,0).getDate();
           const count=Math.ceil((offset+days)/7)*7;
           return Array.from({length:count},(_,i)=>{
            const day=i-offset+1;
            if(day<1||day>days)return <span className="phase5-calendar-blank" key={`blank-${i}`}/>;
            const value=`${y}-${String(m).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
            return <button type="button" key={value} className={`phase5-calendar-day ${recDate===value?'selected':''} ${today()===value?'today':''}`} onClick={()=>{
             setRecDate(value);
             setRecDatePickerOpen(false);
            }}>{day}</button>;
           });
          })()}
         </div>
         <div className="phase5-calendar-footer">
          <button type="button" onClick={()=>{setRecDate(today());setRecCalendarMonth(today().slice(0,7));setRecDatePickerOpen(false)}}>วันนี้</button>
          <button type="button" className="confirm" onClick={()=>setRecDatePickerOpen(false)}>ปิด</button>
         </div>
        </div>}
       </div>
      </div>
      <button type="button" className="phase5-primary" onClick={saveRecurring}>เพิ่มรายการประจำ</button>
     </div>
     {data.recurring.length===0?<p className="phase5-empty">ยังไม่มีรายการประจำ</p>:data.recurring.map(r=><div className="phase5-item" key={r.id}>
      <div><strong>{r.title}</strong><small>{r.category} · {r.frequency==='daily'?'ทุกวัน':r.frequency==='weekly'?'ทุกสัปดาห์':'ทุกเดือน'} · ถึงกำหนด {r.nextDate}</small><b>{fmt(r.amount,r.currency)}</b></div>
      <div className="phase5-row"><button type="button" onClick={()=>completeRecurring(r)}>ยืนยันเพิ่มธุรกรรม</button><button type="button" onClick={()=>removeRecurring(r.id)}>ลบ</button></div>
     </div>)}
    </section>
    <section className="phase5-card">
     <h2>เป้าหมายการออม</h2>
     <p>ยอดออมจะติดตามแยกต่างหาก ไม่หักเงินจากกระเป๋าโดยอัตโนมัติ</p>
     <div className="phase5-form">
      <input value={goalName} onChange={e=>setGoalName(e.target.value)} placeholder="ชื่อเป้าหมาย เช่น เงินสำรอง"/>
      <input type="number" min="0" value={goalTarget} onChange={e=>setGoalTarget(e.target.value)} placeholder="ยอดเงินเป้าหมาย"/>
      <div className="phase5-row">
       <button type="button" className={goalCurrency==='CNY'?'active':''} onClick={()=>setGoalCurrency('CNY')}>CNY ¥</button>
       <button type="button" className={goalCurrency==='THB'?'active':''} onClick={()=>setGoalCurrency('THB')}>THB ฿</button>
      </div>
      <button type="button" className="phase5-primary" onClick={saveGoal}>สร้างเป้าหมาย</button>
     </div>
     {data.savingsGoals.length===0?<p className="phase5-empty">ยังไม่มีเป้าหมายการออม</p>:data.savingsGoals.map(g=>{
      const percent=Math.min(100,g.saved/g.target*100);
      return <div className="phase5-item" key={g.id}>
       <div><strong>{g.name}</strong><small>{fmt(g.saved,g.currency)} / {fmt(g.target,g.currency)} ({percent.toFixed(1)}%)</small>
        <div className="phase5-track"><i style={{width:`${percent}%`}}/></div>
       </div>
       <div className="phase5-row">
        <input type="number" min="0" value={goalAdd[g.id]||''} onChange={e=>setGoalAdd(v=>({...v,[g.id]:e.target.value}))} placeholder="เพิ่มยอดออม"/>
        <button type="button" onClick={()=>addGoalSavings(g.id)}>เพิ่ม</button>
        <button type="button" onClick={()=>removeGoal(g.id)}>ลบ</button>
       </div>
      </div>;
     })}
    </section>
   </section>}
   {page==='account'&&<section className="data-management">
    <h2>จัดการข้อมูล</h2>
    <p>สำรองข้อมูลเก็บไว้ หรือกู้คืนจากไฟล์ที่เคยสำรองไว้</p>
    <div className="data-management-actions">
     <button type="button" onClick={exportBackup}>สำรองข้อมูล</button>
     <label className="data-import-button">นำเข้าข้อมูล<input type="file" accept=".json,application/json" onChange={importBackup}/></label>
     {hasRecovery&&<button type="button" onClick={exportRecovery}>ดาวน์โหลดข้อมูลกู้คืน</button>}
    </div>
    {backupMessage&&<small className="backup-message">{backupMessage}</small>}
   </section>}
  </main>

  {walletDrawerOpen&&<div className="wallet-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setWalletDrawerOpen(false)}}>
   <section className="wallet-drawer">
    <div className="wallet-drawer-handle"><span/></div>
    <div className="modal-head">
     <div><h2>เพิ่มกระเป๋า{walletDraftCurrency==='CNY'?'เงินหยวน':'เงินบาท'}</h2><small className="wallet-drawer-subtitle">กรอกรายละเอียดกระเป๋าใหม่</small></div>
     <button onClick={()=>setWalletDrawerOpen(false)} aria-label="ปิด"><X/></button>
    </div>
    <label className="field-label">ชื่อกระเป๋า</label>
    <input className="text-field" value={walletName} onChange={e=>setWalletName(e.target.value)} placeholder="เช่น เงินเก็บ, เงินใช้ประจำวัน"/>
    <label className="field-label">ไอคอนกระเป๋า</label>
    <div className="wallet-icon-search">
     <Search size={17}/>
     <input value={walletIconQuery} onChange={e=>setWalletIconQuery(e.target.value)} placeholder="ค้นหาไอคอน เช่น เครื่องบิน, food"/>
    </div>
    <div className="wallet-icon-picker">
     {walletIconOptions.filter(item=>(item.label+' '+item.keywords+' '+item.id).toLowerCase().includes(walletIconQuery.toLowerCase())).map(item=>{
      const Icon=item.Icon;
      return <button type="button" key={item.id} className={walletIcon===item.id?'active':''} onClick={()=>setWalletIcon(item.id)} title={item.label}>
       <Icon size={19}/><span>{item.label}</span>
      </button>
     })}
    </div>
    <div className="wallet-icon-selected">ไอคอนที่เลือก <WalletIconView name={walletIcon}/></div>
    <label className="field-label">จำนวนเงินเริ่มต้น ({walletDraftCurrency})</label>
    <div className="amount-field"><span>{walletDraftCurrency==='CNY'?'¥':'฿'}</span><input inputMode="decimal" placeholder="0.00" value={walletOpeningBalance} onChange={e=>setWalletOpeningBalance(e.target.value.replace(/[^0-9.]/g,''))}/></div>
    <label className="field-label">บันทึกช่วยจำ</label>
    <textarea className="text-field wallet-note" value={walletNote} onChange={e=>setWalletNote(e.target.value)} placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"/>
    <button className="save-btn" onClick={saveWallet}><Check size={18}/> บันทึกกระเป๋า</button>
   </section>
  </div>}
  {walletDetailId&&selectedWallet&&<div className="wallet-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){setWalletDetailId(null);setWalletEditMode(false)}}}>
   <section className="wallet-drawer wallet-detail-drawer">
    <div className="wallet-drawer-handle"><span/></div>
    <div className="modal-head wallet-detail-heading">
     <div><h2>{walletEditMode?'แก้ไขกระเป๋า':selectedWallet.name}</h2><small className="wallet-drawer-subtitle">{selectedWallet.currency==='CNY'?'กระเป๋าเงินหยวน':'กระเป๋าเงินบาท'}</small></div>
     <div className="wallet-detail-head-actions">
      {!walletEditMode&&<button type="button" onClick={()=>setWalletEditMode(true)} aria-label="แก้ไข"><Pencil size={19}/></button>}
      <button type="button" onClick={()=>{setWalletDetailId(null);setWalletEditMode(false)}} aria-label="ปิด"><X/></button>
     </div>
    </div>
    {walletEditMode?<div className="wallet-detail-edit">
     <label className="field-label">ชื่อกระเป๋า</label>
     <input className="text-field" value={walletName} onChange={e=>setWalletName(e.target.value)} placeholder="ชื่อกระเป๋า"/>
     <label className="field-label">ไอคอนกระเป๋า</label>
     <div className="wallet-icon-search">
      <Search size={17}/>
      <input value={walletIconQuery} onChange={e=>setWalletIconQuery(e.target.value)} placeholder="ค้นหาไอคอน เช่น เครื่องบิน, food"/>
     </div>
     <div className="wallet-icon-picker">
      {walletIconOptions.filter(item=>(item.label+' '+item.keywords+' '+item.id).toLowerCase().includes(walletIconQuery.toLowerCase())).map(item=>{
       const Icon=item.Icon;
       return <button type="button" key={item.id} className={walletIcon===item.id?'active':''} onClick={()=>setWalletIcon(item.id)} title={item.label}>
        <Icon size={19}/><span>{item.label}</span>
       </button>
      })}
     </div>
     <div className="wallet-icon-selected">ไอคอนที่เลือก <WalletIconView name={walletIcon}/></div>
     <label className="field-label">จำนวนเงินเริ่มต้น ({selectedWallet.currency})</label>
     <div className="amount-field"><span>{selectedWallet.currency==='CNY'?'¥':'฿'}</span><input inputMode="decimal" value={walletOpeningBalance} onChange={e=>setWalletOpeningBalance(e.target.value.replace(/[^0-9.]/g,''))}/></div>
     <label className="field-label">บันทึกช่วยจำ</label>
     <textarea className="text-field wallet-note" value={walletNote} onChange={e=>setWalletNote(e.target.value)} placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"/>
     <div className="wallet-detail-edit-actions">
      <button type="button" className="wallet-detail-cancel" onClick={()=>{setWalletName(selectedWallet.name);setWalletOpeningBalance(String(selectedWallet.openingBalance));setWalletNote(selectedWallet.note||'');setWalletIcon(selectedWallet.icon||'wallet');setWalletEditMode(false)}}>ยกเลิก</button>
      <button type="button" className="save-btn" onClick={saveWalletEdit}><Check size={18}/> บันทึกการแก้ไข</button>
     </div>
     <button type="button" className="wallet-detail-delete" onClick={deleteWallet}><Trash2 size={16}/> ลบกระเป๋านี้</button>
    </div>:<>
     <div className="wallet-detail-balance">
      <small>ยอดคงเหลือปัจจุบัน</small>
      <strong>{fmt(walletBalance(selectedWallet),selectedWallet.currency)}</strong>
      <span>{selectedWallet.currency==='CNY'?'หยวนจีน':'บาทไทย'}</span>
     </div>
     {selectedWallet.note?.trim()&&<div className="wallet-detail-memo"><small>บันทึกช่วยจำ</small><p>{selectedWallet.note}</p></div>}
     <div className="wallet-month-year">
      <button type="button" onClick={()=>setWalletDetailMonth(`${Number(walletDetailMonth.slice(0,4))-1}${walletDetailMonth.slice(4)}`)} aria-label="ปีก่อน"><ChevronLeft/></button>
      <strong>{Number(walletDetailMonth.slice(0,4))+543}</strong>
      <button type="button" onClick={()=>setWalletDetailMonth(`${Number(walletDetailMonth.slice(0,4))+1}${walletDetailMonth.slice(4)}`)} aria-label="ปีถัดไป"><ChevronRight/></button>
     </div>
     <div className="wallet-month-tabs">
      {['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'].map((label,i)=>{
       const value=`${walletDetailMonth.slice(0,4)}-${String(i+1).padStart(2,'0')}`;
       return <button type="button" key={value} className={`wallet-month-tab ${walletDetailMonth===value?'active':''}`} onClick={()=>setWalletDetailMonth(value)}>{label}</button>;
      })}
     </div>
     <div className="wallet-detail-stats">
      <div className="wallet-detail-stat"><small>รายรับ</small><strong className="income">+{fmt(walletDetailIncome,selectedWallet.currency)}</strong></div>
      <div className="wallet-detail-stat"><small>รายจ่าย</small><strong className="expense">-{fmt(walletDetailExpense,selectedWallet.currency)}</strong></div>
      <div className="wallet-detail-stat"><small>สุทธิเดือนนี้</small><strong className={walletDetailIncome-walletDetailExpense>=0?'income':'expense'}>{fmt(walletDetailIncome-walletDetailExpense,selectedWallet.currency)}</strong></div>
     </div>
     <div className="wallet-detail-transactions">
      <div className="wallet-detail-section-title"><strong>ธุรกรรมของกระเป๋า</strong><small>{walletDetailEntries.length} รายการ</small></div>
      <EntryList entries={walletDetailEntries} currency={selectedWallet.currency} wallets={data.wallets} walletId={selectedWallet.id} onEdit={e=>openAdd(e.kind,e)} onDelete={remove}/>
     </div>
     <button type="button" className="wallet-detail-delete" onClick={deleteWallet}><Trash2 size={16}/> ลบกระเป๋านี้</button>
    </>}
   </section>
  </div>}
  {modal&&<EntryModal currency={currency} wallets={data.wallets} walletBalance={walletBalance} initial={editing} kind={kind} onClose={()=>{setModal(false);setEditing(null)}} onSave={save} onAlert={showAlert}/>}
  {conflictOpen&&<div className="conflict-backdrop">
   <section className="conflict-modal" role="dialog" aria-modal="true" aria-labelledby="conflict-title">
    <div className="conflict-modal-icon">!</div>
    <h2 id="conflict-title">พบข้อมูลที่ขัดแย้งกัน</h2>
    <p className="conflict-description">
     มีข้อมูลถูกแก้ไขจากมากกว่าหนึ่งอุปกรณ์ กรุณาเลือกชุดข้อมูลที่ต้องการเก็บไว้
    </p>

    <div className="conflict-choice">
     <strong>ข้อมูลจาก Cloud</strong>
     <span>ใช้ข้อมูลล่าสุดที่จัดเก็บบน Cloud แทนข้อมูลในอุปกรณ์นี้</span>
     <button type="button" disabled={conflictBusy} onClick={()=>void resolveConflict('cloud')}>
      ใช้ข้อมูลจาก Cloud
     </button>
    </div>

    <div className="conflict-choice local">
     <strong>ข้อมูลในอุปกรณ์นี้</strong>
     <span>นำข้อมูลในเครื่องนี้ขึ้นไปแทนข้อมูลบน Cloud</span>
     <button type="button" disabled={conflictBusy} onClick={()=>void resolveConflict('local')}>
      ใช้ข้อมูลในอุปกรณ์นี้
     </button>
    </div>

    <p className="conflict-backup-note">
     ก่อนเลือก ระบบจะสำรองข้อมูลทั้งสองฝั่งไว้ในอุปกรณ์นี้
    </p>

    {conflictBusy&&<p className="conflict-working">กำลังตรวจสอบและดำเนินการ กรุณารอสักครู่...</p>}

    <button
     type="button"
     className="conflict-later"
     disabled={conflictBusy}
     onClick={()=>setConflictOpen(false)}
    >ไว้ก่อน</button>
   </section>
  </div>}
  {appDialog&&<div className="delete-confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setAppDialog(null)}}>
   <section className="delete-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title">
    <div className="delete-confirm-icon">{appDialog.danger?<Trash2 size={23}/>:<span style={{fontSize:24,fontWeight:700}}>!</span>}</div>
    <h2 id="app-dialog-title">{appDialog.title}</h2>
    <p style={{whiteSpace:'pre-line'}}>{appDialog.message}</p>
    <div className="delete-confirm-actions" style={{gridTemplateColumns:appDialog.kind==='alert'?'1fr':'1fr 1fr'}}>
     {appDialog.kind==='confirm'&&<button type="button" className="delete-cancel-btn" onClick={()=>setAppDialog(null)}>ยกเลิก</button>}
     <button type="button" className="delete-accept-btn" onClick={()=>{const action=appDialog.onConfirm;setAppDialog(null);action?.()}}>{appDialog.confirmText||'ตกลง'}</button>
    </div>
   </section>
  </div>}
  {deleteEntryId&&<div className="delete-confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setDeleteEntryId(null)}}>
   <section className="delete-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title">
    <div className="delete-confirm-icon"><Trash2 size={23}/></div>
    <h2 id="delete-confirm-title">ลบรายการนี้?</h2>
    <p>รายการที่ลบแล้วจะไม่สามารถกู้คืนได้</p>
    <div className="delete-confirm-actions">
     <button type="button" className="delete-cancel-btn" onClick={()=>setDeleteEntryId(null)}>ยกเลิก</button>
     <button type="button" className="delete-accept-btn" onClick={()=>{setData(d=>({...d,entries:d.entries.filter(e=>e.id!==deleteEntryId)}));setDeleteEntryId(null)}}>ลบรายการ</button>
    </div>
   </section>
  </div>}
 </div>
}
function EntryList({entries,currency,wallets,walletId,onEdit,onDelete}:{entries:Entry[];currency:Currency;wallets:Wallet[];walletId?:string;onEdit:(e:Entry)=>void;onDelete:(id:string)=>void}){
 const [activeEntryId,setActiveEntryId]=useState<string|null>(null);
 if(!entries.length)return <div className="empty">ไม่มีรายการในวันที่เลือก</div>;
 return <div className="entry-list">{entries.map(e=>{
  const actions=<div className="entry-actions">
   <button type="button" className="entry-edit-action" onClick={event=>{event.stopPropagation();onEdit(e);setActiveEntryId(null)}}>แก้ไข</button>
   <button type="button" className="entry-delete-action" onClick={event=>{event.stopPropagation();onDelete(e.id);setActiveEntryId(null)}}>ลบ</button>
  </div>;
  const toggle=()=>setActiveEntryId(current=>current===e.id?null:e.id);
  if(e.kind==='transfer'){
   const from=wallets.find(w=>w.id===e.walletId);
   const to=wallets.find(w=>w.id===e.transferToWalletId);
   const showingSource=walletId?walletId===e.walletId:from?.currency===currency;
   const amount=showingSource?e.amount:(e.transferToAmount||0);
   const shownCurrency=showingSource?from?.currency:to?.currency;
   const sign=showingSource?'-':'+';
   return <article className={`entry ${activeEntryId===e.id?'entry-expanded':''}`} key={e.id} onClick={toggle}>
    <span className="entry-symbol transfer"><ArrowLeftRight/></span>
    <div className="entry-text"><b>โอน {from?.name||'กระเป๋าต้นทาง'} → {to?.name||'กระเป๋าปลายทาง'}</b><small>โอนเงิน · {new Date(e.date+'T00:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short'})}{e.time?` · ${e.time}`:''}</small>{e.note?.trim()&&<small className="entry-memo">{e.note}</small>}</div>
    <strong className="neutral">{sign}{fmt(amount,shownCurrency||currency)}</strong>
    {activeEntryId===e.id&&actions}
   </article>;
  }
  const CategoryIcon=categoryMap[e.kind].find(item=>item.name===e.category)?.Icon||MoreHorizontal;
  return <article className={`entry ${activeEntryId===e.id?'entry-expanded':''}`} key={e.id} onClick={toggle}>
   <span className={`entry-symbol ${e.kind}`}><CategoryIcon/></span>
   <div className="entry-text"><b>{e.title||e.category}</b><small>{e.category} · {wallets.find(w=>w.id===e.walletId)?.name||'ไม่ระบุกระเป๋า'} · {new Date(e.date+'T00:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short'})}{e.time?` · ${e.time}`:''}</small>{e.note?.trim()&&<small className="entry-memo">{e.note}</small>}</div>
   <strong className={e.kind==='income'?'income':'expense'}>{e.kind==='income'?'+':'-'}{fmt(e.amount,currency)}</strong>
   {activeEntryId===e.id&&actions}
  </article>;
 })}</div>;
}

function TransactionPage({entries,currency,wallets,month,netTotal,income,expense,previousIncome,previousExpense,topCategory,rankedCategories,compareAmount,onEdit,onDelete}:{entries:Entry[];currency:Currency;wallets:Wallet[];month:string;netTotal:number;income:number;expense:number;previousIncome:number;previousExpense:number;topCategory:[string,number]|undefined;rankedCategories:[string,number][];compareAmount:(current:number,previous:number)=>string;onEdit:(e:Entry)=>void;onDelete:(id:string)=>void}){
 const [query,setQuery]=useState('');
 const [walletId,setWalletId]=useState('all');
 const [category,setCategory]=useState('all');
 const [kind,setKind]=useState('all');
 const [filterAccordionOpen,setFilterAccordionOpen]=useState<'wallet'|'category'|'kind'|null>(null);

 const categories=Array.from(new Set(entries.map(e=>e.kind==='transfer'?'โอนเงิน':e.category))).sort();

 const filtered=entries.filter(e=>{
  if(month!=='all'&&!e.date.startsWith(month))return false;
  if(kind!=='all'&&e.kind!==kind)return false;
  if(category!=='all'&&(e.kind==='transfer'?'โอนเงิน':e.category)!==category)return false;
  if(walletId!=='all'&&e.walletId!==walletId&&e.transferToWalletId!==walletId)return false;
  const walletName=wallets.find(w=>w.id===e.walletId)?.name||'';
  const targetName=wallets.find(w=>w.id===e.transferToWalletId)?.name||'';
  const text=(e.title+' '+e.category+' '+(e.note||'')+' '+walletName+' '+targetName).toLowerCase();
  if(!text.includes(query.toLowerCase()))return false;
  return true;
 }).sort((a,b)=>b.date.localeCompare(a.date));

 const groups=Array.from(new Set(filtered.map(e=>e.date))).sort((a,b)=>b.localeCompare(a));
 const monthLabel=(value:string)=>new Date(value+'-01T00:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'});
 const dayLabel=(value:string)=>new Date(value+'T00:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'});

 return <section className="entries-section list-page transaction-page">
  <div className="transaction-search">
   <Search size={17}/>
   <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหารายการ หมวดหมู่ หรือกระเป๋า"/>
   {query&&<button onClick={()=>setQuery('')} aria-label="ล้างคำค้น"><X size={15}/></button>}
  </div>
  <section className="report">
   <div className="report-total">
    <small>ยอดสุทธิเดือนนี้</small>
    <strong className={netTotal>=0?'income':'expense'}>{netTotal<0?'-':'+'}{fmt(Math.abs(netTotal),currency)}</strong>
   </div>
   <div className="report-pair">
    <div><small>รายรับ</small><b className="income">{fmt(income,currency)}</b><span className="report-compare">เดือนก่อน {fmt(previousIncome,currency)} · {compareAmount(income,previousIncome)}</span></div>
    <div><small>รายจ่าย</small><b className="expense">{fmt(expense,currency)}</b><span className="report-compare">เดือนก่อน {fmt(previousExpense,currency)} · {compareAmount(expense,previousExpense)}</span></div>
   </div>
   <div className="report-highlight">
    <small>หมวดหมู่ที่ใช้จ่ายสูงสุด</small>
    {topCategory?<><strong>{topCategory[0]}</strong><b>{fmt(topCategory[1],currency)}</b><span>{expense?((topCategory[1]/expense)*100).toFixed(1):'0.0'}% ของรายจ่ายทั้งหมด</span></>:<span>ยังไม่มีข้อมูลรายจ่าย</span>}
   </div>
   <h2>รายจ่ายตามหมวดหมู่</h2>
   {rankedCategories.map(([name,val])=><div className="category-row" key={name}>
    <span>{name}</span><div className="track"><i style={{width:`${expense?val/expense*100:0}%`}}/></div><b>{fmt(val,currency)} <small>{expense?((val/expense)*100).toFixed(1):'0.0'}%</small></b>
   </div>)}
   {expense===0&&<p className="empty">ยังไม่มีรายการรายจ่ายในเดือนนี้</p>}
  </section>

  <div className="transaction-summary-card">
   <div className="transaction-heading transaction-capsule">
    <h2>ธุรกรรมทั้งหมด</h2>
    <span>{filtered.length} รายการ</span>
   </div>
   <div className="transaction-filters">


   <div className={`entry-wallet-accordion ${filterAccordionOpen==='wallet'?'expanded':''}`}>
    <button type="button" className="capsule-option" onClick={()=>setFilterAccordionOpen(v=>v==='wallet'?null:'wallet')}>
     <span>{walletId==='all'?'ทุกกระเป๋':wallets.find(w=>w.id===walletId)?.name||'ทุกกระเป๋'}</span>
     <ChevronDown size={15} className="entry-wallet-chevron"/>
    </button>
    {filterAccordionOpen==='wallet'&&<div className="entry-wallet-options">
     <button type="button" className={`entry-wallet-option ${walletId==='all'?'active':''}`} onClick={()=>{setWalletId('all');setFilterAccordionOpen(null)}}><b>ทุกกระเป๋า</b>{walletId==='all'&&<Check size={16}/>}</button>
     {wallets.map(w=><button type="button" key={w.id} className={`entry-wallet-option ${walletId===w.id?'active':''}`} onClick={()=>{setWalletId(w.id);setFilterAccordionOpen(null)}}><span><Wallet size={16}/><b>{w.name}</b></span><small>{w.currency}</small>{walletId===w.id&&<Check size={16}/>}</button>)}
    </div>}
   </div>

   <div className={`entry-wallet-accordion ${filterAccordionOpen==='category'?'expanded':''}`}>
    <button type="button" className="capsule-option" onClick={()=>setFilterAccordionOpen(v=>v==='category'?null:'category')}>
     <span>{category==='all'?'ทุกหมวดหมู่':category}</span>
     <ChevronDown size={15} className="entry-wallet-chevron"/>
    </button>
    {filterAccordionOpen==='category'&&<div className="entry-wallet-options">
     <button type="button" className={`entry-wallet-option ${category==='all'?'active':''}`} onClick={()=>{setCategory('all');setFilterAccordionOpen(null)}}><b>ทุกหมวดหมู่</b>{category==='all'&&<Check size={16}/>}</button>
     {categories.map(c=><button type="button" key={c} className={`entry-wallet-option ${category===c?'active':''}`} onClick={()=>{setCategory(c);setFilterAccordionOpen(null)}}><b>{c}</b>{category===c&&<Check size={16}/>}</button>)}
    </div>}
   </div>

   <div className={`entry-wallet-accordion ${filterAccordionOpen==='kind'?'expanded':''}`}>
    <button type="button" className="capsule-option" onClick={()=>setFilterAccordionOpen(v=>v==='kind'?null:'kind')}>
     <span>{{all:'ทั้งหมด',income:'รายรับ',expense:'รายจ่าย',transfer:'โอนเงิน'}[kind]}</span>
     <ChevronDown size={15} className="entry-wallet-chevron"/>
    </button>
    {filterAccordionOpen==='kind'&&<div className="entry-wallet-options">
     {([{value:'all',label:'ทั้งหมด'},{value:'income',label:'รายรับ'},{value:'expense',label:'รายจ่าย'},{value:'transfer',label:'โอนเงิน'}] as const).map(option=><button type="button" key={option.value} className={`entry-wallet-option ${kind===option.value?'active':''}`} onClick={()=>{setKind(option.value);setFilterAccordionOpen(null)}}><b>{option.label}</b>{kind===option.value&&<Check size={16}/>}</button>)}
    </div>}
   </div>
  </div>

  </div>

  <div className="transaction-results">
   {groups.length===0?<div className="empty">ไม่พบรายการที่ตรงกับตัวกรอง</div>:groups.map(date=>{
    const dayEntries=filtered.filter(e=>e.date===date);
    const dayIncome=dayEntries.filter(e=>e.kind==='income').reduce((sum,e)=>sum+e.amount,0);
    const dayExpense=dayEntries.filter(e=>e.kind==='expense').reduce((sum,e)=>sum+e.amount,0);
    return <section className="transaction-day" key={date}>
     <div className="transaction-day-heading">
      <div className="transaction-day-title"><b>{dayLabel(date)}</b><small>{dayEntries.length} รายการ</small></div>
      <div className="transaction-day-totals">
       {dayIncome>0&&<b className="income">+{fmt(dayIncome,currency)}</b>}
       {dayExpense>0&&<b className="expense">-{fmt(dayExpense,currency)}</b>}
      </div>
     </div>
     <EntryList entries={dayEntries} currency={currency} wallets={wallets} walletId={walletId==='all'?undefined:walletId} onEdit={onEdit} onDelete={onDelete}/>
    </section>;
   })}
  </div>
 </section>;
}

function EntryModal({currency,wallets,walletBalance,initial,kind,onClose,onSave,onAlert}:{currency:Currency;wallets:Wallet[];walletBalance:(wallet:Wallet)=>number;initial:Entry|null;kind:Kind;onClose:()=>void;onSave:(e:Entry)=>void;onAlert:(message:string,title?:string)=>void}){
 useEffect(()=>{
  const body=document.body;
  const html=document.documentElement;
  const oldBody={overflow:body.style.overflow,touchAction:body.style.touchAction,overscrollBehavior:body.style.overscrollBehavior};
  const oldHtml={overflow:html.style.overflow,touchAction:html.style.touchAction,overscrollBehavior:html.style.overscrollBehavior};
  body.style.overflow='hidden';
  body.style.touchAction='none';
  body.style.overscrollBehavior='none';
  html.style.overflow='hidden';
  html.style.touchAction='none';
  html.style.overscrollBehavior='none';

  return ()=>{
   body.style.overflow=oldBody.overflow;
   body.style.touchAction=oldBody.touchAction;
   body.style.overscrollBehavior=oldBody.overscrollBehavior;
   html.style.overflow=oldHtml.overflow;
   html.style.touchAction=oldHtml.touchAction;
   html.style.overscrollBehavior=oldHtml.overscrollBehavior;
  };
 },[]);
 const lastUsedWalletId=typeof window!=='undefined'?localStorage.getItem('malimoney-last-entry-wallet-id'):null;
 const initialWalletId=initial?.walletId||(wallets.some(w=>w.id===lastUsedWalletId)?lastUsedWalletId:wallets.find(w=>w.currency===currency)?.id||wallets[0]?.id||'');
 const [walletId,setWalletId]=useState(initialWalletId);
 useEffect(()=>{
  if(walletId && wallets.some(w=>w.id===walletId)){
   localStorage.setItem('malimoney-last-entry-wallet-id',walletId);
  }
 },[walletId,wallets]);
 const initialTargetId=initial?.transferToWalletId||wallets.find(w=>w.id!==initialWalletId)?.id||'';
 const [transferToWalletId,setTransferToWalletId]=useState(initialTargetId);
 const [transferToAmount,setTransferToAmount]=useState(initial?.transferToAmount?String(initial.transferToAmount):'');
 const [walletAccordionOpen,setWalletAccordionOpen]=useState(false);
 const [transferAccordionOpen,setTransferAccordionOpen]=useState<'source'|'target'|null>(null);
 const selectedWallet=wallets.find(w=>w.id===walletId)||wallets[0];
 const [type,setType]=useState<Kind>(initial?.kind||kind);
 const [amount,setAmount]=useState(initial?String(initial.amount):'');
 const [date,setDate]=useState(initial?.date||today());
 const [time,setTime]=useState(initial?.time||`${String(new Date().getHours()).padStart(2,'0')}:${String(new Date().getMinutes()).padStart(2,'0')}`);
 const [dateCalendarMonth,setDateCalendarMonth]=useState((initial?.date||today()).slice(0,7));
 const [calculatorDetailTab,setCalculatorDetailTab]=useState<'title'|'date'|'note'>('title');
 const [note,setNote]=useState(initial?.note||'');
 const [noteOpen,setNoteOpen]=useState(false);
 const [noteDraft,setNoteDraft]=useState(initial?.note||'');
 const [dateOpen,setDateOpen]=useState(false);
 const [categoryOpen,setCategoryOpen]=useState(false);
 const [expression,setExpression]=useState('');
 const [showResult,setShowResult]=useState(false);
 const cats=categoryMap[type];
 const [category,setCategory]=useState(initial?.category||categoryMap[kind][0]?.name||'');
 const [title,setTitle]=useState(initial?.title||initial?.category||categoryMap[kind][0]?.name||'');
 const [titleOpen,setTitleOpen]=useState(false);
 const [titleDraft,setTitleDraft]=useState(initial?.title||initial?.category||categoryMap[kind][0]?.name||'');
 const [titleEdited,setTitleEdited]=useState(Boolean(initial?.title&&initial?.title!==initial?.category));
 useEffect(()=>{if(type!=='transfer'&&!cats.some(c=>c.name===category)){const nextCategory=cats[0]?.name||'';setCategory(nextCategory);if(!titleEdited)setTitle(nextCategory)}},[type]);

 const calculate=(value:string)=>{
  if(!value.trim()||!/^[0-9+\-*/().\s]+$/.test(value))return null;
  try{
   const result=Function('"use strict";return ('+value+')')();
   return Number.isFinite(result)?Number(result.toFixed(2)):null;
  }catch{return null}
 };
 const currentValue=showResult?calculate(expression):null;
 const displayAmount=showResult&&currentValue!==null?String(currentValue):amount;
 const pressKey=(key:string)=>{
  if(key==='C'){
   setAmount('');
   setExpression('');
   setShowResult(false);
   return;
  }

  if(key==='DEL'){
   if(showResult){
    setAmount(String(currentValue??''));
    setExpression('');
    setShowResult(false);
   }else if(amount){
    setAmount(v=>v.slice(0,-1));
   }else if(expression){
    setExpression(v=>v.slice(0,-1));
   }
   return;
  }

  if(key==='='){
   const source=expression ? expression+amount : amount;
   if(!source || /[+\-*/.]$/.test(source))return;
   const result=calculate(source);
   if(result!==null){
    setExpression(source);
    setAmount(String(result));
    setShowResult(true);
   }
   return;
  }

  if(['+','-','*','/'].includes(key)){
   let source='';
   if(showResult){
    source=String(currentValue??amount);
   }else if(expression){
    if(!amount)return;
    const intermediate=calculate(expression+amount);
    if(intermediate===null)return;
    source=String(intermediate);
   }else{
    source=amount;
   }
   if(!source)return;
   setExpression(source+key);
   setAmount('');
   setShowResult(false);
   return;
  }

  if(key==='.'){
   if(showResult){
    setAmount('0.');
    setExpression('');
    setShowResult(false);
    return;
   }
   setAmount(v=>v.includes('.')?v:(v||'0')+'.');
   return;
  }

  if(showResult){
   setAmount(key);
   setExpression('');
   setShowResult(false);
  }else{
   setAmount(v=>v==='0'?key:v+key);
  }
 };
 const submit=()=>{
  const n=showResult?currentValue:Number(amount);
  if(n===null||!Number.isFinite(n)||n<=0||!selectedWallet)return;
  if(type==='transfer'){
   const target=wallets.find(w=>w.id===transferToWalletId);
   if(!target||target.id===selectedWallet.id){onAlert('กรุณาเลือกกระเป๋าปลายทางที่แตกต่างจากต้นทาง');return}
   const sameCurrency=target.currency===selectedWallet.currency;
   const targetAmount=sameCurrency?n:Number(transferToAmount);
   if(!sameCurrency&&(!Number.isFinite(targetAmount)||targetAmount<=0)){onAlert('กรุณากรอกจำนวนเงินที่จะได้รับ');return}
   onSave({id:initial?.id||crypto.randomUUID(),title:'โอนเงิน',amount:n,currency:selectedWallet.currency,walletId:selectedWallet.id,kind:'transfer',category:'โอนเงิน',transferToWalletId:target.id,transferToAmount:targetAmount,date,time,note});
   return;
  }
  onSave({id:initial?.id||crypto.randomUUID(),title:title.trim()||category,amount:n,currency:selectedWallet.currency,walletId:selectedWallet.id,kind:type,category,date,time,note,transferToWalletId:undefined,transferToAmount:undefined});
 };
 const dateLabel=new Date(date+'T00:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit'});
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="modal entry-calculator">
   <div className="calculator-header">
    <div className="calculator-title"><span>{initial?'แก้ไขรายการ':'บันทึกรายการใหม่'}</span><button type="button" onClick={onClose}><X size={19}/></button></div>
    <div className="type-tabs">{(['expense','income','transfer'] as Kind[]).map(k=><button type="button" className={type===k?'active':''} onClick={()=>{setType(k);setCategoryOpen(false);if(k==='transfer'&&(!transferToWalletId||transferToWalletId===walletId))setTransferToWalletId(wallets.find(w=>w.id!==walletId)?.id||'')}} key={k}>{k==='expense'?'รายจ่าย':k==='income'?'รายรับ':'โอนเงิน'}</button>)}</div>
   </div>

   <div className="calculator-display">
    <div className="calculator-tools">
     <div className={`entry-wallet-accordion calculator-wallet-picker ${walletAccordionOpen?'expanded':''}`}>
      <button type="button" className="capsule-option" onClick={()=>setWalletAccordionOpen(v=>!v)}><WalletIconView name={selectedWallet?.icon} size={17}/><span className="entry-wallet-selected-text"><b>{selectedWallet?.name||'เลือกกระเป๋า'}</b><small>{selectedWallet?`${walletBalance(selectedWallet)<0?"-":""}${fmt(walletBalance(selectedWallet),selectedWallet.currency)}`:""}</small></span><ChevronDown size={15}/></button>
      {walletAccordionOpen&&<div className="entry-wallet-options">{wallets.map(w=><button type="button" key={w.id} className={`entry-wallet-option ${walletId===w.id?'active':''}`} onClick={()=>{setWalletId(w.id);setWalletAccordionOpen(false)}}><span className="entry-wallet-option-main"><WalletIconView name={w.icon} size={19}/><span className="entry-wallet-option-text"><b>{w.name}</b><small>{walletBalance(w)<0?"-":""}{fmt(walletBalance(w),w.currency)}</small></span></span>{walletId===w.id&&<Check size={16}/>}</button>)}</div>}
     </div>
     <span className="calculator-currency">{selectedWallet?.currency||'THB'}</span>
    </div>
    <div className="calculator-number">{displayAmount||'0'}<small>{selectedWallet?.currency==='CNY'?'¥':'฿'}</small></div>
   </div>


   {type==='transfer'?<div className="transfer-fields">
    <div className="transfer-wallet-row">
     <div className="transfer-wallet-field">
      <small>กระเป๋าต้นทาง</small>
      <div className={`entry-wallet-accordion ${transferAccordionOpen==='source'?'expanded':''}`}>
       <button type="button" className="capsule-option" onClick={()=>setTransferAccordionOpen(v=>v==='source'?null:'source')}><WalletIconView name={selectedWallet?.icon} size={17}/><span className="entry-wallet-selected-text"><b>{selectedWallet?.name||'เลือกกระเป๋า'}</b><small>{selectedWallet?`${walletBalance(selectedWallet)<0?"-":""}${fmt(walletBalance(selectedWallet),selectedWallet.currency)}`:""}</small></span><ChevronDown size={15}/></button>
       {transferAccordionOpen==='source'&&<div className="entry-wallet-options">{wallets.map(w=><button type="button" key={w.id} className={`entry-wallet-option ${walletId===w.id?'active':''}`} onClick={()=>{setWalletId(w.id);if(w.id===transferToWalletId)setTransferToWalletId(wallets.find(x=>x.id!==w.id)?.id||'');setTransferAccordionOpen(null)}}><span className="entry-wallet-option-main"><WalletIconView name={w.icon} size={19}/><span className="entry-wallet-option-text"><b>{w.name}</b><small>{walletBalance(w)<0?"-":""}{fmt(walletBalance(w),w.currency)}</small></span></span>{walletId===w.id&&<Check size={16}/>}</button>)}</div>}
      </div>
     </div>
     <ArrowLeftRight className="transfer-arrow"/>
     <div className="transfer-wallet-field">
      <small>กระเป๋าปลายทาง</small>
      <div className={`entry-wallet-accordion ${transferAccordionOpen==='target'?'expanded':''}`}>
       <button type="button" className="capsule-option" onClick={()=>setTransferAccordionOpen(v=>v==='target'?null:'target')}><WalletIconView name={wallets.find(w=>w.id===transferToWalletId)?.icon} size={17}/><span className="entry-wallet-selected-text"><b>{wallets.find(w=>w.id===transferToWalletId)?.name||'เลือกกระเป๋า'}</b><small>{(()=>{const w=wallets.find(w=>w.id===transferToWalletId);return w?`${walletBalance(w)<0?"-":""}${fmt(walletBalance(w),w.currency)}`:""})()}</small></span><ChevronDown size={15}/></button>
       {transferAccordionOpen==='target'&&<div className="entry-wallet-options">{wallets.filter(w=>w.id!==walletId).map(w=><button type="button" key={w.id} className={`entry-wallet-option ${transferToWalletId===w.id?'active':''}`} onClick={()=>{setTransferToWalletId(w.id);setTransferAccordionOpen(null)}}><span className="entry-wallet-option-main"><WalletIconView name={w.icon} size={19}/><span className="entry-wallet-option-text"><b>{w.name}</b><small>{walletBalance(w)<0?"-":""}{fmt(walletBalance(w),w.currency)}</small></span></span>{transferToWalletId===w.id&&<Check size={16}/>}</button>)}</div>}
      </div>
     </div>
    </div>
    {wallets.find(w=>w.id===transferToWalletId)?.currency!==selectedWallet?.currency&&<label className="transfer-target-amount"><small>จำนวนเงินที่ได้รับ ({wallets.find(w=>w.id===transferToWalletId)?.currency||'—'})</small><input type="number" min="0" step="0.01" inputMode="decimal" value={transferToAmount} onChange={e=>setTransferToAmount(e.target.value)} placeholder="กรอกยอดเงินปลายทาง"/></label>}
    {wallets.length<2&&<p className="transfer-warning">ต้องมีกระเป๋าอย่างน้อย 2 ใบ จึงจะโอนเงินได้</p>}
   </div>:<div className="calculator-category-section">
    <div className="calculator-section-label">หมวดหมู่</div>
    <div className="category-grid">{cats.map(({name,Icon})=><button type="button" className={category===name?'picked':''} onClick={()=>{setCategory(name);if(!titleEdited)setTitle(name)}} key={name}><Icon/><span>{name}</span></button>)}</div>
   </div>}
   <div className="calculator-bottom-tools">
    <div className="entry-title-accordion">
     <button type="button" className="capsule-option" onClick={()=>{setTitleDraft(title);setTitleOpen(true)}}>
      <span>{title||'ชื่อรายการ'}</span>
      <ChevronDown size={15}/>
     </button>
    </div>
    <div className="phase5-date-picker entry-date-picker">
     <button type="button" className="phase5-date-trigger" onClick={()=>{
      setDateCalendarMonth(date.slice(0,7));
      setDateOpen(v=>!v);
     }}>
      <CalendarDays size={17}/>
      <span>{dateLabel} · {time}</span>
      <ChevronDown size={16}/>
     </button>
     {dateOpen&&<div className="entry-date-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setDateOpen(false)}}>
      <div className="phase5-calendar entry-date-modal" onMouseDown={e=>e.stopPropagation()}>
       <button type="button" className="entry-date-close" aria-label="ปิดปฏิทิน" onClick={()=>setDateOpen(false)}>×</button>
      <div className="entry-calendar-month-head">
       <div className="month-tabs-year">
        <button type="button" aria-label="ปีก่อน" onClick={()=>{
         const [y,m]=dateCalendarMonth.split('-').map(Number);
         setDateCalendarMonth(`${y-1}-${String(m).padStart(2,'0')}`);
        }}><ChevronLeft size={16}/></button>
        <strong>{Number(dateCalendarMonth.slice(0,4))+543}</strong>
        <button type="button" aria-label="ปีถัดไป" onClick={()=>{
         const [y,m]=dateCalendarMonth.split('-').map(Number);
         setDateCalendarMonth(`${y+1}-${String(m).padStart(2,'0')}`);
        }}><ChevronRight size={16}/></button>
       </div>
       <div className="month-tabs entry-calendar-month-tabs">
        {Array.from({length:12},(_,i)=>{
         const v=`${dateCalendarMonth.slice(0,4)}-${String(i+1).padStart(2,'0')}`;
         const label=new Intl.DateTimeFormat('th-TH',{month:'short'}).format(new Date(Number(dateCalendarMonth.slice(0,4)),i,1));
         return <button type="button" key={v} className={dateCalendarMonth===v?'active':''} onClick={()=>setDateCalendarMonth(v)}>{label}</button>;
        })}
       </div>
      </div>
      <div className="phase5-calendar-grid">
       {['จ','อ','พ','พฤ','ศ','ส','อา'].map((d,i)=><span className="phase5-calendar-weekday" key={i}>{d}</span>)}
       {(()=>{
        const [y,m]=dateCalendarMonth.split('-').map(Number);
        const offset=(new Date(y,m-1,1).getDay()+6)%7;
        const days=new Date(y,m,0).getDate();
        const count=Math.ceil((offset+days)/7)*7;
        return Array.from({length:count},(_,i)=>{
         const day=i-offset+1;
         if(day<1||day>days)return <span className="phase5-calendar-blank" key={`entry-blank-${i}`}/>;
         const value=`${y}-${String(m).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
         return <button type="button" key={value} className={`phase5-calendar-day ${date===value?'selected':''} ${today()===value?'today':''}`} onClick={()=>{
          setDate(value);
          setDateOpen(false);
         }}>{day}</button>;
        });
       })()}
      </div>
      <div className="entry-time-picker">
       <label>เลือกเวลา</label>
       <div className="custom-time-picker">
        <div className="custom-time-unit" onTouchStart={e=>{e.currentTarget.dataset.touchY=String(e.touches[0].clientY)}} onTouchEnd={e=>{
         const start=Number(e.currentTarget.dataset.touchY);
         const delta=start-e.changedTouches[0].clientY;
         if(Math.abs(delta)<20)return;
         setTime(prev=>{
          const [h,m]=(prev||'00:00').split(':').map(Number);
          return `${String((h+(delta>0?1:23))%24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
         });
        }}>
         <button type="button" aria-label="ลดชั่วโมง" onClick={()=>setTime(prev=>{
          const [h,m]=(prev||'00:00').split(':').map(Number);
          return `${String((h+23)%24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
         })}>−</button>
         <strong>{(time||'00:00').split(':')[0]}</strong>
         <button type="button" aria-label="เพิ่มชั่วโมง" onClick={()=>setTime(prev=>{
          const [h,m]=(prev||'00:00').split(':').map(Number);
          return `${String((h+1)%24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
         })}>+</button>
        </div>
        <span className="custom-time-colon">:</span>
        <div className="custom-time-unit" onTouchStart={e=>{e.currentTarget.dataset.touchY=String(e.touches[0].clientY)}} onTouchEnd={e=>{
         const start=Number(e.currentTarget.dataset.touchY);
         const delta=start-e.changedTouches[0].clientY;
         if(Math.abs(delta)<20)return;
         setTime(prev=>{
          const [h,m]=(prev||'00:00').split(':').map(Number);
          const next=m+(delta>0?5:55);
          return `${String((h+(next>=60?1:0))%24).padStart(2,'0')}:${String(next%60).padStart(2,'0')}`;
         });
        }}>
         <button type="button" aria-label="ลดนาที" onClick={()=>setTime(prev=>{
          const [h,m]=(prev||'00:00').split(':').map(Number);
          return `${String((h-(m<5?1:0)+24)%24).padStart(2,'0')}:${String((m+55)%60).padStart(2,'0')}`;
         })}>−</button>
         <strong>{(time||'00:00').split(':')[1]}</strong>
         <button type="button" aria-label="เพิ่มนาที" onClick={()=>setTime(prev=>{
          const [h,m]=(prev||'00:00').split(':').map(Number);
          const next=m+5;
          return `${String((h+(next>=60?1:0))%24).padStart(2,'0')}:${String(next%60).padStart(2,'0')}`;
         })}>+</button>
        </div>
       </div>
       <button type="button" className="custom-time-confirm" onClick={()=>setDateOpen(false)}>ยืนยันเวลา</button>
      </div>
      </div>
     </div>}
    </div>
    <button type="button" className="capsule-option" onClick={()=>{setNoteDraft(note);setNoteOpen(true)}}><ClipboardList size={17}/><span>บันทึกช่วยจำ{note?' ✓':''}</span><ChevronDown size={15}/></button>
   </div>

   <div className="calculator-keypad">
    <button type="button" className="operator-key" onClick={()=>pressKey('=')}><Equal/></button>
    <button type="button" className="operator-key" onClick={()=>pressKey('DEL')}><Delete/></button>
    <button type="button" className="calculator-save" onClick={submit}>บันทึกรายการ</button>
    {['7','8','9','+','4','5','6','-','1','2','3','*','.','0','C','/'].map((key,i)=><button type="button" key={key} className={['+','-','*','/','C'].includes(key)?'operator-key':''} onClick={()=>pressKey(key)}>{key==='*'?'×':key==='/'?'÷':key}</button>)}
   </div>
   {titleOpen&&<div className="delete-confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setTitleOpen(false)}}>
    <section className="delete-confirm-modal entry-editor-modal" role="dialog" aria-modal="true" aria-labelledby="entry-title-modal-heading">
     <div className="delete-confirm-icon entry-editor-icon"><ClipboardList size={23}/></div>
     <h2 id="entry-title-modal-heading">แก้ไขชื่อรายการ</h2>
     <p>ตั้งชื่อรายการตามที่ต้องการ</p>
     <textarea className="entry-editor-textarea" rows={4} autoFocus value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} placeholder="กรอกชื่อรายการ..."/>
     <div className="delete-confirm-actions">
      <button type="button" className="delete-cancel-btn" onClick={()=>setTitleOpen(false)}>ยกเลิก</button>
      <button type="button" className="entry-editor-save-btn" onClick={()=>{setTitle(titleDraft.trim()||category);setTitleEdited(true);setTitleOpen(false)}}>บันทึก</button>
     </div>
    </section>
   </div>}

   {noteOpen&&<div className="delete-confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setNoteOpen(false)}}>
    <section className="delete-confirm-modal entry-editor-modal" role="dialog" aria-modal="true" aria-labelledby="entry-note-modal-heading">
     <div className="delete-confirm-icon entry-editor-icon"><ClipboardList size={23}/></div>
     <h2 id="entry-note-modal-heading">บันทึกช่วยจำ</h2>
     <p>เพิ่มรายละเอียดสำหรับรายการนี้</p>
     <textarea className="entry-editor-textarea" rows={4} autoFocus value={noteDraft} onChange={e=>setNoteDraft(e.target.value)} placeholder="เพิ่มบันทึกช่วยจำ..."/>
     <div className="delete-confirm-actions">
      <button type="button" className="delete-cancel-btn" onClick={()=>setNoteOpen(false)}>ยกเลิก</button>
      <button type="button" className="entry-editor-save-btn" onClick={()=>{setNote(noteDraft);setNoteOpen(false)}}>บันทึก</button>
     </div>
    </section>
   </div>}
  </section>
 </div>;
}