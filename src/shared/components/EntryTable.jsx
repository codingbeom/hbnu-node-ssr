import { formatDate, formatMoney, kindLabel } from '../format.js';

export function EntryTable({ entries, pending, onEdit, onDelete }) {
  return (
    <div
      className="table-wrap"
      tabIndex={0}
      role="region"
      aria-labelledby="ledger-caption"
      aria-busy={pending}
    >
      <table className="ledger-table">
        <caption id="ledger-caption">선택한 달의 현금흐름</caption>
        <thead>
          <tr>
            <th scope="col">날짜</th>
            <th scope="col">분류</th>
            <th scope="col">구분</th>
            <th scope="col" className="money">
              금액
            </th>
            <th scope="col">메모</th>
            <th scope="col">동작</th>
          </tr>
        </thead>
        <tbody>
          {entries.length === 0 ? (
            <tr>
              <td colSpan={6} data-label="내용">
                이 달에는 기록이 없습니다. 아래 양식에서 추가할 수 있습니다.
              </td>
            </tr>
          ) : (
            entries.map((entry) => (
              <tr key={entry.id}>
                <th scope="row" data-label="날짜">
                  <time dateTime={entry.occurredOn}>{formatDate(entry.occurredOn)}</time>
                </th>
                <td data-label="분류">
                  {entry.categoryName} {entry.example ? <span className="badge">예시</span> : null}
                </td>
                <td data-label="구분">{kindLabel(entry.kind)}</td>
                <td className="money" data-label="금액">
                  {formatMoney(entry.amount, entry.currency)}
                </td>
                <td data-label="메모">{entry.memo || '—'}</td>
                <td className="row-actions" data-label="동작">
                  <button type="button" onClick={() => onEdit(entry)} disabled={pending}>
                    수정
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => onDelete(entry)}
                    disabled={pending}
                  >
                    삭제
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
