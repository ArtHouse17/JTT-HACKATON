import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { api, ApiError, type Decision, type FriendRequest } from './api'
import { EmptyRequests } from './Lists'
import { friendsQuery, incomingQuery, outgoingQuery, useSession } from './session'
import { PageTitle, usePersonalData } from './Shell'
import { InfoLine, LoadError, Loading, UserLabel } from './ui'

const statusView = {
  pending: { text: 'Ожидает', style: 'bg-[#fff2d5] text-[#89530b]' },
  accepted: { text: 'Принята', style: 'bg-[#e2f6ee] text-success' },
  rejected: { text: 'Отклонена', style: 'bg-[#fdebf0] text-danger' },
  cancelled: { text: 'Отменена', style: 'bg-[#f7f6fb] text-muted' },
}

function RequestRow({ request, outgoing }: { request: FriendRequest; outgoing: boolean }) {
  const { me } = usePersonalData()
  const { notify } = useSession()
  const client = useQueryClient()
  const [unavailable, setUnavailable] = useState(false)
  const person = outgoing
    ? { id: request.recipientId, login: request.recipientLogin }
    : { id: request.senderId, login: request.senderLogin }

  const decision = useMutation({
    mutationFn: (action: Decision) => api.decide(me.id, request.id, action),
    onError(error) {
      if (error instanceof ApiError) {
        if (error.status === 401) return
        if ([403, 404, 409].includes(error.status)) setUnavailable(true)
        if (error.status === 409) return notify('Заявка уже обработана.')
        if ([403, 404].includes(error.status)) return notify(error.message)
      }
      notify('Не удалось подтвердить действие. Обновите список заявок.')
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries(incomingQuery(me.id)),
        client.invalidateQueries(outgoingQuery(me.id)),
        client.invalidateQueries(friendsQuery(me.id)),
      ])
    },
  })

  function act(action: Decision) {
    if (decision.isPending) return
    decision.mutate(action)
  }

  const status = statusView[request.status]
  return (
    <li className="request-row">
      <UserLabel person={person} />
      <span className="request-id">Заявка №{request.id}</span>
      {outgoing && (
        <span className={`request-status ${status.style}`}>{status.text}</span>
      )}
      {request.status === 'accepted' && (
        <span className={`request-action ${request.friendshipActive ? 'font-semibold text-success' : 'text-muted'}`}>
          {request.friendshipActive ? 'Дружба действует' : 'Дружба завершена'}
        </span>
      )}
      {request.status === 'pending' && (
        <div className="request-action" aria-busy={decision.isPending}>
          {unavailable ? <span className="text-muted">Заявка недоступна</span> : outgoing ? (
            <button className="btn secondary" disabled={decision.isPending} onClick={() => act('cancel')}
              aria-label={`Отменить заявку для ${person.login}`}>
              <X size={17} aria-hidden="true" />Отменить
            </button>
          ) : (
            <>
              <button className="btn secondary" disabled={decision.isPending} onClick={() => act('reject')}
                aria-label={`Отклонить заявку от ${person.login}`}>
                <X size={17} aria-hidden="true" />Отклонить
              </button>
              <button className="btn primary" disabled={decision.isPending} onClick={() => act('accept')}
                aria-label={`Принять заявку от ${person.login}`}>
                <Check size={17} aria-hidden="true" />Принять
              </button>
            </>
          )}
        </div>
      )}
    </li>
  )
}

export function Requests({ outgoing = false }: { outgoing?: boolean }) {
  const { me } = usePersonalData()
  const incoming = useQuery({ ...incomingQuery(me.id), enabled: !outgoing })
  const sent = useQuery({ ...outgoingQuery(me.id), enabled: outgoing })
  const list = outgoing ? sent : incoming
  const empty = list.data?.total === 0 && !list.isError

  return (
    <div className={outgoing ? 'outgoing' : 'incoming'}>
      <PageTitle title="Заявки" subtitle="Принимайте приглашения в друзья и следите за своими заявками." />
      <nav className={`segments w-full max-w-[23.5rem] ${outgoing ? 'mb-2.5' : 'mb-6.5'}`} aria-label="Направление заявок">
        <NavLink to="/requests/incoming">Входящие{incoming.data && ` · ${incoming.data.total}`}</NavLink>
        <NavLink to="/requests/outgoing">Исходящие</NavLink>
      </nav>
      <section className={empty ? 'panel @max-tablet:border-none @max-tablet:bg-transparent @max-tablet:shadow-none' : 'panel'}
        aria-label={outgoing ? 'Исходящие заявки' : 'Входящие заявки'}>
        {list.isPending && <Loading />}
        {list.isError && <LoadError retry={list.refetch} busy={list.isFetching} />}
        {empty && <EmptyRequests incoming={!outgoing} retry={list.refetch} />}
        {!!list.data?.total && (
          <ul className="divide-y divide-line px-4.5 @tablet:px-[1.6875rem]">
            {list.data.items.map(request => (
              <RequestRow key={request.id} request={request} outgoing={outgoing} />
            ))}
          </ul>
        )}
      </section>
      {!!list.data?.total && (
        <div className="mt-6 pl-1">
          <InfoLine>{outgoing ? 'Состояние дружбы указано для каждой принятой заявки отдельно.'
            : 'После принятия вы появитесь в списках друзей друг у друга.'}</InfoLine>
        </div>
      )}
    </div>
  )
}
