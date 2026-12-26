// Customer website ke header mein lagayein: <NotificationBell supabase={supabase} />
// (Ye file admin panel ka hissa nahi — apni loan website ke code mein copy karein.)
import { useEffect, useState } from 'react'

export default function NotificationBell({ supabase }) {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [uid, setUid] = useState(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null))
  }, [supabase])

  useEffect(() => {
    if (!uid) return
    const load = () =>
      supabase.from('notifications').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(30)
        .then(({ data }) => setItems(data || []))
    load()
    const ch = supabase.channel('my-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [uid, supabase])

  const unread = items.filter((n) => !n.is_read).length

  async function toggle() {
    setOpen(!open)
    if (!open && unread) {
      await supabase.from('notifications').update({ is_read: true }).eq('user_id', uid).eq('is_read', false)
      setItems((xs) => xs.map((x) => ({ ...x, is_read: true })))
    }
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button onClick={toggle} aria-label="Notifications" style={{ position: 'relative', fontSize: 22, background: 'none', border: 0, cursor: 'pointer' }}>
        🔔
        {unread > 0 && (
          <span style={{ position: 'absolute', top: -4, right: -6, background: '#dc2626', color: '#fff', borderRadius: 999, fontSize: 11, padding: '1px 6px' }}>{unread}</span>
        )}
      </button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: 36, width: 320, maxHeight: 400, overflowY: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 10px 30px rgba(0,0,0,.12)', zIndex: 50 }}>
          {items.length === 0 && <div style={{ padding: 16, color: '#94a3b8', fontSize: 14 }}>No notifications</div>}
          {items.map((n) => (
            <div key={n.id} style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{n.title}</div>
              <div style={{ fontSize: 13, color: '#475569' }}>{n.message}</div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{new Date(n.created_at).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
