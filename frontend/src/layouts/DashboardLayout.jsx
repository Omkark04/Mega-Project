import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Bell, FolderKanban, LayoutDashboard, ListChecks, LogOut, Menu, MessageSquare, Settings, Shield, Users, X } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '@/hooks/useAuth'
import Avatar from '@/components/common/Avatar'
import ThemeToggle from '@/components/common/ThemeToggle'
import NotificationBell from '@/components/notifications/NotificationBell'
import * as notificationService from '@/services/notification.service'
import { ROLES, ROLE_LABELS } from '@/utils/constants'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban, hide: [ROLES.SUPER_ADMIN] },
  { to: '/tasks', label: 'My Tasks', icon: ListChecks, hide: [ROLES.SUPER_ADMIN] },
  { to: '/team', label: 'Team', icon: Users, only: [ROLES.COMPANY_ADMIN, ROLES.PROJECT_MANAGER] },
  { to: '/messages', label: 'Messages', icon: MessageSquare },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
  { to: '/admin', label: 'Platform', icon: Shield, only: [ROLES.SUPER_ADMIN] },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function Sidebar({ items, company, unreadNotifications, onNavigate }) {
  return (
    <div className="flex h-full flex-col">
      <Link to="/dashboard" onClick={onNavigate} className="flex items-center gap-3 px-5 py-4">
        {company?.logo?.url
          ? <img src={company.logo.url} alt="" className="h-9 w-9 rounded-lg object-cover" />
          : <div className="brand-gradient flex h-9 w-9 items-center justify-center rounded-lg font-bold text-white">{(company?.name || 'W')[0].toUpperCase()}</div>}
        <div className="min-w-0 leading-tight">
          <div className="truncate font-semibold">{company?.name || 'WorkSync'}</div>
          <div className="text-xs text-slate-500">Workspace</div>
        </div>
      </Link>
      <nav className="flex-1 space-y-1 px-3 py-2">
        {items.map(({ to, label, icon: Icon, badge }, i) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            style={{ animationDelay: `${i * 40}ms` }}
            className={({ isActive }) =>
              clsx('group relative flex animate-fade-in-up items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:translate-x-0.5 hover:bg-slate-100')}
          >
            {({ isActive }) => (
              <>
                <span className={clsx('absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-600 transition-all', isActive ? 'opacity-100' : 'scale-y-0 opacity-0')} />
                <span className="flex items-center gap-3">
                  <Icon size={18} className="transition-transform group-hover:scale-110" /> {label}
                </span>
                {badge === 'notifications' && unreadNotifications > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default function DashboardLayout() {
  const { user, company, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  const items = NAV.filter((i) => (!i.only || i.only.includes(user.role)) && !(i.hide || []).includes(user.role))

  const unreadQ = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationService.unreadCount,
    enabled: user.role !== ROLES.SUPER_ADMIN,
  })
  const unreadNotifications = unreadQ.data?.data?.unread || 0

  const onLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white md:block">
        <Sidebar items={items} company={company} unreadNotifications={unreadNotifications} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-950/50" onClick={() => setDrawer(false)} />
          <aside className="relative h-full w-64 animate-slide-in-left bg-white shadow-2xl">
            <button onClick={() => setDrawer(false)} className="absolute right-3 top-4 rounded-lg p-1 text-slate-500"><X size={18} /></button>
            <Sidebar items={items} company={company} unreadNotifications={unreadNotifications} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
          <button onClick={() => setDrawer(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden" aria-label="Open menu"><Menu size={20} /></button>
          <div className="ml-auto flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
            <div className="hidden text-right leading-tight sm:block">
              <div className="text-sm font-medium">{user.name}</div>
              <div className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</div>
            </div>
            <Avatar name={user.name} src={user.profileImage?.url} />
            <button onClick={onLogout} title="Log out" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-red-600 active:scale-90">
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div key={location.pathname} className="animate-fade-in-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
