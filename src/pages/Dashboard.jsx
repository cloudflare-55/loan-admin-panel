import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { FileText, FilePen, Clock, CheckCircle2, Banknote, BadgeCheck, XCircle, Users, Search, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { money, date, toRange, cleanSearch } from '../lib/format.js'
import StatusBadge from '../components/StatusBadge.jsx'
import DateFilter from '../components/DateFilter.jsx'

const PAGE = 20

const CARDS = [
  { key: 'all',       label: 'Total',     stat: 'total',     icon: FileText,     color: 'text-slate-700 bg-slate-100' },
  { key: 'draft',     label: 'Draft',     stat: 'draft',     icon: FilePen,      color: 'text-slate-600 bg-slate-100' },
  { key: 'pending',   label: 'Pending',   stat: 'pending',   icon: Clock,        color: 'text-amber-600 bg-amber-50' },
  { key: 'approved',  label: 'Approved',  stat: 'approved',  icon: CheckCircle2, color: 'text-blue-600 bg-blue-50' },
  { key: 'disbursed', label: 'Disbursed', stat: 'disbursed', icon: Banknote,     color: 'text-violet-600 bg-violet-50' },
  { key: 'completed', label: 'Completed', stat: 'completed', icon: BadgeCheck,   color: 'text-emerald-600 bg-emerald-50' },
  { key: 'rejected',  label: 'Rejected',  stat: 'rejected',  icon: XCircle,      color: 'text-red-600 bg-red-50' },
]

export default function Dashboard() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || 'all'
  const userFilter = params.get('user')

  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(0)
  const [stats, setStats] = useState(null)
  const [rows, setRows] = useState([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [customerName, setCustomerName] = useState('')

  // search typing ke baad 350ms
  useEffect(() => {
    const t = setTimeout(() => { setQ(cleanSearch(search)); setPage(0) }, 350)
    return () => clearTimeout(t)
  }, [search])

  // nayi application aaye ya status badle to list khud refresh
  useEffect(() => {
    const ch = supabase.channel('admin-apps')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loan_applications' }, () => setTick((t) => t + 1))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  useEffect(() => {
    const { p_from, p_to } = toRange(range.from, range.to)
    supabase.rpc('admin_stats', { p_from, p_to }).then(({ data, error }) => {
      if (error) setError(error.message)
      else setStats(data)
    })
  }, [range, tick])

  useEffect(() => {
    if (!userFilter) { setCustomerName(''); return }
    supabase.from('profiles').select('full_name, email').eq('id', userFilter).maybeSingle()
      .then(({ data }) => setCustomerName(data?.full_name || data?.email || 'Customer'))
  }, [userFilter])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      let query = supabase
        .from('loan_applications')
        .select('id, app_no, status, full_name, cnic, phone, loan_amount, tenure_months, created_at, submitted_at, profiles(full_name, email)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1)
      if (status !== 'all') query = query.eq('status', status)
      if (userFilter) query = query.eq('user_id', userFilter)
      const { p_from, p_to } = toRange(range.from, range.to)
      if (p_from) query = query.gte('created_at', p_from)
      if (p_to) query = query.lt('created_at', p_to)
      if (q) {
        const parts = [`full_name.ilike.%${q}%`, `cnic.ilike.%${q}%`, `phone.ilike.%${q}%`, `email.ilike.%${q}%`]
        if (/^\d+$/.test(q) && q.length < 12) parts.push(`app_no.eq.${q}`)
        query = query.or(parts.join(','))
      }
      const { data, error, count } = await query
      if (cancelled) return
      if (error) setError(error.message)
      else { setRows(data || []); setCount(count || 0); setError('') }
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [status, q, range, page, userFilter, tick])

  const setStatus = (k) => {
    const p = new URLSearchParams(params)
    if (k === 'all') p.delete('status'); else p.set('status', k)
    setParams(p); setPage(0)
  }
  const clearUser = () => { const p = new URLSearchParams(params); p.delete('user'); setParams(p); setPage(0) }

  const pages = Math.max(1, Math.ceil(count / PAGE))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Loan Applications</h1>
          <p className="text-sm text-slate-500">All applications from your website, including drafts that were not submitted.</p>
        </div>
        <DateFilter value={range} onChange={(r) => { setRange(r); setPage(0) }} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {CARDS.map((c) => (
          <button key={c.key} onClick={() => setStatus(c.key)}
            className={`card p-4 text-left transition hover:shadow-md ${status === c.key ? 'ring-2 ring-brand-500' : ''}`}>
            <div className={`mb-3 inline-flex rounded-lg p-2 ${c.color}`}><c.icon className="h-4 w-4" /></div>
            <div className="text-2xl font-semibold text-slate-800">{stats ? stats[c.stat] : '–'}</div>
            <div className="text-xs font-medium text-slate-500">{c.label}</div>
          </button>
        ))}
        <Link to="/customers" className="card p-4 transition hover:shadow-md">
          <div className="mb-3 inline-flex rounded-lg bg-brand-50 p-2 text-brand-600"><Users className="h-4 w-4" /></div>
          <div className="text-2xl font-semibold text-slate-800">{stats ? stats.customers : '–'}</div>
          <div className="text-xs font-medium text-slate-500">Customers</div>
        </Link>
      </div>

      {stats && (
        <div className="flex flex-wrap gap-x-8 gap-y-1 text-sm text-slate-600">
          <span>Requested: <b className="text-slate-800">{money(stats.requested_amount)}</b></span>
          <span>Disbursed: <b className="text-slate-800">{money(stats.disbursed_amount)}</b></span>
        </div>
      )}

      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, CNIC, phone, email or App #" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {userFilter && (
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
              Customer: {customerName}
              <button onClick={clearUser}><X className="h-3 w-3" /></button>
            </span>
          )}
          <span className="ml-auto text-sm text-slate-500">{count} result{count === 1 ? '' : 's'}</span>
        </div>

        {error && <div className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">App #</th>
                <th className="th">Applicant</th>
                <th className="th">CNIC</th>
                <th className="th">Amount</th>
                <th className="th">Tenure</th>
                <th className="th">Status</th>
                <th className="th">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td className="td py-10 text-center text-slate-400" colSpan={7}>Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td className="td py-10 text-center text-slate-400" colSpan={7}>No applications found</td></tr>
              ) : rows.map((r) => (
                <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/applications/${r.id}`)}>
                  <td className="td font-medium text-brand-700">#{r.app_no}</td>
                  <td className="td">
                    <div className="font-medium text-slate-800">{r.full_name || r.profiles?.full_name || '—'}</div>
                    <div className="text-xs text-slate-500">{r.phone || r.profiles?.email || ''}</div>
                  </td>
                  <td className="td">{r.cnic || '—'}</td>
                  <td className="td">{money(r.loan_amount)}</td>
                  <td className="td">{r.tenure_months ? `${r.tenure_months} mo` : '—'}</td>
                  <td className="td"><StatusBadge status={r.status} /></td>
                  <td className="td whitespace-nowrap">{date(r.submitted_at || r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>Page {page + 1} of {pages}</span>
          <div className="flex gap-2">
            <button className="btn-light py-1.5" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></button>
            <button className="btn-light py-1.5" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
    </div>
  )
}
