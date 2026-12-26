export const money = (v) =>
  v === null || v === undefined || v === '' ? '—' : 'Rs ' + Number(v).toLocaleString('en-PK', { maximumFractionDigits: 2 })

export const date = (v) =>
  v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export const dateTime = (v) =>
  v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

// "2026-12-01" → ISO (local midnight). "to" ko agle din tak (exclusive) le jate hain.
export function toRange(from, to) {
  const p_from = from ? new Date(from + 'T00:00:00').toISOString() : null
  let p_to = null
  if (to) {
    const d = new Date(to + 'T00:00:00')
    d.setDate(d.getDate() + 1)
    p_to = d.toISOString()
  }
  return { p_from, p_to }
}

export const ymd = (d) => {
  const z = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

// PostgREST .or() filter ke liye search text saaf karna
export const cleanSearch = (s) => s.replace(/[,()%*\\]/g, ' ').trim()

export const randomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  const a = new Uint32Array(10)
  crypto.getRandomValues(a)
  return Array.from(a, (n) => chars[n % chars.length]).join('')
}
