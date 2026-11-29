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

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    })

    if (
      res.status === 401 &&
      !path.includes('/auth/login') &&
      !path.includes('/auth/register') &&
      typeof window !== 'undefined'
    ) {
      localStorage.removeItem('dia_token')
    }

    return res
  } catch {
    throw new Error(
      `Unable to reach DIA API at ${API_URL}. Ensure the backend server is running.`
    )
  }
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

export async function del(path: string): Promise<void> {
  const res = await apiRequest(path, { method: 'DELETE' })
  if (!res.ok) throw new Error(await extractErrorMessage(res))
}
