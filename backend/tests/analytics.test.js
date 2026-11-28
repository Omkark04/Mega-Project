const { describe, it, expect, beforeAll, afterAll } = require('vitest');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.SKIP_EMAIL_VERIFICATION = 'true';
process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-123456';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/worksync-test';

const app = require('../app');
const User = require('../models/User');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Module 7 (Role-Based Dashboards & Analytics)', () => {
  let adminToken;
  let pmToken;
  let empToken;
  let superAdminToken;
  let deptId;
  let empId;
  let projectId;
  let task1Id;

  it('seeds a company with Department, PM, Employee, Projects, and Completed/Pending/Overdue Tasks', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Admin Asha', companyName: 'Analytics Corp', email: 'asha@analytics.io', password: 'Password123',
    });
    const aLogin = await request(app).post('/api/v1/auth/login').send({ email: 'asha@analytics.io', password: 'Password123' });
    adminToken = aLogin.body.data.accessToken;

    const dept = await request(app).post('/api/v1/departments').set('Authorization', `Bearer ${adminToken}`).send({
      name: 'Engineering',
    });
    deptId = dept.body.data._id;

    // Invite PM
    const invPm = await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${adminToken}`).send({
      email: 'pm@analytics.io', role: 'project_manager', departmentId: deptId,
    });
    await request(app).post('/api/v1/auth/accept-invite').send({
      token: invPm.body.data.devInviteLink.split('token=')[1], name: 'Rahul PM', password: 'Password123',
    });
    const pmLogin = await request(app).post('/api/v1/auth/login').send({ email: 'pm@analytics.io', password: 'Password123' });
    pmToken = pmLogin.body.data.accessToken;

    // Invite Employee
    const invEmp = await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${adminToken}`).send({
      email: 'dev@analytics.io', role: 'employee', departmentId: deptId, jobTitle: 'Backend Developer',
    });
    await request(app).post('/api/v1/auth/accept-invite').send({
      token: invEmp.body.data.devInviteLink.split('token=')[1], name: 'Priya Dev', password: 'Password123',
    });
    const empLogin = await request(app).post('/api/v1/auth/login').send({ email: 'dev@analytics.io', password: 'Password123' });
    empToken = empLogin.body.data.accessToken;
    empId = empLogin.body.data.user._id;

    // Create active project + tasks
    const proj = await request(app).post('/api/v1/projects').set('Authorization', `Bearer ${pmToken}`).send({
      name: 'Billing Portal', key: 'BILL', status: 'active', departmentId: deptId,
      members: [{ userId: empId, projectRole: 'Backend Developer' }],
    });
    projectId = proj.body.data._id;

    // Task 1 -> complete it
    const t1 = await request(app).post(`/api/v1/projects/${projectId}/tasks`).set('Authorization', `Bearer ${pmToken}`).send({
      title: 'Design Schema', priority: 'high', assignees: [empId],
    });
    task1Id = t1.body.data._id;
    await request(app).patch(`/api/v1/tasks/${task1Id}/move`).set('Authorization', `Bearer ${empToken}`).send({ status: 'completed' });

    // Task 2 -> overdue pending task
    await request(app).post(`/api/v1/projects/${projectId}/tasks`).set('Authorization', `Bearer ${pmToken}`).send({
      title: 'Stripe Webhook', priority: 'urgent', assignees: [empId], dueDate: '2020-01-01',
    });

    // Create Super Admin for platform metrics
    await User.create({ name: 'Platform Owner', email: 'root@worksync.io', password: 'Password123', role: 'super_admin', isEmailVerified: true });
    const saLogin = await request(app).post('/api/v1/auth/login').send({ email: 'root@worksync.io', password: 'Password123' });
    superAdminToken = saLogin.body.data.accessToken;
  });

  it('computes Company Admin overview KPIs and all 5 Recharts datasets', async () => {
    const overview = await request(app).get('/api/v1/analytics/company/overview').set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data).toMatchObject({
      totalEmployees: 3,
      activeProjects: 1,
      completedProjects: 0,
      pendingTasks: 1,
      completedTasks: 1,
      overdueTasks: 1,
      completionRate: 50,
    });

    const byStatus = await request(app).get('/api/v1/analytics/company/projects-by-status').set('Authorization', `Bearer ${adminToken}`);
    expect(byStatus.status).toBe(200);
    expect(byStatus.body.data.find((s) => s.status === 'active').count).toBe(1);

    const byPriority = await request(app).get('/api/v1/analytics/company/tasks-by-priority').set('Authorization', `Bearer ${adminToken}`);
    expect(byPriority.status).toBe(200);
    expect(byPriority.body.data.find((p) => p.priority === 'high').count).toBe(1);
    expect(byPriority.body.data.find((p) => p.priority === 'urgent').count).toBe(1);

    const prod = await request(app).get('/api/v1/analytics/company/employee-productivity').set('Authorization', `Bearer ${adminToken}`);
    expect(prod.status).toBe(200);
    expect(prod.body.data[0]).toMatchObject({
      name: 'Priya Dev',
      assigned: 2,
      completed: 1,
      pending: 1,
      overdue: 1,
      completionRate: 50,
    });

    const monthly = await request(app).get('/api/v1/analytics/company/monthly-completion').set('Authorization', `Bearer ${adminToken}`);
    expect(monthly.status).toBe(200);
    expect(monthly.body.data).toHaveLength(6);
    expect(monthly.body.data[5].tasksCompleted).toBe(1);

    const deptPerf = await request(app).get('/api/v1/analytics/company/department-performance').set('Authorization', `Bearer ${adminToken}`);
    expect(deptPerf.status).toBe(200);
    expect(deptPerf.body.data[0]).toMatchObject({
      department: 'Engineering',
      totalTasks: 2,
      completed: 1,
      pending: 1,
      overdue: 1,
      completionRate: 50,
    });
  });

  it('computes Project Manager dashboard, Employee dashboard, and enforces RBAC on company analytics', async () => {
    // Employee is forbidden from company-wide analytics
    const forbidden = await request(app).get('/api/v1/analytics/company/overview').set('Authorization', `Bearer ${empToken}`);
    expect(forbidden.status).toBe(403);

    // PM dashboard
    const mgr = await request(app).get('/api/v1/analytics/manager/overview').set('Authorization', `Bearer ${pmToken}`);
    expect(mgr.status).toBe(200);
    expect(mgr.body.data).toMatchObject({
      totalProjects: 1,
      activeProjects: 1,
      pendingTasks: 1,
      completedTasks: 1,
      overdueTasks: 1,
    });
    expect(mgr.body.data.memberWorkload).toHaveLength(2);
    expect(mgr.body.data.upcomingDeadlines).toHaveLength(1);

    // Employee personal dashboard
    const me = await request(app).get('/api/v1/analytics/me').set('Authorization', `Bearer ${empToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      assigned: 2,
      completed: 1,
      pending: 1,
      overdue: 1,
      completionRate: 50,
    });
    expect(me.body.data.myAssignedTasks).toHaveLength(1);
    expect(me.body.data.upcomingDeadlines).toHaveLength(1);

    // Super Admin platform metrics
    const plat = await request(app).get('/api/v1/analytics/platform').set('Authorization', `Bearer ${superAdminToken}`);
    expect(plat.status).toBe(200);
    expect(plat.body.data.totalCompanies).toBe(1);
    expect(plat.body.data.totalTasks).toBe(2);
  });
});
