import { getSupabase } from './supabase'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export async function apiRequest(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const supabase = getSupabase()
  let token: string | undefined

  if (supabase) {
    const { data: { session } } = await supabase.auth.getSession()
    token = session?.access_token
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  if (options.headers) {
    if (options.headers instanceof Headers) {
      options.headers.forEach((value, key) => {
        headers[key] = value
      })
    } else {
      Object.assign(headers, options.headers)
    }
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  return fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  })
}

export async function get<T>(path: string): Promise<T> {
  const res = await apiRequest(path)
  if (!res.ok) throw new Error(`API error: ${res.statusText}`)
  return res.json()
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await apiRequest(path, {
    method: 'POST',
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error: ${res.statusText}`)
  return res.json()
}

export async function put<T>(path: string, body: unknown): Promise<T> {
  const res = await apiRequest(path, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error: ${res.statusText}`)
  return res.json()
}

export async function del(path: string): Promise<void> {
  const res = await apiRequest(path, { method: 'DELETE' })
  if (!res.ok) throw new Error(`API error: ${res.statusText}`)
}
