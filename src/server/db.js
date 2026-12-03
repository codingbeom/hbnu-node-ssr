import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { fromMinor, toMinor } from './money.js';
import { monthRange, seoulMonth, shiftMonth } from './month.js';

// Node에 내장된 node:sqlite는 Node 22부터라, 과제 뼈대의 Node 20에서도
// 돌아가게 WebAssembly로 된 SQLite(sql.js)를 쓴다. npm install 때 C++ 빌드가 없다.
let sqlPromise;

function loadSql() {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({ useOldExtensionFunctions: false }).catch((error) => {
      sqlPromise = undefined;
      throw error;
    });
  }
  return sqlPromise;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL,
  occurred_on TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('KRW', 'USD')),
  memo TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0 CHECK (is_example IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE INDEX IF NOT EXISTS idx_entries_occurred_on ON entries (occurred_on);
CREATE INDEX IF NOT EXISTS idx_entries_category_id ON entries (category_id);
`;

const ENTRY_SELECT = `
SELECT
  entries.id AS id,
  entries.category_id AS category_id,
  categories.name AS category_name,
  categories.kind AS kind,
  entries.occurred_on AS occurred_on,
  entries.amount_minor AS amount_minor,
  entries.currency AS currency,
  entries.memo AS memo,
  entries.is_example AS is_example,
  entries.created_at AS created_at,
  entries.updated_at AS updated_at
FROM entries
JOIN categories ON categories.id = entries.category_id
`;

function mapCategory(row) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    description: row.description,
  };
}

function mapEntry(row) {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    kind: row.kind,
    occurredOn: row.occurred_on,
    amount: fromMinor(row.amount_minor, row.currency),
    currency: row.currency,
    memo: row.memo,
    example: row.is_example === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createStore(raw, filePath) {
  function all(sql, params = []) {
    const statement = raw.prepare(sql);
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    statement.free();
    return rows;
  }

  function get(sql, params = []) {
    return all(sql, params)[0] ?? null;
  }

  function write(sql, params = []) {
    // sql.js는 run(sql, [])처럼 빈 배열을 넘기면 첫 문장만 실행한다.
    if (params.length === 0) raw.run(sql);
    else raw.run(sql, params);
    return raw.getRowsModified();
  }

  function save() {
    if (!filePath) return;
    const bytes = raw.export();
    const temporary = `${filePath}.tmp`;
    writeFileSync(temporary, Buffer.from(bytes));
    renameSync(temporary, filePath);
  }

  return { all, get, write, save };
}

function seed(store, now = new Date()) {
  const categories = [
    ['상가 월세', 'income', '상가에서 매달 받는 월세'],
    ['원룸 월세', 'income', '원룸에서 매달 받는 월세'],
    ['미국 주식 배당', 'income', '미국 주식 계좌로 들어온 배당금'],
    ['대출 이자', 'expense', '주택이나 상가 대출에 내는 이자'],
    ['관리비', 'expense', '건물 관리비나 공과금'],
  ];

  store.write('BEGIN');
  try {
    for (const [name, kind, description] of categories) {
      store.write('INSERT INTO categories (name, kind, description) VALUES (?, ?, ?)', [
        name,
        kind,
        description,
      ]);
    }

    const byName = Object.fromEntries(
      store.all('SELECT id, name FROM categories').map((row) => [row.name, row.id]),
    );
    const current = seoulMonth(now);
    const previous = shiftMonth(current, -1);
    const stamp = now.toISOString();

    const examples = [
      [current, '상가 월세', `${current}-05`, 850_000, 'KRW', '상가 월세'],
      [current, '원룸 월세', `${current}-05`, 450_000, 'KRW', '원룸 월세'],
      [current, '미국 주식 배당', `${current}-15`, 32.4, 'USD', '미국 주식 배당금 입금'],
      [current, '대출 이자', `${current}-25`, 210_000, 'KRW', '대출 이자'],
      [previous, '상가 월세', `${previous}-05`, 850_000, 'KRW', '상가 월세'],
      [previous, '원룸 월세', `${previous}-05`, 450_000, 'KRW', '원룸 월세'],
      [previous, '미국 주식 배당', `${previous}-15`, 28.15, 'USD', '미국 주식 배당금 입금'],
      [previous, '관리비', `${previous}-10`, 95_000, 'KRW', '건물 관리비'],
    ];

    for (const [month, categoryName, occurredOn, amount, currency, label] of examples) {
      const monthNumber = Number(month.slice(5, 7));
      store.write(
        `INSERT INTO entries (
          category_id, occurred_on, amount_minor, currency, memo, is_example, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          byName[categoryName],
          occurredOn,
          toMinor(amount, currency),
          currency,
          `[예시] ${monthNumber}월 ${label}`,
          stamp,
          stamp,
        ],
      );
    }
    store.write('COMMIT');
  } catch (error) {
    store.write('ROLLBACK');
    throw error;
  }
  store.save();
}

