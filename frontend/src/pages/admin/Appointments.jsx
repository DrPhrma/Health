import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays, CalendarPlus, Check, Clock3, Download, Pencil, RefreshCw,
  Search, UserRound, UserX, XCircle
} from 'lucide-react'
import { api } from '../../api/client'
import { Alert, Loading, Modal, PageTitle } from '../../components/Primitives'

const initial = { patient_id: '', doctor_id: '', department_id: '', starts_at: '', duration_minutes: 30, appointment_type: 'OPD', notes: '' }
const closed = new Set(['completed', 'cancelled', 'no_show'])
const isToday = value => {
  const date = new Date(value), now = new Date()
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
}
const statusClass = status => status === 'confirmed' || status === 'completed' ? 'confirmed' : status === 'cancelled' || status === 'no_show' ? 'closed' : 'scheduled'

export default function Appointments() {
  const [rows, setRows] = useState([])
  const [patients, setPatients] = useState([])
  const [doctors, setDoctors] = useState([])
  const [departments, setDepartments] = useState([])
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('upcoming')

  async function load(silent = false) {
    if (!silent) setBusy(true)
    try {
      const [appointments, patientRows, doctorRows, departmentRows] = await Promise.all([
        api('/api/admin/appointments'),
        api('/api/admin/patients?status=active'),
        api('/api/admin/doctors'),
        api('/api/admin/departments')
      ])
      setRows(appointments)
      setPatients(patientRows.filter(item => !item.archived))
      setDoctors(doctorRows.filter(item => item.is_active))
      setDepartments(departmentRows.filter(item => item.is_active))
      setError('')
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  useEffect(() => { load() }, [])

  const counts = useMemo(() => {
    const now = new Date()
    const endWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)
    const active = rows.filter(item => !closed.has(item.status))
    return {
      upcoming: active.filter(item => new Date(item.starts_at) >= now).length,
      today: active.filter(item => isToday(item.starts_at)).length,
      completed: rows.filter(item => item.status === 'completed').length,
      attention: rows.filter(item => item.status === 'no_show').length,
      week: active.filter(item => new Date(item.starts_at) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()) && new Date(item.starts_at) < endWeek).length
    }
  }, [rows])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...rows].filter(item => {
      const matches = !q || [item.patient_name, item.doctor, item.department, item.appointment_type, item.id].some(value => String(value ?? '').toLowerCase().includes(q))
      if (!matches) return false
      if (filter === 'upcoming') return !closed.has(item.status) && new Date(item.starts_at) >= new Date()
      if (filter === 'today') return !closed.has(item.status) && isToday(item.starts_at)
      if (filter === 'completed') return item.status === 'completed'
      if (filter === 'attention') return item.status === 'no_show'
      return true
    }).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
  }, [rows, query, filter])

  async function saveAppointment(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        patient_id: Number(form.patient_id),
        doctor_id: form.doctor_id ? Number(form.doctor_id) : null,
        department_id: form.department_id ? Number(form.department_id) : null,
        starts_at: new Date(form.starts_at).toISOString(),
        duration_minutes: Number(form.duration_minutes)
      }
      await api(editingId ? `/api/admin/appointments/${editingId}` : '/api/admin/appointments', {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload)
      })
      setForm(initial)
      setEditingId(null)
      setOpen(false)
      await load(true)
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }

  function editAppointment(item) {
    const date = new Date(item.starts_at)
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    setEditingId(item.id)
    setForm({
      patient_id: String(item.patient_id),
      doctor_id: item.doctor_id ? String(item.doctor_id) : '',
      department_id: item.department_id ? String(item.department_id) : '',
      starts_at: local,
      duration_minutes: item.duration_minutes,
      appointment_type: item.appointment_type,
      notes: item.notes || ''
    })
    setOpen(true)
  }

  async function changeStatus(id, value) {
    setActionId(id)
    setError('')
    try {
      await api(`/api/admin/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: value }) })
      await load(true)
    } catch (e) { setError(e.message) }
    finally { setActionId(null) }
  }

  function exportSchedule() {
    const fields = ['appointment_id', 'patient', 'date', 'time', 'duration_minutes', 'doctor', 'department', 'type', 'status']
    const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"'
    const csv = [fields.join(','), ...visible.map(item => fields.map(field => {
      const date = new Date(item.starts_at)
      const values = {
        appointment_id: item.id, patient: item.patient_name, date: date.toLocaleDateString(),
        time: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        duration_minutes: item.duration_minutes, doctor: item.doctor, department: item.department,
        type: item.appointment_type, status: item.status
      }
      return quote(values[field])
    }).join(','))].join('\\r\\n')
    const blob = new Blob(['\\ufeff', csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'northstar-appointment-schedule.csv'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  if (busy) return <Loading label="Loading appointment register…"/>

  const filters = [
    ['upcoming', 'Upcoming', counts.upcoming],
    ['today', 'Today', counts.today],
    ['all', 'All appointments', rows.length],
    ['completed', 'Completed', counts.completed],
    ['attention', 'No-shows', counts.attention]
  ]

  return <>
    <PageTitle eyebrow="SCHEDULING & COORDINATION" title="Appointments" description="Plan visits, manage the schedule and track appointment outcomes. The server checks for overlapping patient and doctor bookings." action={<button className="btn-primary" onClick={() => { setEditingId(null); setForm(initial); setOpen(true) }}><CalendarPlus size={16}/> Schedule appointment</button>}/>
    {error && <div className="mb-4"><Alert>{error}</Alert></div>}

    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <ScheduleMetric icon={CalendarDays} label="Visits today" value={counts.today} note="Active appointments dated today" tone="blue"/>
      <ScheduleMetric icon={Clock3} label="Upcoming" value={counts.upcoming} note={`${counts.week} in the next 7 days`} tone="teal"/>
      <ScheduleMetric icon={Check} label="Completed" value={counts.completed} note="Marked as completed" tone="violet"/>
      <ScheduleMetric icon={UserX} label="No-shows" value={counts.attention} note="May need administrative follow-up" tone="amber"/>
    </div>

    <section className="admin-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="kicker">VISIT REGISTER</div><h2 className="admin-panel-title">Schedule and appointment status</h2><p className="mt-1 text-xs text-slate-400">Search by patient, doctor, department or appointment reference.</p></div>
        <div className="flex gap-2"><button className="btn-secondary !px-3 !py-2 text-xs" onClick={() => load()}><RefreshCw size={13}/> Refresh</button><button className="btn-secondary !px-3 !py-2 text-xs" onClick={exportSchedule} disabled={!visible.length}><Download size={13}/> Export view</button></div>
      </div>
      <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {filters.map(([key, label, count]) => <button key={key} onClick={() => setFilter(key)} className={`rounded-xl border px-3 py-2 text-[10px] font-extrabold transition ${filter === key ? 'border-blue-200 bg-blue-50 text-brand dark:border-blue-800 dark:bg-blue-950/40' : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{label}<span className="ml-2 opacity-65">{count}</span></button>)}
        </div>
        <div className="relative w-full xl:max-w-xs"><Search size={15} className="absolute left-3 top-3 text-slate-400"/><input className="input pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search appointments…"/></div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[850px] text-left">
          <thead><tr className="border-y border-slate-100 text-[9px] font-extrabold uppercase tracking-[.13em] text-slate-400 dark:border-slate-800"><th className="px-3 py-3">Patient / reference</th><th className="px-3 py-3">Date & time</th><th className="px-3 py-3">Doctor & department</th><th className="px-3 py-3">Visit type</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Actions</th></tr></thead>
          <tbody>
            {visible.map(item => <tr key={item.id} className="table-row text-xs">
              <td className="px-3 py-4"><div className="flex items-center gap-2.5"><span className="admin-person-mark"><UserRound size={15}/></span><div><div className="font-extrabold">{item.patient_name || 'Patient'}</div><div className="mt-1 text-[10px] text-slate-400">Appointment #{item.id}</div></div></div></td>
              <td className="px-3 py-4"><div className="font-bold">{new Date(item.starts_at).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}</div><div className="mt-1 text-[10px] text-slate-400">{new Date(item.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {item.duration_minutes} min</div></td>
              <td className="px-3 py-4"><div className="font-semibold">{item.doctor || 'Unassigned'}</div><div className="mt-1 text-[10px] text-slate-400">{item.department || 'Unassigned'}</div></td>
              <td className="px-3 py-4 text-slate-500">{item.appointment_type || 'Visit'}</td>
              <td className="px-3 py-4"><span className={`admin-status-pill ${statusClass(item.status)}`}>{String(item.status).replaceAll('_', ' ')}</span></td>
              <td className="px-3 py-4"><div className="flex gap-1">
                {!closed.has(item.status) && <>
                  <button disabled={actionId === item.id} className="rounded-lg bg-blue-50 p-2 text-brand disabled:opacity-40 dark:bg-blue-950/40" title="Reschedule" onClick={() => editAppointment(item)}><Pencil size={13}/></button>
                  <button disabled={actionId === item.id} className="rounded-lg bg-emerald-50 p-2 text-emerald-700 disabled:opacity-40 dark:bg-emerald-950/30" title="Mark completed" onClick={() => changeStatus(item.id, 'completed')}><Check size={13}/></button>
                  <button disabled={actionId === item.id} className="rounded-lg bg-amber-50 p-2 text-amber-700 disabled:opacity-40 dark:bg-amber-950/30" title="Mark no-show" onClick={() => changeStatus(item.id, 'no_show')}><UserX size={13}/></button>
                  <button disabled={actionId === item.id} className="rounded-lg bg-rose-50 p-2 text-rose-700 disabled:opacity-40 dark:bg-rose-950/30" title="Cancel appointment" onClick={() => changeStatus(item.id, 'cancelled')}><XCircle size={13}/></button>
                </>}
              </div></td>
            </tr>)}
          </tbody>
        </table>
        {!visible.length && <div className="admin-empty py-12"><CalendarDays size={24}/><strong>No appointments in this view</strong><span>Try another filter, adjust your search or create a new booking.</span></div>}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[10px] text-slate-400 dark:border-slate-800"><span>Showing {visible.length} appointment{visible.length === 1 ? '' : 's'}</span><span>Booking conflict checks are enforced by the API.</span></div>
    </section>

    {open && <Modal title={editingId ? 'Reschedule appointment' : 'Schedule patient appointment'} onClose={() => { setOpen(false); setEditingId(null) }}>
      <form onSubmit={saveAppointment} className="space-y-3">
        <div><label className="label">Patient</label><select required className="input" value={form.patient_id} onChange={e => setForm(p => ({ ...p, patient_id: e.target.value }))}><option value="">Select patient</option>{patients.map(patient => <option key={patient.id} value={patient.id}>{patient.full_name} · {patient.uhid}</option>)}</select></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Department</label><select className="input" value={form.department_id} onChange={e => setForm(p => ({ ...p, department_id: e.target.value }))}><option value="">Unassigned</option>{departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}</select></div><div><label className="label">Doctor</label><select className="input" value={form.doctor_id} onChange={e => setForm(p => ({ ...p, doctor_id: e.target.value }))}><option value="">Unassigned</option>{doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.full_name}</option>)}</select></div></div>
        <div className="grid gap-3 sm:grid-cols-2"><div><label className="label">Date and time</label><input className="input" type="datetime-local" required value={form.starts_at} onChange={e => setForm(p => ({ ...p, starts_at: e.target.value }))}/></div><div><label className="label">Duration (minutes)</label><input className="input" type="number" min="10" max="240" step="5" required value={form.duration_minutes} onChange={e => setForm(p => ({ ...p, duration_minutes: e.target.value }))}/></div></div>
        <div><label className="label">Appointment type</label><select className="input" value={form.appointment_type} onChange={e => setForm(p => ({ ...p, appointment_type: e.target.value }))}><option>OPD</option><option>Follow-up</option><option>Consultation</option><option>Diagnostic visit</option></select></div>
        <div><label className="label">Internal notes</label><textarea className="input min-h-20" maxLength={3000} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}/></div>
        <div className="rounded-xl bg-blue-50 p-3 text-[11px] leading-5 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200"><Clock3 size={14} className="mr-1 inline"/>Overlapping appointments for the same patient or doctor are rejected by the backend.</div>
        <button disabled={saving} className="btn-primary w-full">{saving ? 'Saving…' : editingId ? 'Save new schedule' : 'Create appointment'}</button>
      </form>
    </Modal>}
  </>
}

function ScheduleMetric({ icon: Icon, label, value, note, tone }) {
  return <article className="admin-kpi"><div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-400">{label}</span><span className={`admin-kpi-icon ${tone}`}><Icon size={17}/></span></div><div className="mt-3 text-2xl font-black tabular-nums">{value}</div><div className="mt-1 text-[10px] text-slate-400">{note}</div></article>
}
