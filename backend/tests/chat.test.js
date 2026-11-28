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

const emitAck = (socket, event, payload) =>
  new Promise((resolve) => socket.emit(event, payload, (ack) => resolve(ack)));

describe('Module 5 (Real-Time Chat, Presence, Typing, Read Receipts)', () => {
  let rahulToken;
  let amitToken;
  let snehaToken;
  let otherCompanyToken;
  let rahulId;
  let amitId;
  let snehaId;
  let directConvId;
  let groupConvId;
  let projectConvId;

  it('registers Company A users (Rahul, Amit, Sneha) and Company B user', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Rahul Manager', companyName: 'Acme Studio', email: 'rahul@acme.io', password: 'Password123',
    });
    const rLogin = await request(app).post('/api/v1/auth/login').send({ email: 'rahul@acme.io', password: 'Password123' });
    rahulToken = rLogin.body.data.accessToken;
    rahulId = rLogin.body.data.user._id;

    // Invite Amit & Sneha
    for (const u of [
      { email: 'amit@acme.io', name: 'Amit Frontend' },
      { email: 'sneha@acme.io', name: 'Sneha Designer' },
    ]) {
      const inv = await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${rahulToken}`).send({
        email: u.email, role: 'employee',
      });
      const tok = inv.body.data.devInviteLink.split('token=')[1];
      await request(app).post('/api/v1/auth/accept-invite').send({ token: tok, name: u.name, password: 'Password123' });
    }
    const aLogin = await request(app).post('/api/v1/auth/login').send({ email: 'amit@acme.io', password: 'Password123' });
    amitToken = aLogin.body.data.accessToken;
    amitId = aLogin.body.data.user._id;

    const sLogin = await request(app).post('/api/v1/auth/login').send({ email: 'sneha@acme.io', password: 'Password123' });
    snehaToken = sLogin.body.data.accessToken;
    snehaId = sLogin.body.data.user._id;

    await request(app).post('/api/v1/auth/register').send({
      name: 'Outsider', companyName: 'Outsider Inc', email: 'out@other.io', password: 'Password123',
    });
    const oLogin = await request(app).post('/api/v1/auth/login').send({ email: 'out@other.io', password: 'Password123' });
    otherCompanyToken = oLogin.body.data.accessToken;
  });

  it('creates an idempotent Direct (1:1) conversation, a Group conversation, and a Project chat room', async () => {
    const dm1 = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ type: 'direct', participantIds: [amitId] });
    expect(dm1.status).toBe(201);
    directConvId = dm1.body.data._id;

    // Second call returns the exact same direct conversation
    const dm2 = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${amitToken}`)
      .send({ type: 'direct', participantIds: [rahulId] });
    expect(dm2.body.data._id).toBe(directConvId);

    // Group chat
    const grp = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ type: 'group', name: 'Launch Squad', participantIds: [amitId, snehaId] });
    expect(grp.status).toBe(201);
    expect(grp.body.data.participants).toHaveLength(3);
    groupConvId = grp.body.data._id;

    // Project creation auto-creates a project room
    const proj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ name: 'E-Commerce Website', key: 'ECOM', members: [{ userId: amitId, projectRole: 'Frontend' }] });
    expect(proj.status).toBe(201);
    projectConvId = proj.body.data.conversationId;
    expect(projectConvId).toBeTruthy();

    // Cross-tenant access to conversation returns 404
    const cross = await request(app)
      .get(`/api/v1/conversations/${groupConvId}`)
      .set('Authorization', `Bearer ${otherCompanyToken}`);
    expect(cross.status).toBe(404);
  });

  it('streams realtime messages, typing indicators, read receipts, and presence over Socket.IO', async () => {
    const rahulSocket = Client(baseUrl, { auth: { token: rahulToken }, transports: ['websocket'] });
    const amitSocket = Client(baseUrl, { auth: { token: amitToken }, transports: ['websocket'] });

    await Promise.all([
      new Promise((res) => rahulSocket.on('connect', res)),
      new Promise((res) => amitSocket.on('connect', res)),
    ]);

    // Presence endpoint shows both online
    const pres = await request(app).get('/api/v1/presence').set('Authorization', `Bearer ${rahulToken}`);
    expect(pres.body.data.onlineUserIds).toEqual(expect.arrayContaining([rahulId, amitId]));

    // Both join direct conversation room
    const joinR = await emitAck(rahulSocket, 'conversation:join', { conversationId: directConvId });
    const joinA = await emitAck(amitSocket, 'conversation:join', { conversationId: directConvId });
    expect(joinR.ok).toBe(true);
    expect(joinA.ok).toBe(true);

    // Sneha (not in DM) cannot join Rahul<->Amit DM room
    const snehaSocket = Client(baseUrl, { auth: { token: snehaToken }, transports: ['websocket'] });
    await new Promise((res) => snehaSocket.on('connect', res));
    const illegalJoin = await emitAck(snehaSocket, 'conversation:join', { conversationId: directConvId });
    expect(illegalJoin.ok).toBe(false);
    snehaSocket.disconnect();

    // Typing indicator from Amit -> Rahul
    const typingPromise = new Promise((resolve) => rahulSocket.once('typing', resolve));
    amitSocket.emit('typing:start', { conversationId: directConvId });
    const typingEvt = await typingPromise;
    expect(typingEvt).toEqual({ conversationId: directConvId, userId: amitId, isTyping: true });

    // Rahul sends message (with clientMessageId idempotency) -> Amit receives message:new
    const newMsgPromise = new Promise((resolve) => amitSocket.once('message:new', resolve));
    const sendAck = await emitAck(rahulSocket, 'message:send', {
      conversationId: directConvId,
      body: 'How much work is completed?',
      clientMessageId: 'msg-rahul-1',
    });
    expect(sendAck.ok).toBe(true);
    const received = await newMsgPromise;
    expect(received.body).toBe('How much work is completed?');
    const msgId = received._id;

    // Duplicate send with same clientMessageId is deduplicated
    const dupAck = await emitAck(rahulSocket, 'message:send', {
      conversationId: directConvId,
      body: 'How much work is completed?',
      clientMessageId: 'msg-rahul-1',
    });
    expect(dupAck.data._id).toBe(msgId);

    // Amit has 1 unread message before marking read
    const listBeforeRead = await request(app).get('/api/v1/conversations').set('Authorization', `Bearer ${amitToken}`);
    const dmSummaryBefore = listBeforeRead.body.data.find((c) => c._id === directConvId);
    expect(dmSummaryBefore.unreadCount).toBe(1);

    // Amit emits message:read -> Rahul receives message:receipt and Amit's unread count drops to 0
    const receiptPromise = new Promise((resolve) => rahulSocket.once('message:receipt', resolve));
    const readAck = await emitAck(amitSocket, 'message:read', {
      conversationId: directConvId,
      lastReadMessageId: msgId,
    });
    expect(readAck.ok).toBe(true);
    const receipt = await receiptPromise;
    expect(String(receipt.userId)).toBe(String(amitId));
    expect(String(receipt.lastReadMessageId)).toBe(String(msgId));

    const listAfterRead = await request(app).get('/api/v1/conversations').set('Authorization', `Bearer ${amitToken}`);
    const dmSummaryAfter = listAfterRead.body.data.find((c) => c._id === directConvId);
    expect(dmSummaryAfter.unreadCount).toBe(0);

    // Rahul edits and deletes his message
    const editAck = await emitAck(rahulSocket, 'message:edit', {
      messageId: msgId,
      body: 'How much frontend work is completed?',
    });
    expect(editAck.ok).toBe(true);
    expect(editAck.data.body).toBe('How much frontend work is completed?');
    expect(editAck.data.editedAt).toBeTruthy();

    const delAck = await emitAck(rahulSocket, 'message:delete', { messageId: msgId });
    expect(delAck.ok).toBe(true);

    rahulSocket.disconnect();
    amitSocket.disconnect();
  });
});
