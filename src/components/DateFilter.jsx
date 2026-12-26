import { ymd } from '../lib/format.js'

const presets = [
  { k: 'all', label: 'All time' },
  { k: 'today', label: 'Today' },
  { k: '7d', label: 'Last 7 days' },
  { k: 'month', label: 'This month' },
]

function rangeFor(k) {
  const now = new Date()
  if (k === 'today') return { from: ymd(now), to: ymd(now) }
  if (k === '7d') { const d = new Date(now); d.setDate(d.getDate() - 6); return { from: ymd(d), to: ymd(now) } }
  if (k === 'month') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) }
  return { from: '', to: '' }
}

export default function DateFilter({ value, onChange }) {
  const active = presets.find((p) => { const r = rangeFor(p.k); return r.from === value.from && r.to === value.to })?.k
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
        {presets.map((p) => (
          <button key={p.k} onClick={() => onChange(rangeFor(p.k))}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${active === p.k ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {p.label}
          </button>
        ))}
      </div>
      <div>
        <label className="label">From</label>
        <input type="date" className="input py-1.5" value={value.from} max={value.to || undefined}
          onChange={(e) => onChange({ ...value, from: e.target.value })} />
      </div>
      <div>
        <label className="label">To</label>
        <input type="date" className="input py-1.5" value={value.to} min={value.from || undefined}
          onChange={(e) => onChange({ ...value, to: e.target.value })} />
      </div>
    </div>
  )
}
