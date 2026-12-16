import { expect, test } from '@playwright/test'
import { button, createUser, enter, link, newLogin, profile } from './helpers'

test('Прямые ссылки открывают клиент, а неизвестный адрес API возвращает JSON', async ({ request }) => {
  for (const path of ['/', '/session', '/join?ref=DEMO0001', '/requests', '/requests/incoming', '/requests/outgoing', '/referrals', '/friends']) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('text/html')
    expect(await response.text()).toContain('<div id="root">')
  }
  const response = await request.get('/api/v1/unknown')
  expect(response.status()).toBe(404)
  expect(await response.json()).toMatchObject({ code: 'ROUTE_NOT_FOUND' })
})

test('Код из ссылки и ручной ввод дают одинаковую регистрацию', async ({ request, page }) => {
  const inviter = await createUser(request)
  const submissions: unknown[] = []
  page.on('request', r => { if (r.url().endsWith('/users')) submissions.push(r.postDataJSON()) })
  for (const byLink of [true, false]) {
    await page.goto(byLink ? '/join?ref=' + inviter.referralCode : '/join')
    const login = newLogin()
    const code = page.getByLabel('Код приглашения')
    if (!byLink) await code.fill(inviter.referralCode)
    await expect(code).toHaveValue(inviter.referralCode)
    await page.getByLabel('Логин').fill(login)
    expect(submissions).toHaveLength(byLink ? 0 : 1)
    await button(page, 'Зарегистрироваться').click()
    await expect(page).toHaveURL(/\/referrals$/)
    expect(submissions.at(-1)).toEqual({ login, referralCode: inviter.referralCode })
    await expect(page.getByText(/Профиль создан. Ваш ID/)).toBeVisible()
    await profile(page).click()
    const menu = page.getByRole('region', { name: 'Мой профиль' })
    await expect(menu).toContainText(inviter.login)
    await expect(menu).not.toContainText(inviter.referralCode)
    await page.keyboard.press('Escape')
    await expect(profile(page)).toBeFocused()
    await page.goto('/join?ref=' + inviter.referralCode)
    await expect(page.getByLabel('Логин')).toHaveCount(0)
    await link(page, 'Вернуться в профиль').click()
    await expect(page.getByText('Друзей пока нет')).toBeVisible()
    await profile(page).click()
    await button(page, 'Выйти').click()
    await expect(page.getByLabel('Логин')).toBeVisible()
  }
  const list = await request.get('/api/v1/me/referrals', { headers: { 'X-User-Id': String(inviter.id) } })
  expect((await list.json()).total).toBe(2)
})

test('Неверный или повторный ref требует явного выбора. Пустой код в запрос не попадает', async ({ page }) => {
  const login = newLogin()
  const records: unknown[] = []
  page.on('request', r => { if (r.url().endsWith('/users')) records.push(r.postDataJSON()) })
  for (const query of ['ref=', 'ref=123', 'ref=ABCD1234&ref=EFGH5678']) {
    await page.goto('/join?' + query)
    await page.getByLabel('Логин').fill(login)
    await button(page, 'Зарегистрироваться').click()
    await expect(page.getByLabel('Код приглашения')).toBeFocused()
    await expect(page.getByRole('alert')).toContainText('Некорректная ссылка')
    expect(records).toHaveLength(0)
  }
  await button(page, 'Продолжить без кода').click()
  await button(page, 'Зарегистрироваться').click()
  await expect(page).toHaveURL(/\/referrals$/)
  expect(records).toEqual([{ login }])
  await profile(page).click()
  await expect(page.getByText('Регистрация без приглашения')).toBeVisible()
})

test('При ошибках регистрации логин сохраняется, фокус возвращается к нужному полю', async ({ request, page }) => {
  const owner = await createUser(request)
  const login = newLogin()
  await page.goto('/join?ref=ZZZZ9999')
  await page.getByLabel('Логин').fill(login)
  await button(page, 'Зарегистрироваться').click()
  await expect(page.getByRole('alert')).toContainText('Такого кода приглашения нет')
  await expect(page.getByLabel('Логин')).toHaveValue(login)
  await expect(page.getByLabel('Код приглашения')).toBeFocused()
  await page.getByLabel('Код приглашения').clear()
  await page.getByLabel('Логин').fill(owner.login)
  await button(page, 'Зарегистрироваться').click()
  await expect(page.getByRole('alert')).toContainText('Этот логин уже занят')
  await expect(page.getByLabel('Логин')).toBeFocused()
})

test('Копирование кода и адреса, ручное копирование при отказе браузера', async ({ request, page }) => {
  const owner = await createUser(request)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (text: string) => { document.body.dataset.copied = text },
    } })
  })
  await enter(page, owner, '/referrals')
  await expect(page.getByText('Пока никто не зарегистрировался по вашему коду')).toBeVisible()
  const url = new URL('/join?ref=' + owner.referralCode, page.url()).href
  await button(page, 'Скопировать код').click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', owner.referralCode)
  await button(page, 'Скопировать ссылку').click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', url)
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new DOMException('Доступ запрещён', 'NotAllowedError') }
  })
  await button(page, 'Скопировать ссылку').click()
  const field = page.getByLabel('Скопируйте ссылку вручную.')
  await expect(field).toHaveValue(url)
  await expect(field).toBeFocused()
  expect(await field.evaluate((input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!)).toBe(url.length)
  await expect(page.getByText('Пока никто не зарегистрировался по вашему коду')).toBeVisible()
})
