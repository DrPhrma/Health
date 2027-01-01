import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, ClipboardList, KeyRound, LayoutDashboard, LogOut, Plus, Users } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import Overview from './admin/Overview'
import Patients from './admin/Patients'
import Audit from './admin/Audit'
import PasswordDialog from '../components/PasswordDialog'
import ThemeToggle from '../components/ThemeToggle'

const items=[['overview','Overview',LayoutDashboard],['patients','Patient records',Users],['audit','Activity log',ClipboardList]]
export default function AdminPage(){
 const [tab,setTab]=useState('overview');const [showPassword,setShowPassword]=useState(false);const {user,logout}=useAuth();const navigate=useNavigate()
 async function signOut(){await logout();navigate('/')}
 const page={overview:<Overview go={setTab}/>,patients:<Patients/>,audit:<Audit/>}[tab]
 return <div className="app-shell min-h-screen bg-[#f4f7fb]">
  <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col bg-[#142b4b] px-4 py-5 text-white lg:flex">
   <Link to="/" className="mb-10 flex items-center gap-3 px-2"><span className="rounded-xl bg-blue-600 p-2.5"><Activity size={20}/></span><span><span className="block text-sm font-extrabold">Northstar Hospital</span><span className="block text-[9px] font-bold uppercase tracking-[.17em] text-blue-200/60">Patient records console</span></span></Link>
   <div className="px-3 text-[9px] font-black uppercase tracking-[.2em] text-blue-200/40">WORKSPACE</div><nav className="mt-3 space-y-1">{items.map(([id,label,Icon])=><button key={id} className={`sidebar-link ${tab===id?'active':''}`} onClick={()=>setTab(id)}><Icon size={17}/>{label}</button>)}</nav>
   <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400"/><span className="text-[11px] font-bold">Administrator session</span></div><div className="mt-2 truncate text-xs text-blue-100/60">{user.email}</div><div className="mt-3 text-[10px] leading-4 text-blue-100/50">Patient information and hospital-maintained records.</div><button onClick={signOut} className="mt-4 flex w-full items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-blue-100 hover:bg-white/10"><LogOut size={14}/> Sign out</button></div>
  </aside>
  <div className="lg:pl-[250px]">
   <header className="app-header no-print sticky top-0 z-20 flex h-[70px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8"><div><div className="text-xs font-extrabold">Patient records workspace</div><div className="mt-1 text-[10px] text-slate-400">Patient information · Diagnosis · Treatment history</div></div><div className="flex items-center gap-3"><ThemeToggle/><div className="hidden text-right sm:block"><div className="text-xs font-bold">Hospital Administrator</div><div className="text-[10px] text-slate-400">Super administrator</div></div><div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#193a65] text-xs font-black text-white">AD</div><button onClick={()=>setShowPassword(true)} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100" title="Change password"><KeyRound size={17}/></button><button onClick={signOut} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 lg:hidden"><LogOut size={17}/></button></div></header>
   <div className="no-print flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">{items.map(([id,label,Icon])=><button key={id} onClick={()=>setTab(id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold ${tab===id?'bg-brand-soft text-brand':'text-slate-500'}`}><Icon size={15}/>{label}</button>)}</div>
   <main className="mx-auto max-w-[1440px] p-5 md:p-8">{page}</main><footer className="no-print px-8 pb-7 text-center text-[10px] text-slate-400">Northstar Hospital Portal · Administrative changes are recorded in the activity log.</footer>
  </div>
  {showPassword&&<PasswordDialog onClose={()=>setShowPassword(false)}/>}
 </div>
}
