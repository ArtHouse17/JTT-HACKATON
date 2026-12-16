import { Mail, Users, type LucideIcon } from 'lucide-react'
import { type UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { List, Person } from './api'
import { LoadError, Loading, UserLabel } from './ui'

export function EmptyList({ title, children, icon: Icon = Users }: {
  title: string
  children: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-12 text-center">
      <div className="relative mb-1.5 grid size-24 place-items-center rounded-full bg-lilac text-accent">
        <Icon size={42} aria-hidden="true" strokeWidth={1.7} />
        <span aria-hidden="true" className="absolute -top-2 right-0 text-3xl leading-none">✦</span>
      </div>
      <h2 className="text-xl">{title}</h2>
      <div className="max-w-64 text-[.9375rem] leading-relaxed text-muted">{children}</div>
    </div>
  )
}

export function EmptyRequests({ incoming, retry }: { incoming: boolean; retry: () => void }) {
  return (
    <EmptyList title={incoming ? 'Нет новых заявок' : 'Исходящих заявок пока нет'} icon={Mail}>
      <p>{incoming ? 'Когда вам отправят заявку, она появится здесь.' : 'Отправьте первую заявку в разделе «Друзья».'}</p>
      <button className="btn quiet mt-7 min-w-[min(100%,11rem)]" type="button" onClick={retry}>Обновить</button>
    </EmptyList>
  )
}

export function PeopleList({ title, query, note, empty, action }: {
  title: string
  query: UseQueryResult<List<Person>>
  note?: string
  empty: ReactNode
  action: (person: Person, index: number) => ReactNode
}) {
  return (
    <section className="panel people-list">
      <div className="list-heading">
        <h2 tabIndex={-1} id="people-title" className="flex flex-wrap items-center gap-2.5">
          {title}
          {query.data && <span className="counter px-3">{query.data.total}</span>}
        </h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      {query.isPending && <Loading />}
      {query.isError && <LoadError busy={query.isFetching} retry={query.refetch} />}
      {query.data?.total === 0 && !query.isError && empty}
      {!!query.data?.total && (
        <ul className="divide-y divide-line">
          {query.data.items.map((person, index) => (
            <li className="person-row" key={person.id}>
              <UserLabel person={person} />
              {action(person, index)}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
