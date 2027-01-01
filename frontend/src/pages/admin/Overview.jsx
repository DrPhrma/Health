import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowUpRight, CalendarClock, CalendarDays, CheckCircle2,
  ClipboardCheck, FileText, RefreshCw, Stethoscope, Users, Building2,
  UserRoundPlus, AlertCircle, Clock3
} from 'lucide-react'
import { api } from '../../api/client'
import { Alert, Loading, PageTitle } from '../../components/Primitives'

const closedStatuses = new Set(['cancelled', 'completed', 'no_show'])
const dateLabel = value => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—'
const timeLabel = value => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'

export default function Overview({ go }) {
  const [bundle, setBundle] = useState(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)
  const refreshLock = useRef(false)

  async function refresh(silent = false) {
    if (refreshLock.current) return
    refreshLock.current = true
    if (!silent) setRefreshing(true)
    try {
      const [overview, appointments, doctors, departments] = await Promise.all([
        api('/api/admin/overview'),
        api('/api/admin/appointments'),
        api('/api/admin/doctors'),
        api('/api/admin/departments')
      ])
      setBundle({ overview, appointments, doctors, departments })
      setError('')
      setLastUpdated(new Date())
    } catch (e) {
      setError(e.message || 'Unable to load the hospital overview.')
    } finally {
      refreshLock.current = false
      setRefreshing(false)
    }
  }

  useEffect(() => {
    refresh()
    const timer = window.setInterval(() => refresh(true), 30000)
    const onFocus = () => refresh(true)
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [])

  const metrics = useMemo(() => {
    if (!bundle) return null
    const now = new Date()
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const endWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)
    const activeAppointments = bundle.appointments.filter(item => !closedStatuses.has(item.status))
    const upcoming = activeAppointments
      .filter(item => new Date(item.starts_at) >= now)
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
    const today = activeAppointments.filter(item => {
      const d = new Date(item.starts_at)
      return d >= startToday && d < endToday
    })
    const nextSevenDays = activeAppointments.filter(item => {
      const d = new Date(item.starts_at)
      return d >= startToday && d < endWeek
    })
    const activePatients = bundle.overview.stats.active_patients ?? 0
    const pendingIntake = bundle.overview.stats.pending_intake ??
      Math.max(0, activePatients - (bundle.overview.stats.active_intake_submissions ?? bundle.overview.stats.intake_submissions ?? 0))
    const activeDoctors = bundle.doctors.filter(item => item.is_active)
    const activeDepartments = bundle.departments.filter(item => item.is_active)
    const week = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(startToday)
      day.setDate(day.getDate() + index)
      const count = activeAppointments.filter(item => {
        const d = new Date(item.starts_at)
        return d >= day && d < new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
      }).length
      return { day, count }
    })
    return { now, upcoming, today, nextSevenDays, activePatients, pendingIntake, activeDoctors, activeDepartments, week }
  }, [bundle, lastUpdated])

  if (!bundle && error) return <Alert>{error}</Alert>
  if (!bundle) return <Loading label="Preparing hospital operations overview…"/>

  const { overview, appointments } = bundle
  const stats = overview.stats
  const registrationRows = overview.registrations_by_month || []
  const registrationMax = Math.max(1, ...registrationRows.map(item => item.count || 0))
  const appointmentMax = Math.max(1, ...metrics.week.map(item => item.count))
  const nextAppointments = metrics.upcoming.slice(0, 5)
  const completion = metrics.activePatients ? Math.round(((metrics.activePatients - metrics.pendingIntake) / metrics.activePatients) * 100) : 0

  const kpis = [
    { label: 'Registered patients', value: stats.total_patients ?? 0, note: `${stats.active_patients ?? 0} active profiles`, icon: Users, tone: 'blue' },
    { label: 'Awaiting intake', value: metrics.pendingIntake, note: 'Active profiles not yet submitted', icon: ClipboardCheck, tone: 'amber' },
    { label: 'Appointments · 7 days', value: metrics.nextSevenDays.length, note: `${metrics.today.length} scheduled today`, icon: CalendarDays, tone: 'teal' },
    { label: 'Hospital records', value: stats.total_records ?? 0, note: `${stats.diagnosis_records ?? 0} diagnoses · ${stats.treatment_records ?? 0} treatments`, icon: FileText, tone: 'violet' }
  ]
  const tones = {
    blue: 'admin-kpi-icon blue',
    amber: 'admin-kpi-icon amber',
    teal: 'admin-kpi-icon teal',
    violet: 'admin-kpi-icon violet'
  }

  return <>
    <div className="admin-hero mb-6">
      <div className="relative z-10 max-w-2xl">
        <div className="flex flex-wrap items-center gap-2">
          <span className="admin-hero-eyebrow"><Activity size={12}/> OPERATIONS OVERVIEW</span>
          <span className="admin-hero-live"><span/> LIVE SNAPSHOT</span>
        </div>
        <h1 className="mt-4 text-2xl font-black tracking-tight text-white sm:text-3xl">Good day. Here's your hospital at a glance.</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100/70">A joined-up view of patient registration, scheduling, medical records and day-to-day administration.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className="admin-hero-button" onClick={() => go('patients')}><Users size={15}/> Open patient register <ArrowUpRight size={14}/></button>
          <button className="admin-hero-ghost" onClick={() => go('appointments')}><CalendarClock size={15}/> Manage appointments</button>
        </div>
      </div>
      <div className="admin-hero-orbit orbit-one"/><div className="admin-hero-orbit orbit-two"/>
      <div className="admin-hero-stamp"><div className="text-[9px] font-extrabold uppercase tracking-[.2em] text-blue-100/60">TODAY</div><div className="mt-1 text-2xl font-black text-white">{metrics.now.toLocaleDateString(undefined, { day: '2-digit' })}</div><div className="text-[10px] font-bold text-blue-100/65">{metrics.now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div></div>
    </div>

    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
      <div><div className="kicker">MANAGEMENT SNAPSHOT</div><div className="mt-1 text-sm font-extrabold">The numbers that matter</div></div>
      <div className="flex items-center gap-2 text-[10px] text-slate-400">
        {lastUpdated && <span>Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
        <button onClick={() => refresh()} disabled={refreshing} className="admin-refresh"><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''}/> Refresh</button>
      </div>
    </div>
    {error && <div className="mb-4"><Alert>{error} · Showing the last successful snapshot.</Alert></div>}

    <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      {kpis.map(({ label, value, note, icon: Icon, tone }) => <article key={label} className="admin-kpi">
        <div className="flex items-start justify-between gap-3"><span className="text-xs font-bold text-slate-400">{label}</span><span className={tones[tone]}><Icon size={18}/></span></div>
        <div className="mt-4 flex items-end justify-between gap-2"><strong className="text-3xl font-black tracking-tight tabular-nums">{value}</strong><span className="pb-1 text-right text-[10px] text-slate-400">{tone === 'teal' ? 'Next 7 days' : 'Current total'}</span></div>
        <div className="mt-2 text-[10px] text-slate-500">{note}</div>
      </article>)}
    </div>

    <div className="mt-5 grid gap-5 2xl:grid-cols-[1.35fr_.65fr]">
      <section className="admin-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><div className="kicker">REGISTRATION MOMENTUM</div><h2 className="admin-panel-title">Patient registrations</h2><p className="mt-1 text-xs text-slate-400">Monthly registrations over the last six months.</p></div>
          <div className="rounded-xl bg-blue-50 px-3 py-2 text-right dark:bg-blue-950/40"><div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Total patients</div><div className="text-lg font-black text-brand">{stats.total_patients ?? 0}</div></div>
        </div>
        <div className="admin-chart mt-6">
          {registrationRows.map(item => <div key={item.month} className="admin-chart-col">
            <strong>{item.count}</strong>
            <div className="admin-chart-track"><div className="admin-chart-bar" style={{ height: `${Math.max(7, (item.count / registrationMax) * 126)}px` }}/></div>
            <span>{new Date(item.month + '-01T00:00:00').toLocaleDateString(undefined, { month: 'short' })}</span>
          </div>)}
        </div>
        <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-[10px] text-slate-400 dark:border-slate-800"><span className="h-2 w-2 rounded-full bg-brand"/>{registrationRows.reduce((sum, item) => sum + (item.count || 0), 0)} registrations in the displayed period</div>
      </section>

      <section className="admin-panel">
        <div className="kicker">RECORD MIX</div><h2 className="admin-panel-title">Hospital-maintained entries</h2><p className="mt-1 text-xs text-slate-400">Breakdown of non-archived clinical records.</p>
        <div className="mt-7 space-y-6">
          {[
            ['Diagnoses', stats.diagnosis_records ?? 0, 'blue'],
            ['Treatments', stats.treatment_records ?? 0, 'teal'],
            ['Other records', Math.max(0, (stats.total_records ?? 0) - (stats.diagnosis_records ?? 0) - (stats.treatment_records ?? 0)), 'violet']
          ].map(([label, value, tone]) => <div key={label}>
            <div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold text-slate-500">{label}</span><strong className="tabular-nums">{value}</strong></div>
            <div className="admin-progress"><span className={tone} style={{ width: `${stats.total_records ? Math.min(100, value / stats.total_records * 100) : 0}%` }}/></div>
          </div>)}
        </div>
        <div className="mt-7 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-500 dark:bg-slate-900">Patient-entered health information remains separate from hospital-maintained records.</div>
      </section>
    </div>

    <div className="mt-5 grid gap-5 2xl:grid-cols-[1.1fr_.9fr]">
      <section className="admin-panel">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="kicker">SCHEDULING DESK</div><h2 className="admin-panel-title">Upcoming appointments</h2><p className="mt-1 text-xs text-slate-400">The next scheduled visits across the hospital.</p></div><button onClick={() => go('appointments')} className="admin-inline-link">Full schedule <ArrowUpRight size={14}/></button></div>
        {nextAppointments.length ? <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {nextAppointments.map(item => <div key={item.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="admin-date-tile"><strong>{new Date(item.starts_at).toLocaleDateString(undefined, { day: '2-digit' })}</strong><span>{new Date(item.starts_at).toLocaleDateString(undefined, { month: 'short' })}</span></div>
            <div className="min-w-0 flex-1"><div className="truncate text-xs font-extrabold">{item.patient_name || 'Patient'}</div><div className="mt-1 truncate text-[10px] text-slate-400">{item.doctor || 'Unassigned'} · {item.department || 'Unassigned'}</div></div>
            <div className="text-right"><div className="text-xs font-bold">{timeLabel(item.starts_at)}</div><span className={`admin-status-pill ${item.status === 'confirmed' ? 'confirmed' : 'scheduled'}`}>{String(item.status).replaceAll('_', ' ')}</span></div>
          </div>)}
        </div> : <div className="admin-empty mt-4"><CalendarDays size={22}/><strong>No upcoming appointments</strong><span>New bookings will appear here when scheduled.</span></div>}
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between"><span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Next 7 days</span><span className="text-xs font-black">{metrics.nextSevenDays.length} visits</span></div>
          <div className="grid grid-cols-7 gap-2">{metrics.week.map(({ day, count }) => <div className="text-center" key={day.toISOString()}><div className="admin-week-bar"><span style={{ height: `${Math.max(4, count / appointmentMax * 42)}px` }}/></div><div className="mt-2 text-[9px] font-bold text-slate-400">{day.toLocaleDateString(undefined, { weekday: 'short' })}</div><div className="mt-0.5 text-[10px] font-black">{count}</div></div>)}</div>
        </div>
      </section>

      <section className="admin-panel">
        <div className="kicker">HOSPITAL READINESS</div><h2 className="admin-panel-title">People & services</h2><p className="mt-1 text-xs text-slate-400">A quick view of the active directory and patient onboarding.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <MiniStat icon={Stethoscope} label="Active doctors" value={metrics.activeDoctors.length}/>
          <MiniStat icon={Building2} label="Departments" value={metrics.activeDepartments.length}/>
          <MiniStat icon={Users} label="Active patients" value={metrics.activePatients}/>
          <MiniStat icon={CalendarClock} label="Today’s visits" value={metrics.today.length}/>
        </div>
        <div className="mt-5 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300"><AlertCircle size={15}/> Intake follow-up</div>
          <div className="mt-2 flex items-end justify-between gap-3"><div><div className="text-2xl font-black text-amber-900 dark:text-amber-200">{metrics.pendingIntake}</div><p className="mt-1 text-[10px] leading-5 text-amber-800/75 dark:text-amber-200/65">Active profiles awaiting patient intake submission.</p></div><button onClick={() => go('patients')} className="rounded-xl bg-white px-3 py-2 text-[10px] font-extrabold text-amber-800 shadow-sm dark:bg-slate-900 dark:text-amber-200">Review <ArrowUpRight size={12} className="ml-1 inline"/></button></div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/50"><div className="h-full rounded-full bg-amber-500" style={{ width: `${completion}%` }}/></div><div className="mt-1.5 text-right text-[9px] font-bold text-amber-800/65 dark:text-amber-200/60">{completion}% of active profiles submitted</div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => go('directory')} className="admin-action-link"><Stethoscope size={15}/> Manage directory</button>
          <button onClick={() => go('audit')} className="admin-action-link"><ShieldCheck size={15}/> Review activity</button>
        </div>
      </section>
    </div>

    <div className="mt-5 grid gap-5 2xl:grid-cols-2">
      <section className="admin-panel">
        <div className="flex items-center justify-between"><div><div className="kicker">LATEST REGISTRATIONS</div><h2 className="admin-panel-title">Recently added patients</h2></div><button onClick={() => go('patients')} className="admin-inline-link">Patient register <ArrowUpRight size={14}/></button></div>
        <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">{overview.recent_patients.map(patient => <div key={patient.id} className="flex items-center gap-3 py-3"><div className="admin-person-mark"><Users size={15}/></div><div className="min-w-0 flex-1"><div className="truncate text-xs font-extrabold">{patient.full_name}</div><div className="mt-1 font-mono text-[10px] text-slate-400">{patient.uhid}</div></div><div className="text-right"><div className="text-[10px] font-semibold text-slate-500">{dateLabel(patient.created_at)}</div><span className={`admin-status-pill ${patient.intake_submitted_at ? 'confirmed' : 'pending'}`}>{patient.intake_submitted_at ? 'Intake submitted' : 'Awaiting intake'}</span></div></div>)}
          {!overview.recent_patients.length && <div className="py-8 text-center text-xs text-slate-400">No patient registrations yet.</div>}
        </div>
      </section>
      <section className="admin-panel">
        <div className="flex items-center justify-between"><div><div className="kicker">ACCOUNTABILITY</div><h2 className="admin-panel-title">Recent administrative activity</h2></div><button onClick={() => go('audit')} className="admin-inline-link">Audit log <ArrowUpRight size={14}/></button></div>
        <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">{overview.recent_activity.map(item => <div key={item.id} className="flex items-center gap-3 py-3"><div className="admin-activity-mark"><CheckCircle2 size={14}/></div><div className="min-w-0 flex-1"><div className="truncate text-xs font-bold capitalize">{String(item.action).replaceAll('_', ' ')}</div><div className="mt-1 text-[10px] text-slate-400">{item.entity_type}</div></div><div className="whitespace-nowrap text-[10px] text-slate-400">{dateLabel(item.created_at)}</div></div>)}
          {!overview.recent_activity.length && <div className="py-8 text-center text-xs text-slate-400">No activity has been recorded yet.</div>}
        </div>
      </section>
    </div>
    <div className="mt-5 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-[10px] leading-5 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60"><Clock3 size={14} className="mt-0.5 shrink-0"/> These operational indicators help organise administration. They are not clinical triage, medical advice, or a substitute for a hospital-approved workflow.</div>
  </>
}

function MiniStat({ icon: Icon, label, value }) {
  return <div className="admin-mini-stat"><span><Icon size={15}/></span><div className="mt-2 text-xl font-black tabular-nums">{value}</div><div className="mt-0.5 text-[10px] text-slate-400">{label}</div></div>
}
