export async function apiRequest(apiBaseUrl, path, options = {}) {
  const response = await fetch(new URL(path, apiBaseUrl), {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || `API ${options.method || 'GET'} ${path} returned ${response.status}`);
    error.status = response.status;
    error.response = data;
    throw error;
  }
  return data;
}

export async function createApiUser(context, namespace, index = 0) {
  const email = `selenium.${namespace}.${index}.${process.pid}@gmail.com`;
  const data = await apiRequest(context.apiBaseUrl, '/signup', {
    method: 'POST',
    body: JSON.stringify({
      full_name: 'SeleniumRunner',
      email,
      password: 'Vita1!',
    }),
  });
  const user = { id: String(data.user_id || data.id), email, password: 'Vita1!', name: data.name || 'SeleniumRunner' };
  context.cleanupUserIds.add(user.id);
  return user;
}

export async function deleteApiUser(context, userId) {
  try {
    await apiRequest(context.apiBaseUrl, '/delete_account', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
  } catch (error) {
    context.cleanupErrors.push(`Could not delete test user ${userId}: ${error.message}`);
  }
}