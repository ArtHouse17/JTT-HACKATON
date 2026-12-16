import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, Hash, Info, UserRoundMinus, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, parseId, type Person } from './api'
import { EmptyList, PeopleList } from './Lists'
import { friendsQuery, incomingQuery, outgoingQuery, useSession } from './session'
import { PageTitle, usePersonalData } from './Shell'
import { Field } from './ui'

function AddFriend() {
  const { me } = usePersonalData()
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const client = useQueryClient()
  const send = useMutation({
    mutationFn: (recipient: number) => api.send(me.id, recipient),
    onSuccess: () => {
      setInput('')
      void client.invalidateQueries(outgoingQuery(me.id))
    },
    onError: (reason) => {
      if (!(reason instanceof ApiError) || !reason.status || reason.status >= 500) {
        setError('Не удалось подтвердить отправку. Проверьте исходящие заявки.')
        void client.invalidateQueries(outgoingQuery(me.id))
      } else if (reason.code === 'INCOMING_PENDING') {
        void client.invalidateQueries(incomingQuery(me.id))
      } else {
        setError(reason.message)
        if (reason.code === 'ALREADY_FRIENDS') void client.invalidateQueries(friendsQuery(me.id))
      }
    },
  })
  const incoming = send.error instanceof ApiError && send.error.code === 'INCOMING_PENDING'

  function submit(event: FormEvent) {
    event.preventDefault()
    if (send.isPending) return
    send.reset()
    const id = parseId(input)
    if (!id) return setError('Укажите целый ID от 1 до 2147483647.')
    if (id === me.id) return setError('Заявку нельзя отправить себе.')
    setError('')
    send.mutate(id)
  }

  return (
    <aside className="min-w-0 space-y-5.5">
      <section className="panel p-[1.1875rem] @tablet:p-[1.6875rem]">
        <h2>Добавить друга</h2>
        <p className="mt-3 hidden text-muted @tablet:block">Спросите у знакомого его ID.</p>
        <form className="mt-6" onSubmit={submit} noValidate>
          <Field id="recipient" label="ID пользователя" icon={Hash} inputMode="numeric"
            placeholder="Например, 24" autoComplete="off" value={input} readOnly={send.isPending}
            error={error} onChange={event => { setInput(event.target.value); setError(''); send.reset() }} />
          <button disabled={send.isPending} className="btn primary mt-4 w-full @tablet:mt-6" type="submit">
            {send.isPending ? 'Отправляем…' : 'Отправить заявку'}
          </button>
        </form>
      </section>
      {incoming ? (
        <div role="alert" className="rounded-2xl bg-[#fff2d8] px-5 py-5.5">
          <p className="flex items-center gap-3 font-semibold text-[#774413]">
            <Info size={19} aria-hidden="true" />Есть встречная заявка
          </p>
          <p className="mt-3 text-[.9375rem]">Пользователь уже отправил вам заявку. Вы можете ответить на неё.</p>
          <Link className="text-link mt-5" to="/requests/incoming">Перейти во входящие <ArrowRight size={18} /></Link>
        </div>
      ) : send.data ? (
        <div className="rounded-2xl bg-[#e2f6ee] p-5">
          <p className="flex items-center gap-2 font-semibold text-success" role="status">
            <CheckCircle2 size={18} aria-hidden="true" />Заявка №{send.data.id} ожидает ответа
          </p>
          <Link className="text-link mt-4" to="/requests/outgoing">Перейти в исходящие <ArrowRight size={17} /></Link>
        </div>
      ) : (
        <div className="relative rounded-[1.125rem] bg-lilac p-5 @tablet:px-7 @tablet:py-6">
          <span className="absolute top-2 right-7 text-[2rem] text-accent" aria-hidden="true">✦</span>
          <p className="pr-8 text-lg font-bold leading-tight">Ещё нет профиля?</p>
          <p className="mt-3 text-[.9375rem] text-muted">Пригласите знакомого по ссылке.</p>
          <Link className="text-link mt-6 text-[.9375rem]" to="/referrals">Перейти к приглашениям <ArrowRight size={18} /></Link>
        </div>
      )}
    </aside>
  )
}

