const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
const DEMO_STORAGE_KEY = 'northstar-demo-data'

const demoSeed = () => ({
  nextPatientId: 103, nextAppointmentId: 2, nextDepartmentId: 4, nextDoctorId: 3, nextRecordId: 1,
  patients: [
    { id:101, full_name:'Aarav Sharma', email:'patient@northstar.demo', phone:'', uhid:'NSH-2027-00101', created_at:'2027-01-01T08:30:00.000Z', archived:false, profile:{ date_of_birth:'', age_years:'', sex:'', height_cm:'', weight_kg:'', symptoms:'', self_reported_condition:'', allergies:'', existing_conditions:'', current_medications:'', medical_history:'', emergency_contact:'', intake_submitted_at:'2027-01-01T08:30:00.000Z' } },
    { id:102, full_name:'Diya Singh', email:'diya@northstar.demo', phone:'+91 90000 00002', uhid:'NSH-2027-00102', created_at:'2026-12-30T09:00:00.000Z', archived:false, profile:{ intake_submitted_at:null } }
  ],
  departments: [
    { id:1, name:'Cardiology', description:'Heart and cardiovascular care.', visiting_hours:'Mon–Fri · 10:00–14:00', is_active:true },
    { id:2, name:'Orthopaedics', description:'Bone, joint and mobility care.', visiting_hours:'Mon–Sat · 11:00–15:00', is_active:true },
    { id:3, name:'General Medicine', description:'Adult health assessment and ongoing care.', visiting_hours:'Daily · 09:00–17:00', is_active:true }
  ],
  doctors: [
    { id:1, full_name:'Dr. Meera Kapoor', qualification:'MD, DM', specialty:'Cardiology', department:'Cardiology', department_id:1, visiting_hours:'Mon–Fri · 10:00–14:00', bio:'', is_active:true },
    { id:2, full_name:'Dr. Rohan Verma', qualification:'MS, MCh', specialty:'Orthopaedics', department:'Orthopaedics', department_id:2, visiting_hours:'Mon–Sat · 11:00–15:00', bio:'', is_active:true }
  ],
  appointments:[{ id:1, patient_id:101, starts_at:'2027-01-05T09:30:00+05:30', duration_minutes:30, doctor_id:1, department_id:1, appointment_type:'OPD', status:'confirmed', notes:'Demo appointment' }],
  records:[],
  audit:[
    { id:1, action:'patient_registered', entity_type:'patient', entity_id:101, actor_id:1, created_at:'2027-01-01T08:30:00.000Z' },
    { id:2, action:'appointment_scheduled', entity_type:'appointment', entity_id:1, actor_id:1, created_at:'2027-01-01T09:00:00.000Z' }
  ]
})

export function enableDemoMode(role) {
  localStorage.setItem('northstar-demo','1')
  localStorage.setItem('northstar-demo-role',role)
  if (!localStorage.getItem(DEMO_STORAGE_KEY)) localStorage.setItem(DEMO_STORAGE_KEY,JSON.stringify(demoSeed()))
}
export function disableDemoMode() {
  localStorage.removeItem('northstar-demo')
  localStorage.removeItem('northstar-demo-role')
}
function readDemoState() {
  try {
    const stored=localStorage.getItem(DEMO_STORAGE_KEY)
    if(stored) return JSON.parse(stored)
  } catch { localStorage.removeItem(DEMO_STORAGE_KEY) }
  const fresh=demoSeed()
  localStorage.setItem(DEMO_STORAGE_KEY,JSON.stringify(fresh))
  return fresh
}
function writeDemoState(state) { localStorage.setItem(DEMO_STORAGE_KEY,JSON.stringify(state)) }
function parseBody(body) {
  if(!body) return {}
  if(typeof body==='string') { try { return JSON.parse(body) } catch { return {} } }
  return body
}
function addDemoAudit(state,action,entityType,entityId) {
  state.audit.unshift({id:Date.now(),action,entity_type:entityType,entity_id:entityId,actor_id:1,created_at:new Date().toISOString()})
  state.audit=state.audit.slice(0,150)
}
function demoPatientRow(patient) {
  return {id:patient.id,full_name:patient.full_name,email:patient.email,phone:patient.phone||'',uhid:patient.uhid,created_at:patient.created_at,last_updated:patient.profile?.updated_at||patient.profile?.intake_submitted_at||patient.created_at,archived:Boolean(patient.archived)}
}
function demoAppointmentRow(state,appointment) {
  const patient=state.patients.find(x=>x.id===appointment.patient_id)
  const doctor=state.doctors.find(x=>x.id===appointment.doctor_id)
  const department=state.departments.find(x=>x.id===appointment.department_id)
  return {...appointment,patient_name:patient?.full_name||'Patient',doctor:doctor?.full_name||'Doctor not assigned',department:department?.name||'Department not assigned'}
}

