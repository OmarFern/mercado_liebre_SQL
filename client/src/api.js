export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
    body: options.body && !isFormData && typeof options.body !== 'string'
      ? JSON.stringify(options.body)
      : options.body,
    credentials: 'same-origin'
  });
  let payload = null;
  if (response.status !== 204) {
    const body = await response.text();
    if (body) {
      if ((response.headers.get('content-type') || '').includes('application/json')) {
        try {
          payload = JSON.parse(body);
        } catch {
          throw new Error('El servidor devolvió una respuesta JSON inválida.');
        }
      } else {
        payload = { message: body };
      }
    }
  }
  if (!response.ok) {
    const error = new Error(payload.message || payload.error || payload.errors?.[0] || 'No se pudo completar la solicitud.');
    error.status = response.status;
    error.errors = payload.errors || [error.message];
    throw error;
  }
  return payload;
}

export function formatPrice(value) {
  return Number(value || 0).toLocaleString('es-AR');
}
