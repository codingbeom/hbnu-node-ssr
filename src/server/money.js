// 원화는 원, 달러는 센트로 정수 저장한다. 12.34달러는 1234로 둔다.
export function toMinor(amount, currency) {
  if (currency === 'KRW') return amount;
  const [whole, fraction] = amount.toFixed(2).split('.');
  const sign = amount < 0 ? -1 : 1;
  return sign * (Math.abs(Number(whole)) * 100 + Number(fraction));
}

export function fromMinor(minor, currency) {
  if (currency === 'KRW') return minor;
  return Number((minor / 100).toFixed(2));
}
