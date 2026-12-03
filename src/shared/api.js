export async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...options.headers };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인해 주세요.');
  }

  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const error = new Error(body?.error?.message || '요청을 처리하지 못했습니다.');
    error.field = body?.error?.field;
    error.status = response.status;
    throw error;
  }

  return body;
}
