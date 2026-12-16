import { useQuery } from '@tanstack/react-query'
import { Check, Copy, Link2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { InviteArt } from './illustrations'
import { EmptyList, PeopleList } from './Lists'
import { referralsQuery, useSession } from './session'
import { PageTitle, usePersonalData } from './Shell'
import { InfoLine } from './ui'

function InviteCode({ code }: { code: string }) {
  const { notify } = useSession()
  const [manual, setManual] = useState('')
  const fallback = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const url = new URL('/join', window.location.origin)
  url.searchParams.set('ref', code)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (manual) fallback.current?.select()
  }, [manual])

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      if (!mounted.current) return
      setManual('')
      notify(value === code ? 'Код скопирован' : 'Ссылка скопирована')
    } catch {
      setManual(value)
      fallback.current?.select()
    }
  }

  return (
    <section className="invite-code purple-panel" aria-label="Ссылка для приглашения">
      <InviteArt />
      <div className="relative">
        <p className="text-[#ede8ff]">Ваш постоянный код</p>
        <div className="mt-2.5 mb-6 flex items-center gap-3 @tablet:gap-11">
          <strong className="personal-code">{code}</strong>
          <button aria-label="Скопировать код" title="Скопировать код" className="icon-btn bg-white/15 hover:bg-white/25"
            onClick={() => copy(code)}><Copy size={19} /></button>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button className="btn min-w-0 gap-5 bg-glow px-6 text-ink hover:bg-[#e5ffac] @max-tablet:w-full"
            onClick={() => copy(url.href)}>
            <Link2 size={19} aria-hidden="true" />Скопировать ссылку
          </button>
          <p className="text-[.9375rem] text-[#ede8ff]">Без ограничения по времени</p>
        </div>
        {manual && (
          <label className="mt-4 block max-w-lg text-sm" role="status">
            Скопируйте {manual === code ? 'код' : 'ссылку'} вручную.
            <input readOnly value={manual} ref={fallback} onFocus={event => event.target.select()}
              className="mt-2 block w-full rounded-lg bg-white p-3 text-ink" />
          </label>
        )}
      </div>
    </section>
  )
}

export function Referrals() {
  const { me } = usePersonalData()
  const query = useQuery(referralsQuery(me.id))

  return (
    <>
      <PageTitle title="Приглашения" subtitle="Отправьте знакомым ссылку или поделитесь своим кодом." />
      <InviteCode code={me.referralCode} />
      <div className="referrals mt-6.5">
        <PeopleList title="Приглашённые" query={query} note="Только регистрации по вашему коду"
          empty={<EmptyList title="Пока никто не зарегистрировался по вашему коду">Скопируйте ссылку и отправьте её знакомым.</EmptyList>}
          action={() => (
            <span className="flex items-center gap-3 text-[.9375rem] text-success">
              <Check size={18} aria-hidden="true" /><span className="@max-[40rem]:sr-only">По приглашению</span>
            </span>
          )} />
      </div>
      <div className="mt-5 pl-1">
        <InfoLine>Регистрация по коду не добавляет пользователя в друзья автоматически.</InfoLine>
      </div>
    </>
  )
}
