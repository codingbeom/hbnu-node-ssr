import { formatMoney } from '../format.js';

const currencyLabel = {
  KRW: '원 (KRW)',
  USD: '달러 (USD)',
};

export function Totals({ summary }) {
  return (
    <div className="cards">
      {summary.currencies.map((row) => (
        <article className="card" key={row.currency} aria-label={currencyLabel[row.currency]}>
          <h3>{currencyLabel[row.currency]}</h3>
          <dl>
            <div>
              <dt>수입</dt>
              <dd>{formatMoney(row.income, row.currency)}</dd>
            </div>
            <div>
              <dt>지출</dt>
              <dd>{formatMoney(row.expense, row.currency)}</dd>
            </div>
            <div>
              <dt>남는 돈</dt>
              <dd className={row.net < 0 ? 'money out' : 'money in'}>
                {formatMoney(row.net, row.currency)}
              </dd>
            </div>
          </dl>
        </article>
      ))}
    </div>
  );
}
