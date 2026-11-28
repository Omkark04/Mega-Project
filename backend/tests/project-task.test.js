const { describe, it, expect, beforeAll, afterAll } = require('vitest');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.SKIP_EMAIL_VERIFICATION = 'true';
process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-123456';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/worksync-test';

const app = require('../app');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Module 3 (Projects) + Module 4 (Tasks, Kanban, Subtasks, Comments)', () => {
  let adminToken;
  let pmToken;
  let empToken;
  let otherTenantToken;
  let pmId;
  let empId;
  let projectId;
  let task1Id;
  let task2Id;
  let subtaskId;

  it('sets up a company with Admin, Project Manager, Employee, and a second company', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Rahul Admin',
      companyName: 'WorkSync Dev Co',
      email: 'rahul@devco.com',
      password: 'Password123',
    });
    const loginAdmin = await request(app).post('/api/v1/auth/login').send({
      email: 'rahul@devco.com',
      password: 'Password123',
    });
    adminToken = loginAdmin.body.data.accessToken;

    // Invite PM
    const invPm = await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${adminToken}`).send({
      email: 'pm@devco.com', role: 'project_manager', jobTitle: 'Engineering PM',
    });
    const pmInviteToken = invPm.body.data.devInviteLink.split('token=')[1];
    await request(app).post('/api/v1/auth/accept-invite').send({ token: pmInviteToken, name: 'Priya PM', password: 'Password123' });
    const loginPm = await request(app).post('/api/v1/auth/login').send({ email: 'pm@devco.com', password: 'Password123' });
    pmToken = loginPm.body.data.accessToken;
    pmId = loginPm.body.data.user._id;

    // Invite Employee
    const invEmp = await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${adminToken}`).send({
      email: 'amit@devco.com', role: 'employee', jobTitle: 'Frontend Developer',
    });
    const empInviteToken = invEmp.body.data.devInviteLink.split('token=')[1];
    await request(app).post('/api/v1/auth/accept-invite').send({ token: empInviteToken, name: 'Amit Dev', password: 'Password123' });
    const loginEmp = await request(app).post('/api/v1/auth/login').send({ email: 'amit@devco.com', password: 'Password123' });
    empToken = loginEmp.body.data.accessToken;
    empId = loginEmp.body.data.user._id;

    // Second company for isolation
    await request(app).post('/api/v1/auth/register').send({
      name: 'Other Admin', companyName: 'Other Tenant', email: 'admin@other.com', password: 'Password123',
    });
    const loginOther = await request(app).post('/api/v1/auth/login').send({ email: 'admin@other.com', password: 'Password123' });
    otherTenantToken = loginOther.body.data.accessToken;
  });

  it('creates a project, adds employee as member, and blocks cross-tenant access', async () => {
    const create = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${pmToken}`)
      .send({
        name: 'E-Commerce Website',
        key: 'ECOM',
        description: 'Full-featured store with checkout',
        startDate: '2026-12-01',
        deadline: '2026-12-30',
        budget: { amount: 25000, currency: 'USD' },
        status: 'active',
      });
    expect(create.status).toBe(201);
    expect(create.body.data.key).toBe('ECOM');
    expect(create.body.data.conversationId).toBeTruthy();
    projectId = create.body.data._id;

    // Employee is not yet a member -> should not see project
    const beforeJoin = await request(app).get(`/api/v1/projects/${projectId}`).set('Authorization', `Bearer ${empToken}`);
    expect(beforeJoin.status).toBe(404);

    // PM adds employee to project
    const addMem = await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${pmToken}`)
      .send({ userId: empId, projectRole: 'Frontend Developer' });
    expect(addMem.status).toBe(201);

    // Employee can now view project
    const afterJoin = await request(app).get(`/api/v1/projects/${projectId}`).set('Authorization', `Bearer ${empToken}`);
    expect(afterJoin.status).toBe(200);
    expect(afterJoin.body.data.members.length).toBe(2);

    // Cross-tenant admin gets 404
    const cross = await request(app).get(`/api/v1/projects/${projectId}`).set('Authorization', `Bearer ${otherTenantToken}`);
    expect(cross.status).toBe(404);
  });

  it('creates tasks, enforces employee edit restrictions, and computes project progress on Kanban move', async () => {
    const t1 = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${pmToken}`)
      .send({
        title: 'Build Login UI',
        description: 'Responsive login screen with validation',
        priority: 'high',
        assignees: [empId],
        dueDate: '2026-12-10',
        labels: ['frontend', 'auth'],
      });
    expect(t1.status).toBe(201);
    expect(t1.body.data.number).toBe(1);
    task1Id = t1.body.data._id;

    const t2 = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${pmToken}`)
      .send({ title: 'API Integration', priority: 'medium', assignees: [empId] });
    expect(t2.status).toBe(201);
    expect(t2.body.data.number).toBe(2);
    task2Id = t2.body.data._id;

    // Employee sees assigned tasks in /tasks/mine
    const mine = await request(app).get('/api/v1/tasks/mine').set('Authorization', `Bearer ${empToken}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(2);

    // Employee cannot edit priority when employeeCanEditTasks is false
    const forbiddenEdit = await request(app)
      .patch(`/api/v1/tasks/${task1Id}`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ priority: 'urgent' });
    expect(forbiddenEdit.status).toBe(403);

    // Employee CAN drag/move task to Completed on the Kanban board
    const move = await request(app)
      .patch(`/api/v1/tasks/${task1Id}/move`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'completed', afterId: null, beforeId: null });
    expect(move.status).toBe(200);
    expect(move.body.data.status).toBe('completed');
    expect(move.body.data.completedAt).toBeTruthy();

    // Project progress auto-updated to 50% (1 of 2 tasks completed)
    const proj = await request(app).get(`/api/v1/projects/${projectId}`).set('Authorization', `Bearer ${pmToken}`);
    expect(proj.body.data.progress).toBe(50);
    expect(proj.body.data.taskCounts.completed).toBe(1);
    expect(proj.body.data.taskCounts.total).toBe(2);
  });

  it('manages subtasks, task comments with @mentions, and task activity history', async () => {
    const sub = await request(app)
      .post(`/api/v1/tasks/${task2Id}/subtasks`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ title: 'Connect Axios interceptor' });
    expect(sub.status).toBe(201);
    subtaskId = sub.body.data._id;

    const toggle = await request(app)
      .patch(`/api/v1/subtasks/${subtaskId}`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ isDone: true });
    expect(toggle.status).toBe(200);
    expect(toggle.body.data.isDone).toBe(true);

    const taskAfterSub = await request(app).get(`/api/v1/tasks/${task2Id}`).set('Authorization', `Bearer ${empToken}`);
    expect(taskAfterSub.body.data.checklistCount).toEqual({ total: 1, done: 1 });

    // Comment with @mention of PM
    const comment = await request(app)
      .post(`/api/v1/tasks/${task2Id}/comments`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ body: '@Priya Backend APIs are ready for review', mentions: [pmId] });
    expect(comment.status).toBe(201);
    expect(comment.body.data.mentions).toHaveLength(1);

    // Task history records creation, status change and comment
    const history = await request(app).get(`/api/v1/tasks/${task1Id}/activity`).set('Authorization', `Bearer ${empToken}`);
    expect(history.status).toBe(200);
    expect(history.body.data.length).toBeGreaterThanOrEqual(2);
  });
});
