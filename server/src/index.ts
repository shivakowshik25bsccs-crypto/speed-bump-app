import { createApp } from './app.js';
import { config } from './config.js';
import { createDatabase } from './db/index.js';

async function main() {
  const db = await createDatabase();
  const app = createApp(db);

  const server = app.listen(config.port, () => {
    console.log(
      `SpeedBump Map API listening on http://localhost:${config.port} (db: ${db.engine})`,
    );
  });

  const shutdown = async () => {
    server.close();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start SpeedBump Map server:', err);
  process.exit(1);
});
