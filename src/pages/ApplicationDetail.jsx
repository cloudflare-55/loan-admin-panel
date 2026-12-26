import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, XCircle, Banknote, BadgeCheck, Pencil, Bell, KeyRound, FileText, Download, ExternalLink, History } from 'lucide-react'
import { supabase, DOCS_BUCKET } from '../lib/supabase.js'
import { money, date, dateTime } from '../lib/format.js'
import { DOC_LABELS, REJECT_REASONS, statusMeta } from '../lib/status.js'
import { useAuth } from '../context/AuthContext.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import Modal from '../components/Modal.jsx'
import Toast from '../components/Toast.jsx'
import ResetPasswordModal from '../components/ResetPasswordModal.jsx'

const SECTIONS = [
  { title: 'Personal details', fields: [
    ['full_name', 'Full name'], ['father_name', "Father's / Husband's name"], ['cnic', 'CNIC'],
    ['dob', 'Date of birth', 'date'], ['gender', 'Gender'], ['phone', 'Phone'], ['email', 'Email'],
    ['city', 'City'], ['address', 'Address'],
  ] },
  { title: 'Employment', fields: [
    ['employment_type', 'Employment type'], ['employer', 'Employer / Business'], ['monthly_income', 'Monthly income', 'money'],
  ] },
  { title: 'Loan', fields: [
    ['loan_amount', 'Requested amount', 'money'], ['tenure_months', 'Tenure (months)'], ['purpose', 'Purpose'],
    ['approved_amount', 'Approved amount', 'money'], ['interest_rate', 'Interest / markup (%)'],
  ] },
  { title: 'Bank account', fields: [
    ['bank_name', 'Bank'], ['account_title', 'Account title'], ['account_number', 'Account no. / IBAN'],
  ] },
]

const ACTION_LABEL = {
  created: 'Draft started', submitted: 'Submitted', resubmitted: 'Resubmitted after correction',
  status_changed: 'Status changed', loan_modified: 'Loan details modified',
}

const isImage = (name = '') => /\.(png|jpe?g|webp|gif|heic|bmp)$/i.test(name)

function show(v, type) {
  if (v === null || v === undefined || v === '') return '—'
  if (type === 'money') return money(v)
  if (type === 'date') return date(v)
  return String(v)
}

