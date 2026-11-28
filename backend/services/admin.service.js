const Company = require('../models/Company');
const User = require('../models/User');
const Department = require('../models/Department');
const Project = require('../models/Project');
const Task = require('../models/Task');
const AuthToken = require('../models/AuthToken');
const ApiError = require('../utils/ApiError');
const slugify = require('../utils/slugify');
const { serializeCompany } = require('../utils/serializers');
const activity = require('./activity.service');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function uniqueSlug(name) {
  const base = slugify(name) || 'workspace';
  let slug = base;
  for (let i = 0; i < 6 && (await Company.exists({ slug })); i += 1) {
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}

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

exports.listCompanies = async ({ page = 1, limit = 15, status, plan, q }) => {
  const p = Number(page) || 1;
  const lim = Number(limit) || 15;
  const filter = { deletedAt: null };
  if (status) filter.status = status;
  if (plan) filter.plan = plan;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { slug: rx }, { industry: rx }];
  }

  const [companies, total] = await Promise.all([
    Company.find(filter)
      .populate('ownerId', 'name email profileImage lastLoginAt')
      .sort({ createdAt: -1 })
      .skip((p - 1) * lim)
      .limit(lim)
      .lean(),
    Company.countDocuments(filter),
  ]);

  const companyIds = companies.map((c) => c._id);
  const [userCounts, projectCounts, taskCounts] = await Promise.all([
    User.aggregate([
      { $match: { companyId: { $in: companyIds }, deletedAt: null } },
      { $group: { _id: '$companyId', total: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } },
    ]),
    Project.aggregate([
      { $match: { companyId: { $in: companyIds }, deletedAt: null } },
      { $group: { _id: '$companyId', total: { $sum: 1 }, active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } },
    ]),
    Task.aggregate([
      { $match: { companyId: { $in: companyIds }, deletedAt: null } },
      { $group: { _id: '$companyId', total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } },
    ]),
  ]);

  const usersByCompany = Object.fromEntries(userCounts.map((r) => [String(r._id), r]));
  const projectsByCompany = Object.fromEntries(projectCounts.map((r) => [String(r._id), r]));
  const tasksByCompany = Object.fromEntries(taskCounts.map((r) => [String(r._id), r]));

  const items = await Promise.all(
    companies.map(async (c) => {
      const serialized = await serializeCompany(c);
      const u = usersByCompany[String(c._id)] || { total: 0, active: 0 };
      const pr = projectsByCompany[String(c._id)] || { total: 0, active: 0 };
      const tk = tasksByCompany[String(c._id)] || { total: 0, completed: 0 };
      return {
        ...serialized,
        owner: c.ownerId,
        usage: {
          employees: u.total,
          activeEmployees: u.active,
          projects: pr.total,
          activeProjects: pr.active,
          tasks: tk.total,
          completedTasks: tk.completed,
        },
      };
    }),
  );

  return { items, meta: { page: p, limit: lim, total } };
};

exports.createCompany = async (req, { companyName, industry, website, size, plan, timezone, adminName, adminEmail, adminPassword, adminJobTitle }) => {
  if (await User.exists({ email: adminEmail })) {
    throw ApiError.conflict('A user with this admin email already exists');
  }

  const company = await Company.create({
    name: companyName,
    slug: await uniqueSlug(companyName),
    industry: industry || undefined,
    website: website || undefined,
    size: size || undefined,
    plan: plan || 'free',
    timezone: timezone || 'UTC',
    status: 'active',
  });

  let adminUser;
  try {
    adminUser = await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: 'company_admin',
      companyId: company._id,
      jobTitle: adminJobTitle || 'Company Admin',
      isEmailVerified: true, // Super Admin provisioned account is pre-verified
      isActive: true,
    });
  } catch (err) {
    await Company.deleteOne({ _id: company._id });
    throw err;
  }

  company.ownerId = adminUser._id;
  await company.save();

  activity.log({
    companyId: company._id,
    actorId: req.user._id,
    action: 'company.created',
    entity: { type: 'company', id: company._id },
    metadata: { name: company.name, provisionedBySuperAdmin: true },
  });

  return exports.getCompany(company._id);
};

