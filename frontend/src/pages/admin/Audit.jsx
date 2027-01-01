import { useCallback, useEffect, useMemo, useState } from 'react'
import { ClipboardList, Download, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { api } from '../../api/client'
import { Alert, Loading, PageTitle } from '../../components/Primitives'

export default function Audit() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    try { setRows(await api('/api/admin/audit?limit=150')); setError('') }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => (rows || []).filter(row => {
    const haystack = [row.action, row.entity_type, row.entity_id, row.actor_id].join(' ').toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  }), [rows, query])

  function exportCsv() {
    const fields = ['id', 'action', 'entity_type', 'entity_id', 'actor_id', 'created_at']
    const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"'
    const csv = [fields.join(','), ...filtered.map(row => fields.map(field => quote(row[field])).join(','))].join('\\r\\n')
    const blob = new Blob(['\\ufeff', csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'northstar-activity-log.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  if (!rows && busy) return <Loading label="Loading activity history…"/>
  if (!rows && error) return <Alert>{error}</Alert>

  return <>
    <PageTitle eyebrow="GOVERNANCE & ACCOUNTABILITY" title="Activity and audit history" description="Review the administrative events recorded by the portal. This view records system activity; it is not a complete compliance certification." action={<span className="pill bg-emerald-50 text-emerald-700"><ShieldCheck size={13} className="mr-1"/> Audit trail enabled</span>}/>
    {error && <div className="mb-4"><Alert>{error}</Alert></div>}
    <section className="admin-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="text-sm font-extrabold">Recorded events</div><div className="mt-1 text-[10px] text-slate-400">{filtered.length} of {(rows || []).length} events shown · most recent 150 available</div></div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary !px-3 !py-2 text-xs" onClick={load} disabled={busy}><RefreshCw size={13} className={busy ? 'animate-spin' : ''}/> Refresh</button>
          <button className="btn-secondary !px-3 !py-2 text-xs" onClick={exportCsv} disabled={!filtered.length}><Download size={13}/> Export CSV</button>
        </div>
      </div>
      <div className="relative mt-4 max-w-md"><Search size={15} className="absolute left-3 top-3 text-slate-400"/><input className="input pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter by action, entity or ID…"/></div>
      <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-3"><div className="admin-activity-mark"><ClipboardList size={16}/></div><div className="min-w-0"><div className="truncate text-xs font-extrabold capitalize">{String(row.action).replaceAll('_', ' ')}</div><div className="mt-1 text-[10px] text-slate-400">{row.entity_type} #{row.entity_id} · actor #{row.actor_id ?? 'system'}</div></div></div>
          <div className="text-[10px] text-slate-400">{new Date(row.created_at).toLocaleString()}</div>
        </div>)}
        {!filtered.length && <div className="py-12 text-center text-sm text-slate-400">No activity matches this filter.</div>}
      </div>
    </section>
  </>
}