function validateDemoAppointment(state, payload, excludeId = null) {
  const patientId = Number(payload.patient_id)
  const patient = state.patients.find(item => item.id === patientId && !item.archived)
  if (!patient) throw new Error('Active patient not found.')
  const doctorId = payload.doctor_id ? Number(payload.doctor_id) : null
  const departmentId = payload.department_id ? Number(payload.department_id) : null
  if (doctorId && !state.doctors.some(item => item.id === doctorId && item.is_active)) {
    throw new Error('Active doctor not found.')
  }
  if (departmentId && !state.departments.some(item => item.id === departmentId && item.is_active)) {
    throw new Error('Active department not found.')
  }
  const start = new Date(payload.starts_at)
  const duration = Number(payload.duration_minutes ?? 30)
  if (!Number.isFinite(start.getTime())) throw new Error('Choose a valid appointment date and time.')
  if (!Number.isInteger(duration) || duration < 10 || duration > 240) {
    throw new Error('Appointment duration must be between 10 and 240 minutes.')
  }
  const end = new Date(start.getTime() + duration * 60000)
  for (const existing of state.appointments) {
    if (existing.id === excludeId || !['scheduled', 'confirmed'].includes(existing.status)) continue
    const existingStart = new Date(existing.starts_at)
    const existingDuration = Number(existing.duration_minutes || 30)
    if (!Number.isFinite(existingStart.getTime())) continue
    const existingEnd = new Date(existingStart.getTime() + existingDuration * 60000)
    if (start < existingEnd && existingStart < end) {
      if (Number(existing.patient_id) === patientId) {
        throw new Error('This patient already has an overlapping appointment.')
      }
      if (doctorId && Number(existing.doctor_id) === doctorId) {
        throw new Error('This doctor already has an overlapping appointment.')
      }
    }
  }
  return { ...payload, patient_id: patientId, doctor_id: doctorId, department_id: departmentId,
    starts_at: start.toISOString(), duration_minutes: duration }
}

