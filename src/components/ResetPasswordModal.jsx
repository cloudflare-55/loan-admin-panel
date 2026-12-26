import { useEffect, useState } from 'react'
import { Copy, KeyRound, Link2, Wand2 } from 'lucide-react'
import Modal from './Modal.jsx'
import { invokeFn } from '../lib/supabase.js'
import { randomPassword } from '../lib/format.js'

export default function ResetPasswordModal({ customer, onClose }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [link, setLink] = useState('')
  const [redirect, setRedirect] = useState(localStorage.getItem('customerSiteUrl') || '')

  useEffect(() => { setPassword(''); setMsg(null); setLink('') }, [customer?.id])

  async function setNew() {
    setBusy(true); setMsg(null)
    try {
      await invokeFn('admin-users', { action: 'set_password', user_id: customer.id, password })
      setMsg({ ok: true, text: 'Password changed. Share the new password with the customer.' })
    } catch (e) { setMsg({ ok: false, text: e.message }) }
    setBusy(false)
  }

  async function makeLink() {
    setBusy(true); setMsg(null); setLink('')
    try {
      if (redirect) localStorage.setItem('customerSiteUrl', redirect)
      const r = await invokeFn('admin-users', { action: 'recovery_link', user_id: customer.id, redirect_to: redirect || undefined })
      setLink(r.link || '')
    } catch (e) { setMsg({ ok: false, text: e.message }) }
    setBusy(false)
  }

  return (
    <Modal open={Boolean(customer)} onClose={onClose} title={`Reset password — ${customer?.full_name || customer?.email || ''}`}>
      <div>
        <label className="label">New password (min 6 characters)</label>
        <div className="flex gap-2">
          <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password" />
          <button className="btn-light" type="button" onClick={() => setPassword(randomPassword())} title="Generate"><Wand2 className="h-4 w-4" /></button>
        </div>
        <button className="btn-primary mt-2" disabled={busy || password.length < 6} onClick={setNew}>
          <KeyRound className="h-4 w-4" /> Set new password
        </button>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <div className="mb-2 text-sm text-slate-600">Or create a reset link the customer can open to choose their own password:</div>
        <label className="label">Customer website address (where the link should open)</label>
        <input className="input" value={redirect} onChange={(e) => setRedirect(e.target.value)} placeholder="https://your-loan-site.com/reset-password" />
        <button className="btn-light mt-2" disabled={busy || !customer?.email} onClick={makeLink}>
          <Link2 className="h-4 w-4" /> Create reset link
        </button>
        {!customer?.email && <div className="mt-1 text-xs text-slate-500">This customer has no email, so use a new password instead.</div>}
        {link && (
          <div className="mt-2 flex gap-2">
            <input className="input text-xs" readOnly value={link} />
            <button className="btn-light" onClick={() => navigator.clipboard.writeText(link)}><Copy className="h-4 w-4" /></button>
          </div>
        )}
      </div>

      {msg && <div className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</div>}
    </Modal>
  )
}
