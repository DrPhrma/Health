import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { api } from '../api/client'
import { Alert, Modal } from './Primitives'

export default function PasswordDialog({ onClose }) {
  const [form,setForm]=useState({current_password:'',new_password:'',confirm:''})
  const [error,setError]=useState('');const [success,setSuccess]=useState('');const [busy,setBusy]=useState(false)
  async function submit(e){e.preventDefault();setError('');setSuccess('');if(form.new_password!==form.confirm){setError('The new passwords do not match.');return}setBusy(true);try{const result=await api('/api/auth/change-password',{method:'POST',body:JSON.stringify({current_password:form.current_password,new_password:form.new_password})});setSuccess(result.message)}catch(e){setError(e.message)}finally{setBusy(false)}}
  return <Modal title="Change password" onClose={onClose}><form onSubmit={submit} className="space-y-3">{error&&<Alert>{error}</Alert>}{success&&<Alert type="success">{success}</Alert>}<div><label className="label">Current password</label><input className="input" type="password" autoComplete="current-password" minLength={12} required value={form.current_password} onChange={e=>setForm(p=>({...p,current_password:e.target.value}))}/></div><div><label className="label">New password</label><input className="input" type="password" autoComplete="new-password" minLength={12} required value={form.new_password} onChange={e=>setForm(p=>({...p,new_password:e.target.value}))}/></div><div><label className="label">Confirm new password</label><input className="input" type="password" autoComplete="new-password" minLength={12} required value={form.confirm} onChange={e=>setForm(p=>({...p,confirm:e.target.value}))}/></div><div className="rounded-xl bg-slate-50 p-3 text-[11px] leading-5 text-slate-500"><KeyRound size={14} className="mr-1 inline"/>Use at least 12 characters. Choose a password not used on another account.</div><button disabled={busy||!!success} className="btn-primary w-full">{busy?'Updating…':success?'Password updated':'Update password'}</button></form></Modal>
}
