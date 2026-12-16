import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, Link2, Mail, RotateCw, Users, X } from 'lucide-react'
import { startTransition, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import type { Profile } from './api'
import { incomingQuery, profileQuery, useSession } from './session'
import { Avatar, Brand, LoadError, Loading } from './ui'

interface PersonalData {
  me: Profile
}

export function usePersonalData() {
  return useOutletContext<PersonalData>()
}

export function Protected() {
  const { id } = useSession()
  const location = useLocation()
  if (!id) return <Navigate to="/session" replace state={{ from: location.pathname }} />
  return <Shell id={id} />
}

function Shell({ id }: { id: number }) {
  const me = useQuery(profileQuery(id))
  const incoming = useQuery(incomingQuery(id))
  const { change } = useSession()
  const { pathname } = useLocation()
  if (!me.data) {
    return (
      <main className="frame pt-9">
        <Brand />
        {me.isPending ? <Loading /> : (
          <div className="panel mt-12 pb-6 text-center">
            <LoadError retry={me.refetch} busy={me.isFetching} />
            <button type="button" className="text-link" onClick={() => change(null)}>Сменить профиль</button>
          </div>
        )}
      </main>
    )
  }
  return (
    <>
      <header className="topbar">
        <div className="frame flex min-h-[3.8rem] items-center justify-between @tablet:min-h-[5.125rem]">
          <Link to="/friends" aria-label="Круг, друзья" className="flex"><Brand /></Link>
          <nav className="navigation" aria-label="Разделы">
            <NavLink to="/friends"><Users size={19} aria-hidden="true" />Друзья</NavLink>
            <NavLink to="/requests">
              <Mail size={19} aria-hidden="true" />Заявки
              {!!incoming.data?.total && <span className="counter">{incoming.data.total}</span>}
            </NavLink>
            <NavLink to="/referrals"><Link2 size={19} aria-hidden="true" />Приглашения</NavLink>
          </nav>
          <ProfileMenu key={pathname} me={me.data} />
        </div>
      </header>
      <main className="frame pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 @tablet:pt-9.5 @tablet:pb-12">
        {me.isError && <LoadError retry={me.refetch} busy={me.isFetching} />}
        {incoming.isError && pathname !== '/requests/incoming' && (
          <div className="flex flex-wrap items-center gap-3 pb-4 text-sm" role="alert">
            Не удалось обновить входящие.
            <button type="button" className="text-link" onClick={() => incoming.refetch()}>Повторить</button>
          </div>
        )}
        <Outlet context={{ me: me.data } satisfies PersonalData} />
      </main>
    </>
  )
}

function ProfileMenu({ me }: { me: Profile }) {
  const { change } = useSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function leave(to: string) {
    startTransition(() => {
      change(null)
      navigate(to, { replace: true })
    })
  }

  return (
    <div className="account" ref={box}>
      <button className="account-button" ref={trigger} type="button" aria-expanded={open}
        aria-controls={open ? 'profile' : undefined} aria-label={`Мой профиль, ${me.login}, ID ${me.id}`}
        onClick={() => setOpen(!open)}>
        <Avatar person={me} />
        <span className="min-w-0 text-left">
          <span className="hidden truncate font-bold @tablet:block">{me.login}</span>
          <span className="block text-sm font-semibold @tablet:font-normal @tablet:text-muted">ID {me.id}</span>
        </span>
        <ChevronDown size={17} className={`ml-auto text-muted ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <section className="panel profile-menu" id="profile" aria-labelledby="profile-title">
          <div className="flex items-center justify-between">
            <h2 id="profile-title">Мой профиль</h2>
            <button aria-label="Закрыть профиль" className="icon-btn @[18rem]:-mr-2.5 text-muted hover:bg-lilac" onClick={close}>
              <X size={20} />
            </button>
          </div>
          <p className={`wrap-anywhere pb-2 font-semibold ${me.login.length < 9 ? '@tablet:hidden' : ''}`}>{me.login}</p>
          {me.invitedById && me.invitedByLogin ? (
            <div className="my-3 rounded-[.875rem] bg-lilac p-4.5">
              <p className="mb-3.5 text-[.9375rem] font-semibold text-accent">Вас пригласил</p>
              <div className="flex items-center gap-3">
                <Avatar person={{ id: me.invitedById, login: me.invitedByLogin }} />
                <p className="min-w-0 wrap-anywhere">
                  <strong className="mr-3 text-[1.0625rem]">{me.invitedByLogin}</strong>
                  <span className="whitespace-nowrap text-[.9375rem] text-muted">· ID {me.invitedById}</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="my-3 rounded-[.875rem] bg-paper p-4.5">
              <p className="mb-4 text-[.9375rem] font-semibold text-muted">Приглашение</p>
              <p className="font-semibold">Регистрация без приглашения</p>
            </div>
          )}
          <button className="profile-action" onClick={() => leave('/session')}>
            <RotateCw size={18} aria-hidden="true" />Сменить профиль
          </button>
          <div className="border-t border-line" />
          <button className="profile-action" onClick={() => leave('/join')}>
            <ArrowLeft size={18} aria-hidden="true" />Выйти
          </button>
        </section>
      )}
    </div>
  )
}

export function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  const { me } = usePersonalData()
  const client = useQueryClient()
  const busy = useIsFetching({ queryKey: [me.id] }) > 0

  return (
    <div className="mb-4.5 flex flex-wrap items-start justify-between gap-4 @tablet:mb-7">
      <div className="min-w-0">
        <h1 className="@[18rem]:text-[1.6875rem] leading-[1.4] @tablet:text-[2.3125rem] @tablet:leading-[1.25]">{title}</h1>
        <p className="mt-2 hidden text-[1.0625rem] text-muted @tablet:block">{subtitle}</p>
      </div>
      <button onClick={() => client.invalidateQueries({ queryKey: [me.id] })} disabled={busy}
        type="button" className="icon-btn hover:bg-lilac @tablet:mt-1 @tablet:border-line @tablet:bg-white"
        aria-label={busy ? 'Обновление данных' : 'Обновить данные'} title="Обновить данные">
        <RotateCw size={18} className={busy ? 'motion-safe:animate-spin' : ''} />
      </button>
    </div>
  )
}
