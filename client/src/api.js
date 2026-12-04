
// The API address.
// In development, use the local NestJS API.
// In production, use the same domain serving the frontend.
// client/.env can override this setting.
export const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '' : 'http://localhost:3000');

// One helper for every JSON request. It adds the JWT when one is given and
// turns error responses into Error objects with a readable message.
export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Could not reach the server. Is the API running?');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Some responses have no body
  }

  if (!response.ok) {
    // An expired or invalid token logs the user out
    if (response.status === 401 && token) {
      window.dispatchEvent(new Event('auth:expired'));
    }

    const message = Array.isArray(data?.message)
      ? data.message.join('. ')
      : data?.message || `Request failed (${response.status})`;

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}
