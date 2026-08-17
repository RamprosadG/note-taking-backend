import app from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';

async function start() {
  try {
    await connectDatabase();
    const server = app.listen(env.port, () => {
      console.log(`API listening on http://localhost:${env.port}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`${signal} received, shutting down`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
}

void start();
