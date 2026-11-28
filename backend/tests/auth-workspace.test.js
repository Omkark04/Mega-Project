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

describe('Module 1 (Auth & RBAC) + Module 2 (Company & Workspace)', () => {
  let tokenA;
  let tokenB;
  let deptAId;
  let inviteToken;
  let employeeAId;

  it('registers Company A admin, logs in, and returns profile + permissions', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Asha Rao',
      companyName: 'Acme Labs',
      email: 'asha@acme.com',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.emailVerificationRequired).toBe(false);

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'asha@acme.com',
      password: 'Password123',
    });
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeTruthy();
    expect(login.body.data.user.role).toBe('company_admin');
    expect(login.body.data.company.name).toBe('Acme Labs');
    expect(login.headers['set-cookie']?.[0]).toContain('refreshToken=');
    tokenA = login.body.data.accessToken;
  });

  it('registers Company B admin for tenant isolation checks', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Vikram Sen',
      companyName: 'Beta Works',
      email: 'vikram@beta.com',
      password: 'Password123',
    });
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'vikram@beta.com',
      password: 'Password123',
    });
    tokenB = login.body.data.accessToken;
  });

  it('updates workspace info and creates a department in Company A', async () => {
    const patch = await request(app)
      .patch('/api/v1/company')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ industry: 'SaaS', size: '11-50', website: 'https://acme.com' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.industry).toBe('SaaS');

    const dept = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Engineering', description: 'Product engineering' });
    expect(dept.status).toBe(201);
    deptAId = dept.body.data._id;
  });

  it('enforces tenant isolation: Company B cannot see or mutate Company A departments', async () => {
    const listB = await request(app).get('/api/v1/departments').set('Authorization', `Bearer ${tokenB}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(0);

    const patchCross = await request(app)
      .patch(`/api/v1/departments/${deptAId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Hijacked' });
    expect(patchCross.status).toBe(404);
  });

  it('invites an employee, accepts the invitation, and enforces RBAC on employee role', async () => {
    const inv = await request(app)
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ email: 'dev@acme.com', role: 'employee', departmentId: deptAId, jobTitle: 'Frontend Dev' });
    expect(inv.status).toBe(201);
    const link = inv.body.data.devInviteLink;
    expect(link).toContain('token=');
    inviteToken = link.split('token=')[1];

    const preview = await request(app).get(`/api/v1/auth/invite/${inviteToken}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.companyName).toBe('Acme Labs');

    const accept = await request(app).post('/api/v1/auth/accept-invite').send({
      token: inviteToken,
      name: 'Rohit Sharma',
      password: 'Password123',
    });
    expect(accept.status).toBe(200);

    const empLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'dev@acme.com',
      password: 'Password123',
    });
    expect(empLogin.status).toBe(200);
    const empToken = empLogin.body.data.accessToken;
    employeeAId = empLogin.body.data.user._id;

    // RBAC: employee cannot create departments or update workspace
    const forbiddenDept = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ name: 'Shadow IT' });
    expect(forbiddenDept.status).toBe(403);

    const forbiddenCompany = await request(app)
      .patch('/api/v1/company')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ name: 'Pwned' });
    expect(forbiddenCompany.status).toBe(403);
  });

  it('allows admin to update employee role and protects workspace owner from removal', async () => {
    const promote = await request(app)
      .patch(`/api/v1/employees/${employeeAId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ role: 'project_manager' });
    expect(promote.status).toBe(200);
    expect(promote.body.data.role).toBe('project_manager');

    const owner = await User.findOne({ email: 'asha@acme.com' });
    const removeSelf = await request(app)
      .delete(`/api/v1/employees/${owner._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(removeSelf.status).toBe(400);
  });

  it('records workspace activity logs', async () => {
    const act = await request(app).get('/api/v1/company/activity').set('Authorization', `Bearer ${tokenA}`);
    expect(act.status).toBe(200);
    expect(act.body.data.length).toBeGreaterThanOrEqual(3);
  });
});
