import { useEffect } from 'react'

export default function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onDone, 3500)
    return () => clearTimeout(t)
  }, [toast, onDone])
  if (!toast) return null
  return (
    <div className={`fixed bottom-5 right-5 z-[60] rounded-lg px-4 py-3 text-sm text-white shadow-lg ${toast.error ? 'bg-red-600' : 'bg-slate-900'}`}>
      {toast.text}
    </div>
  )
}
