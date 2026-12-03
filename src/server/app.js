import express from 'express';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from '../shared/serialize.js';
import { createApiRouter } from './api.js';
import { loadPageData } from './data.js';
import { renderPage } from './render.jsx';
import { HttpError } from './validate.js';

function sameText(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function requireBasicAuth(req, res, next) {
  const username = process.env.BASIC_AUTH_USERNAME;
  const password = process.env.BASIC_AUTH_PASSWORD;

  if (!username || !password) {
    console.error(
      '[auth] BASIC_AUTH_USERNAME과 BASIC_AUTH_PASSWORD를 설정한 뒤 서버를 다시 시작하세요.',
    );
    sendAuthProblem(req, res, 503, '서버 인증 설정이 완료되지 않았습니다.');
    return;
  }

  const authorization = req.get('Authorization');
  if (!authorization?.startsWith('Basic ')) {
    sendAuthProblem(req, res, 401, '인증이 필요합니다.');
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

  if (!sameText(suppliedUsername, username) || !sameText(suppliedPassword, password)) {
    sendAuthProblem(req, res, 401, '아이디 또는 비밀번호가 올바르지 않습니다.');
    return;
  }

  next();
}

function loginPage(message, status) {
  const detail =
    status === 401
      ? `<p>서버가 멈춘 것이 아닙니다. 이 주소의 아이디와 비밀번호가 없거나 달라서 401을 돌려줍니다.</p>
  <p>포트를 바꾸면 브라우저는 예전 주소의 로그인을 넘기지 않습니다. <code>localhost:3000</code>에 로그인했어도 <code>localhost:3333</code>은 새 주소라서 아이디와 비밀번호를 다시 묻습니다.</p>
  <p>값은 프로젝트 <code>.env</code>의 <code>BASIC_AUTH_USERNAME</code>과 <code>BASIC_AUTH_PASSWORD</code>입니다. 로그인 창을 닫으면 이 페이지만 남고, 새로고침해도 창이 다시 안 뜰 수 있습니다. 그럴 때는 시크릿 창으로 같은 주소를 여세요.</p>
  <p>이 문장 대신 다른 내용이 보이면 이 포트는 장부 서버가 아닙니다. Windows에서는 <code>netstat -ano | findstr :3333</code>처럼 포트 번호를 넣어 어떤 프로그램이 응답하는지 확인하세요. 목록의 PID가 지금 켠 node가 아니면 그 프로그램의 401입니다.</p>`
      : `<p><code>.env</code>에 <code>BASIC_AUTH_USERNAME</code>과 <code>BASIC_AUTH_PASSWORD</code>를 넣은 뒤 서버를 다시 켜세요.</p>`;

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>로그인이 필요합니다</title>
<style>
  body { margin: 0; background: #f4f0e6; color: #1c1915; font-family: "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; line-height: 1.6; }
  main { max-width: 40rem; margin: 48px auto; padding: 0 16px; }
  h1 { font-size: 1.7rem; line-height: 1.3; }
  code { background: #e7e0d2; padding: 0.1em 0.35em; border-radius: 6px; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(message)}</h1>
  ${detail}
</main>
</body>
</html>
`;
}

function sendAuthProblem(req, res, status, message) {
  res.set('Cache-Control', 'no-store');
  if (status === 401) {
    res.set('WWW-Authenticate', 'Basic realm="HBNU SSR", charset="UTF-8"');
  }
  if (req.path.startsWith('/api')) {
    res.status(status).json({ error: { message } });
    return;
  }
  res.status(status).type('html').send(loginPage(message, status));
}

function errorStatus(error) {
  if (error?.type === 'entity.parse.failed') return 400;
  if (error?.type === 'entity.too.large') return 413;
  if (error instanceof HttpError) return error.status;
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 600) {
    return error.status;
  }
  return 500;
}

function publicMessage(error, status) {
  if (error?.type === 'entity.parse.failed') {
    return '요청 본문이 올바른 JSON이 아닙니다. 중괄호와 따옴표를 확인해 주세요.';
  }
  if (error?.type === 'entity.too.large') {
    return '요청 본문이 너무 큽니다. 짧게 나누어 보내 주세요.';
  }
  if (status >= 500) {
    return '서버에서 요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
  }
  return error?.message || '요청을 처리하지 못했습니다.';
}

export function createApp({ database, distDir } = {}) {
  if (!database) throw new Error('database가 필요합니다.');

  const app = express();
  const staticRoot = distDir ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

  app.disable('x-powered-by');
  app.use(requireBasicAuth);

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '32kb' }));
  app.use('/api', createApiRouter(database));
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { message: '요청한 API 주소가 없습니다.' } });
  });

  app.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      next();
      return;
    }
    res
      .status(405)
      .set('Allow', 'GET, HEAD')
      .type('text/plain; charset=utf-8')
      .send('이 주소는 페이지 조회만 받습니다. 장부 추가와 수정은 /api/entries 로 보내 주세요.');
  });

  app.use(
    '/assets',
    express.static(path.join(staticRoot, 'client'), {
      index: false,
      maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
    }),
  );

  app.use('/assets', (_req, res) => {
    res.status(404).type('text/plain; charset=utf-8').send('정적 파일을 찾을 수 없습니다.');
  });

  app.use(
    express.static(path.join(staticRoot, 'public'), {
      index: false,
    }),
  );

  app.get('/favicon.ico', (_req, res) => {
    res.redirect(302, '/favicon.svg');
  });

  app.use((req, res, next) => {
    try {
      const data = loadPageData(database, req.originalUrl);
      renderPage(res, { url: req.originalUrl, data });
    } catch (error) {
      next(error);
    }
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const status = errorStatus(error);
    const message = publicMessage(error, status);
    if (status >= 500) console.error(error);
    else console.warn(`[${status}] ${message}`);

    if (req.path.startsWith('/api') || req.originalUrl.startsWith('/api')) {
      const body = { error: { message } };
      if (error?.field && status < 500) body.error.field = error.field;
      res.status(status).json(body);
      return;
    }

    res
      .status(status)
      .type('html')
      .send(
        `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>오류</title><body><p>${escapeHtml(
          status >= 500 ? '요청을 처리하지 못했습니다.' : message,
        )}</p></body></html>`,
      );
  });

  return app;
}
