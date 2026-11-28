import { ROLES } from './constants'

export const ASSIGNABLE_ROLES = [
  { value: ROLES.EMPLOYEE, label: 'Employee' },
  { value: ROLES.PROJECT_MANAGER, label: 'Project Manager' },
  { value: ROLES.COMPANY_ADMIN, label: 'Company Admin' },
]

const fieldLabel = (f) => ({ departmentId: 'department', jobTitle: 'job title', isActive: 'status', dueDate: 'due date', startDate: 'start date' }[f] || f)

// Human readable activity feed text
export function describeActivity(item) {
  const who = item.actorId?.name || 'Someone'
  const m = item.metadata || {}
  const changes = item.changes || []
  switch (item.action) {
    case 'company.created': return `${who} created the workspace ${m.name || ''}`
    case 'company.updated': return `${who} updated workspace ${changes.map((c) => fieldLabel(c.field)).join(', ')}`
    case 'company.logo_updated': return `${who} changed the company logo`
    case 'department.created': return `${who} created department "${m.name}"`
    case 'department.updated': return `${who} updated department "${m.name}"`
    case 'department.deleted': return `${who} deleted department "${m.name}"`
    case 'invitation.sent': return `${who} invited ${m.email} as ${String(m.role || '').replace('_', ' ')}`
    case 'invitation.revoked': return `${who} revoked the invitation for ${m.email}`
    case 'invitation.accepted': return `${m.name || who} joined the workspace`
    case 'employee.updated': return `${who} updated ${m.name || 'an employee'} (${changes.map((c) => fieldLabel(c.field)).join(', ')})`
    case 'employee.removed': return `${who} removed ${m.name || 'an employee'}`
    case 'project.created': return `${who} created project "${m.name}" (${m.key})`
    case 'project.updated': return `${who} updated project "${m.name || ''}" (${changes.map((c) => fieldLabel(c.field)).join(', ') || 'details'})`
    case 'project.manager_assigned': return `${who} assigned ${m.managerName || 'a new manager'} to "${m.name}"`
    case 'project.member_added': return `${who} added ${m.memberName || 'a member'} to "${m.name}"`
    case 'project.member_removed': return `${who} removed a member from "${m.name}"`
    case 'project.deleted': return `${who} archived project "${m.name}"`
    case 'task.created': return `${who} created task ${m.key ? `${m.key} ` : ''}"${m.title}"`
    case 'task.bulk_created': return `${who} created ${m.count} tasks`
    case 'task.status_changed': {
      const sc = changes.find((c) => c.field === 'status')
      return `${who} moved "${m.title}" from ${String(sc?.from || '').replace('_', ' ')} to ${String(sc?.to || '').replace('_', ' ')}`
    }
    case 'task.updated': return `${who} updated "${m.title}" (${changes.map((c) => fieldLabel(c.field)).join(', ')})`
    case 'task.deleted': return `${who} deleted task "${m.title}"`
    case 'task.commented': return `${who} commented on "${m.title}": ${m.preview || ''}`
    case 'task.attachment_added': return `${who} attached "${m.filename}"`
    default: return `${who} - ${item.action}`
  }
}
