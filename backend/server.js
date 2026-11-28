const http = require('http');
const env = require('./config/env');
const logger = require('./utils/logger');
const { connectDB, mongoose } = require('./config/db');
const app = require('./app');
const { initSockets } = require('./sockets');
const { startJobs } = require('./jobs');

(async () => {
  await connectDB();

  const server = http.createServer(app);
  const io = initSockets(server);
  app.set('io', io);
  if (env.NODE_ENV !== 'test') startJobs();

  server.listen(env.PORT, () => logger.info(`WorkSync API listening on :${env.PORT}`));

  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down`);
    io.close();
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
})().catch((err) => {
  logger.error(err, 'Failed to start server');
  process.exit(1);
});
