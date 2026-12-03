import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { loadEnvFile, readPort } from '../src/server/env.js';

const previousPort = process.env.PORT;

async function withEnvFile(contents, fn) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ledger-env-'));
  const envPath = path.join(directory, '.env');
  await writeFile(envPath, contents);
  try {
    await fn(envPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

describe('환경 파일의 포트', { concurrency: 1 }, () => {
  afterEach(() => {
    if (previousPort === undefined) delete process.env.PORT;
    else process.env.PORT = previousPort;
  });

  test('.env의 PORT를 포트로 사용한다', async () => {
    delete process.env.PORT;
    await withEnvFile('PORT=3333\n', async (envPath) => {
      await loadEnvFile(envPath);
      assert.equal(readPort(), 3333);
    });
  });

  test('셸에 다른 PORT가 있어도 .env의 PORT를 사용한다', async () => {
    process.env.PORT = '3000';
    await withEnvFile('PORT=3333\n', async (envPath) => {
      await loadEnvFile(envPath);
      assert.equal(readPort(), 3333);
    });
  });
});