function demoApi(path,options={}) {
  const pathname=path.split('?')[0]
  const method=(options.method||'GET').toUpperCase()
  const body=parseBody(options.body)
  const state=readDemoState()
  const currentPatient=()=>state.patients.find(x=>x.id===101)||state.patients.find(x=>!x.archived)
  const save=()=>writeDemoState(state)

  if(pathname==='/api/auth/me') return null
  if(pathname==='/api/auth/logout') return {ok:true}

  if(pathname==='/api/patient/profile') {
    const patient=currentPatient()
    if(!patient) return {profile:{}}
    if(method==='GET') return {profile:{...patient.profile,uhid:patient.uhid,full_name:patient.full_name}}
    if(method==='PUT') {
      patient.profile={...patient.profile,...body,intake_submitted_at:new Date().toISOString(),updated_at:new Date().toISOString()}
      addDemoAudit(state,'patient_profile_updated','patient',patient.id); save()
      return {...patient.profile,uhid:patient.uhid,full_name:patient.full_name}
    }
  }
  if(pathname==='/api/patient/records'&&method==='GET') {
    const patient=currentPatient()
    return state.records.filter(x=>x.patient_id===patient?.id&&x.patient_visible&&!x.is_archived)
  }
  if(pathname==='/api/patient/appointments'&&method==='GET') {
    const patient=currentPatient()
    return state.appointments.filter(x=>x.patient_id===patient?.id).map(x=>{const row=demoAppointmentRow(state,x);const {notes,...patientView}=row;return patientView})
  }
  if(pathname==='/api/public/departments'&&method==='GET') return state.departments.filter(x=>x.is_active)
  if(pathname==='/api/public/doctors'&&method==='GET') return state.doctors.filter(x=>x.is_active)

  if(pathname==='/api/admin/overview'&&method==='GET') {
    return {
      stats:{
        total_patients:state.patients.length,
        active_patients:state.patients.filter(x=>!x.archived).length,
        intake_submissions:state.patients.filter(x=>x.profile?.intake_submitted_at).length,
        total_records:state.records.filter(x=>!x.is_archived).length,
        diagnosis_records:state.records.filter(x=>!x.is_archived&&x.record_type==='diagnosis').length,
        treatment_records:state.records.filter(x=>!x.is_archived&&x.record_type==='treatment').length
      },
      registrations_by_month:[
        {month:'2026-08',count:0},{month:'2026-09',count:0},{month:'2026-10',count:0},
        {month:'2026-11',count:0},{month:'2026-12',count:1},{month:'2027-01',count:1}
      ],
      recent_patients:[...state.patients].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,5).map(demoPatientRow),
      recent_activity:state.audit.slice(0,8)
    }
  }

  if(pathname==='/api/admin/patients/search'&&method==='POST') {
    const q=String(body.query||'').trim().toLowerCase()
    const status=new URLSearchParams(path.split('?')[1]||'').get('status')||'all'
    return state.patients.filter(p=>{
      const profile=Object.values(p.profile||{}).join(' ').toLowerCase()
      const records=state.records.filter(r=>r.patient_id===p.id&&!r.is_archived).map(r=>[r.title,r.body].join(' ')).join(' ').toLowerCase()
      const matches=!q||[p.full_name,p.email,p.phone,p.uhid,profile,records].some(v=>String(v||'').toLowerCase().includes(q))
      const statusMatches=status==='all'||(status==='active'&&!p.archived)||(status==='archived'&&p.archived)
      return matches&&statusMatches
    }).map(demoPatientRow)
  }
  if(pathname==='/api/admin/patients'&&method==='GET') {
    const status=new URLSearchParams(path.split('?')[1]||'').get('status')||(path.includes('include_archived=true')?'all':'active')
    return state.patients.filter(p=>status==='all'||(status==='active'&&!p.archived)||(status==='archived'&&p.archived)).map(demoPatientRow)
  }
  if(pathname==='/api/admin/patients'&&method==='POST') {
    const id=state.nextPatientId++
    const patient={id,full_name:body.full_name,email:body.email,phone:body.phone||'',uhid:'NSH-2027-'+String(id).padStart(5,'0'),created_at:new Date().toISOString(),archived:false,profile:{intake_submitted_at:null}}
    state.patients.unshift(patient); addDemoAudit(state,'patient_registered_by_admin','patient',id); save()
    return demoPatientRow(patient)
  }

  const patientMatch=pathname.match(/^\/api\/admin\/patients\/(\d+)(?:\/(profile|archive|unarchive|records(?:\/upload|\/\d+(?:\/archive)?)?))?$/)
  if(patientMatch) {
    const patientId=Number(patientMatch[1])
    const suffix=patientMatch[2]||''
    const patient=state.patients.find(x=>x.id===patientId)
    if(!patient) throw new Error('Patient not found in this browser demo.')
    if(suffix===''&&method==='GET') return {user:{id:patient.id,full_name:patient.full_name,email:patient.email,phone:patient.phone},profile:{...patient.profile,uhid:patient.uhid}}
    if(suffix===''&&method==='PATCH') {
      Object.assign(patient,body); addDemoAudit(state,'patient_account_updated','patient',patient.id); save()
      return demoPatientRow(patient)
    }
    if(suffix==='profile'&&method==='PATCH') {
      patient.profile={...patient.profile,...body,updated_at:new Date().toISOString()}; addDemoAudit(state,'patient_profile_updated_by_admin','patient',patient.id); save()
      return patient.profile
    }
    if(suffix==='archive'&&method==='POST') {
      patient.archived=true; addDemoAudit(state,'patient_archived','patient',patient.id); save()
      return {message:'Patient archived.'}
    }
    if(suffix==='unarchive'&&method==='POST') {
      patient.archived=false; addDemoAudit(state,'patient_unarchived','patient',patient.id); save()
      return {message:'Patient restored.'}
    }
    if(suffix==='records'&&method==='GET') return state.records.filter(x=>x.patient_id===patientId&&!x.is_archived)
    if(suffix==='records'&&method==='POST') {
      const record={id:state.nextRecordId++,patient_id:patientId,...body,patient_visible:body.patient_visible===true||body.patient_visible==='true',created_at:new Date().toISOString(),record_date:body.record_date||new Date().toISOString().slice(0,10),is_archived:false,has_file:false}
      state.records.unshift(record); addDemoAudit(state,'patient_record_created','patient_record',record.id); save()
      return record
    }
    if(suffix==='records/upload'&&method==='POST') throw new Error('File uploads are disabled in the browser-only demo. Connect the FastAPI backend to test document uploads.')
    const recordMatch=suffix.match(/^records\/(\d+)(?:\/archive)?$/)
    if(recordMatch) {
      const record=state.records.find(x=>x.id===Number(recordMatch[1])&&x.patient_id===patientId)
      if(!record) throw new Error('Record not found.')
      if(suffix.endsWith('/archive')&&method==='POST') {
        record.is_archived=true; addDemoAudit(state,'patient_record_archived','patient_record',record.id); save()
        return {message:'Record archived.'}
      }
      if(method==='PATCH') {
        Object.assign(record,body,{patient_visible:body.patient_visible===true||body.patient_visible==='true'}); save()
        return record
      }
    }
  }

  if(pathname==='/api/admin/appointments'&&method==='GET') return [...state.appointments].sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)).map(x=>demoAppointmentRow(state,x))
  if(pathname==='/api/admin/appointments'&&method==='POST') {
    const validated = validateDemoAppointment(state, body)
    const item={id:state.nextAppointmentId++,...validated,status:'scheduled'}
    state.appointments.push(item); addDemoAudit(state,'appointment_created','appointment',item.id); save()
    return demoAppointmentRow(state,item)
  }
  const appointmentMatch=pathname.match(/^\/api\/admin\/appointments\/(\d+)(?:\/(status))?$/)
  if(appointmentMatch) {
    const item=state.appointments.find(x=>x.id===Number(appointmentMatch[1]))
    if(!item) throw new Error('Appointment not found.')
    if(appointmentMatch[2]==='status'&&method==='PATCH') {
      if (!['scheduled','confirmed','completed','cancelled','no_show'].includes(body.status)) {
        throw new Error('Invalid appointment status.')
      }
      item.status=body.status; addDemoAudit(state,'appointment_status_changed','appointment',item.id); save()
      return {id:item.id,status:item.status}
    }
    if(!appointmentMatch[2]&&method==='PATCH') {
      const validated = validateDemoAppointment(state, body, item.id)
      Object.assign(item,validated); addDemoAudit(state,'appointment_rescheduled','appointment',item.id); save()
      return demoAppointmentRow(state,item)
    }
  }

  for(const kind of ['departments','doctors']) {
    const singular=kind==='departments'?'department':'doctor'
    const root='/api/admin/'+kind
    if(pathname===root&&method==='GET') return state[kind]
    if(pathname===root&&method==='POST') {
      const idKey=kind==='departments'?'nextDepartmentId':'nextDoctorId'
      const item={id:state[idKey]++,is_active:true,...body}
      if(kind==='doctors') item.department=state.departments.find(d=>d.id===item.department_id)?.name||''
      state[kind].push(item); addDemoAudit(state,singular+'_created',singular,item.id); save()
      return item
    }
    const match=pathname.match(new RegExp('^/api/admin/'+kind+'/(\\d+)(?:/(archive))?$'))
    if(match) {
      const item=state[kind].find(x=>x.id===Number(match[1]))
      if(!item) throw new Error(singular+' not found.')
      if(match[2]==='archive'&&method==='POST') {
        item.is_active=false; addDemoAudit(state,singular+'_archived',singular,item.id); save()
        return {message:singular+' archived.'}
      }
      if(!match[2]&&method==='PATCH') {
        Object.assign(item,body)
        if(kind==='doctors') item.department=state.departments.find(d=>d.id===item.department_id)?.name||''
        save(); return item
      }
    }
  }

  if(pathname.startsWith('/api/admin/audit')&&method==='GET') return state.audit.slice(0,150)
  if(pathname.startsWith('/api/files/')||pathname.startsWith('/api/admin/files/')) {
    throw new Error('File downloads are unavailable in the browser-only demo.')
  }
  if(method!=='GET') throw new Error('This action is not implemented in the browser-only demo.')
  return []
}

