const { connectDB, mongoose } = require('../config/db');
const Company = require('../models/Company');
const User = require('../models/User');
const Department = require('../models/Department');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Task = require('../models/Task');
const Subtask = require('../models/Subtask');
const Comment = require('../models/Comment');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const { recomputeProjectStats } = require('../services/project.service');

const PASSWORD = 'Password123';

async function seed() {
  await connectDB();

  // 1. Platform Super Admin
  let superAdmin = await User.findOne({ email: 'superadmin@worksync.com' });
  if (!superAdmin) {
    superAdmin = await User.create({
      name: 'WorkSync Super Admin',
      email: 'superadmin@worksync.com',
      password: PASSWORD,
      role: 'super_admin',
      jobTitle: 'Platform Operator',
      isEmailVerified: true,
    });
  }

  // 2. Demo Company Workspace (idempotent reset of demo company if re-run)
  const existingCompany = await Company.findOne({ slug: 'worksync-labs' });
  if (existingCompany) {
    const cid = existingCompany._id;
    await Promise.all([
      Notification.deleteMany({ companyId: cid }),
      Message.deleteMany({ companyId: cid }),
      Conversation.deleteMany({ companyId: cid }),
      Comment.deleteMany({ companyId: cid }),
      Subtask.deleteMany({ companyId: cid }),
      Task.deleteMany({ companyId: cid }),
      ProjectMember.deleteMany({ companyId: cid }),
      Project.deleteMany({ companyId: cid }),
      Department.deleteMany({ companyId: cid }),
      ActivityLog.deleteMany({ companyId: cid }),
      User.deleteMany({ companyId: cid }),
      Company.deleteOne({ _id: cid }),
    ]);
  }

  const company = await Company.create({
    name: 'WorkSync Labs',
    slug: 'worksync-labs',
    industry: 'Software & SaaS',
    website: 'https://worksync.io',
    size: '11-50',
    timezone: 'Asia/Kolkata',
    status: 'active',
    plan: 'pro',
  });

  // Company Admin
  const admin = await User.create({
    name: 'Asha Rao',
    email: 'admin@worksync.com',
    password: PASSWORD,
    role: 'company_admin',
    companyId: company._id,
    jobTitle: 'Founder & CEO',
    isEmailVerified: true,
  });
  company.ownerId = admin._id;
  await company.save();

  // Departments
  const [engDept, designDept, productDept, hrDept] = await Department.insertMany([
    { companyId: company._id, name: 'Development', description: 'Frontend, Backend, and DevOps Engineering' },
    { companyId: company._id, name: 'Design', description: 'UI/UX, Brand, and Design Systems' },
    { companyId: company._id, name: 'Product Management', description: 'Product strategy and delivery' },
    { companyId: company._id, name: 'HR & Operations', description: 'People operations and recruiting' },
  ]);

  // 3 Project Managers
  const rahul = await User.create({
    name: 'Rahul Verma',
    email: 'rahul@worksync.com',
    password: PASSWORD,
    role: 'project_manager',
    companyId: company._id,
    departmentId: productDept._id,
    jobTitle: 'Senior Project Manager',
    isEmailVerified: true,
  });
  const neha = await User.create({
    name: 'Neha Kapoor',
    email: 'neha@worksync.com',
    password: PASSWORD,
    role: 'project_manager',
    companyId: company._id,
    departmentId: productDept._id,
    jobTitle: 'Technical Project Manager',
    isEmailVerified: true,
  });
  const vikram = await User.create({
    name: 'Vikram Mehta',
    email: 'vikram@worksync.com',
    password: PASSWORD,
    role: 'project_manager',
    companyId: company._id,
    departmentId: productDept._id,
    jobTitle: 'Delivery Manager',
    isEmailVerified: true,
  });

  // Key Employees from Project Brief + Team
  const amit = await User.create({
    name: 'Amit Sharma',
    email: 'amit@worksync.com',
    password: PASSWORD,
    role: 'employee',
    companyId: company._id,
    departmentId: engDept._id,
    jobTitle: 'Frontend Developer',
    isEmailVerified: true,
  });
  const priya = await User.create({
    name: 'Priya Nair',
    email: 'priya@worksync.com',
    password: PASSWORD,
    role: 'employee',
    companyId: company._id,
    departmentId: engDept._id,
    jobTitle: 'Backend Developer',
    isEmailVerified: true,
  });
  const sneha = await User.create({
    name: 'Sneha Kulkarni',
    email: 'sneha@worksync.com',
    password: PASSWORD,
    role: 'employee',
    companyId: company._id,
    departmentId: designDept._id,
    jobTitle: 'UI/UX Designer',
    isEmailVerified: true,
  });
  const rohan = await User.create({
    name: 'Rohan Desai',
    email: 'rohan@worksync.com',
    password: PASSWORD,
    role: 'employee',
    companyId: company._id,
    departmentId: engDept._id,
    jobTitle: 'Full-Stack Engineer',
    isEmailVerified: true,
  });
  const kavya = await User.create({
    name: 'Kavya Iyer',
    email: 'kavya@worksync.com',
    password: PASSWORD,
    role: 'employee',
    companyId: company._id,
    departmentId: designDept._id,
    jobTitle: 'Product Designer',
    isEmailVerified: true,
  });

  engDept.headId = priya._id;
  designDept.headId = sneha._id;
  productDept.headId = rahul._id;
  hrDept.headId = admin._id;
  await Promise.all([engDept.save(), designDept.save(), productDept.save(), hrDept.save()]);

  const now = new Date();
  const daysFromNow = (d) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  // Project 1: E-Commerce Website (from project brief)
  const ecom = await Project.create({
    companyId: company._id,
    name: 'E-Commerce Website',
    key: 'ECOM',
    description: 'Full-featured storefront with authentication, product catalog, cart, and Stripe checkout.',
    managerId: rahul._id,
    departmentId: engDept._id,
    startDate: daysFromNow(-14),
    deadline: daysFromNow(16),
    budget: { amount: 45000, currency: 'USD' },
    status: 'active',
    taskSeq: 8,
    createdBy: rahul._id,
  });

  const ecomMembers = [
    { userId: rahul._id, projectRole: 'Project Manager' },
    { userId: amit._id, projectRole: 'Frontend Developer' },
    { userId: priya._id, projectRole: 'Backend Developer' },
    { userId: sneha._id, projectRole: 'UI/UX Designer' },
    { userId: rohan._id, projectRole: 'Full-Stack Engineer' },
  ];
  await ProjectMember.insertMany(ecomMembers.map((m) => ({ ...m, companyId: company._id, projectId: ecom._id, addedBy: rahul._id })));

  const ecomConv = await Conversation.create({
    companyId: company._id,
    type: 'project',
    name: ecom.name,
    projectId: ecom._id,
    createdBy: rahul._id,
    participants: ecomMembers.map((m, i) => ({ userId: m.userId, role: i === 0 ? 'admin' : 'member', joinedAt: now })),
  });
  ecom.conversationId = ecomConv._id;
  await ecom.save();

  const ecomTasks = await Task.insertMany([
    {
      companyId: company._id, projectId: ecom._id, number: 1,
      title: 'Database Design & Mongoose Models',
      description: 'Design MongoDB collections for users, products, orders, and payments with compound indexes.',
      status: 'completed', position: 1000, priority: 'high',
      assignees: [priya._id], reporterId: rahul._id,
      dueDate: daysFromNow(-7), completedAt: daysFromNow(-8), labels: ['backend', 'database'],
    },
    {
      companyId: company._id, projectId: ecom._id, number: 2,
      title: 'JWT Authentication & RBAC Middleware',
      description: 'Implement access/refresh tokens, password hashing, and role guards.',
      status: 'completed', position: 2000, priority: 'high',
      assignees: [priya._id], reporterId: rahul._id,
      dueDate: daysFromNow(-4), completedAt: daysFromNow(-5), labels: ['backend', 'security'],
    },
    {
      companyId: company._id, projectId: ecom._id, number: 3,
      title: 'Payment UI & Checkout Flow',
      description: 'Build responsive checkout steps, address form, and order summary card.',
      status: 'in_review', position: 1000, priority: 'high',
      assignees: [sneha._id, amit._id], reporterId: rahul._id,
      dueDate: daysFromNow(2), labels: ['design', 'frontend'],
    },
    {
      companyId: company._id, projectId: ecom._id, number: 4,
      title: 'End-to-End Integration Testing',
      description: 'Write Vitest & Supertest suites covering auth, cart, and order placement.',
      status: 'in_review', position: 2000, priority: 'medium',
      assignees: [rohan._id], reporterId: rahul._id,
      dueDate: daysFromNow(4), labels: ['qa', 'testing'],
    },
    {
      companyId: company._id, projectId: ecom._id, number: 5,
      title: 'Product Catalog API Integration',
      description: 'Connect product filters, search, and pagination with TanStack Query.',
      status: 'in_progress', position: 1000, priority: 'high',
      assignees: [amit._id], reporterId: rahul._id,
      dueDate: daysFromNow(3), labels: ['frontend', 'api'],
    },
    {
      companyId: company._id, projectId: ecom._id, number: 6,
      title: 'Admin Order Dashboard',
      description: 'Real-time order metrics and status management table.',
      status: 'in_progress', position: 2000, priority: 'medium',
      assignees: [amit._id, rohan._id], reporterId: rahul._id,
      dueDate: daysFromNow(6), labels: ['frontend'],
    },
    {
      companyId: company._id, projectId: ecom._id, number: 7,
      title: 'Payment Gateway Webhook Integration',
      description: 'Handle payment confirmation and refund webhooks with idempotency.',
      status: 'todo', position: 1000, priority: 'urgent',
      assignees: [priya._id], reporterId: rahul._id,
      dueDate: daysFromNow(-1), labels: ['backend', 'payments'], // overdue sample
    },
    {
      companyId: company._id, projectId: ecom._id, number: 8,
      title: 'Login & Signup UI Polish',
      description: 'Add password strength indicator, dark mode toggle, and micro-interactions.',
      status: 'todo', position: 2000, priority: 'low',
      assignees: [sneha._id], reporterId: rahul._id,
      dueDate: daysFromNow(9), labels: ['design'],
    },
  ]);

  await Subtask.insertMany([
    { companyId: company._id, taskId: ecomTasks[4]._id, title: 'Wire search debounce hook', isDone: true, order: 1, completedAt: now },
    { companyId: company._id, taskId: ecomTasks[4]._id, title: 'Add skeleton loader cards', isDone: true, order: 2, completedAt: now },
    { companyId: company._id, taskId: ecomTasks[4]._id, title: 'Handle empty filter state', isDone: false, order: 3 },
  ]);
  await Task.updateOne({ _id: ecomTasks[4]._id }, { checklistCount: { total: 3, done: 2 }, commentCount: 2 });

  await Comment.insertMany([
    {
      companyId: company._id, projectId: ecom._id, taskId: ecomTasks[4]._id,
      authorId: rahul._id, body: '@Amit How much of the catalog integration is completed?', mentions: [amit._id],
    },
    {
      companyId: company._id, projectId: ecom._id, taskId: ecomTasks[4]._id,
      authorId: amit._id, body: 'Frontend is 80% completed. Finishing the empty state today.', mentions: [rahul._id],
    },
  ]);

  // Seed Project Chat Messages (from project brief)
  const chatMsgs = await Message.insertMany([
    { companyId: company._id, conversationId: ecomConv._id, senderId: rahul._id, body: 'How much work is completed on the E-Commerce release?' },
    { companyId: company._id, conversationId: ecomConv._id, senderId: amit._id, body: 'Frontend is 80% completed.' },
    { companyId: company._id, conversationId: ecomConv._id, senderId: priya._id, body: 'Backend APIs are ready.' },
    { companyId: company._id, conversationId: ecomConv._id, senderId: sneha._id, body: 'I will upload the final design today.' },
  ]);
  const lastMsg = chatMsgs[chatMsgs.length - 1];
  ecomConv.lastMessage = { messageId: lastMsg._id, senderId: lastMsg.senderId, preview: lastMsg.body, at: lastMsg.createdAt };
  await ecomConv.save();

  // Project 2: Mobile Banking Design System
  const mob = await Project.create({
    companyId: company._id,
    name: 'Design System 2.0',
    key: 'DSYS',
    description: 'Unified light/dark component library and tokens across web and mobile.',
    managerId: neha._id,
    departmentId: designDept._id,
    startDate: daysFromNow(-25),
    deadline: daysFromNow(10),
    budget: { amount: 28000, currency: 'USD' },
    status: 'active',
    taskSeq: 2,
    createdBy: neha._id,
  });
  await ProjectMember.insertMany([
    { companyId: company._id, projectId: mob._id, userId: neha._id, projectRole: 'Project Manager', addedBy: admin._id },
    { companyId: company._id, projectId: mob._id, userId: sneha._id, projectRole: 'Lead Designer', addedBy: neha._id },
    { companyId: company._id, projectId: mob._id, userId: kavya._id, projectRole: 'Product Designer', addedBy: neha._id },
  ]);
  await Task.insertMany([
    {
      companyId: company._id, projectId: mob._id, number: 1,
      title: 'Audit color contrast for WCAG 2.1 AA', status: 'completed', position: 1000,
      priority: 'high', assignees: [sneha._id], reporterId: neha._id, completedAt: daysFromNow(-3),
    },
    {
      companyId: company._id, projectId: mob._id, number: 2,
      title: 'Figma token export pipeline', status: 'in_progress', position: 1000,
      priority: 'medium', assignees: [kavya._id], reporterId: neha._id, dueDate: daysFromNow(5),
    },
  ]);

  // Project 3: Completed project for analytics charts
  const crm = await Project.create({
    companyId: company._id,
    name: 'Internal HR Onboarding Portal',
    key: 'HRON',
    description: 'Automated employee invitation and department directory.',
    managerId: vikram._id,
    departmentId: hrDept._id,
    startDate: daysFromNow(-45),
    deadline: daysFromNow(-10),
    status: 'completed',
    completedAt: daysFromNow(-12),
    taskSeq: 1,
    createdBy: admin._id,
  });
  await Task.create({
    companyId: company._id, projectId: crm._id, number: 1,
    title: 'Deploy invitation email templates', status: 'completed', position: 1000,
    priority: 'medium', assignees: [rohan._id], reporterId: vikram._id, completedAt: daysFromNow(-12),
  });

  await Promise.all([
    recomputeProjectStats(company._id, ecom._id),
    recomputeProjectStats(company._id, mob._id),
    recomputeProjectStats(company._id, crm._id),
  ]);

  // Seed sample notifications across roles
  await Notification.insertMany([
    {
      companyId: company._id, userId: amit._id, actorId: rahul._id, type: 'task_assigned',
      title: 'New task assigned: Product Catalog API Integration',
      body: 'Project: E-Commerce Website',
      entity: { type: 'task', id: ecomTasks[4]._id, projectId: ecom._id },
    },
    {
      companyId: company._id, userId: amit._id, actorId: rahul._id, type: 'mention',
      title: 'Rahul Verma mentioned you on "Product Catalog API Integration"',
      body: '@Amit How much of the catalog integration is completed?',
      entity: { type: 'task', id: ecomTasks[4]._id, projectId: ecom._id },
    },
    {
      companyId: company._id, userId: priya._id, actorId: rahul._id, type: 'task_overdue',
      title: 'Task overdue: Payment Gateway Webhook Integration',
      body: 'Project: E-Commerce Website',
      entity: { type: 'task', id: ecomTasks[6]._id, projectId: ecom._id },
    },
    {
      companyId: company._id, userId: rahul._id, actorId: amit._id, type: 'task_comment',
      title: 'New comment on "Product Catalog API Integration"',
      body: 'Amit Sharma: Frontend is 80% completed. Finishing the empty state today.',
      entity: { type: 'task', id: ecomTasks[4]._id, projectId: ecom._id },
    },
    {
      companyId: company._id, userId: admin._id, actorId: rahul._id, type: 'project_deadline_changed',
      title: 'E-Commerce Website is 25% complete',
      body: '1 overdue task requires review',
      entity: { type: 'project', id: ecom._id, projectId: ecom._id },
    },
  ]);

  console.log('\n============================================================');
  console.log('WorkSync Demo Workspace Seeded Successfully!');
  console.log('============================================================');
  console.log('All demo accounts use password:  Password123\n');
  console.log('  Company Admin    : admin@worksync.com');
  console.log('  Project Manager  : rahul@worksync.com   (manages E-Commerce Website)');
  console.log('  Project Manager  : neha@worksync.com    (manages Design System 2.0)');
  console.log('  Employee (FE)    : amit@worksync.com');
  console.log('  Employee (BE)    : priya@worksync.com');
  console.log('  Employee (UI/UX) : sneha@worksync.com');
  console.log('  Super Admin      : superadmin@worksync.com');
  console.log('============================================================\n');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