export async function openDatabase({ filePath, memory = false } = {}) {
  if (!memory && !filePath) {
    throw new Error('데이터베이스 파일 경로가 필요합니다.');
  }

  const SQL = await loadSql();
  let raw;
  if (!memory && existsSync(filePath)) {
    raw = new SQL.Database(readFileSync(filePath));
  } else {
    raw = new SQL.Database();
    if (!memory) mkdirSync(path.dirname(filePath), { recursive: true });
  }

  raw.run('PRAGMA foreign_keys = ON');
  const store = createStore(raw, memory ? null : filePath);
  store.write(SCHEMA);

  const count = store.get('SELECT COUNT(*) AS count FROM categories');
  if (count.count === 0) seed(store);
  else if (!memory) store.save();

  return store;
}

export function listCategories(store) {
  return store
    .all('SELECT id, name, kind, description FROM categories ORDER BY id')
    .map(mapCategory);
}

export function getCategory(store, id) {
  const row = store.get('SELECT id, name, kind, description FROM categories WHERE id = ?', [id]);
  return row ? mapCategory(row) : null;
}

export function listEntries(store, filter = {}) {
  const where = [];
  const params = [];
  if (filter.month) {
    const range = monthRange(filter.month);
    where.push('entries.occurred_on >= ?');
    where.push('entries.occurred_on < ?');
    params.push(range.start, range.end);
  }
  if (filter.categoryId) {
    where.push('entries.category_id = ?');
    params.push(filter.categoryId);
  }
  const sql = `
    ${ENTRY_SELECT}
    ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY entries.occurred_on DESC, entries.id DESC
  `;
  return store.all(sql, params).map(mapEntry);
}

export function getEntry(store, id) {
  const row = store.get(`${ENTRY_SELECT} WHERE entries.id = ?`, [id]);
  return row ? mapEntry(row) : null;
}

export function insertEntry(store, input, now = new Date()) {
  const stamp = now.toISOString();
  store.write(
    `INSERT INTO entries (
      category_id, occurred_on, amount_minor, currency, memo, is_example, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      input.categoryId,
      input.occurredOn,
      toMinor(input.amount, input.currency),
      input.currency,
      input.memo ?? '',
      stamp,
      stamp,
    ],
  );
  const inserted = store.get('SELECT last_insert_rowid() AS id');
  store.save();
  return getEntry(store, inserted.id);
}

export function updateEntry(store, id, input, now = new Date()) {
  const changes = store.write(
    `UPDATE entries
     SET category_id = ?, occurred_on = ?, amount_minor = ?, currency = ?, memo = ?, updated_at = ?
     WHERE id = ?`,
    [
      input.categoryId,
      input.occurredOn,
      toMinor(input.amount, input.currency),
      input.currency,
      input.memo ?? '',
      now.toISOString(),
      id,
    ],
  );
  if (changes === 0) return null;
  store.save();
  return getEntry(store, id);
}

export function deleteEntry(store, id) {
  const changes = store.write('DELETE FROM entries WHERE id = ?', [id]);
  if (changes === 0) return false;
  store.save();
  return true;
}

export function summarizeMonth(store, month) {
  const range = monthRange(month);
  const rows = store.all(
    `SELECT
      categories.id AS category_id,
      categories.name AS category_name,
      categories.kind AS kind,
      entries.currency AS currency,
      SUM(entries.amount_minor) AS total_minor,
      COUNT(*) AS count
    FROM entries
    JOIN categories ON categories.id = entries.category_id
    WHERE entries.occurred_on >= ? AND entries.occurred_on < ?
    GROUP BY categories.id, entries.currency
    ORDER BY categories.kind, categories.id, entries.currency`,
    [range.start, range.end],
  );

  const minorTotals = {
    KRW: { income: 0, expense: 0 },
    USD: { income: 0, expense: 0 },
  };

  const byCategory = rows.map((row) => {
    minorTotals[row.currency][row.kind] += row.total_minor;
    return {
      categoryId: row.category_id,
      categoryName: row.category_name,
      kind: row.kind,
      currency: row.currency,
      total: fromMinor(row.total_minor, row.currency),
      count: row.count,
    };
  });

  const currencies = ['KRW', 'USD'].map((currency) => {
    const income = fromMinor(minorTotals[currency].income, currency);
    const expense = fromMinor(minorTotals[currency].expense, currency);
    return {
      currency,
      income,
      expense,
      net: fromMinor(minorTotals[currency].income - minorTotals[currency].expense, currency),
    };
  });

  return { month, currencies, byCategory };
}
