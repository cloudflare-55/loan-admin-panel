import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, KeyRound, ChevronLeft, ChevronRight, Users } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { date, toRange, cleanSearch } from '../lib/format.js'
import DateFilter from '../components/DateFilter.jsx'
import ResetPasswordModal from '../components/ResetPasswordModal.jsx'

const PAGE = 25

export default function Customers() {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [resetFor, setResetFor] = useState(null)
  const [adminIds, setAdminIds] = useState(null)

  useEffect(() => {
    supabase.from('admins').select('user_id').then(({ data }) => setAdminIds((data || []).map((a) => a.user_id)))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => { setQ(cleanSearch(search)); setPage(0) }, 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    if (adminIds === null) return
    let cancelled = false
    async function load() {
      setLoading(true)
      let query = supabase
        .from('profiles')
        .select('id, full_name, email, phone, cnic, created_at, loan_applications(count)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1)
      if (adminIds.length) query = query.not('id', 'in', `(${adminIds.join(',')})`)
      const { p_from, p_to } = toRange(range.from, range.to)
      if (p_from) query = query.gte('created_at', p_from)
      if (p_to) query = query.lt('created_at', p_to)
      if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%,cnic.ilike.%${q}%`)
      const { data, error, count } = await query
      if (cancelled) return
      if (error) setError(error.message)
      else { setRows(data || []); setCount(count || 0); setError('') }
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [q, range, page, adminIds])

  const pages = Math.max(1, Math.ceil(count / PAGE))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">Customers</h1>
          <p className="text-sm text-slate-500">Everyone who created an account on your website.</p>
        </div>
        <DateFilter value={range} onChange={(r) => { setRange(r); setPage(0) }} />
      </div>

      <div className="card flex items-center gap-4 p-5">
        <div className="rounded-lg bg-brand-50 p-3 text-brand-600"><Users className="h-6 w-6" /></div>
        <div>
          <div className="text-3xl font-semibold text-slate-800">{loading && !rows.length ? '–' : count}</div>
          <div className="text-sm text-slate-500">{range.from || range.to ? 'Customers joined in selected dates' : 'Total customers'}{q ? ' (matching search)' : ''}</div>
        </div>
      </div>

      <div className="card">
        <div className="border-b border-slate-200 p-4">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, email, phone or CNIC" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        {error && <div className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Name</th><th className="th">Email</th><th className="th">Phone</th>
                <th className="th">Joined</th><th className="th">Applications</th><th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="td py-10 text-center text-slate-400">Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="td py-10 text-center text-slate-400">No customers found</td></tr>
              ) : rows.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="td font-medium text-slate-800">{c.full_name || '—'}</td>
                  <td className="td">{c.email || '—'}</td>
                  <td className="td">{c.phone || '—'}</td>
                  <td className="td whitespace-nowrap">{date(c.created_at)}</td>
                  <td className="td">
                    <Link to={`/?user=${c.id}`} className="text-brand-700 hover:underline">{c.loan_applications?.[0]?.count ?? 0}</Link>
                  </td>
                  <td className="td text-right">
                    <button className="btn-light py-1.5 text-xs" onClick={() => setResetFor(c)}><KeyRound className="h-3.5 w-3.5" /> Reset password</button>
                  </td>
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

      <ResetPasswordModal customer={resetFor} onClose={() => setResetFor(null)} />
    </div>
  )
}
