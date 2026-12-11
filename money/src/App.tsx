import { useEffect, useMemo, useState } from 'react';
import {Plus, X, CalendarDays, ChevronLeft, ChevronRight, Wallet, ArrowLeftRight, List, ChartNoAxesCombined, Pencil, Trash2, Search, Grid2X2, Utensils, Bus, House, ShoppingBag, BookOpen, Smartphone, HeartPulse, BriefcaseBusiness, Gift, Banknote, Coffee, Shirt, MoreHorizontal, Check, ChevronDown, Tag, ClipboardList, Delete, Equal} from 'lucide-react';

type Currency='CNY'|'THB'; type Kind='income'|'expense'|'transfer';
type Wallet={id:string;name:string;currency:Currency;openingBalance:number;note?:string};
type Entry={id:string;title:string;amount:number;currency:Currency;kind:Kind;category:string;date:string;note?:string;walletId?:string;transferToWalletId?:string;transferToAmount?:number};
type Budget={month:string;currency:Currency;category:string;amount:number};
type AppData={entries:Entry[];opening:Record<Currency,number>;wallets:Wallet[];budgets:Budget[]};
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
 return !!b&&typeof b.month==='string'&&/^\\d{4}-\\d{2}$/.test(b.month)&&(b.currency==='CNY'||b.currency==='THB')&&typeof b.category==='string'&&b.category.length>0&&Number.isFinite(b.amount)&&b.amount>0;
}
function defaultData():AppData{
 return {
  entries:[],
  budgets:[],
  opening:{CNY:0,THB:0},
  wallets:[
   {id:'wallet-cny',name:'กระเป๋า 1',currency:'CNY',openingBalance:0},
   {id:'wallet-thb',name:'กระเป๋า 2',currency:'THB',openingBalance:0}
  ],
 };
}
function load():AppData{
 try{
  const raw=localStorage.getItem(KEY);
  if(!raw)return defaultData();
  const saved=JSON.parse(raw);
  const validOpening=!!saved.opening&&Number.isFinite(saved.opening.CNY)&&saved.opening.CNY>=0&&Number.isFinite(saved.opening.THB)&&saved.opening.THB>=0;
  const validWallets=Array.isArray(saved.wallets)&&saved.wallets.length>0&&saved.wallets.every(validWallet);
  const validEntries=Array.isArray(saved.entries)&&saved.entries.every(validEntry);
  const validBudgets=saved.budgets===undefined||(Array.isArray(saved.budgets)&&saved.budgets.every(validBudget));
  if(!validOpening||!validWallets||!validEntries||!validBudgets){
   try{localStorage.setItem(KEY+'.recovery',raw)}catch{}
   return defaultData();
  }
  const wallets:Wallet[]=saved.wallets;
  const entries:Entry[]=saved.entries.map((e:Entry)=>({
   ...e,
   walletId:e.walletId||wallets.find(w=>w.currency===e.currency)?.id||wallets[0].id
  }));
  return {entries,opening:saved.opening,wallets,budgets:saved.budgets||[]};
 }catch{
  try{
   const raw=localStorage.getItem(KEY);
   if(raw)localStorage.setItem(KEY+'.recovery',raw);
  }catch{}
  return defaultData();
 }
}
const monthLabel=(ym:string)=>{const [y,m]=ym.split('-').map(Number);return new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric'}).format(new Date(y,m-1,1))};
export default function App(){
 const [data,setData]=useState<AppData>(load);
 const [backupMessage,setBackupMessage]=useState('');
 const [hasRecovery,setHasRecovery]=useState(()=>{
  try{return !!localStorage.getItem(KEY+'.recovery')}catch{return false}
 });const [deleteEntryId,setDeleteEntryId]=useState<string|null>(null);const [currency,setCurrency]=useState<Currency>('CNY');const [month,setMonth]=useState(today().slice(0,7));const [selected,setSelected]=useState(today());const [page,setPage]=useState<'calendar'|'list'|'report'>('calendar');const [modal,setModal]=useState(false);const [kind,setKind]=useState<Kind>('expense');const [editing,setEditing]=useState<Entry|null>(null);const [query,setQuery]=useState('');const [monthPickerOpen,setMonthPickerOpen]=useState(false);const [currencyPickerOpen,setCurrencyPickerOpen]=useState(false);const [totalCurrency,setTotalCurrency]=useState<Currency>('THB');const [totalCurrencyPickerOpen,setTotalCurrencyPickerOpen]=useState(false);
 const [walletDrawerOpen,setWalletDrawerOpen]=useState(false);
 const [walletDraftCurrency,setWalletDraftCurrency]=useState<Currency>('CNY');
 const [walletName,setWalletName]=useState('');
 const [walletOpeningBalance,setWalletOpeningBalance]=useState('0');
 const [walletNote,setWalletNote]=useState('');
 const [walletDetailId,setWalletDetailId]=useState<string|null>(null);
 const [walletDetailMonth,setWalletDetailMonth]=useState(today().slice(0,7));
 const [walletEditMode,setWalletEditMode]=useState(false);
 const [storageMessage,setStorageMessage]=useState('');
 const [budgetCategory,setBudgetCategory]=useState(categoryMap.expense[0].name);
 const [budgetAccordionOpen,setBudgetAccordionOpen]=useState(false);
 const [budgetAmount,setBudgetAmount]=useState('');
 useEffect(()=>{
  try{
   localStorage.setItem(KEY,JSON.stringify(data));
   setStorageMessage('');
  }catch{
   setStorageMessage('บันทึกข้อมูลไม่สำเร็จ พื้นที่จัดเก็บอาจเต็ม กรุณาสำรองข้อมูล');
  }
 },[data]);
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
  setWalletDrawerOpen(true);
 };
 const saveWallet=()=>{
  const name=walletName.trim();
  const amount=Number(walletOpeningBalance);
  if(!name){alert('กรุณากรอกชื่อกระเป๋า');return}
  if(!Number.isFinite(amount)||amount<0){alert('กรุณากรอกจำนวนเงินเริ่มต้นให้ถูกต้อง');return}
  setData(d=>({...d,wallets:[...d.wallets,{id:crypto.randomUUID(),name,currency:walletDraftCurrency,openingBalance:amount,note:walletNote.trim()}]}));
  setWalletDrawerOpen(false);
 };
 const openWalletDetail=(wallet:Wallet)=>{
  setWalletDetailId(wallet.id);
  setWalletDetailMonth(today().slice(0,7));
  setWalletEditMode(false);
  setWalletName(wallet.name);
  setWalletOpeningBalance(String(wallet.openingBalance));
  setWalletNote(wallet.note||'');
 };
 const saveWalletEdit=()=>{
  const name=walletName.trim();
  const amount=Number(walletOpeningBalance);
  if(!walletDetailId)return;
  if(!name){alert('กรุณากรอกชื่อกระเป๋า');return}
  if(!Number.isFinite(amount)||amount<0){alert('กรุณากรอกจำนวนเงินเริ่มต้นให้ถูกต้อง');return}
  setData(d=>({...d,wallets:d.wallets.map(w=>w.id===walletDetailId?{...w,name,openingBalance:amount,note:walletNote.trim()}:w)}));
  setWalletEditMode(false);
 };
 const deleteWallet=()=>{
  if(!walletDetailId)return;
  if(!confirm('ลบกระเป๋านี้หรือไม่? รายการโอนที่เกี่ยวข้องจะถูกลบด้วย'))return;
  setData(d=>({...d,wallets:d.wallets.filter(w=>w.id!==walletDetailId),entries:d.entries.filter(e=>e.kind!=='transfer'||(e.walletId!==walletDetailId&&e.transferToWalletId!==walletDetailId)).map(e=>e.walletId===walletDetailId?{...e,walletId:undefined}:e)}));
  setWalletDetailId(null);
  setWalletEditMode(false);
 };
 const save=(e:Entry)=>{setData(d=>({...d,entries:editing?d.entries.map(x=>x.id===e.id?e:x):[e,...d.entries]}));setModal(false);setEditing(null)};
 const remove=(id:string)=>setDeleteEntryId(id);
 const saveBudget=()=>{
  const amount=Number(budgetAmount);
  if(!Number.isFinite(amount)||amount<=0){alert('กรุณากรอกงบประมาณมากกว่า 0');return}
  setData(d=>{
   const existing=d.budgets.filter(b=>!(b.month===month&&b.currency===currency&&b.category===budgetCategory));
   return {...d,budgets:[...existing,{month,currency,category:budgetCategory,amount}]};
  });
  setBudgetAmount('');
 };
 const removeBudget=(category:string)=>{
  if(!confirm(`ลบงบประมาณหมวด${category}ของเดือนนี้หรือไม่?`))return;
  setData(d=>({...d,budgets:d.budgets.filter(b=>!(b.month===month&&b.currency===currency&&b.category===category))}));
 };
 const exportRecovery=()=>{
  try{
   const raw=localStorage.getItem(KEY+'.recovery');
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
   if(!validWallets||!validEntries||!validOpening||!validBudgets)throw new Error('รูปแบบข้อมูลไม่ถูกต้อง');
   if(!window.confirm('การนำเข้าจะเขียนทับข้อมูลปัจจุบันทั้งหมด\\nต้องการดำเนินการต่อหรือไม่?'))return;
   setData({entries:backup.entries,opening:backup.opening,wallets:backup.wallets,budgets:backup.budgets||[]});
   setBackupMessage('นำเข้าข้อมูลสำเร็จ');
  }catch{
   window.alert('ไม่สามารถนำเข้าไฟล์นี้ได้ กรุณาเลือกไฟล์สำรองข้อมูลของ Mali Money');
   setBackupMessage('นำเข้าข้อมูลไม่สำเร็จ');
  }finally{
   event.target.value='';
  }
 };
 const changeMonth=(step:number)=>{const [y,m]=month.split('-').map(Number);const d=new Date(y,m-1+step,1);const v=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;setMonth(v);setSelected(v+'-01')};
 const dayTotals=(day:number)=>{const date=`${month}-${String(day).padStart(2,'0')}`;const es=entries.filter(e=>e.date===date);return {income:es.filter(e=>e.kind==='income').reduce((s,e)=>s+e.amount,0),expense:es.filter(e=>e.kind==='expense').reduce((s,e)=>s+e.amount,0)}};
 return <div className="app">

  <nav className="tabs"><button className={page==='calendar'?'chosen':''} onClick={()=>setPage('calendar')}>ภาพรวม</button><button className={page==='list'?'chosen':''} onClick={()=>setPage('list')}>ธุรกรรม</button><button className={page==='report'?'chosen':''} onClick={()=>setPage('report')}>สรุปผล</button></nav>
  {storageMessage&&<div role="alert" className="storage-warning">{storageMessage}</div>}
  <main className="page-wrap">
   <section className="month-head month-tabs-head">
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
      <span className="wallet-item-icon"><Wallet size={17}/></span>
      <b className="wallet-item-name">{w.name}</b>
      <strong>{fmt(walletBalance(w),w.currency)}</strong>
      <small>{w.currency==='CNY'?'หยวนจีน':'บาทไทย'}</small>
     </button>)}
     <button className="wallet-add" onClick={()=>addWallet(totalCurrency)}><Plus size={22}/><span>เพิ่มกระเป๋า {totalCurrency==='CNY'?'หยวน':'บาท'}</span></button>
    </div>
    </section>

