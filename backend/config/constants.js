module.exports = {
  ROLES: { SUPER_ADMIN: 'super_admin', COMPANY_ADMIN: 'company_admin', PROJECT_MANAGER: 'project_manager', EMPLOYEE: 'employee' },
  PROJECT_STATUS: ['planning', 'active', 'on_hold', 'completed', 'archived'],
  TASK_STATUS: ['todo', 'in_progress', 'in_review', 'completed'],
  TASK_PRIORITY: ['low', 'medium', 'high', 'urgent'],
  CONVERSATION_TYPES: ['direct', 'group', 'project'],
  NOTIFICATION_TYPES: [
    'task_assigned', 'task_status_changed', 'task_comment', 'mention', 'deadline_approaching',
    'task_overdue', 'project_member_added', 'project_deadline_changed', 'invite_accepted',
    'chat_message', 'system',
  ],
  UPLOAD: {
    MAX_BYTES: 25 * 1024 * 1024,
    MAX_IMAGE_BYTES: 5 * 1024 * 1024,
    ALLOWED_MIME: [
      'image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/csv',
      'application/zip',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
  },
};
