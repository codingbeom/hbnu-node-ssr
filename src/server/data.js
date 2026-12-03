import { normalizePath } from '../shared/routes.js';
import { listCategories, listEntries, summarizeMonth } from './db.js';
import { isMonth, seoulMonth } from './month.js';

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'full',
  timeStyle: 'medium',
  timeZone: 'Asia/Seoul',
});

export function loadPageData(store, url) {
  const requestUrl = new URL(url, 'http://localhost');
  const pathname = requestUrl.pathname;
  const requestedMonth = requestUrl.searchParams.get('month');
  const month = isMonth(requestedMonth) ? requestedMonth : seoulMonth();
  const fetchedAt = new Date();

  return {
    university: '한밭대학교',
    universityEn: 'Hanbat National University',
    course: '월세·배당 현금흐름 장부',
    path: normalizePath(pathname),
    month,
    fetchedAt: fetchedAt.toISOString(),
    fetchedAtLabel: timeFormat.format(fetchedAt),
    categories: listCategories(store),
    entries: listEntries(store, { month }),
    summary: summarizeMonth(store, month),
  };
}
