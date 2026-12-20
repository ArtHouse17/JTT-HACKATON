export interface Person {
  id: number
  login: string
}

export interface Profile extends Person {
  referralCode: string
  invitedById: number | null
  invitedByLogin: string | null
}

export interface FriendRequest {
  id: number
  senderId: number
  senderLogin: string
  recipientId: number
  recipientLogin: string
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  friendshipActive: boolean
}

export interface List<T> {
  total: number
  items: T[]
}

export type Registration = { login: string; referralCode?: string }
export type Decision = 'accept' | 'reject' | 'cancel'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function parseId(value: string): number | null {
  return /^[1-9][0-9]{0,9}$/.test(value) && Number(value) <= 2147483647 ? Number(value) : null
}

interface RequestOptions {
  user?: number
  method?: 'POST' | 'DELETE'
  body?: Registration | { recipientId: number }
  signal?: AbortSignal
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { user, method = 'GET', body, signal } = options
  const headers = new Headers({ Accept: 'application/json' })
  if (user !== undefined) headers.set('X-User-Id', String(user))
  if (body) headers.set('Content-Type', 'application/json')
  const timeout = AbortSignal.timeout(15000)
  try {
    const response = await fetch('/api/v1' + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.status === 204) return undefined as T
    const data = await response.json()
    if (!response.ok) throw new ApiError(response.status, data.code, data.message)
    return data
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error
    throw new ApiError(0, 'NETWORK_ERROR', 'Нет ответа от сервера. Проверьте подключение.')
  }
}

export const api = {
  register: (body: Registration) => request<Profile>('/users', { method: 'POST', body }),
  profile: (user: number, signal?: AbortSignal) => request<Profile>('/me', { user, signal }),
  friends: (user: number, signal: AbortSignal) => request<List<Person>>('/me/friends', { user, signal }),
  referrals: (user: number, signal: AbortSignal) => request<List<Person>>('/me/referrals', { user, signal }),
  incoming: (user: number, signal: AbortSignal) =>
    request<List<FriendRequest>>('/me/friend-requests/incoming', { user, signal }),
  outgoing: (user: number, signal: AbortSignal) =>
    request<List<FriendRequest>>('/me/friend-requests/outgoing', { user, signal }),
  send: (user: number, recipientId: number) =>
    request<FriendRequest>('/friend-requests', { user, method: 'POST', body: { recipientId } }),
  decide: (user: number, id: number, action: Decision) =>
    request<FriendRequest>(`/friend-requests/${id}/${action}`, { user, method: 'POST' }),
  remove: (user: number, id: number) => request<void>(`/me/friends/${id}`, { user, method: 'DELETE' }),
}
