export function formatMoney(amount, currency) {
  const negative = amount < 0;
  const absolute = Math.abs(amount);
  if (currency === 'KRW') {
    return `${negative ? '-' : ''}${group(Math.round(absolute))}원`;
  }
  const [whole, fraction] = absolute.toFixed(2).split('.');
  return `${negative ? '-' : ''}$${group(Number(whole))}.${fraction}`;
}

export function formatDate(iso) {
  const [year, month, day] = iso.split('-');
  return `${year}년 ${Number(month)}월 ${Number(day)}일`;
}

export function formatMonth(month) {
  const [year, monthNumber] = month.split('-');
  return `${year}년 ${Number(monthNumber)}월`;
}

export function kindLabel(kind) {
  return kind === 'income' ? '수입' : '지출';
}

function group(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function amountFromInput(text) {
  const trimmed = text.trim().replaceAll(',', '');
  if (trimmed === '') return undefined;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}
