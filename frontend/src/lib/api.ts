export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000/api/v1'
).replace(/\/$/, '');

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
    typeof window === 'undefined'
      ? null
      : window.sessionStorage.getItem('accessToken');

  if (!token) {
    throw new Error('Your session has expired. Please log in again.');
  }

  const sendRequest = (accessToken: string) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    });

  let response = await sendRequest(token);
  if (response.status === 401) {
    const refreshToken = window.sessionStorage.getItem('refreshToken');
    if (!refreshToken) {
      window.sessionStorage.clear();
      throw new Error('Your session has expired. Please log in again.');
    }

    const refreshResponse = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    const refreshed = await refreshResponse.json().catch(() => ({}));

    if (
      !refreshResponse.ok ||
      typeof refreshed.accessToken !== 'string' ||
      typeof refreshed.refreshToken !== 'string'
    ) {
      window.sessionStorage.clear();
      throw new Error('Your session has expired. Please log in again.');
    }

    window.sessionStorage.setItem('accessToken', refreshed.accessToken);
    window.sessionStorage.setItem('refreshToken', refreshed.refreshToken);
    response = await sendRequest(refreshed.accessToken);
    if (response.status === 401) {
      window.sessionStorage.clear();
      throw new Error('Your session has expired. Please log in again.');
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data as T;
}
