import { Outlet } from 'react-router-dom'
import { CheckCircle2, MessagesSquare, ShieldCheck, Zap } from 'lucide-react'
import ThemeToggle from '@/components/common/ThemeToggle'

const FEATURES = [
  { icon: Zap, title: 'Kanban boards', text: 'Plan and track every task with drag and drop.' },
  { icon: MessagesSquare, title: 'Real-time chat', text: 'Project rooms, direct messages and presence.' },
  { icon: ShieldCheck, title: 'Secure workspaces', text: 'Role-based access with isolated company data.' },
]

export default function AuthLayout() {
  return (
    <div className="auth-bg relative min-h-screen overflow-x-hidden">
      {/* animated background blobs */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 animate-blob rounded-full bg-brand-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] animate-blob rounded-full bg-violet-500/20 blur-3xl [animation-delay:-6s]" />

      <div className="absolute right-4 top-4 z-10"><ThemeToggle /></div>

      <div className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-12 p-6 lg:grid-cols-2">
        <section className="hidden animate-fade-in-up lg:block">
          <div className="mb-8 flex items-center gap-3">
            <div className="brand-gradient flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold text-white shadow-lg shadow-brand-600/30">W</div>
            <span className="text-2xl font-bold tracking-tight">WorkSync</span>
          </div>
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            Projects, tasks and team chat <span className="bg-gradient-to-r from-brand-500 to-violet-500 bg-clip-text text-transparent">in one place</span>
          </h2>
          <p className="mt-4 max-w-md text-slate-500">Replace scattered chats, spreadsheets and emails with one workspace your whole company can run on.</p>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex animate-fade-in-up items-start gap-3" style={{ animationDelay: `${150 + i * 120}ms` }}>
                <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon size={18} /></span>
                <div>
                  <div className="font-medium">{title}</div>
                  <div className="text-sm text-slate-500">{text}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex items-center gap-2 text-sm text-slate-500"><CheckCircle2 size={16} className="text-green-500" /> Free to start - no credit card needed</div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="mb-6 text-center lg:hidden">
            <div className="brand-gradient mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold text-white">W</div>
            <h1 className="text-2xl font-bold">WorkSync</h1>
          </div>
          <div className="animate-fade-in-up rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 [animation-delay:100ms]">
            <Outlet />
          </div>
        </section>
      </div>
    </div>
  )
}
