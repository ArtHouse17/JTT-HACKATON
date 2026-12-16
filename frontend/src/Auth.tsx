import { useMutation } from '@tanstack/react-query'
import { Hash, Info, Link2, UserRound } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, parseId } from './api'
import { WelcomeArt } from './illustrations'
import { useSession } from './session'
import { Brand, Field, InfoLine } from './ui'

export function Auth({ register = false }: { register?: boolean }) {
  const { id, change } = useSession()
  const location = useLocation()
  const [confirmed, setConfirmed] = useState(false)

  return (
    <>
      <header className="auth-header">
        <div className="frame flex"><Brand /></div>
      </header>
      <main className="auth-card">
        <aside className="welcome purple-panel">
          <p className="text-[clamp(1.875rem,3vw,2.25rem)] leading-[1.25] font-bold">
            Приглашайте<br />своих друзей
          </p>
          <p className="mt-5 pl-0.5 text-lg leading-[1.5] text-[#ede8ff]">
            Поделитесь ссылкой, а потом<br className="hidden @[64rem]:block" /> отправьте заявку в друзья.
          </p>
          <WelcomeArt />
        </aside>
        <section className="auth-body">
          <nav aria-label="Доступ к профилю" className="segments">
            <NavLink to={register ? '/join' + location.search : '/join'} state={location.state}>Регистрация</NavLink>
            <NavLink to="/session" state={location.state}>Вход по ID</NavLink>
          </nav>
          {id && !confirmed ? (
            <>
              <h1>Вы в профиле ID {id}</h1>
              <p className="text-muted">
                {register ? 'Код приглашения можно использовать только при создании нового профиля. После регистрации он откроется в этой вкладке.'
                  : 'Чтобы войти под другим ID, выйдите из текущего профиля.'}
              </p>
              <button className="btn primary mt-8 w-full" onClick={() => register ? setConfirmed(true) : change(null)}>
                {register ? 'Создать новый профиль' : 'Сменить профиль'}
              </button>
              <Link className="btn secondary mt-4 w-full" to="/friends">Вернуться в профиль</Link>
            </>
          ) : register ? <RegistrationForm key={location.search} /> : <LoginForm />}
        </section>
      </main>
    </>
  )
}

