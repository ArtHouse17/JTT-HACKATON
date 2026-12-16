import { test, expect } from '@playwright/test'
import { button, createUser, enter, link, offer, profile } from './helpers'

function gate() {
  let release!: () => void
  const wait = new Promise<void>(resolve => { release = resolve })
  return { wait, release }
}

test('Поздний ответ со списком приглашённых не попадает в другой профиль', async ({ page, request }) => {
  const first = await createUser(request)
  const invited = await createUser(request, first.referralCode)
  const second = await createUser(request)
  const held = gate()
  const received = gate()
  const finished = gate()
  await page.route('**/me/referrals', async route => {
    const response = await route.fetch()
    received.release()
    await held.wait
    await route.fulfill({ response })
    finished.release()
  }, { times: 1 })
  await enter(page, first, '/referrals')
  await received.wait
  await expect(page.getByText('Загрузка…')).toBeVisible()
  await profile(page).click()
  await button(page, 'Сменить профиль').click()
  await expect(page.getByText(first.referralCode)).toHaveCount(0)
  await page.getByLabel('ID пользователя').fill(String(second.id))
  await button(page, 'Открыть профиль').click()
  await link(page, 'Приглашения').click()
  await expect(page.getByText(second.referralCode)).toBeVisible()
  held.release()
  await finished.wait
  await expect(page.getByText('Пока никто не зарегистрировался по вашему коду')).toBeVisible()
  await expect(page.getByText(invited.login)).toHaveCount(0)
  await expect(page.getByText(first.referralCode)).toHaveCount(0)
})

test('Сбой чтения не подменяет ответ пустым списком. Повторная загрузка восстанавливает данные', async ({ page, request }) => {
  const user = await createUser(request)
  await enter(page, user, '/friends')
  for (const path of ['/referrals', '/friend-requests/incoming']) {
    const route = '**/api/v1/me' + path
    await page.route(route, r => r.fulfill({ status: 503, json: { code: 'SERVICE_UNAVAILABLE', message: 'Сервис недоступен.' } }))
    const invitations = path === '/referrals'
    const empty = invitations ? 'Пока никто не зарегистрировался по вашему коду' : 'Нет новых заявок'
    await page.goto(invitations ? path : '/requests/incoming')
    await expect(page.getByText('Не удалось обновить данные.')).toBeVisible()
    await expect(page.getByText(empty)).toHaveCount(0)
    await expect(profile(page)).toContainText(user.login)
    await page.unroute(route)
    await button(page, 'Повторить').click()
    await expect(page.getByText(empty)).toBeVisible()
  }
})

test('При потере ответа на регистрацию клиент не отправляет запрос повторно', async ({ page }) => {
  const held = gate()
  let attempts = 0
  await page.route('**/api/v1/users', async route => {
    attempts++
    await held.wait
    await route.abort()
  })
  await page.goto('/join')
  await page.getByLabel('Логин').fill('lost_response')
  await button(page, 'Зарегистрироваться').click()
  await expect(button(page, 'Создаём профиль…')).toBeDisabled()
  await page.getByLabel('Логин').press('Enter')
  held.release()
  await expect(page.getByRole('alert')).toContainText('Профиль мог сохраниться')
  await expect(page.getByLabel('Логин')).toHaveValue('lost_response')
  await expect(button(page, 'Зарегистрироваться')).toBeEnabled()
  expect(attempts).toBe(1)
})

test('Пока сервер обрабатывает решение, оба действия в строке заблокированы', async ({ page, request }) => {
  const sender = await createUser(request)
  const recipient = await createUser(request)
  await enter(page, recipient)
  await offer(request, sender, recipient)
  const held = gate()
  await page.route('**/accept', async r => { await held.wait; await r.continue() })
  await link(page, /^Заявки/).click()
  await button(page, /^Принять заявку/).click()
  await expect(button(page, /^Принять заявку/)).toBeDisabled()
  await expect(button(page, /^Отклонить заявку/)).toBeDisabled()
  held.release()
  await expect(page.getByText('Нет новых заявок')).toBeVisible()
  await link(page, 'Друзья').click()
  await expect(page.getByText(sender.login, { exact: true })).toBeVisible()
})
