import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import type { FriendRequest, Profile } from '../src/api'

export const newLogin = () => 'test_' + randomUUID().slice(0, 8)

export async function createUser(request: APIRequestContext, referralCode?: string, login = newLogin()): Promise<Profile> {
  const response = await request.post('/api/v1/users', { data: { login, referralCode } })
  expect(response.status()).toBe(200)
  return response.json()
}

export async function offer(request: APIRequestContext, from: Profile, to: Profile): Promise<FriendRequest> {
  const response = await request.post('/api/v1/friend-requests', {
    headers: { 'X-User-Id': String(from.id) }, data: { recipientId: to.id },
  })
  expect(response.status()).toBe(200)
  return response.json()
}

export async function enter(page: Page, person: Profile, path = '/session') {
  await page.goto(path)
  await page.getByLabel('ID пользователя').fill(String(person.id))
  await page.getByRole('button', { name: 'Открыть профиль' }).click()
  await expect(page.getByRole('button', { name: 'Мой профиль, ' + person.login + ', ID ' + person.id })).toBeVisible()
}

export async function send(page: Page, person: Profile) {
  await page.getByLabel('ID пользователя').fill(String(person.id))
  await page.getByRole('button', { name: 'Отправить заявку' }).click()
}

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
export const link = (page: Page, name: string | RegExp) => page.getByRole('link', { name, exact: true })
export const profile = (page: Page) => button(page, /^Мой профиль,/)
