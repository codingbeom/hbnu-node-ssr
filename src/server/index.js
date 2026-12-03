import path from 'node:path';
import { createApp } from './app.js';
import { openDatabase } from './db.js';
import { loadEnvFile, readPort } from './env.js';

await loadEnvFile();

const port = readPort();
const databasePath = path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/ledger.sqlite');
const database = await openDatabase({ filePath: databasePath });
const app = createApp({ database });

const server = app.listen({ port, ipv6Only: false }, () => {
  console.log(`장부 데이터베이스: ${databasePath}`);
  console.log(`http://localhost:${port}`);
  console.log(
    '이 주소는 로그인이 필요합니다. 포트를 바꾸면 브라우저는 이전 로그인을 보내지 않아 첫 응답이 401입니다.',
  );
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `${port}번 포트는 이미 다른 프로그램이 쓰고 있습니다. 브라우저의 401은 그 프로그램 응답일 수 있습니다.`,
    );
    console.error(`Windows: netstat -ano | findstr :${port}`);
    console.error(
      '목록의 PID가 지금 켠 node가 아니면, 그 프로그램을 끄거나 .env의 PORT를 다른 번호로 바꾸세요.',
    );
  } else {
    console.error(error);
  }
  process.exit(1);
});
