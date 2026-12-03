import { kindLabel } from '../format.js';

function invalid(error, field) {
  return error?.field === field ? 'true' : 'false';
}

export function EntryForm({
  categories,
  form,
  editing,
  error,
  pending,
  onChange,
  onSubmit,
  onCancel,
}) {
  const selected = categories.find((category) => String(category.id) === form.categoryId);

  return (
    <form
      id="entry-form"
      className="entry-form"
      action="/api/entries"
      method="post"
      noValidate
      aria-labelledby="form-title"
      onSubmit={onSubmit}
    >
      <div className="form-heading">
        <h2 id="form-title">{editing ? '항목 수정' : '장부에 추가'}</h2>
        <p className="hint">
          지출도 금액은 양수로 적습니다. 대출 이자처럼 분류가 지출이면 월별 합계에서 빼 줍니다.
        </p>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="occurredOn">
            날짜 <span className="req">필수</span>
          </label>
          <input
            id="occurredOn"
            name="occurredOn"
            type="date"
            value={form.occurredOn}
            aria-required="true"
            aria-invalid={invalid(error, 'occurredOn')}
            aria-describedby={error?.field === 'occurredOn' ? 'form-error' : 'date-hint'}
            onChange={(event) => onChange('occurredOn', event.target.value)}
          />
          <p className="hint" id="date-hint">
            돈을 받거나 낸 날
          </p>
        </div>
        <div className="field">
          <label htmlFor="categoryId">
            분류 <span className="req">필수</span>
          </label>
          <select
            id="categoryId"
            name="categoryId"
            value={form.categoryId}
            aria-required="true"
            aria-invalid={invalid(error, 'categoryId')}
            aria-describedby={error?.field === 'categoryId' ? 'form-error' : 'category-hint'}
            onChange={(event) => onChange('categoryId', event.target.value)}
          >
            <option value="">분류를 선택하세요</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} · {kindLabel(category.kind)}
              </option>
            ))}
          </select>
          <p className="hint" id="category-hint">
            {selected
              ? `이 분류는 ${kindLabel(selected.kind)}입니다. ${selected.description}`
              : '상가 월세, 원룸 월세, 미국 주식 배당, 대출 이자 중에서 고릅니다.'}
          </p>
        </div>
        <div className="field">
          <label htmlFor="amount">
            금액 <span className="req">필수</span>
          </label>
          <input
            id="amount"
            name="amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={form.amount}
            aria-required="true"
            aria-invalid={invalid(error, 'amount')}
            aria-describedby={error?.field === 'amount' ? 'form-error' : 'amount-hint'}
            onChange={(event) => onChange('amount', event.target.value)}
          />
          <p className="hint" id="amount-hint">
            원은 850000, 달러는 12.34처럼 0보다 큰 수로 적습니다.
          </p>
        </div>
        <fieldset className="field">
          <legend>
            통화 <span className="req">필수</span>
          </legend>
          <div className="choices">
            <span className="choice">
              <input
                id="currency-krw"
                name="currency"
                type="radio"
                value="KRW"
                checked={form.currency === 'KRW'}
                aria-invalid={invalid(error, 'currency')}
                onChange={() => onChange('currency', 'KRW')}
              />
              <label htmlFor="currency-krw">원 (KRW)</label>
            </span>
            <span className="choice">
              <input
                id="currency-usd"
                name="currency"
                type="radio"
                value="USD"
                checked={form.currency === 'USD'}
                aria-invalid={invalid(error, 'currency')}
                onChange={() => onChange('currency', 'USD')}
              />
              <label htmlFor="currency-usd">달러 (USD)</label>
            </span>
          </div>
        </fieldset>
        <div className="field wide">
          <label htmlFor="memo">메모</label>
          <input
            id="memo"
            name="memo"
            type="text"
            maxLength={200}
            value={form.memo}
            aria-invalid={invalid(error, 'memo')}
            aria-describedby={error?.field === 'memo' ? 'form-error' : 'memo-hint'}
            onChange={(event) => onChange('memo', event.target.value)}
          />
          <p className="hint" id="memo-hint">
            비워 두어도 됩니다. 200자까지.
          </p>
        </div>
      </div>
      <div className="actions">
        <button type="submit" className="primary" disabled={pending}>
          {pending ? '저장하는 중…' : editing ? '수정 내용 저장' : '장부에 추가'}
        </button>
        {editing ? (
          <button type="button" onClick={onCancel} disabled={pending}>
            수정 취소
          </button>
        ) : null}
      </div>
    </form>
  );
}