function RegistrationForm() {
  const [params] = useSearchParams()
  const refs = params.getAll('ref')
  const [login, setLogin] = useState('')
  const [code, setCode] = useState(refs[0] ?? '')
  const [touched, setTouched] = useState(false)
  const [errors, setErrors] = useState<{ login?: string; code?: string; form?: string }>({})
  const loginRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const { change } = useSession()
  const navigate = useNavigate()
  const registration = useMutation({ mutationFn: api.register })
  const fromLink = refs.length > 0 && !touched
  const badLink = fromLink && (refs.length !== 1 || !/^[A-Z0-9]{8}$/.test(code))
  const codeError = badLink ? 'Некорректная ссылка. Укажите один код.' : errors.code

  function editCode(value: string) {
    setCode(value)
    setTouched(true)
    setErrors(previous => ({ ...previous, code: undefined, form: undefined }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (registration.isPending) return
    const invalidLogin = !/^[a-zA-Z0-9_]{1,32}$/.test(login)
    const invalidCode = badLink || !!code && !/^[A-Z0-9]{8}$/.test(code)
    if (invalidLogin || invalidCode) {
      setErrors({
        login: invalidLogin ? 'Введите от 1 до 32 латинских букв, цифр или знаков подчёркивания.' : undefined,
        code: invalidCode ? 'Введите восемь заглавных латинских букв или цифр.' : undefined,
      })
      const field = invalidLogin ? loginRef : codeRef
      field.current?.focus()
      return
    }
    setErrors({})
    registration.mutate(code ? { login, referralCode: code } : { login }, {
      onSuccess(profile) {
        change(profile, `Профиль создан. Ваш ID — ${profile.id}`)
        navigate('/referrals', { replace: true })
      },
      onError(error) {
        if (error instanceof ApiError && ['LOGIN_TAKEN', 'INVALID_LOGIN'].includes(error.code)) {
          setErrors({ login: error.message })
          loginRef.current?.focus()
        } else if (error instanceof ApiError && error.code.endsWith('REFERRAL_CODE')) {
          setErrors({ code: error.message })
          codeRef.current?.focus()
        } else {
          setErrors({ form: 'Не удалось подтвердить регистрацию. Профиль мог сохраниться. Проверьте подключение.' })
        }
      },
    })
  }

  return (
    <>
      <h1>Создать профиль</h1>
      <form onSubmit={submit} noValidate className="space-y-7.5">
        <Field id="login" label="Логин" icon={UserRound} ref={loginRef} value={login}
          autoComplete="username" autoCapitalize="none" spellCheck={false} required readOnly={registration.isPending}
          error={errors.login} hint={errors.login ? undefined : 'До 32 символов. Латинские буквы, цифры и _'}
          onChange={event => {
            setLogin(event.target.value)
            setErrors(previous => ({ ...previous, login: undefined, form: undefined }))
          }} />
        <div>
          <Field id="code" label="Код приглашения" icon={Link2} ref={codeRef} value={code}
            autoComplete="off" spellCheck={false} autoCapitalize="characters" optional readOnly={registration.isPending}
            error={codeError} onChange={event => editCode(event.target.value)}
            hint={codeError ? 'Проверьте код или очистите поле.' : fromLink
              ? 'Код подставлен из ссылки. Его можно изменить.' : 'Восемь заглавных латинских букв или цифр.'} />
          {badLink && (
            <button type="button" onClick={() => editCode('')} className="text-link mt-2 text-sm">Продолжить без кода</button>
          )}
        </div>
        {errors.form && <p className="text-danger" role="alert">{errors.form}</p>}
        <button type="submit" className="btn primary w-full" disabled={registration.isPending}>
          {registration.isPending ? 'Создаём профиль…' : 'Зарегистрироваться'}
        </button>
        <InfoLine>Учебный режим. Для входа используется ID без пароля.</InfoLine>
      </form>
    </>
  )
}

function LoginForm() {
  const location = useLocation()
  const navigate = useNavigate()
  const { change } = useSession()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const login = useMutation({ mutationFn: (id: number) => api.profile(id) })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (login.isPending) return
    const id = parseId(value)
    if (!id) {
      setError('Проверьте ID пользователя.')
      input.current?.focus()
      return
    }
    setError('')
    login.mutate(id, {
      onSuccess(profile) {
        change(profile)
        navigate(location.state?.from ?? '/friends', { replace: true })
      },
      onError(error) {
        setError(error instanceof ApiError && error.status === 401
          ? 'Проверьте ID пользователя.' : 'Не удалось загрузить профиль. Попробуйте ещё раз.')
        input.current?.focus()
      },
    })
  }

  return (
    <>
      <h1>Открыть профиль</h1>
      <p className="-mt-2 mb-11 text-[1.0625rem] text-muted">Выберите участника учебного стенда.</p>
      <form onSubmit={submit} className="space-y-8" noValidate>
        <Field id="profile-id" label="ID пользователя" icon={Hash} inputMode="numeric" value={value}
          ref={input} autoComplete="off" required readOnly={login.isPending} error={error}
          onChange={event => { setValue(event.target.value); setError('') }} />
        <button type="submit" className="btn primary w-full" disabled={login.isPending}>
          {login.isPending ? 'Открываем профиль…' : 'Открыть профиль'}
        </button>
        <div className="flex items-start gap-4 rounded-2xl bg-lilac p-5.5">
          <Info className="mt-0.5 text-accent" aria-hidden="true" size={20} />
          <div>
            <p className="font-semibold text-accent">Только для учебного стенда</p>
            <p className="mt-1.5 text-[.9375rem]">ID можно подменить. Используйте только вымышленные данные.</p>
          </div>
        </div>
      </form>
    </>
  )
}
