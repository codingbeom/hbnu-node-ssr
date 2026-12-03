import path from 'node:path';
import { createApp } from './app.js';
import { openDatabase } from './db.js';
import { loadEnvFile, readPort } from './env.js';

await loadEnvFile();

const port = readPort();
const databasePath = path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/ledger.sqlite');
const database = await openDatabase({ filePath: databasePath });
const app = createApp({ database });

const server = app.listen(port, () => {
  console.log(`장부 데이터베이스: ${databasePath}`);
  console.log(`http://localhost:${port}`);
});

server.on('error', (error) => {
  console.error(error);
  process.exit(1);
});
