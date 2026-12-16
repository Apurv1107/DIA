import { getByokHeadersForPath } from './aiEngine'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001'

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json()
    if (typeof body?.detail === 'string' && body.detail.trim()) {
      return body.detail
    }
    if (Array.isArray(body?.detail) && body.detail.length > 0) {
      return body.detail
        .map((item: { loc?: (string | number)[]; msg?: string }) => {
          const field = item.loc ? item.loc[item.loc.length - 1] : undefined
          const msg = item.msg || 'Invalid value'
          return field && field !== 'body' ? `${field}: ${msg}` : msg
        })
        .join('; ')
    }
    if (typeof body?.message === 'string' && body.message.trim()) {
      return body.message
    }
  } catch {
    // Response body is not JSON
  }
  return res.statusText || `Request failed (${res.status})`
}

export async function apiRequest(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const token =
    typeof window !== 'undefined' && typeof localStorage !== 'undefined'
      ? localStorage.getItem('dia_token')
      : null

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...getByokHeadersForPath(path),
  }

  if (options.headers) {
    if (options.headers instanceof Headers) {
      options.headers.forEach((value, key) => {
        headers[key] = value
      })
    } else if (Array.isArray(options.headers)) {
      options.headers.forEach(([key, value]) => {
        headers[key] = value
      })
    } else {
      Object.assign(headers, options.headers)
    }
  }

  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const method = (options.method || 'GET').toUpperCase()
  const maxAttempts = method === 'GET' ? 2 : 1
  let lastNetworkErr = false

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
      })

      if (
        (res.status === 502 || res.status === 503 || res.status === 504) &&
        attempt < maxAttempts - 1
      ) {
        await new Promise((r) => setTimeout(r, 1200))
        continue
      }

      if (
        res.status === 401 &&
        !path.includes('/auth/login') &&
        !path.includes('/auth/register') &&
        !path.includes('/auth/demo-session') &&
        typeof window !== 'undefined'
      ) {
        localStorage.removeItem('dia_token')
      }

      return res
    } catch {
      lastNetworkErr = true
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1200))
        continue
      }
    }
  }

  if (lastNetworkErr) {
    throw new Error(
      `DIA API at ${API_URL} is waking up or unreachable. Wait a few seconds and retry.`
    )
  }
  throw new Error(`Unable to reach DIA API at ${API_URL}.`)
}

export async function get<T>(path: string): Promise<T> {
  const res = await apiRequest(path)
  if (!res.ok) throw new Error(await extractErrorMessage(res))
  return res.json()
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await apiRequest(path, {
    method: 'POST',
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await extractErrorMessage(res))
  return res.json()
}

export async function put<T>(path: string, body: unknown): Promise<T> {
  const res = await apiRequest(path, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await extractErrorMessage(res))
  return res.json()
}

export async function patch<T>(path: string, body: unknown): Promise<T> {
  const res = await apiRequest(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await extractErrorMessage(res))
  return res.json()
}

export async function del(path: string): Promise<void> {
  const res = await apiRequest(path, { method: 'DELETE' })
  if (!res.ok) throw new Error(await extractErrorMessage(res))
}

export async function logoutSession(refreshToken?: string | null): Promise<void> {
  await apiRequest('/api/v1/auth/logout', {
    method: 'POST',
    body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
  })
}