function RemoveDialog({ friend, busy, cancel, remove }: {
  friend: Person
  busy: boolean
  cancel: () => void
  remove: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const keep = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    keep.current?.focus()
    return () => modal.close()
  }, [])

  return (
    <dialog ref={dialog} aria-labelledby="remove-title" aria-describedby="remove-description"
      onCancel={event => { event.preventDefault(); if (!busy) cancel() }}
      className="m-auto w-[min(30.25rem,calc(100%-2rem))] max-w-none rounded-[1.5rem] border border-line bg-white p-5 text-ink backdrop:bg-ink/50 @[40rem]:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 id="remove-title" className="@[40rem]:text-[1.625rem]">Удалить из друзей?</h2>
        <button disabled={busy} aria-label="Закрыть" className="icon-btn -mr-3 text-muted hover:bg-paper" onClick={cancel}>
          <X size={22} />
        </button>
      </div>
      <p className="mt-5 leading-[1.7] wrap-anywhere" id="remove-description">
        Вы и {friend.login} исчезнете из списков друзей друг друга. Приглашение сохранится.
      </p>
      <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3.5 @[40rem]:mt-14">
        <button ref={keep} className="btn secondary px-1" disabled={busy} onClick={cancel}>Оставить</button>
        <button className="btn danger px-1" disabled={busy} onClick={remove}>{busy ? 'Удаляем…' : 'Удалить'}</button>
      </div>
    </dialog>
  )
}

export function Friends() {
  const { me } = usePersonalData()
  const { notify } = useSession()
  const client = useQueryClient()
  const friends = useQuery(friendsQuery(me.id))
  const [selected, select] = useState<Person | null>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)

  function close(removed: boolean) {
    select(null)
    requestAnimationFrame(() => {
      const target = removed || !trigger.current?.isConnected ? document.getElementById('people-title') : trigger.current
      target?.focus()
    })
  }

  const remove = useMutation({
    mutationFn: (id: number) => api.remove(me.id, id),
    onSettled: async (_, error) => {
      await Promise.all([
        client.invalidateQueries(friendsQuery(me.id)),
        client.invalidateQueries(outgoingQuery(me.id)),
      ])
      if (error && error instanceof ApiError && error.status === 401) return
      close(true)
      notify(error ? 'Не удалось подтвердить удаление. Проверьте список друзей.' : 'Пользователь удалён из друзей.')
    },
  })

  return (
    <>
      <PageTitle title="Друзья" subtitle="Здесь видны все, с кем вы сейчас дружите." />
      <div className="grid items-start gap-6 @tablet:grid-cols-[minmax(0,1fr)_minmax(19rem,35.9%)]">
        <div className="min-w-0 @max-tablet:order-2">
          <PeopleList title="Мои друзья" query={friends}
            empty={<EmptyList title="Друзей пока нет">Отправьте заявку по ID или <Link to="/requests/incoming" className="font-semibold text-accent hover:underline">проверьте входящие</Link>.</EmptyList>}
            action={person => (
              <button type="button" aria-label={`Удалить ${person.login} из друзей`} disabled={friends.isError}
                className="btn min-h-10 border-[#eed9df] px-3 text-danger hover:bg-[#fdebf0] @tablet:min-w-[8.25rem]"
                onClick={event => { trigger.current = event.currentTarget; select(person) }}>
                <UserRoundMinus size={17} aria-hidden="true" /><span className="@max-[40rem]:sr-only">Удалить</span>
              </button>
            )} />
        </div>
        <AddFriend />
      </div>
      {selected && <RemoveDialog friend={selected} busy={remove.isPending} cancel={() => close(false)}
        remove={() => { if (!remove.isPending) remove.mutate(selected.id) }} />}
    </>
  )
}
