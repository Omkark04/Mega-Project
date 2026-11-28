import { useState } from 'react'
import { Activity, Building2, MailPlus, Users } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import Tabs from '@/components/common/Tabs'
import EmployeesTab from '@/components/team/EmployeesTab'
import DepartmentsTab from '@/components/team/DepartmentsTab'
import InvitationsTab from '@/components/team/InvitationsTab'
import ActivityTab from '@/components/team/ActivityTab'
import { usePermission } from '@/hooks/usePermission'

export default function Team() {
  const can = usePermission()
  const tabs = [
    { id: 'employees', label: 'Employees', icon: Users },
    { id: 'departments', label: 'Departments', icon: Building2 },
    ...(can('employee:manage') ? [{ id: 'invitations', label: 'Invitations', icon: MailPlus }] : []),
    ...(can('workspace:manage') ? [{ id: 'activity', label: 'Activity', icon: Activity }] : []),
  ]
  const [tab, setTab] = useState('employees')

  return (
    <>
      <PageHeader title="Team" subtitle="Manage employees, departments and invitations" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div key={tab} className="animate-fade-in-up">
        {tab === 'employees' && <EmployeesTab />}
        {tab === 'departments' && <DepartmentsTab />}
        {tab === 'invitations' && <InvitationsTab />}
        {tab === 'activity' && <ActivityTab />}
      </div>
    </>
  )
}
