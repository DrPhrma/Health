const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
export function enableDemoMode(role) { localStorage.setItem('northstar-demo','1'); localStorage.setItem('northstar-demo-role',role) }
export function disableDemoMode() { localStorage.removeItem('northstar-demo'); localStorage.removeItem('northstar-demo-role') }

const demoPatient = { id:101, full_name:'Aarav Sharma', email:'patient@northstar.demo', phone:'', uhid:'NSH-2027-00101', age_years:'', sex:'', symptoms:'', allergies:'', existing_conditions:'', current_medications:'', medical_history:'', emergency_contact:'', intake_submitted_at:'2027-01-01T08:30:00Z' }
const demoDoctors = [{id:1,full_name:'Dr. Meera Kapoor',qualification:'MD, DM',specialty:'Cardiology',department:'Cardiology',department_id:1,visiting_hours:'Mon–Fri · 10:00–14:00',is_active:true},{id:2,full_name:'Dr. Rohan Verma',qualification:'MS, MCh',specialty:'Orthopaedics',department:'Orthopaedics',department_id:2,visiting_hours:'Mon–Sat · 11:00–15:00',is_active:true}]
const demoDepartments = [{id:1,name:'Cardiology',description:'Heart and cardiovascular care.',visiting_hours:'Mon–Fri · 10:00–14:00',is_active:true},{id:2,name:'Orthopaedics',description:'Bone, joint and mobility care.',visiting_hours:'Mon–Sat · 11:00–15:00',is_active:true},{id:3,name:'General Medicine',description:'Adult health assessment and ongoing care.',visiting_hours:'Daily · 09:00–17:00',is_active:true}]
const demoAppointment = [{id:1,patient_id:101,patient_name:'Aarav Sharma',starts_at:'2027-01-05T09:30:00Z',duration_minutes:30,doctor:'Dr. Meera Kapoor',doctor_id:1,department:'Cardiology',department_id:1,appointment_type:'OPD',status:'confirmed',notes:'Demo appointment'}]
function demoApi(path, options={}) {
  const method=(options.method||'GET').toUpperCase()
  if(path==='/api/auth/me') return null
  if(path==='/api/auth/logout') return {ok:true}
  if(path==='/api/public/departments'||path==='/api/admin/departments') return demoDepartments
  if(path==='/api/public/doctors'||path==='/api/admin/doctors') return demoDoctors
  if(path==='/api/patient/profile') return {profile:demoPatient}
  if(path==='/api/patient/records') return []
  if(path==='/api/patient/appointments') return demoAppointment
  if(path==='/api/admin/overview') return {stats:{total_patients:24,active_patients:22,intake_submissions:18,appointments_today:5,upcoming_appointments:12},recent_patients:[{id:101,full_name:'Aarav Sharma',uhid:'NSH-2027-00101',created_at:'2027-01-01T08:30:00Z'},{id:102,full_name:'Diya Singh',uhid:'NSH-2027-00102',created_at:'2026-12-30T09:00:00Z'}],recent_activity:[{id:1,action:'patient_registered',entity_type:'patient',created_at:'2027-01-01T08:30:00Z'},{id:2,action:'appointment_scheduled',entity_type:'appointment',created_at:'2027-01-01T09:00:00Z'}]}
  if(path.startsWith('/api/admin/patients')) return [{id:101,full_name:'Aarav Sharma',email:'patient@northstar.demo',phone:'',uhid:'NSH-2027-00101',created_at:'2027-01-01T08:30:00Z',archived:false}]
  if(path==='/api/admin/appointments') return demoAppointment
  if(path.startsWith('/api/admin/audit')) return [{id:1,action:'patient_registered',entity_type:'patient',entity_id:101,actor_id:1,created_at:'2027-01-01T08:30:00Z'}]
  if(method!=='GET') return {ok:true}
  return []
}
export async function api(path, options = {}) {
  if (localStorage.getItem('northstar-demo') === '1') return demoApi(path, options)
  const headers = new Headers(options.headers || {})
  headers.set('X-Requested-With', 'XMLHttpRequest')
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' })
  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await response.json() : await response.blob()
  if (!response.ok) throw new Error(data?.detail || `Request failed (${response.status})`)
  return data
}
export async function downloadFile(path, filename) {
  const blob = await api(path)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename || 'hospital-document'
  document.body.appendChild(anchor); anchor.click(); anchor.remove()
  URL.revokeObjectURL(url)
}
