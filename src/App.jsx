import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { isConfigured } from './lib/supabase.js'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import ApplicationDetail from './pages/ApplicationDetail.jsx'
import Customers from './pages/Customers.jsx'

function Guard({ children }) {
  const { session, isAdmin, loading } = useAuth()
  if (loading) return <div className="flex h-screen items-center justify-center text-slate-500">Loading…</div>
  if (!session || !isAdmin) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="mx-auto mt-24 max-w-lg card p-6 text-sm text-slate-700">
        <h1 className="mb-2 text-lg font-semibold">Supabase not configured</h1>
        Create a <code>.env</code> file (copy <code>.env.example</code>) with <code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_ANON_KEY</code>, then restart <code>npm run dev</code>.
      </div>
    )
  }
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route index element={<Dashboard />} />
        <Route path="applications/:id" element={<ApplicationDetail />} />
        <Route path="customers" element={<Customers />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
