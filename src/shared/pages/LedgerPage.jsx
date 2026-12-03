import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { EntryForm } from '../components/EntryForm.jsx';
import { EntryTable } from '../components/EntryTable.jsx';
import { Totals } from '../components/Totals.jsx';
import { amountFromInput, formatDate, formatMoney, formatMonth } from '../format.js';

function emptyForm(month) {
  return {
    occurredOn: `${month}-01`,
    categoryId: '',
    amount: '',
    currency: 'KRW',
    memo: '',
  };
}

function formFromEntry(entry) {
  return {
    occurredOn: entry.occurredOn,
    categoryId: String(entry.categoryId),
    amount: entry.currency === 'USD' ? entry.amount.toFixed(2) : String(entry.amount),
    currency: entry.currency,
    memo: entry.memo,
  };
}

export function LedgerPage({ data }) {
  const [month, setMonth] = useState(data.month);
  const [entries, setEntries] = useState(data.entries);
  const [summary, setSummary] = useState(data.summary);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => emptyForm(data.month));
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const errorRef = useRef(null);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function reload(nextMonth) {
    const [list, summaryBody] = await Promise.all([
      api(`/api/entries?month=${encodeURIComponent(nextMonth)}`),
      api(`/api/summary?month=${encodeURIComponent(nextMonth)}`),
    ]);
    setEntries(list.entries);
    setSummary(summaryBody.summary);
  }

  async function onMonth(event) {
    const nextMonth = event.target.value;
    if (!nextMonth || nextMonth === month) return;
    setPending(true);
    setError(null);
    try {
      await reload(nextMonth);
      setMonth(nextMonth);
      window.history.replaceState(null, '', `/?month=${nextMonth}`);
    } catch (caught) {
      setError({ message: caught.message, field: caught.field });
    } finally {
      setPending(false);
    }
  }

  function onChange(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function onEdit(entry) {
    setEditing(entry);
    setForm(formFromEntry(entry));
    setError(null);
    setStatus('');
    document.getElementById('entry-form')?.scrollIntoView();
  }

  function onCancel() {
    setEditing(null);
    setForm(emptyForm(month));
    setError(null);
  }

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setStatus('');

    const payload = { currency: form.currency, memo: form.memo };
    if (form.occurredOn) payload.occurredOn = form.occurredOn;
    if (form.categoryId) payload.categoryId = Number(form.categoryId);
    const amount = amountFromInput(form.amount);
    if (amount !== undefined) payload.amount = amount;

    try {
      const path = editing ? `/api/entries/${editing.id}` : '/api/entries';
      const method = editing ? 'PUT' : 'POST';
      const result = await api(path, { method, body: JSON.stringify(payload) });
      const savedMonth = result.entry.occurredOn.slice(0, 7);
      await reload(month);
      setEditing(null);
      setForm(emptyForm(month));
      setStatus(
        savedMonth === month
          ? editing
            ? '수정했습니다.'
            : '장부에 추가했습니다.'
          : `${formatMonth(savedMonth)} 장부에 넣었습니다. 위의 달을 바꾸면 그 달이 보입니다.`,
      );
    } catch (caught) {
      setError({ message: caught.message, field: caught.field });
    } finally {
      setPending(false);
    }
  }

  async function onDelete(entry) {
    const label = `${formatDate(entry.occurredOn)} ${entry.categoryName} ${formatMoney(entry.amount, entry.currency)}`;
    if (!window.confirm(`${label} 항목을 장부에서 지울까요?`)) return;
    setPending(true);
    setError(null);
    setStatus('');
    try {
      await api(`/api/entries/${entry.id}`, { method: 'DELETE' });
      if (editing?.id === entry.id) {
        setEditing(null);
        setForm(emptyForm(month));
      }
      await reload(month);
      setStatus('항목을 지웠습니다.');
    } catch (caught) {
      setError({ message: caught.message, field: caught.field });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="intro">
        <p className="eyebrow">한밭대학교 · 현금흐름 장부</p>
        <h1>월세·배당 현금흐름 장부</h1>
        <p className="lede">
          상가·원룸 월세, 미국 주식 배당, 대출 이자처럼 들어온 돈과 나간 돈을 달에 모아 봅니다. 처음
          보이는 표는 서버가 데이터베이스를 읽어서 그린 것입니다.
        </p>
      </header>

      <section className="panel" aria-labelledby="month-title">
        <div className="panel-head">
          <h2 id="month-title">{formatMonth(month)} 합계</h2>
          <search className="month-search">
            <label htmlFor="month">볼 달</label>
            <input id="month" name="month" type="month" value={month} onChange={onMonth} />
          </search>
        </div>
        <p className="server-time">
          서버가 데이터베이스에서 읽은 시각{' '}
          <time dateTime={data.fetchedAt}>{data.fetchedAtLabel}</time>
        </p>
        <Totals summary={summary} />
        <p className="hint">
          예시 배지가 붙은 줄은 처음 실행할 때 넣어 둔 샘플입니다. 지워도 되고, 직접 추가한 줄에는
          붙지 않습니다.
        </p>
        <EntryTable entries={entries} pending={pending} onEdit={onEdit} onDelete={onDelete} />
      </section>

      <section className="panel">
        {status ? (
          <p className="banner ok" role="status">
            {status}
          </p>
        ) : null}
        {error ? (
          <p id="form-error" className="banner error" role="alert" tabIndex={-1} ref={errorRef}>
            <strong>오류. </strong>
            {error.message}
          </p>
        ) : null}
        <EntryForm
          categories={data.categories}
          form={form}
          editing={editing}
          error={error}
          pending={pending}
          onChange={onChange}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      </section>
    </>
  );
}