export async function api(path,options={}) {
  if(localStorage.getItem('northstar-demo')==='1') return demoApi(path,options)
  const headers=new Headers(options.headers||{})
  headers.set('X-Requested-With','XMLHttpRequest')
  if(options.body&&!(options.body instanceof FormData)&&!headers.has('Content-Type')) headers.set('Content-Type','application/json')
  const controller = new AbortController()
  let timedOut = false
  const timeoutId = window.setTimeout(() => { timedOut = true; controller.abort() }, 30000)
  const forwardAbort = () => controller.abort()
  if (options.signal) {
    if (options.signal.aborted) controller.abort()
    else options.signal.addEventListener('abort', forwardAbort, { once: true })
  }
  try {
    const response=await fetch(API_BASE+path,{...options,headers,credentials:'include',signal:controller.signal})
    const contentType=response.headers.get('content-type')||''
    const data=contentType.includes('application/json')?await response.json():await response.blob()
    if(!response.ok) throw new Error(data?.detail||'Request failed ('+response.status+')')
    return data
  } catch (error) {
    if (timedOut) throw new Error('The server took too long to respond. Please try again.')
    throw error
  } finally {
    window.clearTimeout(timeoutId)
    if (options.signal) options.signal.removeEventListener('abort', forwardAbort)
  }
}
export async function downloadFile(path,filename) {
  const blob=await api(path)
  const url=URL.createObjectURL(blob)
  const anchor=document.createElement('a')
  anchor.href=url
  anchor.download=filename||'hospital-document'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}
