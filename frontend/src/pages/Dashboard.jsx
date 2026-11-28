import PageHeader from '@/components/common/PageHeader'
import AdminDashboard from '@/components/dashboard/AdminDashboard'
import ManagerDashboard from '@/components/dashboard/ManagerDashboard'
import EmployeeDashboard from '@/components/dashboard/EmployeeDashboard'
import PlatformDashboard from '@/components/dashboard/PlatformDashboard'
import { useAuth } from '@/hooks/useAuth'
import { ROLES, ROLE_LABELS } from '@/utils/constants'

export default function Dashboard() {
  const { user, company } = useAuth()
  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name.split(' ')[0]}`}
        subtitle={`${company?.name ? `${company.name} · ` : ''}${ROLE_LABELS[user.role]} Dashboard`}
      />
      {user.role === ROLES.SUPER_ADMIN && <PlatformDashboard />}
      {user.role === ROLES.COMPANY_ADMIN && <AdminDashboard />}
      {user.role === ROLES.PROJECT_MANAGER && <ManagerDashboard />}
      {user.role === ROLES.EMPLOYEE && <EmployeeDashboard />}
    </>
  )
}
