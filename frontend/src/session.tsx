import { MutationCache, QueryCache, QueryClient, QueryClientProvider, queryOptions } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, parseId, type Profile } from './api'

const storageKey = 'krug.userId'

function personalQuery<T>(name: string, load: (id: number, signal: AbortSignal) => Promise<T>) {
  return (id: number) => queryOptions({
    queryKey: [id, name],
    queryFn: ({ signal }) => load(id, signal),
  })
}

export const profileQuery = personalQuery('profile', api.profile)
export const friendsQuery = personalQuery('friends', api.friends)
export const referralsQuery = personalQuery('referrals', api.referrals)
export const incomingQuery = personalQuery('incoming', api.incoming)
export const outgoingQuery = personalQuery('outgoing', api.outgoing)

interface Session {
  id: number | null
  change: (profile: Profile | null, message?: string) => void
  notify: (message: string) => void
}

const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('Сеанс не инициализирован.')
  return session
}

type Identity = { id: number | null; profile?: Profile }

function initialIdentity(): Identity {
  try {
    return { id: parseId(sessionStorage.getItem(storageKey) ?? '') }
  } catch {
    return { id: null }
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState(initialIdentity)
  const current = useRef(identity)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 5000)
    return () => window.clearTimeout(timer)
  }, [message])

  function notify(text: string) {
    if (current.current === identity) setMessage(text)
  }

  function change(profile: Profile | null, notice = '') {
    if (current.current !== identity) return
    current.current = profile ? { id: profile.id, profile } : { id: null }
    setIdentity(current.current)
    try {
      if (profile) sessionStorage.setItem(storageKey, String(profile.id))
      else sessionStorage.removeItem(storageKey)
    } catch {
      if (profile) notice += ' Браузер не сохранит вход после перезагрузки.'
    }
    setMessage(notice)
  }

  return (
    <SessionContext.Provider value={{ id: identity.id, change, notify }}>
      <QueryScope key={identity.id ?? 'guest'} identity={identity}>{children}</QueryScope>
      <div role="status" className={message ? 'toast' : 'sr-only'}>{message}</div>
    </SessionContext.Provider>
  )
}

function QueryScope({ identity, children }: { identity: Identity; children: ReactNode }) {
  const { change } = useSession()
  const active = useRef(true)
  const [client] = useState(() => {
    function handleError(error: Error) {
      if (active.current && identity.id && error instanceof ApiError && error.status === 401) {
        change(null, 'Профиль недоступен. Проверьте ID пользователя.')
      }
    }

    const queryClient = new QueryClient({
      queryCache: new QueryCache({ onError: handleError }),
      mutationCache: new MutationCache({ onError: handleError }),
      defaultOptions: {
        queries: { retry: false, networkMode: 'always' },
        mutations: { retry: false, networkMode: 'always' },
      },
    })
    if (identity.profile) queryClient.setQueryData(profileQuery(identity.profile.id).queryKey, identity.profile)
    return queryClient
  })

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      void client.cancelQueries()
    }
  }, [client])

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
