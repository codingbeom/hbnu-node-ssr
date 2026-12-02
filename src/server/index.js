import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import { loadPageData } from './data.js';
import { loadEnvFile, readPort } from './env.js';
import { renderPage } from './render.jsx';
import { normalizePath } from '../shared/routes.js';

await loadEnvFile();

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = readPort();
const app = express();

app.disable('x-powered-by');

function requireBasicAuth(req, res, next) {
  const username = process.env.BASIC_AUTH_USERNAME;
  const password = process.env.BASIC_AUTH_PASSWORD;

  if (!username || !password) {
    console.error(
      '[auth] BASIC_AUTH_USERNAME과 BASIC_AUTH_PASSWORD를 설정한 뒤 서버를 다시 시작하세요.',
    );
    res
      .status(503)
      .set('Cache-Control', 'no-store')
      .type('text/plain; charset=utf-8')
      .send('서버 인증 설정이 완료되지 않았습니다.');
    return;
  }

  const authorization = req.get('Authorization');
  if (!authorization?.startsWith('Basic ')) {
    res
      .status(401)
      .set('WWW-Authenticate', 'Basic realm="HBNU SSR", charset="UTF-8"')
      .set('Cache-Control', 'no-store')
      .type('text/plain; charset=utf-8')
      .send('인증이 필요합니다.');
    return;
  }

  let suppliedUsername = '';
  let suppliedPassword = '';
  try {
    const decoded = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    if (separator !== -1) {
      suppliedUsername = decoded.slice(0, separator);
      suppliedPassword = decoded.slice(separator + 1);
    }
  } catch {
    suppliedUsername = '';
    suppliedPassword = '';
  }

  const usernameMatches =
    suppliedUsername.length === username.length &&
    timingSafeEqual(Buffer.from(suppliedUsername), Buffer.from(username));
  const passwordMatches =
    suppliedPassword.length === password.length &&
    timingSafeEqual(Buffer.from(suppliedPassword), Buffer.from(password));

  if (!usernameMatches || !passwordMatches) {
    res
      .status(401)
      .set('WWW-Authenticate', 'Basic realm="HBNU SSR", charset="UTF-8"')
      .set('Cache-Control', 'no-store')
      .type('text/plain; charset=utf-8')
      .send('아이디 또는 비밀번호가 올바르지 않습니다.');
    return;
  }

  next();
}

app.use(requireBasicAuth);

app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    next();
    return;
  }
  res
    .status(405)
    .set('Allow', 'GET, HEAD')
    .type('text/plain; charset=utf-8')
    .send('GET과 HEAD만 지원합니다.');
});

app.use(
  '/assets',
  express.static(path.join(distDir, 'client'), {
    index: false,
    maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
  }),
);

app.use('/assets', (_req, res) => {
  res.status(404).type('text/plain; charset=utf-8').send('정적 파일을 찾을 수 없습니다.');
});

app.use(
  express.static(path.join(distDir, 'public'), {
    index: false,
  }),
);

app.get('/favicon.ico', (_req, res) => {
  res.redirect(302, '/favicon.svg');
});

app.use(async (req, res, next) => {
  try {
    const url = normalizePath(req.path);
    const data = await loadPageData(url);
    renderPage(res, { url, data });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, next) => {
  console.error(error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res
    .status(500)
    .type('html')
    .send(
      '<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><body><p>요청을 처리하지 못했습니다.</p></body></html>',
    );
});

const server = app.listen(port, () => {
  console.log(`http://localhost:${port}`);
});

server.on('error', (error) => {
  console.error(error);
  process.exit(1);
});
