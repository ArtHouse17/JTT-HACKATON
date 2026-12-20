import { Info, LoaderCircle, RotateCw, type LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import type { Person } from './api'

export function Brand() {
  return (
    <span className="brand">
      <img src="/krug.svg" alt="" width="45" height="30" />
      Круг
    </span>
  )
}

const colors = [
  'bg-[#e1dcff] text-[#5438b8]',
  'bg-[#d1f0ea] text-[#10625c]',
  'bg-[#ffdccb] text-[#994020]',
  'bg-[#d9e7ff] text-[#274fa0]',
  'bg-[#fde4b5] text-[#84561f]',
  'bg-[#f9dce7] text-[#943565]',
]

export function Avatar({ person }: { person: Person }) {
  return (
    <span aria-hidden="true" className={`avatar ${colors[person.id % colors.length]}`}>
      {person.login[0].toUpperCase()}
    </span>
  )
}

export function UserLabel({ person }: { person: Person }) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      <Avatar person={person} />
      <div className="min-w-0">
        <span className="block text-[1.0625rem] font-semibold leading-snug wrap-anywhere">{person.login}</span>
        <span className="block text-sm text-muted">ID {person.id}</span>
      </div>
    </div>
  )
}

interface FieldProps extends ComponentProps<'input'> {
  id: string
  label: string
  icon: LucideIcon
  hint?: string
  error?: string
  optional?: boolean
}

export function Field({ id, label, icon: Icon, hint, error, optional, ...input }: FieldProps) {
  return (
    <div className="field">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <label htmlFor={id} className="font-semibold">{label}</label>
        {optional && <span className="text-muted">Необязательно</span>}
      </div>
      <div className="relative">
        <Icon aria-hidden="true" className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${error ? 'text-danger' : 'text-muted'}`} size={20} />
        <input {...input} id={id} aria-invalid={!!error} aria-describedby={hint || error ? id + '-note' : undefined} />
      </div>
      {(hint || error) && (
        <div id={id + '-note'} className="mt-2 text-sm leading-5 text-muted">
          {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
          {hint && <p>{hint}</p>}
        </div>
      )}
    </div>
  )
}

export function InfoLine({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 text-sm leading-5.5 text-muted">
      <Info aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
      <span>{children}</span>
    </p>
  )
}

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-muted" role="status">
      <LoaderCircle aria-hidden="true" size={19} className="motion-safe:animate-spin" />
      Загрузка…
    </div>
  )
}

export function LoadError({ retry, busy }: { retry: () => void; busy: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 p-6 text-center" role="alert">
      Не удалось обновить данные.
      <button type="button" className="btn quiet" onClick={retry} disabled={busy}>
        <RotateCw size={17} aria-hidden="true" />Повторить
      </button>
    </div>
  )
}