<section className="entries-section"><div className="section-title transaction-capsule"><div><h2>ทั้งหมด</h2><small>ธุรกรรมล่าสุด</small></div><span>{visible.length} รายการ</span></div><EntryList entries={visible} currency={currency} wallets={data.wallets} onEdit={e=>openAdd(e.kind,e)} onDelete={remove}/></section></>}
   {page==='list'&&<TransactionPage entries={entries} currency={currency} wallets={data.wallets} month={month} onEdit={e=>openAdd(e.kind,e)} onDelete={remove}/> }
   {page==='report'&&<section className="report">
    <div className="report-total">
     <small>ยอดสุทธิเดือนนี้</small>
     <strong className={income-expense>=0?'income':'expense'}>{income-expense<0?'-':'+'}{fmt(income-expense,currency)}</strong>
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
   </section>}
   {page==='report'&&<section className="budget-section">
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
   {page==='report'&&<section className="data-management">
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
  <div className="fab-wrap"><button className="fab" onClick={()=>openAdd('expense')} aria-label="เพิ่มรายการ"><Plus/></button></div>
  {walletDrawerOpen&&<div className="wallet-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setWalletDrawerOpen(false)}}>
   <section className="wallet-drawer">
    <div className="wallet-drawer-handle"><span/></div>
    <div className="modal-head">
     <div><h2>เพิ่มกระเป๋า{walletDraftCurrency==='CNY'?'เงินหยวน':'เงินบาท'}</h2><small className="wallet-drawer-subtitle">กรอกรายละเอียดกระเป๋าใหม่</small></div>
     <button onClick={()=>setWalletDrawerOpen(false)} aria-label="ปิด"><X/></button>
    </div>
    <label className="field-label">ชื่อกระเป๋า</label>
    <input className="text-field" value={walletName} onChange={e=>setWalletName(e.target.value)} placeholder="เช่น เงินเก็บ, เงินใช้ประจำวัน"/>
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
     <label className="field-label">จำนวนเงินเริ่มต้น ({selectedWallet.currency})</label>
     <div className="amount-field"><span>{selectedWallet.currency==='CNY'?'¥':'฿'}</span><input inputMode="decimal" value={walletOpeningBalance} onChange={e=>setWalletOpeningBalance(e.target.value.replace(/[^0-9.]/g,''))}/></div>
     <label className="field-label">บันทึกช่วยจำ</label>
     <textarea className="text-field wallet-note" value={walletNote} onChange={e=>setWalletNote(e.target.value)} placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"/>
     <div className="wallet-detail-edit-actions">
      <button type="button" className="wallet-detail-cancel" onClick={()=>{setWalletName(selectedWallet.name);setWalletOpeningBalance(String(selectedWallet.openingBalance));setWalletNote(selectedWallet.note||'');setWalletEditMode(false)}}>ยกเลิก</button>
      <button type="button" className="save-btn" onClick={saveWalletEdit}><Check size={18}/> บันทึกการแก้ไข</button>
     </div>
     <button type="button" className="wallet-detail-delete" onClick={deleteWallet}><Trash2 size={16}/> ลบกระเป๋านี้</button>
    </div>:<>
     <div className="wallet-detail-balance">
      <small>ยอดคงเหลือปัจจุบัน</small>
      <strong>{fmt(walletBalance(selectedWallet),selectedWallet.currency)}</strong>
      <span>{selectedWallet.currency==='CNY'?'หยวนจีน':'บาทไทย'}</span>
     </div>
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
  {modal&&<EntryModal currency={currency} wallets={data.wallets} initial={editing} kind={kind} onClose={()=>{setModal(false);setEditing(null)}} onSave={save}/>}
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
    <div className="entry-text"><b>โอน {from?.name||'กระเป๋าต้นทาง'} → {to?.name||'กระเป๋าปลายทาง'}</b><small>โอนเงิน · {new Date(e.date+'T00:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short'})}</small></div>
    <strong className="neutral">{sign}{fmt(amount,shownCurrency||currency)}</strong>
    {activeEntryId===e.id&&actions}
   </article>;
  }
  const CategoryIcon=categoryMap[e.kind].find(item=>item.name===e.category)?.Icon||MoreHorizontal;
  return <article className={`entry ${activeEntryId===e.id?'entry-expanded':''}`} key={e.id} onClick={toggle}>
   <span className={`entry-symbol ${e.kind}`}><CategoryIcon/></span>
   <div className="entry-text"><b>{e.title||e.category}</b><small>{e.category} · {wallets.find(w=>w.id===e.walletId)?.name||'ไม่ระบุกระเป๋า'} · {new Date(e.date+'T00:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short'})}</small></div>
   <strong className={e.kind==='income'?'income':'expense'}>{e.kind==='income'?'+':'-'}{fmt(e.amount,currency)}</strong>
   {activeEntryId===e.id&&actions}
  </article>;
 })}</div>;
}

