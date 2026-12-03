import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function loadEnvFile(envPath = path.resolve(process.cwd(), '.env')) {
  let text;

  try {
    text = await readFile(envPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!key) continue;

    // 학생이 고치는 값은 .env다. 셸에 PORT가 남아 있으면 3000에 그대로 떠서,
    // 브라우저가 연 3333은 다른 프로그램의 401이 될 수 있다.
    if (key === 'PORT' && value) {
      if (process.env.PORT !== undefined && process.env.PORT !== value) {
        console.warn(`[env] 셸의 PORT=${process.env.PORT} 대신 .env의 PORT=${value}를 사용합니다.`);
      }
      process.env.PORT = value;
      continue;
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function readPort() {
  const raw = process.env.PORT;
  if (!raw) return 3000;

  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT는 1부터 65535 사이의 정수여야 합니다. 받은 값: ${raw}`);
  }
  return port;
}
