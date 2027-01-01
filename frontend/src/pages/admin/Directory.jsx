import { useEffect, useMemo, useState } from 'react'
import { Building2, Clock3, Pencil, Plus, Search, Stethoscope, Tags, UserRound } from 'lucide-react'
import { api } from '../../api/client'
import { Alert, Loading, Modal, PageTitle } from '../../components/Primitives'

const blankDept = { name: '', description: '', visiting_hours: 'By appointment' }
const blankDoctor = { full_name: '', qualification: '', specialty: '', department_id: '', visiting_hours: 'By appointment', bio: '' }

export default function Directory() {
  const [departments, setDepartments] = useState([])
  const [doctors, setDoctors] = useState([])
  const [kind, setKind] = useState('department')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(blankDept)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modal, setModal] = useState(false)
  const [filter, setFilter] = useState('active')
  const [query, setQuery] = useState('')

  async function load() {
    setBusy(true)
    try {
      const [departmentRows, doctorRows] = await Promise.all([api('/api/admin/departments'), api('/api/admin/doctors')])
      setDepartments(departmentRows)
      setDoctors(doctorRows)
      setError('')
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  useEffect(() => { load() }, [])

  const visibleDepartments = useMemo(() => {
    const term = query.trim().toLowerCase()
    return departments.filter(item => (filter === 'all' || (filter === 'active' ? item.is_active : !item.is_active)) &&
      (!term || [item.name, item.description, item.visiting_hours].join(' ').toLowerCase().includes(term)))
  }, [departments, filter, query])
  const visibleDoctors = useMemo(() => {
    const term = query.trim().toLowerCase()
    return doctors.filter(item => (filter === 'all' || (filter === 'active' ? item.is_active : !item.is_active)) &&
      (!term || [item.full_name, item.qualification, item.specialty, item.department, item.visiting_hours].join(' ').toLowerCase().includes(term)))
  }, [doctors, filter, query])

  function openCreate(type) {
    setKind(type); setEditing(null)
    setForm(type === 'department' ? { ...blankDept } : { ...blankDoctor })
    setModal(true)
  }
  function openEdit(type, item) {
    setKind(type); setEditing(item.id)
    setForm(type === 'department'
      ? { name: item.name, description: item.description || '', visiting_hours: item.visiting_hours || '' }
      : { full_name: item.full_name, qualification: item.qualification || '', specialty: item.specialty || '', department_id: item.department_id || '', visiting_hours: item.visiting_hours || '', bio: item.bio || '' })
    setModal(true)
  }
  async function save(event) {
    event.preventDefault()
    setSaving(true); setError('')
    try {
      const body = { ...form }
      if (kind === 'doctor') body.department_id = body.department_id ? Number(body.department_id) : null
      await api(`/api/admin/${kind === 'department' ? 'departments' : 'doctors'}${editing ? `/${editing}` : ''}`, {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body)
      })
      setModal(false); setEditing(null); await load()
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }
  async function archive(type, id) {
    if (!window.confirm(`Archive this ${type}? Existing appointment and record references will be retained.`)) return
    setError('')
    try { await api(`/api/admin/${type === 'department' ? 'departments' : 'doctors'}/${id}/archive`, { method: 'POST' }); await load() }
    catch (e) { setError(e.message) }
  }

  if (busy) return <Loading label="Loading hospital directory…"/>

  const activeDepartments = departments.filter(item => item.is_active).length
  const activeDoctors = doctors.filter(item => item.is_active).length
  const archived = departments.length + doctors.length - activeDepartments - activeDoctors
  const filterOptions = [['active', 'Active'], ['archived', 'Archived'], ['all', 'All records']]

  return <>
    <PageTitle eyebrow="HOSPITAL DIRECTORY & SERVICE SETUP" title="Doctors and departments" description="Maintain the hospital’s service directory, clinician profiles and visiting-hour information. Archived entries remain linked to historical references." action={<div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={() => openCreate('department')}><Plus size={15}/> Department</button><button className="btn-primary" onClick={() => openCreate('doctor')}><Plus size={15}/> Doctor profile</button></div>}/>
    {error && <div className="mb-4"><Alert>{error}</Alert></div>}

    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      <DirectoryMetric icon={Building2} label="Active departments" value={activeDepartments} tone="blue"/>
      <DirectoryMetric icon={Stethoscope} label="Active doctor profiles" value={activeDoctors} tone="teal"/>
      <DirectoryMetric icon={Tags} label="Archived entries" value={archived} tone="amber"/>
    </div>

    <section className="admin-panel">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div><div className="kicker">DIRECTORY MANAGEMENT</div><h2 className="admin-panel-title">Hospital services and clinicians</h2><p className="mt-1 text-xs text-slate-400">Update service descriptions, specialties and public visiting-hour information.</p></div>
        <div className="flex flex-wrap gap-1.5">
          {filterOptions.map(([key, label]) => <button key={key} onClick={() => setFilter(key)} className={`rounded-xl border px-3 py-2 text-[10px] font-extrabold ${filter === key ? 'border-blue-200 bg-blue-50 text-brand dark:border-blue-800 dark:bg-blue-950/40' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-300'}`}>{label}</button>)}
        </div>
      </div>
      <div className="relative mt-4 max-w-md"><Search size={15} className="absolute left-3 top-3 text-slate-400"/><input className="input pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, specialty, service or hours…"/></div>
    </section>

    <div className="mt-5 grid items-start gap-5 2xl:grid-cols-2">
      <section className="admin-panel">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><span className="admin-kpi-icon blue"><Building2 size={17}/></span><div><h2 className="text-sm font-extrabold">Departments</h2><p className="text-[10px] text-slate-400">{visibleDepartments.length} matching entries</p></div></div><button className="btn-secondary !px-3 !py-2 text-xs" onClick={() => openCreate('department')}><Plus size={13}/> Add</button></div>
        <div className="mt-4 space-y-2">
          {visibleDepartments.map(item => <article key={item.id} className="rounded-2xl border border-slate-100 p-4 transition hover:border-blue-100 dark:border-slate-800 dark:hover:border-slate-700">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-xs font-extrabold">{item.name}</h3><span className={`admin-status-pill ${item.is_active ? 'confirmed' : 'closed'}`}>{item.is_active ? 'Active' : 'Archived'}</span></div><p className="mt-2 text-[11px] leading-5 text-slate-500">{item.description || 'No department description has been added.'}</p><div className="mt-3 flex items-center gap-2 text-[10px] text-slate-400"><Clock3 size={13}/>{item.visiting_hours || 'Hours not specified'}</div></div><div className="flex shrink-0 gap-1"><button className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openEdit('department', item)} title="Edit department"><Pencil size={14}/></button>{item.is_active && <button className="rounded-lg px-2 text-xs font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30" onClick={() => archive('department', item.id)} title="Archive department">×</button>}</div></div>
          </article>)}
          {!visibleDepartments.length && <DirectoryEmpty label="No departments match this view."/>}
        </div>
      </section>

      <section className="admin-panel">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><span className="admin-kpi-icon teal"><Stethoscope size={17}/></span><div><h2 className="text-sm font-extrabold">Doctor profiles</h2><p className="text-[10px] text-slate-400">{visibleDoctors.length} matching profiles</p></div></div><button className="btn-secondary !px-3 !py-2 text-xs" onClick={() => openCreate('doctor')}><Plus size={13}/> Add</button></div>
        <div className="mt-4 space-y-2">
          {visibleDoctors.map(item => <article key={item.id} className="rounded-2xl border border-slate-100 p-4 transition hover:border-blue-100 dark:border-slate-800 dark:hover:border-slate-700">
            <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 gap-3"><span className="admin-person-mark"><UserRound size={16}/></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-xs font-extrabold">{item.full_name}</h3><span className={`admin-status-pill ${item.is_active ? 'confirmed' : 'closed'}`}>{item.is_active ? 'Active' : 'Archived'}</span></div><div className="mt-1 text-[10px] font-semibold text-brand">{item.qualification || 'Qualification not provided'} · {item.specialty || 'General'}</div><div className="mt-2 text-[10px] text-slate-400">{item.department || 'No department'} · {item.visiting_hours || 'Hours not specified'}</div>{item.bio && <p className="mt-2 line-clamp-2 text-[10px] leading-5 text-slate-500">{item.bio}</p>}</div></div><div className="flex shrink-0 gap-1"><button className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openEdit('doctor', item)} title="Edit doctor profile"><Pencil size={14}/></button>{item.is_active && <button className="rounded-lg px-2 text-xs font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30" onClick={() => archive('doctor', item.id)} title="Archive doctor">×</button>}</div></div>
          </article>)}
          {!visibleDoctors.length && <DirectoryEmpty label="No doctor profiles match this view."/>}
        </div>
      </section>
    </div>

    {modal && <Modal title={`${editing ? 'Edit' : 'Add'} ${kind === 'department' ? 'department' : 'doctor profile'}`} onClose={() => { setEditing(null); setModal(false) }}>
      <form onSubmit={save} className="space-y-3">
        {(kind === 'department'
          ? [['name', 'Department name', 'text'], ['description', 'Description', 'textarea'], ['visiting_hours', 'Visiting hours', 'text']]
          : [['full_name', 'Doctor name', 'text'], ['qualification', 'Qualifications', 'text'], ['specialty', 'Specialty', 'text'], ['visiting_hours', 'Visiting hours', 'text'], ['bio', 'Profile / bio', 'textarea']]
        ).map(([key, label, type]) => <div key={key}><label className="label">{label}</label>{type === 'textarea' ? <textarea className="input min-h-20" maxLength={2000} value={form[key] || ''} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}/> : <input required={key === 'name' || key === 'full_name'} maxLength={180} className="input" value={form[key] || ''} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}/>}</div>)}
        {kind === 'doctor' && <div><label className="label">Department</label><select className="input" value={form.department_id || ''} onChange={e => setForm(p => ({ ...p, department_id: e.target.value }))}><option value="">No department</option>{departments.filter(item => item.is_active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
        <button disabled={saving} className="btn-primary w-full">{saving ? 'Saving…' : 'Save directory entry'}</button>
      </form>
    </Modal>}
  </>
}

function DirectoryMetric({ icon: Icon, label, value, tone }) {
  return <article className="admin-kpi"><div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-400">{label}</span><span className={`admin-kpi-icon ${tone}`}><Icon size={17}/></span></div><div className="mt-3 text-2xl font-black tabular-nums">{value}</div></article>
}
function DirectoryEmpty({ label }) { return <div className="admin-empty rounded-xl border border-dashed border-slate-200 dark:border-slate-800"><Search size={20}/><strong>{label}</strong><span>Change the filter or search term.</span></div> }