function TransactionPage({entries,currency,wallets,month,onEdit,onDelete}:{entries:Entry[];currency:Currency;wallets:Wallet[];month:string;onEdit:(e:Entry)=>void;onDelete:(id:string)=>void}){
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

function EntryModal({currency,wallets,initial,kind,onClose,onSave}:{currency:Currency;wallets:Wallet[];initial:Entry|null;kind:Kind;onClose:()=>void;onSave:(e:Entry)=>void}){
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

  const preventGesture=(event:Event)=>event.preventDefault();
  const preventMultiTouch=(event:TouchEvent)=>{if(event.touches.length>1)event.preventDefault()};
  document.addEventListener('gesturestart',preventGesture,{passive:false});
  document.addEventListener('gesturechange',preventGesture,{passive:false});
  document.addEventListener('gestureend',preventGesture,{passive:false});
  document.addEventListener('touchmove',preventMultiTouch,{passive:false});

  return ()=>{
   body.style.overflow=oldBody.overflow;
   body.style.touchAction=oldBody.touchAction;
   body.style.overscrollBehavior=oldBody.overscrollBehavior;
   html.style.overflow=oldHtml.overflow;
   html.style.touchAction=oldHtml.touchAction;
   html.style.overscrollBehavior=oldHtml.overscrollBehavior;
   document.removeEventListener('gesturestart',preventGesture);
   document.removeEventListener('gesturechange',preventGesture);
   document.removeEventListener('gestureend',preventGesture);
   document.removeEventListener('touchmove',preventMultiTouch);
  };
 },[]);
 const initialWalletId=initial?.walletId||wallets.find(w=>w.currency===currency)?.id||wallets[0]?.id||'';
 const [walletId,setWalletId]=useState(initialWalletId);
 const initialTargetId=initial?.transferToWalletId||wallets.find(w=>w.id!==initialWalletId)?.id||'';
 const [transferToWalletId,setTransferToWalletId]=useState(initialTargetId);
 const [transferToAmount,setTransferToAmount]=useState(initial?.transferToAmount?String(initial.transferToAmount):'');
 const [walletAccordionOpen,setWalletAccordionOpen]=useState(false);
 const [transferAccordionOpen,setTransferAccordionOpen]=useState<'source'|'target'|null>(null);
 const selectedWallet=wallets.find(w=>w.id===walletId)||wallets[0];
 const [type,setType]=useState<Kind>(initial?.kind||kind);
 const [amount,setAmount]=useState(initial?String(initial.amount):'');
 const [date,setDate]=useState(initial?.date||today());
 const [note,setNote]=useState(initial?.note||'');
 const [noteOpen,setNoteOpen]=useState(Boolean(initial?.note));
 const [dateOpen,setDateOpen]=useState(false);
 const [categoryOpen,setCategoryOpen]=useState(false);
 const [expression,setExpression]=useState('');
 const [showResult,setShowResult]=useState(false);
 const cats=categoryMap[type];
 const [category,setCategory]=useState(initial?.category||categoryMap[kind][0]?.name||'');
 useEffect(()=>{if(type!=='transfer'&&!cats.some(c=>c.name===category))setCategory(cats[0]?.name||'')},[type]);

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
   if(!target||target.id===selectedWallet.id){alert('กรุณาเลือกกระเป๋าปลายทางที่แตกต่างจากต้นทาง');return}
   const sameCurrency=target.currency===selectedWallet.currency;
   const targetAmount=sameCurrency?n:Number(transferToAmount);
   if(!sameCurrency&&(!Number.isFinite(targetAmount)||targetAmount<=0)){alert('กรุณากรอกจำนวนเงินที่จะได้รับ');return}
   onSave({id:initial?.id||crypto.randomUUID(),title:'โอนเงิน',amount:n,currency:selectedWallet.currency,walletId:selectedWallet.id,kind:'transfer',category:'โอนเงิน',transferToWalletId:target.id,transferToAmount:targetAmount,date,note});
   return;
  }
  onSave({id:initial?.id||crypto.randomUUID(),title:category,amount:n,currency:selectedWallet.currency,walletId:selectedWallet.id,kind:type,category,date,note,transferToWalletId:undefined,transferToAmount:undefined});
 };
 const dateLabel=new Date(date+'T00:00:00').toLocaleString('th-TH',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'});
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="modal entry-calculator">
   <div className="calculator-header">
    <div className="calculator-title"><span>{initial?'แก้ไขรายการ':'บันทึกรายการใหม่'}</span><button type="button" onClick={onClose}><X size={19}/></button></div>
    <div className="type-tabs">{(['expense','income','transfer'] as Kind[]).map(k=><button type="button" className={type===k?'active':''} onClick={()=>{setType(k);setCategoryOpen(false);if(k==='transfer'&&(!transferToWalletId||transferToWalletId===walletId))setTransferToWalletId(wallets.find(w=>w.id!==walletId)?.id||'')}} key={k}>{k==='expense'?'รายจ่าย':k==='income'?'รายรับ':'โอนเงิน'}</button>)}</div>
   </div>

   <div className="calculator-display">
    <div className="calculator-tools">
     <span className="calculator-currency">{selectedWallet?.currency||currency}</span>
    </div>
    <div className="calculator-number">{displayAmount||'0'}<small>{selectedWallet?.currency==='CNY'?'¥':'฿'}</small></div>
   </div>

   <div className="calculator-options">
    <div className={`entry-wallet-accordion ${walletAccordionOpen?'expanded':''}`}>
     <button type="button" className="capsule-option" onClick={()=>setWalletAccordionOpen(v=>!v)}><Wallet size={17}/><span>{selectedWallet?.name||'เลือกกระเป๋า'}</span><ChevronDown size={15}/></button>
     {walletAccordionOpen&&<div className="entry-wallet-options">{wallets.map(w=><button type="button" key={w.id} className={`entry-wallet-option ${walletId===w.id?'active':''}`} onClick={()=>{setWalletId(w.id);setWalletAccordionOpen(false)}}><span><Wallet size={16}/><b>{w.name}</b></span><small>{w.currency}</small>{walletId===w.id&&<Check size={16}/>}</button>)}</div>}
    </div>
    <div className="calculator-popover-wrap">
     <button type="button" className="capsule-option" onClick={()=>setDateOpen(v=>!v)}><CalendarDays size={17}/><span>{dateLabel}</span><ChevronDown size={15}/></button>
     {dateOpen&&<div className="calculator-popover"><input type="date" value={date} onChange={e=>setDate(e.target.value)}/><button type="button" onClick={()=>setDateOpen(false)}>ตกลง</button></div>}
    </div>
    <button type="button" className="capsule-option" onClick={()=>setNoteOpen(v=>!v)}><ClipboardList size={17}/><span>บันทึกช่วยจำ{note?' ✓':''}</span><ChevronDown size={15}/></button>
   </div>
   {type==='transfer'?<div className="transfer-fields">
    <div className="transfer-wallet-row">
     <div className="transfer-wallet-field">
      <small>กระเป๋าต้นทาง</small>
      <div className={`entry-wallet-accordion ${transferAccordionOpen==='source'?'expanded':''}`}>
       <button type="button" className="capsule-option" onClick={()=>setTransferAccordionOpen(v=>v==='source'?null:'source')}><Wallet size={17}/><span>{selectedWallet?.name||'เลือกกระเป๋า'}</span><ChevronDown size={15}/></button>
       {transferAccordionOpen==='source'&&<div className="entry-wallet-options">{wallets.map(w=><button type="button" key={w.id} className={`entry-wallet-option ${walletId===w.id?'active':''}`} onClick={()=>{setWalletId(w.id);if(w.id===transferToWalletId)setTransferToWalletId(wallets.find(x=>x.id!==w.id)?.id||'');setTransferAccordionOpen(null)}}><span><Wallet size={16}/><b>{w.name}</b></span><small>{w.currency}</small>{walletId===w.id&&<Check size={16}/>}</button>)}</div>}
      </div>
     </div>
     <ArrowLeftRight className="transfer-arrow"/>
     <div className="transfer-wallet-field">
      <small>กระเป๋าปลายทาง</small>
      <div className={`entry-wallet-accordion ${transferAccordionOpen==='target'?'expanded':''}`}>
       <button type="button" className="capsule-option" onClick={()=>setTransferAccordionOpen(v=>v==='target'?null:'target')}><Wallet size={17}/><span>{wallets.find(w=>w.id===transferToWalletId)?.name||'เลือกกระเป๋า'}</span><ChevronDown size={15}/></button>
       {transferAccordionOpen==='target'&&<div className="entry-wallet-options">{wallets.filter(w=>w.id!==walletId).map(w=><button type="button" key={w.id} className={`entry-wallet-option ${transferToWalletId===w.id?'active':''}`} onClick={()=>{setTransferToWalletId(w.id);setTransferAccordionOpen(null)}}><span><Wallet size={16}/><b>{w.name}</b></span><small>{w.currency}</small>{transferToWalletId===w.id&&<Check size={16}/>}</button>)}</div>}
      </div>
     </div>
    </div>
    {wallets.find(w=>w.id===transferToWalletId)?.currency!==selectedWallet?.currency&&<label className="transfer-target-amount"><small>จำนวนเงินที่ได้รับ ({wallets.find(w=>w.id===transferToWalletId)?.currency||'—'})</small><input type="number" min="0" step="0.01" inputMode="decimal" value={transferToAmount} onChange={e=>setTransferToAmount(e.target.value)} placeholder="กรอกยอดเงินปลายทาง"/></label>}
    {wallets.length<2&&<p className="transfer-warning">ต้องมีกระเป๋าอย่างน้อย 2 ใบ จึงจะโอนเงินได้</p>}
   </div>:<div className="calculator-category-section">
    <div className="calculator-section-label">หมวดหมู่</div>
    <div className="category-grid">{cats.map(({name,Icon})=><button type="button" className={category===name?'picked':''} onClick={()=>setCategory(name)} key={name}><Icon/><span>{name}</span></button>)}</div>
   </div>}
   {noteOpen&&<textarea className="calculator-note" value={note} onChange={e=>setNote(e.target.value)} placeholder="เพิ่มบันทึกช่วยจำ..."/>}

   <div className="calculator-keypad">
    <button type="button" className="operator-key" onClick={()=>pressKey('=')}><Equal/></button>
    <button type="button" className="operator-key" onClick={()=>pressKey('DEL')}><Delete/></button>
    <button type="button" className="calculator-save" onClick={submit}>บันทึกรายการ</button>
    {['7','8','9','+','4','5','6','-','1','2','3','*','.','0','C','/'].map((key,i)=><button type="button" key={key} className={['+','-','*','/','C'].includes(key)?'operator-key':''} onClick={()=>pressKey(key)}>{key==='*'?'×':key==='/'?'÷':key}</button>)}
   </div>
  </section>
 </div>;
}