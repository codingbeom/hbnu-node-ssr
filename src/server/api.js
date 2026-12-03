import express from 'express';
import {
  deleteEntry,
  getCategory,
  getEntry,
  insertEntry,
  listCategories,
  listEntries,
  summarizeMonth,
  updateEntry,
} from './db.js';
import { HttpError, parseId, parseMonth, validateAmount, validateEntry } from './validate.js';

function route(router, method, path, handler) {
  router[method](path, (req, res, next) => {
    try {
      handler(req, res);
    } catch (error) {
      next(error);
    }
  });
}

function ensureCategory(store, categoryId) {
  if (!getCategory(store, categoryId)) {
    throw new HttpError(
      400,
      '선택한 분류가 없습니다. 분류 목록을 다시 확인해 주세요.',
      'categoryId',
    );
  }
}

function readQuery(value) {
  if (Array.isArray(value)) {
    throw new HttpError(400, '같은 조건은 한 번만 보내 주세요.');
  }
  return value;
}

function entryFromBody(store, body, { partial, current }) {
  const parsed = validateEntry(body, { partial });
  const next = {
    categoryId: parsed.categoryId ?? current?.categoryId,
    occurredOn: parsed.occurredOn ?? current?.occurredOn,
    amount: parsed.amount ?? current?.amount,
    currency: parsed.currency ?? current?.currency,
    memo: parsed.memo ?? current?.memo ?? '',
  };
  if (parsed.categoryId !== undefined) ensureCategory(store, next.categoryId);
  if (!partial || parsed.amount !== undefined || parsed.currency !== undefined) {
    validateAmount(next.amount, next.currency);
  }
  if (!partial) ensureCategory(store, next.categoryId);
  return next;
}

export function createApiRouter(store) {
  const router = express.Router();

  route(router, 'get', '/categories', (_req, res) => {
    res.json({ categories: listCategories(store) });
  });

  route(router, 'get', '/categories/:id', (req, res) => {
    const id = parseId(req.params.id, '분류 번호');
    const category = getCategory(store, id);
    if (!category) throw new HttpError(404, '해당 번호의 분류가 없습니다.');
    res.json({ category });
  });

  route(router, 'get', '/entries', (req, res) => {
    const filter = {};
    if (req.query.month !== undefined) {
      filter.month = parseMonth(readQuery(req.query.month));
    }
    if (req.query.categoryId !== undefined) {
      const categoryId = parseId(String(readQuery(req.query.categoryId)), '분류 번호');
      ensureCategory(store, categoryId);
      filter.categoryId = categoryId;
    }
    res.json({ entries: listEntries(store, filter) });
  });

  route(router, 'get', '/entries/:id', (req, res) => {
    const id = parseId(req.params.id);
    const entry = getEntry(store, id);
    if (!entry) throw new HttpError(404, '해당 번호의 장부 항목이 없습니다.');
    res.json({ entry });
  });

  route(router, 'get', '/summary', (req, res) => {
    if (req.query.month === undefined) {
      throw new HttpError(
        400,
        '월별 합계에는 month가 필요합니다. 예: /api/summary?month=2026-03',
        'month',
      );
    }
    const month = parseMonth(readQuery(req.query.month));
    res.json({ summary: summarizeMonth(store, month) });
  });

  route(router, 'post', '/entries', (req, res) => {
    const input = entryFromBody(store, req.body, { partial: false });
    const entry = insertEntry(store, input);
    res.status(201).json({ entry });
  });

  route(router, 'put', '/entries/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (!getEntry(store, id)) throw new HttpError(404, '해당 번호의 장부 항목이 없습니다.');
    const input = entryFromBody(store, req.body, { partial: false });
    const entry = updateEntry(store, id, input);
    res.json({ entry });
  });

  route(router, 'patch', '/entries/:id', (req, res) => {
    const id = parseId(req.params.id);
    const current = getEntry(store, id);
    if (!current) throw new HttpError(404, '해당 번호의 장부 항목이 없습니다.');
    const input = entryFromBody(store, req.body, { partial: true, current });
    const entry = updateEntry(store, id, input);
    res.json({ entry });
  });

  route(router, 'delete', '/entries/:id', (req, res) => {
    const id = parseId(req.params.id);
    const deleted = deleteEntry(store, id);
    if (!deleted) throw new HttpError(404, '해당 번호의 장부 항목이 없습니다.');
    res.json({ ok: true, id });
  });

  return router;
}
