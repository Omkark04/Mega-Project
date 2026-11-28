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

describe('Module 8 (AI Assistant) + Module 9 (Super Admin Platform Console)', () => {
  let superAdminToken;
  let companyAdminToken;
  let companyId;
  let projectId;

  it('sets up a Super Admin and a Tenant Company with an active project', async () => {
    await User.create({
      name: 'Platform Super Admin',
      email: 'super@worksync.io',
      password: 'Password123',
      role: 'super_admin',
      isEmailVerified: true,
    });
    const saLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'super@worksync.io',
      password: 'Password123',
    });
    superAdminToken = saLogin.body.data.accessToken;

    await request(app).post('/api/v1/auth/register').send({
      name: 'Asha Admin',
      companyName: 'Nova Tech',
      email: 'asha@novatech.io',
      password: 'Password123',
    });
    const caLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'asha@novatech.io',
      password: 'Password123',
    });
    companyAdminToken = caLogin.body.data.accessToken;
    companyId = caLogin.body.data.company._id;

    const proj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({ name: 'E-Commerce Storefront', key: 'NOVA', status: 'active' });
    projectId = proj.body.data._id;
  });

  it('generates AI task breakdown, AI task description, and AI project executive summary', async () => {
    const genTasks = await request(app)
      .post('/api/v1/ai/generate-tasks')
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({
        projectId,
        prompt: 'Create an e-commerce website with authentication and payment gateway',
      });
    expect(genTasks.status).toBe(200);
    expect(genTasks.body.data.tasks.length).toBeGreaterThanOrEqual(6);

    const genDesc = await request(app)
      .post('/api/v1/ai/task-description')
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({ title: 'Develop Login Page', projectId });
    expect(genDesc.status).toBe(200);
    expect(genDesc.body.data.description).toBeTruthy();
    expect(genDesc.body.data.requirements.length).toBeGreaterThan(0);
    expect(genDesc.body.data.acceptanceCriteria.length).toBeGreaterThan(0);

    // Bulk create generated tasks then run AI Project Summary
    await request(app)
      .post(`/api/v1/projects/${projectId}/tasks/bulk`)
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({ tasks: genTasks.body.data.tasks.slice(0, 3) });

    const summary = await request(app)
      .post(`/api/v1/ai/project-summary/${projectId}`)
      .set('Authorization', `Bearer ${companyAdminToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.totalTasks).toBe(3);
    expect(summary.body.data.potentialRisks.length).toBeGreaterThan(0);
    expect(summary.body.data.recommendations.length).toBeGreaterThan(0);
  });

  it('allows Super Admin to list companies, inspect usage, suspend/reactivate, and blocks tenant users when suspended', async () => {
    // Non-super-admin cannot access /admin routes
    const forbidden = await request(app).get('/api/v1/admin/companies').set('Authorization', `Bearer ${companyAdminToken}`);
    expect(forbidden.status).toBe(403);

    const stats = await request(app).get('/api/v1/admin/stats').set('Authorization', `Bearer ${superAdminToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalCompanies).toBe(1);
    expect(stats.body.data.monthlyGrowth).toHaveLength(6);

    const list = await request(app).get('/api/v1/admin/companies').set('Authorization', `Bearer ${superAdminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data[0].usage.projects).toBe(1);
    expect(list.body.data[0].usage.tasks).toBe(3);

    const details = await request(app).get(`/api/v1/admin/companies/${companyId}`).set('Authorization', `Bearer ${superAdminToken}`);
    expect(details.status).toBe(200);
    expect(details.body.data.employees).toHaveLength(1);

    // Suspend company -> immediately invalidates tenant user's JWT
    const suspend = await request(app)
      .patch(`/api/v1/admin/companies/${companyId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'suspended', plan: 'enterprise' });
    expect(suspend.status).toBe(200);
    expect(suspend.body.data.status).toBe('suspended');
    expect(suspend.body.data.plan).toBe('enterprise');

    const blocked = await request(app).get('/api/v1/projects').set('Authorization', `Bearer ${companyAdminToken}`);
    expect([401, 403]).toContain(blocked.status);

    // Reactivate company -> user can log in again
    const reactivate = await request(app)
      .patch(`/api/v1/admin/companies/${companyId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'active' });
    expect(reactivate.status).toBe(200);
    expect(reactivate.body.data.status).toBe('active');

    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'asha@novatech.io',
      password: 'Password123',
    });
    expect(relogin.status).toBe(200);
  });
});
