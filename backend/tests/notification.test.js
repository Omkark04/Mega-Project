const http = require('http');
const { describe, it, expect, beforeAll, afterAll } = require('vitest');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: Client } = require('socket.io-client');

process.env.NODE_ENV = 'test';
process.env.SKIP_EMAIL_VERIFICATION = 'true';
process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-123456';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/worksync-test';

const app = require('../app');
const { initSockets } = require('../sockets');
const { runDeadlineAndOverdueSweep } = require('../jobs');

let mongod;
let httpServer;
let ioServer;
let baseUrl;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  httpServer = http.createServer(app);
  ioServer = initSockets(httpServer);
  await new Promise((resolve) => httpServer.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

afterAll(async () => {
  if (ioServer) ioServer.close();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Module 6 (Notification System: In-App, Realtime Socket Push, Preferences, Deadline Sweep)', () => {
  let rahulToken;
  let amitToken;
  let amitId;
  let projectId;
  let taskId;

  it('sets up a workspace with Rahul (Admin/PM) and Amit (Employee)', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Rahul Manager', companyName: 'Notify Studio', email: 'rahul@notify.io', password: 'Password123',
    });
    const rLogin = await request(app).post('/api/v1/auth/login').send({ email: 'rahul@notify.io', password: 'Password123' });
    rahulToken = rLogin.body.data.accessToken;

    const inv = await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${rahulToken}`).send({
      email: 'amit@notify.io', role: 'employee',
    });
    const tok = inv.body.data.devInviteLink.split('token=')[1];
    await request(app).post('/api/v1/auth/accept-invite').send({ token: tok, name: 'Amit Dev', password: 'Password123' });

    const aLogin = await request(app).post('/api/v1/auth/login').send({ email: 'amit@notify.io', password: 'Password123' });
    amitToken = aLogin.body.data.accessToken;
    amitId = aLogin.body.data.user._id;
  });

  it('pushes real-time notifications over Socket.IO on project membership, task assignment, and @mention', async () => {
    const amitSocket = Client(baseUrl, { auth: { token: amitToken }, transports: ['websocket'] });
    await new Promise((res) => amitSocket.on('connect', res));

    const received = [];
    amitSocket.on('notification:new', (n) => received.push(n));

    const proj = await request(app).post('/api/v1/projects').set('Authorization', `Bearer ${rahulToken}`).send({
      name: 'Notification Engine', key: 'NTFY', status: 'active',
    });
    projectId = proj.body.data._id;

    // 1. Add Amit to project -> triggers project_member_added
    await request(app)
      .post(`/api/v1/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ userId: amitId, projectRole: 'Developer' });

    // 2. Assign task due in 12 hours -> triggers task_assigned
    const dueSoon = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const taskRes = await request(app)
      .post(`/api/v1/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ title: 'Implement WebSocket Bell', assignees: [amitId], dueDate: dueSoon });
    taskId = taskRes.body.data._id;

    // 3. Mention Amit in a comment -> triggers mention
    await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ body: '@Amit please review the notification payload', mentions: [amitId] });

    // Wait briefly for async notification emissions
    await new Promise((r) => setTimeout(r, 150));
    expect(received.map((n) => n.type)).toEqual(
      expect.arrayContaining(['project_member_added', 'task_assigned', 'mention']),
    );

    amitSocket.disconnect();
  });

  it('runs the deadline/overdue background sweep with deduplication', async () => {
    const firstRun = await runDeadlineAndOverdueSweep();
    expect(firstRun.approaching).toBeGreaterThanOrEqual(1);

    const list1 = await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${amitToken}`);
    const countAfterFirst = list1.body.data.filter((n) => n.type === 'deadline_approaching').length;
    expect(countAfterFirst).toBe(1);

    // Second sweep on the same day is deduplicated by dedupeKey
    await runDeadlineAndOverdueSweep();
    const list2 = await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${amitToken}`);
    const countAfterSecond = list2.body.data.filter((n) => n.type === 'deadline_approaching').length;
    expect(countAfterSecond).toBe(1);
  });

  it('lists unread count, marks single and all notifications as read, and updates preferences', async () => {
    const unreadBefore = await request(app).get('/api/v1/notifications/unread-count').set('Authorization', `Bearer ${amitToken}`);
    expect(unreadBefore.status).toBe(200);
    expect(unreadBefore.body.data.unread).toBeGreaterThanOrEqual(4);

    const list = await request(app).get('/api/v1/notifications?unread=true').set('Authorization', `Bearer ${amitToken}`);
    const firstId = list.body.data[0]._id;

    const markOne = await request(app).patch(`/api/v1/notifications/${firstId}/read`).set('Authorization', `Bearer ${amitToken}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.isRead).toBe(true);

    const markAll = await request(app).post('/api/v1/notifications/read-all').set('Authorization', `Bearer ${amitToken}`);
    expect(markAll.status).toBe(200);

    const unreadAfter = await request(app).get('/api/v1/notifications/unread-count').set('Authorization', `Bearer ${amitToken}`);
    expect(unreadAfter.body.data.unread).toBe(0);

    // Update preferences: disable inApp for task_status_changed
    const prefs = await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${amitToken}`)
      .send({ inApp: { task_status_changed: false }, email: { mention: true } });
    expect(prefs.status).toBe(200);
    expect(prefs.body.data.inApp.task_status_changed).toBe(false);
    expect(prefs.body.data.email.mention).toBe(true);
  });
});
