'use client'

import { useState, useCallback } from 'react'
import { apiRequest, get, post, put, del } from '@/lib/api'

export function useApi<T>() {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async (path: string) => {
    setLoading(true)
    setError(null)
    try {
      const result = await get<T>(path)
      setData(result)
      return result
    } catch (err: any) {
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  const createData = useCallback(async (path: string, body: unknown) => {
    setLoading(true)
    setError(null)
    try {
      const result = await post<T>(path, body)
      setData(result)
      return result
    } catch (err: any) {
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  const updateData = useCallback(async (path: string, body: unknown) => {
    setLoading(true)
    setError(null)
    try {
      const result = await put<T>(path, body)
      setData(result)
      return result
    } catch (err: any) {
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  const removeData = useCallback(async (path: string) => {
    setLoading(true)
    setError(null)
    try {
      await del(path)
    } catch (err: any) {
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  return { data, loading, error, fetchData, createData, updateData, removeData }
}
