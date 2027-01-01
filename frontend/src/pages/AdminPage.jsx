import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, CalendarDays, ClipboardList, KeyRound, LayoutDashboard,
  LogOut, ShieldCheck, Stethoscope, Users, Building2
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import Overview from './admin/Overview'
import Patients from './admin/Patients'
import Appointments from './admin/Appointments'
import Directory from './admin/Directory'
import Audit from './admin/Audit'
import PasswordDialog from '../components/PasswordDialog'
import ThemeToggle from '../components/ThemeToggle'

const groups = [
  { label: 'Command centre', items: [['overview', 'Overview', LayoutDashboard]] },
  { label: 'Patient services', items: [['patients', 'Patient register', Users], ['appointments', 'Appointments', CalendarDays]] },
  { label: 'Hospital setup', items: [['directory', 'Doctors & departments', Stethoscope]] },
  { label: 'Governance', items: [['audit', 'Activity & audit', ClipboardList]] }
]
const allItems = groups.flatMap(group => group.items)
const initials = name => (name || 'Admin').trim().split(/\\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()

export default function AdminPage() {
  const [tab, setTab] = useState('overview')
  const [showPassword, setShowPassword] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const demoMode = localStorage.getItem('northstar-demo') === '1'
  const active = allItems.find(item => item[0] === tab) || allItems[0]
  const page = {
    overview: <Overview go={setTab} />,
    patients: <Patients />,
    appointments: <Appointments />,
    directory: <Directory />,
    audit: <Audit />
  }[tab]

  async function signOut() {
    try { await logout() } finally { navigate('/') }
  }

  return <div className="admin-shell min-h-screen">
    <aside className="admin-sidebar no-print">
      <Link to="/" className="admin-brand">
        <span className="admin-brand-mark"><Activity size={21} strokeWidth={2.5}/></span>
        <span className="min-w-0">
          <strong className="block truncate">Northstar</strong>
          <small className="block">HOSPITAL MANAGEMENT</small>
        </span>
      </Link>

      <div className="admin-side-caption">WORKSPACE</div>
      <nav className="mt-3 space-y-5">
        {groups.map(group => <section key={group.label}>
          <div className="admin-nav-label">{group.label}</div>
          <div className="mt-2 space-y-1">
            {group.items.map(([id, label, Icon]) => <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={`admin-nav-link ${tab === id ? 'active' : ''}`}>
              <Icon size={17}/><span>{label}</span>
              {tab === id && <span className="admin-nav-dot"/>}
            </button>)}
          </div>
        </section>)}
      </nav>

      <div className="admin-side-bottom">
        <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.65)]"/>
          {demoMode ? 'Preview environment' : 'Administrator session'}
        </div>
        <div className="mt-2 truncate text-xs text-slate-300">{user?.email}</div>
        <div className="mt-1 text-[10px] leading-4 text-slate-500">Patient records · Scheduling · Hospital directory</div>
        <button onClick={signOut} className="mt-4 flex w-full items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-xs font-bold text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white">
          <LogOut size={14}/> Sign out
        </button>
      </div>
    </aside>

    <div className="admin-main lg:pl-[276px]">
      <header className="admin-topbar no-print">
        <div className="flex min-w-0 items-center gap-3">
          <div className="admin-topbar-icon"><ShieldCheck size={18}/></div>
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold">Hospital operations</div>
            <div className="mt-0.5 truncate text-[10px] text-slate-400">{active[1]} · Northstar workspace</div>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className={`admin-environment hidden sm:inline-flex ${demoMode ? 'preview' : 'live'}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current"/>{demoMode ? 'LOCAL DEMO' : 'CONNECTED'}
          </span>
          <ThemeToggle/>
          <div className="hidden text-right md:block">
            <div className="max-w-[170px] truncate text-xs font-bold">{user?.full_name || 'Administrator'}</div>
            <div className="text-[10px] text-slate-400">Super administrator</div>
          </div>
          <div className="admin-avatar">{initials(user?.full_name)}</div>
          <button onClick={() => setShowPassword(true)} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-brand dark:hover:bg-slate-800" title="Change password" aria-label="Change password"><KeyRound size={17}/></button>
        </div>
      </header>

      <div className="admin-mobile-nav no-print lg:hidden">
        {allItems.map(([id, label, Icon]) => <button key={id} type="button" onClick={() => setTab(id)} className={tab === id ? 'active' : ''}>
          <Icon size={15}/><span>{label}</span>
        </button>)}
      </div>

      <main className="mx-auto max-w-[1500px] p-4 sm:p-6 xl:p-8">
        {page}
        <footer className="no-print mt-10 border-t border-slate-200/70 pt-5 text-center text-[10px] text-slate-400 dark:border-slate-800">
          Northstar Hospital Portal · Management workspace · Administrative actions are logged
        </footer>
      </main>
    </div>
    {showPassword && <PasswordDialog onClose={() => setShowPassword(false)}/>}
  </div>
}