exports.getCompany = async (id) => {
  const company = await Company.findOne({ _id: id, deletedAt: null })
    .populate('ownerId', 'name email profileImage jobTitle lastLoginAt')
    .lean();
  if (!company) throw ApiError.notFound('Company not found');

  const [serialized, employees, departmentCount, projectStats, taskStats] = await Promise.all([
    serializeCompany(company),
    User.find({ companyId: company._id, deletedAt: null })
      .select('name email role jobTitle isActive lastLoginAt createdAt')
      .sort({ role: 1, name: 1 })
      .limit(50)
      .lean(),
    Department.countDocuments({ companyId: company._id }),
    Project.aggregate([
      { $match: { companyId: company._id, deletedAt: null } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      { $match: { companyId: company._id, deletedAt: null } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  return {
    ...serialized,
    owner: company.ownerId,
    departmentCount,
    employees,
    projectsByStatus: Object.fromEntries(projectStats.map((r) => [r._id, r.count])),
    tasksByStatus: Object.fromEntries(taskStats.map((r) => [r._id, r.count])),
  };
};

exports.setCompanyStatus = async (id, { status, plan }) => {
  const company = await Company.findOne({ _id: id, deletedAt: null });
  if (!company) throw ApiError.notFound('Company not found');

  if (status) company.status = status;
  if (plan) company.plan = plan;
  await company.save();

  // If suspended, immediately revoke refresh tokens and bump tokenVersion for all company users
  if (status === 'suspended') {
    const users = await User.find({ companyId: company._id }).select('_id').lean();
    const userIds = users.map((u) => u._id);
    await Promise.all([
      User.updateMany({ companyId: company._id }, { $inc: { tokenVersion: 1 } }),
      AuthToken.updateMany({ userId: { $in: userIds }, type: 'refresh', revokedAt: { $exists: false } }, { revokedAt: new Date() }),
    ]);
  }

  return exports.getCompany(company._id);
};

exports.deleteCompany = async (id) => {
  const company = await Company.findOne({ _id: id, deletedAt: null });
  if (!company) throw ApiError.notFound('Company not found');

  const now = new Date();
  company.status = 'deleted';
  company.deletedAt = now;
  await company.save();

  const users = await User.find({ companyId: company._id }).select('_id').lean();
  const userIds = users.map((u) => u._id);

  await Promise.all([
    User.updateMany({ companyId: company._id }, { isActive: false, $inc: { tokenVersion: 1 } }),
    AuthToken.updateMany({ userId: { $in: userIds }, type: 'refresh', revokedAt: { $exists: false } }, { revokedAt: now }),
  ]);

  return { deleted: true };
};

exports.platformStats = async () => {
  const buckets = lastMonths(6);
  const since = new Date(Date.UTC(buckets[0].year, buckets[0].month - 1, 1));

  const [
    totalCompanies,
    activeCompanies,
    suspendedCompanies,
    totalUsers,
    activeUsers,
    totalProjects,
    totalTasks,
    storageAgg,
    companiesByPlanRows,
    usersByRoleRows,
    companyGrowthRows,
    userGrowthRows,
    recentCompanies,
  ] = await Promise.all([
    Company.countDocuments({ deletedAt: null }),
    Company.countDocuments({ status: 'active', deletedAt: null }),
    Company.countDocuments({ status: 'suspended', deletedAt: null }),
    User.countDocuments({ deletedAt: null }),
    User.countDocuments({ isActive: true, deletedAt: null }),
    Project.countDocuments({ deletedAt: null }),
    Task.countDocuments({ deletedAt: null }),
    Company.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: null, bytes: { $sum: '$storage.usedBytes' } } }]),
    Company.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$plan', count: { $sum: 1 } } }]),
    User.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$role', count: { $sum: 1 } } }]),
    Company.aggregate([
      { $match: { deletedAt: null, createdAt: { $gte: since } } },
      { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $match: { deletedAt: null, createdAt: { $gte: since } } },
      { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    Company.find({ deletedAt: null })
      .populate('ownerId', 'name email')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const planMap = Object.fromEntries(companiesByPlanRows.map((r) => [r._id || 'free', r.count]));
  const roleMap = Object.fromEntries(usersByRoleRows.map((r) => [r._id, r.count]));
  const compMonthMap = Object.fromEntries(companyGrowthRows.map((r) => [`${r._id.y}-${r._id.m}`, r.count]));
  const userMonthMap = Object.fromEntries(userGrowthRows.map((r) => [`${r._id.y}-${r._id.m}`, r.count]));

  return {
    totalCompanies,
    activeCompanies,
    suspendedCompanies,
    totalUsers,
    activeUsers,
    totalProjects,
    totalTasks,
    storageUsedBytes: storageAgg[0]?.bytes || 0,
    companiesByStatus: [
      { status: 'active', label: 'Active', count: activeCompanies },
      { status: 'suspended', label: 'Suspended', count: suspendedCompanies },
    ],
    companiesByPlan: ['free', 'pro', 'enterprise'].map((plan) => ({
      plan,
      label: plan.toUpperCase(),
      count: planMap[plan] || 0,
    })),
    usersByRole: ['company_admin', 'project_manager', 'employee', 'super_admin'].map((role) => ({
      role,
      label: role.replace('_', ' '),
      count: roleMap[role] || 0,
    })),
    monthlyGrowth: buckets.map((b) => ({
      month: b.label,
      newCompanies: compMonthMap[`${b.year}-${b.month}`] || 0,
      newUsers: userMonthMap[`${b.year}-${b.month}`] || 0,
    })),
    recentCompanies: recentCompanies.map((c) => ({
      _id: c._id,
      name: c.name,
      slug: c.slug,
      status: c.status,
      plan: c.plan,
      owner: c.ownerId,
      createdAt: c.createdAt,
    })),
  };
};
