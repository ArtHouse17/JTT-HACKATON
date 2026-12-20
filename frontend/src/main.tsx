import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Auth } from './Auth'
import { Friends } from './Friends'
import { Referrals } from './Referrals'
import { Requests } from './Requests'
import { SessionProvider, useSession } from './session'
import { Protected } from './Shell'
import './base.css'

const titles: Record<string, string> = {
  '/join': 'Регистрация',
  '/session': 'Вход по ID',
  '/friends': 'Друзья',
  '/referrals': 'Приглашения',
  '/requests/incoming': 'Входящие заявки',
  '/requests/outgoing': 'Исходящие заявки',
}

function App() {
  const { id } = useSession()
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = titles[pathname] ? `${titles[pathname]} · Круг` : 'Круг'
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <Routes>
      <Route path="/join" element={<Auth key="join" register />} />
      <Route path="/session" element={<Auth key="session" />} />
      <Route element={<Protected />}>
        <Route path="/friends" element={<Friends />} />
        <Route path="/referrals" element={<Referrals />} />
        <Route path="/requests" element={<Navigate to="/requests/incoming" replace />} />
        <Route path="/requests/incoming" element={<Requests />} />
        <Route path="/requests/outgoing" element={<Requests outgoing />} />
      </Route>
      <Route path="*" element={<Navigate to={id ? '/friends' : '/join'} replace />} />
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider><App /></SessionProvider>
    </BrowserRouter>
  </StrictMode>,
)
