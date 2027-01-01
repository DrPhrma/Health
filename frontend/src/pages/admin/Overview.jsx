import { useEffect, useState } from 'react'
import { Activity, ArrowUpRight, FileText, HeartPulse, Plus, Users } from 'lucide-react'
import { api } from '../../api/client'
import { Alert, Loading, PageTitle } from '../../components/Primitives'

export default function Overview({go}){
 const [data,setData]=useState(null);const [error,setError]=useState('')
 useEffect(()=>{
 const refresh=()=>api('/api/admin/overview').then(setData).catch(e=>setError(e.message))
 refresh()
 const timer=window.setInterval(refresh,10000)
 window.addEventListener('focus',refresh)
 return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}
},[])
 if(error)return <Alert>{error}</Alert>
 if(!data)return <Loading label="Loading patient records overview…"/>
 const s=data.stats
 const cards=[['Total patients',s.total_patients,Users,'blue'],['Active profiles',s.active_patients,Activity,'teal'],['Health forms submitted',s.intake_submissions,HeartPulse,'violet'],['Medical records',s.total_records,FileText,'amber']]
 const tones={blue:'bg-blue-50 text-brand',teal:'bg-teal-50 text-teal-700',violet:'bg-violet-50 text-violet-700',amber:'bg-amber-50 text-amber-700'}
 const actions=[['Open patient register','Review general and health information','patients',Users],['Add a patient','Create a patient account for intake','patients',Plus],['Review medical records','Manage diagnoses, treatment and reports','patients',FileText]]
 return <>
  <PageTitle eyebrow="PATIENT RECORDS OVERVIEW" title="Patient information at a glance." description="Review submitted patient profiles and the diagnosis and treatment records maintained by the hospital." action={<button className="btn-primary" onClick={()=>go('patients')}><Plus size={16}/> Open patient register</button>}/>
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label,value,Icon,tone])=><div key={label} className="surface p-5"><div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-400">{label}</span><span className={`rounded-xl p-2.5 ${tones[tone]}`}><Icon size={18}/></span></div><div className="mt-4 text-3xl font-black tracking-tight">{value??0}</div><div className="mt-1 text-[10px] text-slate-400">Current system total</div></div>)}</div>
  <section className="surface mt-6 grid gap-5 p-5 xl:grid-cols-[1.25fr_.75fr]">
   <div><div className="kicker">REGISTRATION TREND</div><h3 className="mt-1 font-extrabold">New patient registrations</h3><p className="mt-1 text-xs text-slate-500">Monthly registrations over the last six months.</p>
    <div className="mt-5 grid grid-cols-6 items-end gap-3" style={{minHeight:'150px'}}>{(data.registrations_by_month||[]).map(item=>{const max=Math.max(1,...(data.registrations_by_month||[]).map(x=>x.count));return <div key={item.month} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-[10px] font-bold text-slate-500">{item.count}</span><div className="w-full rounded-t-lg bg-brand/90" style={{height:`${Math.max(6,item.count/max*100)}px`,minHeight:'6px',maxHeight:'105px'}}/><span className="text-[9px] font-semibold text-slate-400">{new Date(item.month+'-01T00:00:00').toLocaleDateString(undefined,{month:'short'})}</span></div>})}</div>
   </div>
   <div><div className="kicker">RECORD BREAKDOWN</div><h3 className="mt-1 font-extrabold">Clinical entries</h3><div className="mt-6 space-y-5">{[['Diagnoses',s.diagnosis_records??0,'bg-blue-500'],['Treatments',s.treatment_records??0,'bg-emerald-500']].map(([label,value,color])=><div key={label}><div className="mb-2 flex justify-between text-xs"><span className="font-semibold text-slate-500">{label}</span><strong>{value}</strong></div><div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{width:`${Math.max(0,Math.min(100,value/Math.max(1,s.total_records)*100))}%`}}/></div></div>)}</div><div className="mt-5 text-[10px] text-slate-400">Counts exclude archived records.</div></div>
  </section>
  <div className="mt-6 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
   <section className="surface p-5"><div className="flex items-center justify-between"><div><div className="kicker">PATIENT INFORMATION</div><h3 className="mt-1 font-extrabold">Profile completion</h3></div><button className="btn-secondary !px-3 !py-2 text-xs" onClick={()=>go('patients')}>Patient records <ArrowUpRight size={14}/></button></div>
    <div className="mt-7 space-y-5">{[['Registered patients',s.total_patients,s.total_patients],['Active patient profiles',s.active_patients,s.total_patients],['Submitted health forms',s.intake_submissions,s.total_patients]].map(([label,value,max])=><div key={label}><div className="mb-2 flex justify-between text-xs"><span className="font-semibold text-slate-600">{label}</span><span className="font-black">{value}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{width:`${max?Math.min(100,value/max*100):0}%`}}/></div></div>)}</div>
    <div className="mt-7 rounded-xl bg-[#f4f8fe] p-4 text-xs leading-5 text-slate-500">Patient-entered conditions are self-reported. The hospital should maintain confirmed diagnoses and treatment notes as separate records and approve which entries patients can view.</div>
   </section>
   <section className="surface p-5"><div className="kicker">QUICK ACTIONS</div><h3 className="mt-1 font-extrabold">Patient records</h3><div className="mt-4 space-y-2">{actions.map(([title,sub,tab,Icon])=><button key={title} onClick={()=>go(tab)} className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left transition hover:border-blue-100 hover:bg-blue-50/50"><span className="rounded-xl bg-brand-soft p-2.5 text-brand"><Icon size={17}/></span><span className="min-w-0 flex-1"><span className="block text-xs font-bold">{title}</span><span className="mt-1 block text-[10px] text-slate-400">{sub}</span></span><ArrowUpRight size={15} className="text-slate-300"/></button>)}</div>
    <div className="mt-6 border-t border-slate-100 pt-4"><div className="flex items-center justify-between"><span className="text-xs font-bold">Diagnoses recorded</span><span className="text-xl font-black">{s.diagnosis_records??0}</span></div><div className="mt-1 text-[10px] text-slate-400">Entries in the diagnosis record type</div><div className="mt-4 flex items-center justify-between"><span className="text-xs font-bold">Treatment entries</span><span className="text-xl font-black">{s.treatment_records??0}</span></div></div>
   </section>
  </div>
  <div className="mt-6 grid gap-5 xl:grid-cols-2">
   <section className="surface p-5"><div className="flex items-center justify-between"><h3 className="font-extrabold">Recently registered patients</h3><button className="text-xs font-bold text-brand" onClick={()=>go('patients')}>View register</button></div>{data.recent_patients.map(p=><div key={p.id} className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0"><div><div className="text-xs font-bold">{p.full_name}</div><div className="mt-1 font-mono text-[10px] text-slate-400">{p.uhid}</div></div><div className="text-[10px] text-slate-400">{new Date(p.created_at).toLocaleDateString()}</div></div>)}{!data.recent_patients.length&&<div className="py-6 text-xs text-slate-400">No patients have registered yet.</div>}</section>
   <section className="surface p-5"><h3 className="font-extrabold">Recent activity</h3>{data.recent_activity.map(a=><div key={a.id} className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0"><div><div className="text-xs font-bold">{a.action.replaceAll('_',' ')}</div><div className="mt-1 text-[10px] text-slate-400">{a.entity_type}</div></div><div className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleString()}</div></div>)}{!data.recent_activity.length&&<div className="py-6 text-xs text-slate-400">No activity has been recorded yet.</div>}</section>
  </div>
 </>
}
