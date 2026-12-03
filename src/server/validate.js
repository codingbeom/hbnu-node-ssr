export class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

const FIELD_LABELS = {
  occurredOn: '날짜',
  categoryId: '분류',
  amount: '금액',
  currency: '통화',
  memo: '메모',
};

const WRITABLE_FIELDS = ['categoryId', 'occurredOn', 'amount', 'currency', 'memo'];
const REQUIRED_FIELDS = ['occurredOn', 'categoryId', 'amount', 'currency'];

function isBlank(value) {
  return value === undefined || value === null || value === '';
}

function decimalPlaces(amount) {
  const text = String(amount);
  if (text.includes('e') || text.includes('E')) return 99;
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

export function parseId(value, label = '번호') {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new HttpError(400, `${label}는 1 이상의 정수여야 합니다.`, 'id');
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id)) {
    throw new HttpError(400, `${label}가 너무 큽니다.`, 'id');
  }
  return id;
}

export function parseMonth(value) {
  if (Array.isArray(value)) {
    throw new HttpError(400, 'month 값은 하나만 보내 주세요.', 'month');
  }
  const text = String(value);
  if (!/^\d{4}-\d{2}$/.test(text)) {
    throw new HttpError(400, '월은 YYYY-MM 형식이어야 합니다. 예: 2026-03', 'month');
  }
  const monthNumber = Number(text.slice(5, 7));
  if (monthNumber < 1 || monthNumber > 12) {
    throw new HttpError(400, '월은 01부터 12까지입니다. 예: 2026-03', 'month');
  }
  return text;
}

function parseDate(value) {
  if (typeof value !== 'string') {
    throw new HttpError(
      400,
      '날짜는 YYYY-MM-DD 형식의 글자여야 합니다. 예: 2026-03-05',
      'occurredOn',
    );
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new HttpError(400, '날짜는 YYYY-MM-DD 형식이어야 합니다. 예: 2026-03-05', 'occurredOn');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const real =
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
  if (!real) {
    throw new HttpError(
      400,
      `없는 날짜입니다: ${value}. 2026-03-05처럼 적어 주세요.`,
      'occurredOn',
    );
  }
  return value;
}

function parseCategoryId(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new HttpError(
      400,
      '분류 번호는 1 이상의 정수여야 합니다. 따옴표 없이, 분류 목록의 id를 보내 주세요.',
      'categoryId',
    );
  }
  if (!Number.isSafeInteger(value)) {
    throw new HttpError(400, '분류 번호가 너무 큽니다.', 'categoryId');
  }
  return value;
}

function parseCurrency(value) {
  if (value !== 'KRW' && value !== 'USD') {
    throw new HttpError(400, '통화는 KRW(원) 또는 USD(달러)만 사용할 수 있습니다.', 'currency');
  }
  return value;
}

function parseAmountType(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(
      400,
      '금액은 숫자여야 합니다. 따옴표 없이 850000 또는 12.34처럼 보내 주세요.',
      'amount',
    );
  }
  return value;
}

function parseMemo(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, '메모는 글자로 적어 주세요.', 'memo');
  }
  const trimmed = value.trim();
  if (trimmed.length > 200) {
    throw new HttpError(400, '메모는 200자 이하로 적어 주세요.', 'memo');
  }
  return trimmed;
}

export function validateAmount(amount, currency) {
  if (amount <= 0) {
    throw new HttpError(
      400,
      '금액은 0보다 커야 합니다. 지출도 빼기 부호 없이 양수로 적고, 대출 이자처럼 지출 분류를 고르면 됩니다.',
      'amount',
    );
  }
  if (currency === 'KRW') {
    if (!Number.isInteger(amount)) {
      throw new HttpError(400, '원화는 원 단위 정수로 입력해 주세요. 예: 850000', 'amount');
    }
    if (amount > 1_000_000_000_000) {
      throw new HttpError(400, '금액이 너무 큽니다. 1조 원 이하로 입력해 주세요.', 'amount');
    }
    return amount;
  }
  if (decimalPlaces(amount) > 2) {
    throw new HttpError(400, '달러는 소수점 둘째 자리까지만 입력해 주세요. 예: 12.34', 'amount');
  }
  if (amount > 1_000_000_000) {
    throw new HttpError(400, '금액이 너무 큽니다. 10억 달러 이하로 입력해 주세요.', 'amount');
  }
  return amount;
}

// partial이 true면 PATCH. 보낸 항목만 검사한다.
export function validateEntry(body, { partial = false } = {}) {
  if (body === undefined) {
    throw new HttpError(
      400,
      '요청 본문이 없습니다. Content-Type을 application/json으로 하고 JSON을 보내 주세요.',
    );
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, '본문에 장부 항목을 JSON 객체로 담아 주세요.');
  }

  const unknown = Object.keys(body).filter((key) => !WRITABLE_FIELDS.includes(key));
  if (unknown.length > 0) {
    throw new HttpError(
      400,
      `알 수 없는 항목이 있습니다: ${unknown.join(', ')}. 보낼 수 있는 항목은 분류(categoryId), 날짜(occurredOn), 금액(amount), 통화(currency), 메모(memo)입니다.`,
    );
  }

  if (partial) {
    const sent = WRITABLE_FIELDS.filter((key) => body[key] !== undefined);
    if (sent.length === 0) {
      throw new HttpError(
        400,
        '수정할 내용을 하나 이상 보내 주세요. 날짜, 분류, 금액, 통화, 메모 중에서 고르면 됩니다.',
      );
    }
    for (const key of sent) {
      if (key !== 'memo' && isBlank(body[key])) {
        throw new HttpError(400, `${FIELD_LABELS[key]} 항목을 비울 수 없습니다.`, key);
      }
    }
  } else {
    const missing = REQUIRED_FIELDS.filter((key) => isBlank(body[key]));
    if (missing.length > 0) {
      const names = missing.map((key) => FIELD_LABELS[key]).join(', ');
      throw new HttpError(400, `다음 항목을 입력해 주세요: ${names}.`, missing[0]);
    }
  }

  const value = {};
  if (body.categoryId !== undefined && !(partial && isBlank(body.categoryId))) {
    value.categoryId = parseCategoryId(body.categoryId);
  }
  if (body.occurredOn !== undefined && !(partial && isBlank(body.occurredOn))) {
    value.occurredOn = parseDate(body.occurredOn);
  }
  if (body.currency !== undefined && !(partial && isBlank(body.currency))) {
    value.currency = parseCurrency(body.currency);
  }
  if (body.amount !== undefined && !(partial && isBlank(body.amount))) {
    value.amount = parseAmountType(body.amount);
  }
  if (body.memo !== undefined) {
    value.memo = parseMemo(body.memo);
  }
  return value;
}