export default function ApplicationDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const [app, setApp] = useState(null)
  const [docs, setDocs] = useState([])
  const [events, setEvents] = useState([])
  const [notes, setNotes] = useState([])
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)   // 'approve' | 'reject' | 'disburse' | 'complete' | 'modify' | 'notify'
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState(null)
  const [resetFor, setResetFor] = useState(null)
  const [preview, setPreview] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('loan_applications')
      .select('*, profiles(id, full_name, email, phone, cnic, created_at)')
      .eq('id', id).maybeSingle()
    if (error || !data) { setError(error?.message || 'Application not found'); return }
    setApp(data)

    const [{ data: d }, { data: ev }, { data: nt }] = await Promise.all([
      supabase.from('application_documents').select('*').eq('application_id', id).order('created_at'),
      supabase.from('application_events').select('*').eq('application_id', id).order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').eq('application_id', id).order('created_at', { ascending: false }),
    ])
    setEvents(ev || []); setNotes(nt || [])

    const list = d || []
    if (list.length) {
      const { data: signed } = await supabase.storage.from(DOCS_BUCKET).createSignedUrls(list.map((x) => x.file_path), 3600)
      const byPath = Object.fromEntries((signed || []).map((s) => [s.path, s.signedUrl]))
      setDocs(list.map((x) => ({ ...x, url: byPath[x.file_path] })))
    } else setDocs([])
  }, [id])

  useEffect(() => { load() }, [load])

  function open(kind) {
    if (kind === 'approve') setForm({ approved_amount: app.approved_amount ?? app.loan_amount ?? '', interest_rate: app.interest_rate ?? '', admin_note: '' })
    if (kind === 'reject') setForm({ rejection_reason: '' })
    if (kind === 'disburse' || kind === 'complete') setForm({ admin_note: '' })
    if (kind === 'modify') setForm({
      loan_amount: app.loan_amount ?? '', tenure_months: app.tenure_months ?? '', approved_amount: app.approved_amount ?? '',
      interest_rate: app.interest_rate ?? '', purpose: app.purpose ?? '', admin_note: app.admin_note ?? '',
    })
    if (kind === 'notify') setForm({ title: '', message: '' })
    setModal(kind)
  }

  const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

  async function update(patch, okText) {
    setBusy(true)
    const { error } = await supabase.from('loan_applications').update(patch).eq('id', id)
    setBusy(false)
    if (error) { setToast({ error: true, text: error.message }); return }
    setModal(null); setToast({ text: okText }); load()
  }

  async function submitModal() {
    if (modal === 'approve') return update({
      status: 'approved', approved_amount: num(form.approved_amount), interest_rate: num(form.interest_rate),
      admin_note: form.admin_note || null, rejection_reason: null,
    }, 'Application approved — customer notified')
    if (modal === 'reject') return update({ status: 'rejected', rejection_reason: form.rejection_reason.trim() },
      'Application rejected — customer can correct and resubmit')
    if (modal === 'disburse') return update({ status: 'disbursed', admin_note: form.admin_note || app.admin_note }, 'Marked as disbursed — customer notified')
    if (modal === 'complete') return update({ status: 'completed', admin_note: form.admin_note || app.admin_note }, 'Marked as completed — customer notified')
    if (modal === 'modify') return update({
      loan_amount: num(form.loan_amount), tenure_months: num(form.tenure_months), approved_amount: num(form.approved_amount),
      interest_rate: num(form.interest_rate), purpose: form.purpose || null, admin_note: form.admin_note || null,
    }, 'Loan details updated')
    if (modal === 'notify') {
      setBusy(true)
      const { error } = await supabase.from('notifications').insert({
        user_id: app.user_id, application_id: app.id, title: form.title.trim(), message: form.message.trim(), type: 'info',
      })
      setBusy(false)
      if (error) return setToast({ error: true, text: error.message })
      setModal(null); setToast({ text: 'Notification sent' }); load()
    }
  }

  if (error) return (
    <div className="space-y-4">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-brand-700"><ArrowLeft className="h-4 w-4" /> Back</Link>
      <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
    </div>
  )
  if (!app) return <div className="py-20 text-center text-slate-400">Loading…</div>

  const s = app.status
  const extra = Object.entries(app.extra || {}).filter(([, v]) => v !== null && v !== '')
  const modalValid =
    modal === 'reject' ? form.rejection_reason?.trim().length > 2 :
    modal === 'notify' ? form.title?.trim() && form.message?.trim() :
    modal === 'approve' ? form.approved_amount !== '' : true

  return (
    <div className="space-y-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-brand-700"><ArrowLeft className="h-4 w-4" /> All applications</Link>

      <div className="card flex flex-wrap items-start justify-between gap-4 p-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-800">Application #{app.app_no}</h1>
            <StatusBadge status={s} />
          </div>
          <div className="mt-1 text-sm text-slate-500">
            {app.full_name || app.profiles?.full_name || '—'} · Started {dateTime(app.created_at)}
            {app.submitted_at && <> · Submitted {dateTime(app.submitted_at)}</>}
          </div>
          {s === 'draft' && <div className="mt-2 text-sm text-slate-500">The customer has not submitted this form yet.</div>}
          {s === 'rejected' && app.rejection_reason && (
            <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Rejection reason: {app.rejection_reason}<br />
              <span className="text-xs">Waiting for the customer to correct the form and resubmit.</span></div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {s === 'pending' && <button className="btn-green" onClick={() => open('approve')}><CheckCircle2 className="h-4 w-4" /> Approve</button>}
          {(s === 'pending' || s === 'approved') && <button className="btn-red" onClick={() => open('reject')}><XCircle className="h-4 w-4" /> Reject</button>}
          {s === 'approved' && <button className="btn-violet" onClick={() => open('disburse')}><Banknote className="h-4 w-4" /> Mark disbursed</button>}
          {s === 'disbursed' && <button className="btn-green" onClick={() => open('complete')}><BadgeCheck className="h-4 w-4" /> Mark completed</button>}
          {s !== 'completed' && <button className="btn-light" onClick={() => open('modify')}><Pencil className="h-4 w-4" /> Modify loan</button>}
          <button className="btn-light" onClick={() => open('notify')}><Bell className="h-4 w-4" /> Send notification</button>
          <button className="btn-light" onClick={() => setResetFor(app.profiles)}><KeyRound className="h-4 w-4" /> Reset password</button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {SECTIONS.map((sec) => (
            <div key={sec.title} className="card">
              <div className="border-b border-slate-200 px-5 py-3 font-semibold text-slate-800">{sec.title}</div>
              <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
                {sec.fields.map(([k, label, type]) => (
                  <div key={k} className={k === 'address' ? 'sm:col-span-2' : ''}>
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className="text-sm font-medium text-slate-800">{show(app[k], type)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}

          {extra.length > 0 && (
            <div className="card">
              <div className="border-b border-slate-200 px-5 py-3 font-semibold text-slate-800">Other information</div>
              <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
                {extra.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs capitalize text-slate-500">{k.replace(/_/g, ' ')}</dt>
                    <dd className="text-sm font-medium text-slate-800">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="card">
            <div className="border-b border-slate-200 px-5 py-3 font-semibold text-slate-800">Documents ({docs.length})</div>
            {docs.length === 0 ? (
              <div className="p-5 text-sm text-slate-400">No documents uploaded.</div>
            ) : (
              <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
                {docs.map((d) => (
                  <div key={d.id} className="overflow-hidden rounded-lg border border-slate-200">
                    <button className="flex h-36 w-full items-center justify-center bg-slate-100" onClick={() => d.url && setPreview(d)}>
                      {d.url && isImage(d.file_name || d.file_path)
                        ? <img src={d.url} alt={d.doc_type} className="h-full w-full object-cover" />
                        : <FileText className="h-10 w-10 text-slate-400" />}
                    </button>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-800">{DOC_LABELS[d.doc_type] || d.doc_type}</div>
                        <div className="truncate text-xs text-slate-500">{d.file_name || d.file_path.split('/').pop()}</div>
                      </div>
                      {d.url && (
                        <div className="flex shrink-0 gap-1">
                          <a href={d.url} target="_blank" rel="noreferrer" className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Open"><ExternalLink className="h-4 w-4" /></a>
                          <a href={d.url + '&download'} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Download"><Download className="h-4 w-4" /></a>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <div className="border-b border-slate-200 px-5 py-3 font-semibold text-slate-800">Customer account</div>
            <dl className="space-y-3 p-5 text-sm">
              <div><dt className="text-xs text-slate-500">Name</dt><dd className="font-medium">{app.profiles?.full_name || '—'}</dd></div>
              <div><dt className="text-xs text-slate-500">Email</dt><dd className="font-medium">{app.profiles?.email || '—'}</dd></div>
              <div><dt className="text-xs text-slate-500">Phone</dt><dd className="font-medium">{app.profiles?.phone || '—'}</dd></div>
              <div><dt className="text-xs text-slate-500">Joined</dt><dd className="font-medium">{date(app.profiles?.created_at)}</dd></div>
              <Link to={`/?user=${app.user_id}`} className="inline-block text-brand-700 hover:underline">All applications of this customer →</Link>
            </dl>
          </div>

          {app.admin_note && (
            <div className="card p-5 text-sm">
              <div className="mb-1 text-xs text-slate-500">Admin note</div>
              <div className="whitespace-pre-wrap text-slate-800">{app.admin_note}</div>
            </div>
          )}

          <div className="card">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3 font-semibold text-slate-800"><History className="h-4 w-4" /> History</div>
            <ol className="space-y-4 p-5">
              {events.length === 0 && <li className="text-sm text-slate-400">No history yet.</li>}
              {events.map((e) => (
                <li key={e.id} className="relative border-l-2 border-slate-200 pl-4">
                  <span className={`absolute -left-[5px] top-1.5 h-2 w-2 rounded-full ${statusMeta(e.to_status).dot}`} />
                  <div className="text-sm font-medium text-slate-800">
                    {ACTION_LABEL[e.action] || e.action}
                    {e.action === 'status_changed' && <> → {statusMeta(e.to_status).label}</>}
                  </div>
                  {e.note && <div className="text-xs text-slate-600">{e.note}</div>}
                  <div className="text-xs text-slate-400">{dateTime(e.created_at)}{e.actor_id === user?.id ? ' · you' : ''}</div>
                </li>
              ))}
            </ol>
          </div>

          <div className="card">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3 font-semibold text-slate-800"><Bell className="h-4 w-4" /> Notifications sent</div>
            <ul className="divide-y divide-slate-100">
              {notes.length === 0 && <li className="p-5 text-sm text-slate-400">None yet.</li>}
              {notes.map((n) => (
                <li key={n.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800">{n.title}</span>
                    <span className={`text-xs ${n.is_read ? 'text-emerald-600' : 'text-slate-400'}`}>{n.is_read ? 'Seen' : 'Unread'}</span>
                  </div>
                  <div className="text-xs text-slate-600">{n.message}</div>
                  <div className="text-xs text-slate-400">{dateTime(n.created_at)}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* ---------- Action popups ---------- */}
      <Modal
        open={Boolean(modal)}
        onClose={() => !busy && setModal(null)}
        title={{
          approve: 'Approve application', reject: 'Reject application', disburse: 'Mark loan as disbursed',
          complete: 'Mark loan as completed', modify: 'Modify loan', notify: 'Send notification to customer',
        }[modal]}
        footer={<>
          <button className="btn-light" disabled={busy} onClick={() => setModal(null)}>Cancel</button>
          <button className={modal === 'reject' ? 'btn-red' : 'btn-primary'} disabled={busy || !modalValid} onClick={submitModal}>
            {busy ? 'Saving…' : 'Confirm'}
          </button>
        </>}
      >
        {modal === 'approve' && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Approved amount (Rs)</label>
              <input type="number" className="input" value={form.approved_amount} onChange={(e) => setForm({ ...form, approved_amount: e.target.value })} /></div>
            <div><label className="label">Interest / markup (%)</label>
              <input type="number" step="0.01" className="input" value={form.interest_rate} onChange={(e) => setForm({ ...form, interest_rate: e.target.value })} /></div>
          </div>
          <div><label className="label">Note (optional, internal)</label>
            <textarea rows={3} className="input" value={form.admin_note} onChange={(e) => setForm({ ...form, admin_note: e.target.value })} /></div>
          <p className="text-xs text-slate-500">The customer gets an “Application approved” notification on the website.</p>
        </>}

        {modal === 'reject' && <>
          <div className="flex flex-wrap gap-2">
            {REJECT_REASONS.map((r) => (
              <button key={r} type="button" className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 hover:bg-slate-100"
                onClick={() => setForm({ rejection_reason: form.rejection_reason ? `${form.rejection_reason}; ${r}` : r })}>{r}</button>
            ))}
          </div>
          <div><label className="label">Reason (customer will see this)</label>
            <textarea rows={4} className="input" value={form.rejection_reason} onChange={(e) => setForm({ rejection_reason: e.target.value })} placeholder="What should the customer correct?" /></div>
          <p className="text-xs text-slate-500">The application goes back to the customer. When they correct and resubmit the form, it appears in Pending again.</p>
        </>}

        {(modal === 'disburse' || modal === 'complete') && <>
          <p className="text-sm text-slate-600">
            {modal === 'disburse'
              ? <>Confirm that {money(app.approved_amount ?? app.loan_amount)} has been sent to the customer's account.</>
              : <>Confirm that this loan is fully completed.</>}
          </p>
          <div><label className="label">Note (optional, e.g. transaction ID)</label>
            <textarea rows={3} className="input" value={form.admin_note} onChange={(e) => setForm({ ...form, admin_note: e.target.value })} /></div>
        </>}

        {modal === 'modify' && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Requested amount (Rs)</label>
              <input type="number" className="input" value={form.loan_amount} onChange={(e) => setForm({ ...form, loan_amount: e.target.value })} /></div>
            <div><label className="label">Tenure (months)</label>
              <input type="number" className="input" value={form.tenure_months} onChange={(e) => setForm({ ...form, tenure_months: e.target.value })} /></div>
            <div><label className="label">Approved amount (Rs)</label>
              <input type="number" className="input" value={form.approved_amount} onChange={(e) => setForm({ ...form, approved_amount: e.target.value })} /></div>
            <div><label className="label">Interest / markup (%)</label>
              <input type="number" step="0.01" className="input" value={form.interest_rate} onChange={(e) => setForm({ ...form, interest_rate: e.target.value })} /></div>
          </div>
          <div><label className="label">Purpose</label>
            <input className="input" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></div>
          <div><label className="label">Admin note</label>
            <textarea rows={3} className="input" value={form.admin_note} onChange={(e) => setForm({ ...form, admin_note: e.target.value })} /></div>
          <p className="text-xs text-slate-500">Changes are saved in History and the customer is notified.</p>
        </>}

        {modal === 'notify' && <>
          <div><label className="label">Title</label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Please upload a clear CNIC photo" /></div>
          <div><label className="label">Message</label>
            <textarea rows={4} className="input" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
        </>}
      </Modal>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview ? (DOC_LABELS[preview.doc_type] || preview.doc_type) : ''} wide>
        {preview && (isImage(preview.file_name || preview.file_path)
          ? <img src={preview.url} alt="" className="mx-auto max-h-[70vh] rounded" />
          : <iframe src={preview.url} title="document" className="h-[70vh] w-full rounded border" />)}
      </Modal>

      <ResetPasswordModal customer={resetFor} onClose={() => setResetFor(null)} />
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  )
}
