import { AboutPage } from './pages/AboutPage.jsx';
import { LedgerPage } from './pages/LedgerPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { SummaryPage } from './pages/SummaryPage.jsx';

export const routes = [
  { path: '/', title: '장부', nav: '장부', page: LedgerPage },
  { path: '/summary', title: '월별 합계', nav: '월별 합계', page: SummaryPage },
  { path: '/about', title: '설명', nav: '설명', page: AboutPage },
];

export function normalizePath(url = '/') {
  const withSlash = url.startsWith('/') ? url : `/${url}`;
  const pathname = withSlash.split('?')[0] || '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function matchRoute(url) {
  const path = normalizePath(url);
  return (
    routes.find((route) => route.path === path) ?? {
      path,
      title: '페이지를 찾을 수 없습니다',
      page: NotFoundPage,
      statusCode: 404,
    }
  );
}
