import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import {
  createApp,
  insertEntry,
  listCategories,
  openDatabase,
  seoulMonth,
  shiftMonth,
} from '../dist/test-app.js';

process.env.BASIC_AUTH_USERNAME = 'tester';
process.env.BASIC_AUTH_PASSWORD = 'tester-pass';

const auth = `Basic ${Buffer.from('tester:tester-pass').toString('base64')}`;

function request(base, urlPath, options = {}) {
  const headers = { Authorization: auth, ...(options.headers ?? {}) };
  return fetch(`${base}${urlPath}`, { ...options, headers }).then(async (response) => {
    const text = await response.text();
    let body = text;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    return {
      status: response.status,
      body,
      text,
      contentType: response.headers.get('content-type'),
    };
  });
}

function rawRequest(base, urlPath, { host, forwardedHost, authorization } = {}) {
  const url = new URL(base);
  return new Promise((resolve, reject) => {
    const headers = {};
    if (host) headers.Host = host;
    if (forwardedHost) headers['X-Forwarded-Host'] = forwardedHost;
    if (authorization) headers.Authorization = authorization;
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: urlPath,
        method: 'GET',
        headers,
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          resolve({
            status: response.statusCode,
            headers: response.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function listen(database) {
  const store = database ?? (await openDatabase({ memory: true }));
  const app = createApp({ database: store });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    store,
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

describe('월세·배당 장부 API', { concurrency: 1 }, () => {
  let server;

  before(async () => {
    server = await listen();
  });

  after(async () => {
    await server.close();
  });

  test('분류 목록과 하나 조회는 SELECT', async () => {
    const list = await request(server.base, '/api/categories');
    assert.equal(list.status, 200);
    assert.equal(list.body.categories.length, 5);
    const shop = list.body.categories.find((category) => category.name === '상가 월세');
    assert.equal(shop.kind, 'income');

    const one = await request(server.base, `/api/categories/${shop.id}`);
    assert.equal(one.status, 200);
    assert.equal(one.body.category.name, '상가 월세');
  });

  test('없는 분류 번호는 404, 번호 형식이 틀리면 400', async () => {
    const missing = await request(server.base, '/api/categories/99999');
    assert.equal(missing.status, 404);
    assert.match(missing.body.error.message, /분류가 없습니다/);

    const bad = await request(server.base, '/api/categories/abc');
    assert.equal(bad.status, 400);
    assert.match(bad.body.error.message, /정수/);
  });

  test('예시 장부가 이번 달과 지난달에 들어 있다', async () => {
    const month = seoulMonth();
    const previous = shiftMonth(month, -1);
    const current = await request(server.base, `/api/entries?month=${month}`);
    const last = await request(server.base, `/api/entries?month=${previous}`);

    assert.equal(current.status, 200);
    assert.equal(current.body.entries.length, 4);
    assert.ok(current.body.entries.every((entry) => entry.example === true));
    assert.ok(current.body.entries.some((entry) => entry.memo.includes('[예시]')));
    assert.equal(last.body.entries.length, 4);

    const summary = await request(server.base, `/api/summary?month=${month}`);
    const krw = summary.body.summary.currencies.find((row) => row.currency === 'KRW');
    const usd = summary.body.summary.currencies.find((row) => row.currency === 'USD');
    assert.equal(krw.income, 1_300_000);
    assert.equal(krw.expense, 210_000);
    assert.equal(krw.net, 1_090_000);
    assert.equal(usd.income, 32.4);
    assert.equal(usd.expense, 0);
    assert.equal(usd.net, 32.4);
  });

  test('추가, 조회, 수정, 일부 수정, 삭제가 한 줄을 따라간다', async () => {
    const categories = await request(server.base, '/api/categories');
    const room = categories.body.categories.find((category) => category.name === '원룸 월세');
    const created = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: room.id,
        occurredOn: '2026-04-03',
        amount: 470000,
        currency: 'KRW',
        memo: '테스트 원룸',
      }),
    });

    assert.equal(created.status, 201);
    assert.equal(created.body.entry.example, false);
    assert.equal(created.body.entry.amount, 470000);
    assert.equal(created.body.entry.categoryName, '원룸 월세');
    const id = created.body.entry.id;

    const one = await request(server.base, `/api/entries/${id}`);
    assert.equal(one.status, 200);
    assert.equal(one.body.entry.memo, '테스트 원룸');

    const replaced = await request(server.base, `/api/entries/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: room.id,
        occurredOn: '2026-04-04',
        amount: 480000,
        currency: 'KRW',
        memo: '금액을 고침',
      }),
    });
    assert.equal(replaced.status, 200);
    assert.equal(replaced.body.entry.amount, 480000);
    assert.equal(replaced.body.entry.occurredOn, '2026-04-04');

    const patched = await request(server.base, `/api/entries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memo: '메모만 고침' }),
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.entry.memo, '메모만 고침');
    assert.equal(patched.body.entry.amount, 480000);

    const removed = await request(server.base, `/api/entries/${id}`, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.ok, true);

    const gone = await request(server.base, `/api/entries/${id}`);
    assert.equal(gone.status, 404);
    assert.match(gone.body.error.message, /장부 항목이 없습니다/);
  });

  test('필수 항목이 빠지면 400과 한국어 안내', async () => {
    const response = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memo: '금액 없음' }),
    });
    assert.equal(response.status, 400);
    assert.match(response.body.error.message, /입력해 주세요/);
    assert.equal(response.body.error.field, 'occurredOn');
  });

  test('금액 0, 음수, 문자, 원화 소수, 달러 셋째 자리는 400', async () => {
    const categories = await request(server.base, '/api/categories');
    const shop = categories.body.categories.find((category) => category.name === '상가 월세');
    const base = {
      categoryId: shop.id,
      occurredOn: '2026-04-05',
      currency: 'KRW',
      memo: '',
    };

    const zero = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, amount: 0 }),
    });
    assert.equal(zero.status, 400);
    assert.match(zero.body.error.message, /0보다 커야/);

    const negative = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, amount: -100 }),
    });
    assert.equal(negative.status, 400);
    assert.match(negative.body.error.message, /0보다 커야/);

    const text = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, amount: '850000' }),
    });
    assert.equal(text.status, 400);
    assert.match(text.body.error.message, /숫자여야/);

    const fraction = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, amount: 850000.5 }),
    });
    assert.equal(fraction.status, 400);
    assert.match(fraction.body.error.message, /정수/);

    const cents = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, currency: 'USD', amount: 12.345 }),
    });
    assert.equal(cents.status, 400);
    assert.match(cents.body.error.message, /둘째 자리/);
  });

  test('잘못된 날짜, 통화, 없는 분류는 400', async () => {
    const categories = await request(server.base, '/api/categories');
    const shop = categories.body.categories.find((category) => category.name === '상가 월세');
    const base = { categoryId: shop.id, amount: 1000, currency: 'KRW', memo: '' };

    const missingDay = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, occurredOn: '2026-02-31' }),
    });
    assert.equal(missingDay.status, 400);
    assert.match(missingDay.body.error.message, /없는 날짜/);

    const badShape = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, occurredOn: '2026/03/05' }),
    });
    assert.equal(badShape.status, 400);
    assert.match(badShape.body.error.message, /YYYY-MM-DD/);

    const currency = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, occurredOn: '2026-03-05', currency: 'EUR' }),
    });
    assert.equal(currency.status, 400);
    assert.match(currency.body.error.message, /KRW/);

    const category = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, occurredOn: '2026-03-05', categoryId: 99999 }),
    });
    assert.equal(category.status, 400);
    assert.match(category.body.error.message, /분류가 없습니다/);

    const categoryType = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, occurredOn: '2026-03-05', categoryId: '1' }),
    });
    assert.equal(categoryType.status, 400);
    assert.match(categoryType.body.error.message, /정수/);
  });

  test('깨진 JSON, 빈 본문, 빈 PATCH, 없는 주소', async () => {
    const broken = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });
    assert.equal(broken.status, 400);
    assert.match(broken.body.error.message, /올바른 JSON이 아닙니다/);

    const empty = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(empty.status, 400);
    assert.match(empty.body.error.message, /입력해 주세요/);

    const notJson = await request(server.base, '/api/entries', { method: 'POST' });
    assert.equal(notJson.status, 400);
    assert.match(notJson.body.error.message, /JSON/);

    const patch = await request(server.base, '/api/entries/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(patch.status, 400);
    assert.match(patch.body.error.message, /하나 이상/);

    const missingEntry = await request(server.base, '/api/entries/99999', { method: 'DELETE' });
    assert.equal(missingEntry.status, 404);

    const badMonth = await request(server.base, '/api/summary?month=2026-13');
    assert.equal(badMonth.status, 400);
    assert.match(badMonth.body.error.message, /01부터 12/);

    const noMonth = await request(server.base, '/api/summary');
    assert.equal(noMonth.status, 400);

    const nowhere = await request(server.base, '/api/없는주소');
    assert.equal(nowhere.status, 404);
    assert.match(nowhere.body.error.message, /API 주소가 없습니다/);
  });

  test('메모에 SQL을 적어도 글자로 저장되고 표는 남는다', async () => {
    const categories = await request(server.base, '/api/categories');
    const shop = categories.body.categories.find((category) => category.name === '상가 월세');
    const memo = "'); DROP TABLE entries; --";
    const created = await request(server.base, '/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: shop.id,
        occurredOn: '2026-04-06',
        amount: 1000,
        currency: 'KRW',
        memo,
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.entry.memo, memo);

    const still = await request(server.base, '/api/categories');
    assert.equal(still.status, 200);
    assert.equal(still.body.categories.length, 5);
    await request(server.base, `/api/entries/${created.body.entry.id}`, { method: 'DELETE' });
  });

  test('로컬은 로그인 없이 열리고, ngrok 공개 주소만 계정을 확인한다', async () => {
    const local = await rawRequest(server.base, '/');
    assert.notEqual(new URL(server.base).port, '3000');
    assert.equal(local.status, 200);
    assert.match(local.text, /850,000원/);

    const localApi = await rawRequest(server.base, '/api/entries');
    assert.equal(localApi.status, 200);

    const tunnel = await rawRequest(server.base, '/', { host: 'demo.ngrok-free.app' });
    assert.equal(tunnel.status, 401);
    assert.match(tunnel.headers['www-authenticate'] ?? '', /Basic /);
    assert.match(tunnel.text, /ngrok/);

    const tunnelOk = await rawRequest(server.base, '/', {
      host: 'demo.ngrok-free.app',
      authorization: auth,
    });
    assert.equal(tunnelOk.status, 200);

    const wrong = await rawRequest(server.base, '/', {
      host: 'demo.ngrok-free.app',
      authorization: `Basic ${Buffer.from('tester:wrong').toString('base64')}`,
    });
    assert.equal(wrong.status, 401);
    assert.match(wrong.text, /아이디 또는 비밀번호가 올바르지 않습니다/);

    const forwarded = await rawRequest(server.base, '/api/entries', {
      forwardedHost: 'student.ngrok.app',
    });
    assert.equal(forwarded.status, 401);
    assert.match(forwarded.text, /인증이 필요합니다/);

    const previousDomain = process.env.NGROK_DOMAIN;
    process.env.NGROK_DOMAIN = 'ledger.example.com';
    try {
      const custom = await rawRequest(server.base, '/', { host: 'ledger.example.com' });
      assert.equal(custom.status, 401);
      const localhost = await rawRequest(server.base, '/', { host: 'localhost:3333' });
      assert.equal(localhost.status, 200);
    } finally {
      if (previousDomain === undefined) delete process.env.NGROK_DOMAIN;
      else process.env.NGROK_DOMAIN = previousDomain;
    }

    const posted = await request(server.base, '/', { method: 'POST' });
    assert.equal(posted.status, 405);
  });

  test('첫 HTML에 데이터베이스의 예시 월세가 들어 있다', async () => {
    const page = await request(server.base, '/');
    assert.equal(page.status, 200);
    assert.match(page.contentType, /text\/html/);
    assert.match(page.text, /\[예시\]/);
    assert.match(page.text, /상가 월세/);
    assert.match(page.text, /850,000원/);
    assert.match(page.text, /월세·배당 현금흐름 장부/);

    const missing = await request(server.base, '/없는-페이지');
    assert.equal(missing.status, 404);
    assert.match(missing.text, /페이지를 찾을 수 없습니다/);
  });

  test('데이터베이스가 실패해도 500 JSON을 주고 서버는 계속 응답한다', async () => {
    const broken = await listen({
      all() {
        throw new Error('disk failed');
      },
      get() {
        throw new Error('disk failed');
      },
      write() {
        throw new Error('disk failed');
      },
      save() {},
    });

    try {
      const failed = await request(broken.base, '/api/entries');
      assert.equal(failed.status, 500);
      assert.match(failed.body.error.message, /처리하지 못했습니다/);
      assert.equal(failed.body.error.stack, undefined);

      const again = await request(broken.base, '/api/categories');
      assert.equal(again.status, 500);

      const page = await request(broken.base, '/');
      assert.equal(page.status, 500);
      assert.match(page.text, /요청을 처리하지 못했습니다/);
    } finally {
      await broken.close();
    }
  });
});

test('장부 파일에 저장한 뒤 다시 열면 같은 줄이 있다', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ledger-'));
  const filePath = path.join(directory, 'ledger.sqlite');
  try {
    const created = await openDatabase({ filePath });
    const shop = listCategories(created).find((category) => category.name === '상가 월세');
    const entry = insertEntry(created, {
      categoryId: shop.id,
      occurredOn: '2026-05-02',
      amount: 123000,
      currency: 'KRW',
      memo: '파일 저장 확인',
    });

    const reopened = await openDatabase({ filePath });
    const { base, close } = await listen(reopened);
    try {
      const one = await request(base, `/api/entries/${entry.id}`);
      assert.equal(one.status, 200);
      assert.equal(one.body.entry.memo, '파일 저장 확인');
      assert.equal(one.body.entry.amount, 123000);
    } finally {
      await close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('없는 분류 번호는 데이터베이스가 INSERT를 거절한다', async () => {
  const store = await openDatabase({ memory: true });
  const before = listCategories(store);
  assert.throws(() =>
    insertEntry(store, {
      categoryId: 99999,
      occurredOn: '2026-05-02',
      amount: 1000,
      currency: 'KRW',
      memo: '',
    }),
  );
  assert.equal(listCategories(store).length, before.length);
});
