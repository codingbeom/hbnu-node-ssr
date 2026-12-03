import { useState } from 'react';
import { api } from '../api.js';
import { Totals } from '../components/Totals.jsx';
import { formatMoney, formatMonth, kindLabel } from '../format.js';

export function SummaryPage({ data }) {
  const [month, setMonth] = useState(data.month);
  const [summary, setSummary] = useState(data.summary);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function onMonth(event) {
    const nextMonth = event.target.value;
    if (!nextMonth || nextMonth === month) return;
    setPending(true);
    setError('');
    try {
      const body = await api(`/api/summary?month=${encodeURIComponent(nextMonth)}`);
      setSummary(body.summary);
      setMonth(nextMonth);
      window.history.replaceState(null, '', `/summary?month=${nextMonth}`);
    } catch (caught) {
      setError(caught.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="intro">
        <p className="eyebrow">월별 합계</p>
        <h1>{formatMonth(month)}에 남긴 돈</h1>
        <p className="lede">
          원과 달러는 환율로 섞지 않고 따로 더합니다. 숫자는 <code>GET /api/summary</code> 가
          데이터베이스에서 합계를 읽어 온 것입니다.
        </p>
      </header>
      <section className="panel" aria-labelledby="summary-title">
        <div className="panel-head">
          <h2 id="summary-title">통화별 합계</h2>
          <search className="month-search">
            <label htmlFor="summary-month">볼 달</label>
            <input id="summary-month" name="month" type="month" value={month} onChange={onMonth} />
          </search>
        </div>
        <p className="server-time">
          서버가 데이터베이스에서 읽은 시각{' '}
          <time dateTime={data.fetchedAt}>{data.fetchedAtLabel}</time>
        </p>
        {error ? (
          <p className="banner error" role="alert">
            <strong>오류. </strong>
            {error}
          </p>
        ) : null}
        <Totals summary={summary} />
        <p>
          <a className="text-link" href={`/?month=${month}`}>
            {formatMonth(month)} 장부 목록 보기
          </a>
        </p>
        <h3 className="section-title">분류별</h3>
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-labelledby="category-caption"
          aria-busy={pending}
        >
          <table className="ledger-table">
            <caption id="category-caption">{formatMonth(month)} 분류별 합계</caption>
            <thead>
              <tr>
                <th scope="col">분류</th>
                <th scope="col">구분</th>
                <th scope="col">통화</th>
                <th scope="col" className="money">
                  합계
                </th>
                <th scope="col" className="money">
                  건수
                </th>
              </tr>
            </thead>
            <tbody>
              {summary.byCategory.length === 0 ? (
                <tr>
                  <td colSpan={5}>이 달에는 기록된 돈이 없습니다.</td>
                </tr>
              ) : (
                summary.byCategory.map((row) => (
                  <tr key={`${row.categoryId}-${row.currency}`}>
                    <th scope="row">{row.categoryName}</th>
                    <td data-label="구분">{kindLabel(row.kind)}</td>
                    <td data-label="통화">{row.currency}</td>
                    <td className="money" data-label="합계">
                      {formatMoney(row.total, row.currency)}
                    </td>
                    <td className="money" data-label="건수">
                      {row.count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
