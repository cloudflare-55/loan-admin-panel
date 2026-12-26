import { NavLink, Outlet } from 'react-router-dom'
import { LayoutDashboard, Users, LogOut, Landmark } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

const nav = [
  { to: '/', label: 'Applications', icon: LayoutDashboard, end: true },
  { to: '/customers', label: 'Customers', icon: Users },
]

export default function Layout() {
  const { user, signOut } = useAuth()
  const link = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
      isActive ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
    }`
  return (
    <div className="min-h-screen md:flex">
      <aside className="flex flex-col bg-brand-900 text-white md:fixed md:inset-y-0 md:w-60">
        <div className="flex items-center gap-2 px-5 py-4 text-lg font-semibold">
          <Landmark className="h-6 w-6" /> Loan Admin
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:pb-0">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}>
              <n.icon className="h-4 w-4" /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden border-t border-white/10 p-4 md:block">
          <div className="truncate text-xs text-slate-300">{user?.email}</div>
          <button onClick={signOut} className="mt-2 flex items-center gap-2 text-sm text-slate-200 hover:text-white">
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>
      <main className="flex-1 md:ml-60">
        <div className="flex items-center justify-end border-b border-slate-200 bg-white px-4 py-2 md:hidden">
          <button onClick={signOut} className="flex items-center gap-2 text-sm text-slate-600"><LogOut className="h-4 w-4" /> Logout</button>
        </div>
        <div className="mx-auto max-w-7xl p-4 md:p-8"><Outlet /></div>
      </main>
    </div>
  )
}
