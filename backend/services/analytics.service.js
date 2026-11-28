const User = require('../models/User');
const Company = require('../models/Company');
const Department = require('../models/Department');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const { PROJECT_STATUS, TASK_PRIORITY } = require('../config/constants');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Helper: build last N calendar months [{ year, month, label }]
function lastMonths(count = 6) {
  const now = new Date();
  const list = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    list.push({
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      label: `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
    });
  }
  return list;
}

exports.companyOverview = async (req) => {
  const companyId = req.companyId;
  const now = new Date();

  const [totalEmployees, activeProjects, completedProjects, pendingTasks, completedTasks, overdueTasks] = await Promise.all([
    User.countDocuments({ companyId, isActive: true, deletedAt: null }),
    Project.countDocuments({ companyId, status: 'active', deletedAt: null }),
    Project.countDocuments({ companyId, status: 'completed', deletedAt: null }),
    Task.countDocuments({ companyId, status: { $ne: 'completed' }, deletedAt: null }),
    Task.countDocuments({ companyId, status: 'completed', deletedAt: null }),
    Task.countDocuments({ companyId, status: { $ne: 'completed' }, dueDate: { $lt: now }, deletedAt: null }),
  ]);

  const totalTasks = pendingTasks + completedTasks;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    totalEmployees,
    activeProjects,
    completedProjects,
    pendingTasks,
    completedTasks,
    overdueTasks,
    totalTasks,
    completionRate,
  };
};

exports.projectsByStatus = async (req) => {
  const rows = await Project.aggregate([
    { $match: { companyId: req.companyId, deletedAt: null } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  return PROJECT_STATUS.filter((s) => s !== 'archived' || byStatus[s]).map((status) => ({
    status,
    label: status.replace('_', ' '),
    count: byStatus[status] || 0,
  }));
};

exports.tasksByPriority = async (req) => {
  const rows = await Task.aggregate([
    { $match: { companyId: req.companyId, deletedAt: null } },
    { $group: { _id: '$priority', count: { $sum: 1 } } },
  ]);
  const byPriority = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  return TASK_PRIORITY.map((priority) => ({
    priority,
    count: byPriority[priority] || 0,
  }));
};

exports.employeeProductivity = async (req, { from, to, limit = 10 }) => {
  const companyId = req.companyId;
  const now = new Date();
  const taskMatch = { companyId, deletedAt: null };
  if (from || to) {
    taskMatch.createdAt = {};
    if (from) taskMatch.createdAt.$gte = new Date(from);
    if (to) taskMatch.createdAt.$lte = new Date(to);
  }

  const rows = await Task.aggregate([
    { $match: taskMatch },
    { $unwind: '$assignees' },
    {
      $group: {
        _id: '$assignees',
        assigned: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        inProgress: { $sum: { $cond: [{ $in: ['$status', ['in_progress', 'in_review']] }, 1, 0] } },
        overdue: {
          $sum: {
            $cond: [
              { $and: [{ $ne: ['$status', 'completed'] }, { $ne: ['$dueDate', null] }, { $lt: ['$dueDate', now] }] },
              1,
              0,
            ],
          },
        },
      },
    },
    { $sort: { completed: -1, assigned: -1 } },
    { $limit: Number(limit) || 10 },
  ]);

  const users = await User.find({ _id: { $in: rows.map((r) => r._id) }, companyId })
    .select('name email jobTitle profileImage departmentId')
    .populate('departmentId', 'name')
    .lean();
  const userMap = Object.fromEntries(users.map((u) => [String(u._id), u]));

  return rows
    .filter((r) => userMap[String(r._id)])
    .map((r) => {
      const u = userMap[String(r._id)];
      return {
        userId: u._id,
        name: u.name,
        jobTitle: u.jobTitle,
        department: u.departmentId?.name || null,
        profileImage: u.profileImage,
        assigned: r.assigned,
        completed: r.completed,
        inProgress: r.inProgress,
        pending: r.assigned - r.completed,
        overdue: r.overdue,
        completionRate: r.assigned > 0 ? Math.round((r.completed / r.assigned) * 100) : 0,
      };
    });
};

exports.monthlyCompletion = async (req, { months = 6 } = {}) => {
  const companyId = req.companyId;
  const buckets = lastMonths(Number(months) || 6);
  const first = buckets[0];
  const since = new Date(Date.UTC(first.year, first.month - 1, 1));

  const [projectRows, taskRows] = await Promise.all([
    Project.aggregate([
      { $match: { companyId, deletedAt: null, completedAt: { $gte: since } } },
      { $group: { _id: { y: { $year: '$completedAt' }, m: { $month: '$completedAt' } }, count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      { $match: { companyId, deletedAt: null, completedAt: { $gte: since } } },
      { $group: { _id: { y: { $year: '$completedAt' }, m: { $month: '$completedAt' } }, count: { $sum: 1 } } },
    ]),
  ]);

  const projMap = Object.fromEntries(projectRows.map((r) => [`${r._id.y}-${r._id.m}`, r.count]));
  const taskMap = Object.fromEntries(taskRows.map((r) => [`${r._id.y}-${r._id.m}`, r.count]));

  return buckets.map((b) => ({
    month: b.label,
    year: b.year,
    monthNumber: b.month,
    projectsCompleted: projMap[`${b.year}-${b.month}`] || 0,
    tasksCompleted: taskMap[`${b.year}-${b.month}`] || 0,
  }));
};

exports.departmentPerformance = async (req) => {
  const companyId = req.companyId;
  const now = new Date();

  const [departments, users, tasks] = await Promise.all([
    Department.find({ companyId }).select('name').sort({ name: 1 }).lean(),
    User.find({ companyId, deletedAt: null, departmentId: { $ne: null } }).select('_id departmentId').lean(),
    Task.find({ companyId, deletedAt: null, 'assignees.0': { $exists: true } }).select('assignees status dueDate').lean(),
  ]);

  const userDept = Object.fromEntries(users.map((u) => [String(u._id), String(u.departmentId)]));
  const stats = Object.fromEntries(
    departments.map((d) => [
      String(d._id),
      { departmentId: d._id, department: d.name, employees: 0, totalTasks: 0, completed: 0, pending: 0, overdue: 0 },
    ]),
  );

  users.forEach((u) => {
    const s = stats[String(u.departmentId)];
    if (s) s.employees += 1;
  });

  tasks.forEach((t) => {
    const seenDepts = new Set();
    (t.assignees || []).forEach((uid) => {
      const deptId = userDept[String(uid)];
      if (deptId && stats[deptId]) seenDepts.add(deptId);
    });
    const isOverdue = t.dueDate && t.status !== 'completed' && new Date(t.dueDate) < now;
    seenDepts.forEach((deptId) => {
      const s = stats[deptId];
      s.totalTasks += 1;
      if (t.status === 'completed') s.completed += 1;
      else s.pending += 1;
      if (isOverdue) s.overdue += 1;
    });
  });

  return Object.values(stats).map((s) => ({
    ...s,
    completionRate: s.totalTasks > 0 ? Math.round((s.completed / s.totalTasks) * 100) : 0,
  }));
};

exports.managerOverview = async (req) => {
  const companyId = req.companyId;
  const userId = req.user._id;
  const now = new Date();

  const memberships = await ProjectMember.find({ companyId, userId }).select('projectId').lean();
  const memberProjectIds = memberships.map((m) => m.projectId);

  const projects = await Project.find({
    companyId,
    deletedAt: null,
    $or: [{ managerId: userId }, { _id: { $in: memberProjectIds } }],
  })
    .populate('managerId', 'name profileImage')
    .sort({ deadline: 1, createdAt: -1 })
    .lean();

  const projectIds = projects.map((p) => p._id);
  const [tasks, memberRows] = await Promise.all([
    Task.find({ companyId, projectId: { $in: projectIds }, deletedAt: null })
      .populate('assignees', 'name profileImage jobTitle')
      .populate('projectId', 'name key')
      .lean(),
    ProjectMember.find({ companyId, projectId: { $in: projectIds } })
      .populate('userId', 'name profileImage jobTitle')
      .lean(),
  ]);

  let pendingTasks = 0;
  let completedTasks = 0;
  let overdueTasks = 0;
  const byPriorityMap = { low: 0, medium: 0, high: 0, urgent: 0 };
  const byStatusMap = { planning: 0, active: 0, on_hold: 0, completed: 0 };
  const workloadMap = new Map();

  projects.forEach((p) => {
    if (byStatusMap[p.status] !== undefined) byStatusMap[p.status] += 1;
  });

  memberRows.forEach((m) => {
    if (!m.userId) return;
    const uid = String(m.userId._id);
    if (!workloadMap.has(uid)) {
      workloadMap.set(uid, {
        userId: m.userId._id,
        name: m.userId.name,
        jobTitle: m.userId.jobTitle,
        profileImage: m.userId.profileImage,
        assigned: 0,
        completed: 0,
        pending: 0,
        overdue: 0,
      });
    }
  });

  tasks.forEach((t) => {
    const isDone = t.status === 'completed';
    const isLate = !isDone && t.dueDate && new Date(t.dueDate) < now;
    if (isDone) completedTasks += 1;
    else pendingTasks += 1;
    if (isLate) overdueTasks += 1;
    if (byPriorityMap[t.priority] !== undefined) byPriorityMap[t.priority] += 1;

    (t.assignees || []).forEach((a) => {
      const uid = String(a._id);
      if (!workloadMap.has(uid)) {
        workloadMap.set(uid, {
          userId: a._id,
          name: a.name,
          jobTitle: a.jobTitle,
          profileImage: a.profileImage,
          assigned: 0,
          completed: 0,
          pending: 0,
          overdue: 0,
        });
      }
      const w = workloadMap.get(uid);
      w.assigned += 1;
      if (isDone) w.completed += 1;
      else w.pending += 1;
      if (isLate) w.overdue += 1;
    });
  });

  const upcomingDeadlines = tasks
    .filter((t) => t.status !== 'completed' && t.dueDate)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 8)
    .map((t) => ({
      _id: t._id,
      number: t.number,
      title: t.title,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
      project: t.projectId,
      assignees: t.assignees,
    }));

  return {
    totalProjects: projects.length,
    activeProjects: projects.filter((p) => p.status === 'active').length,
    completedProjects: projects.filter((p) => p.status === 'completed').length,
    teamMembers: workloadMap.size,
    pendingTasks,
    completedTasks,
    overdueTasks,
    projectsByStatus: Object.entries(byStatusMap).map(([status, count]) => ({ status, label: status.replace('_', ' '), count })),
    tasksByPriority: TASK_PRIORITY.map((priority) => ({ priority, count: byPriorityMap[priority] || 0 })),
    memberWorkload: [...workloadMap.values()].sort((a, b) => b.assigned - a.assigned),
    upcomingDeadlines,
    projects: projects.slice(0, 6),
  };
};

exports.me = async (req) => {
  const companyId = req.companyId;
  const userId = req.user._id;
  const now = new Date();

  const [tasks, recentNotifications] = await Promise.all([
    Task.find({ companyId, assignees: userId, deletedAt: null })
      .populate('projectId', 'name key status')
      .sort({ dueDate: 1, priority: -1 })
      .lean(),
    Notification.find({ companyId, userId })
      .populate('actorId', 'name profileImage')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  let completed = 0;
  let pending = 0;
  let inProgress = 0;
  let overdue = 0;
  const byStatus = { todo: 0, in_progress: 0, in_review: 0, completed: 0 };
  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };

  tasks.forEach((t) => {
    if (byStatus[t.status] !== undefined) byStatus[t.status] += 1;
    if (byPriority[t.priority] !== undefined) byPriority[t.priority] += 1;
    if (t.status === 'completed') {
      completed += 1;
    } else {
      pending += 1;
      if (t.status === 'in_progress' || t.status === 'in_review') inProgress += 1;
      if (t.dueDate && new Date(t.dueDate) < now) overdue += 1;
    }
  });

  const upcomingDeadlines = tasks
    .filter((t) => t.status !== 'completed' && t.dueDate)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 8);

  const myAssignedTasks = tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 10);

  return {
    assigned: tasks.length,
    completed,
    pending,
    inProgress,
    overdue,
    completionRate: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
    tasksByStatus: Object.entries(byStatus).map(([status, count]) => ({ status, label: status.replace('_', ' '), count })),
    tasksByPriority: TASK_PRIORITY.map((priority) => ({ priority, count: byPriority[priority] || 0 })),
    upcomingDeadlines,
    myAssignedTasks,
    recentNotifications,
  };
};

exports.platform = async () => {
  const adminService = require('./admin.service');
  return adminService.platformStats();
};
