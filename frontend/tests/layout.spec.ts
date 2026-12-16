import { test, expect, type Page } from '@playwright/test'
import { button, createUser, enter, link, newLogin, offer, profile } from './helpers'

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(() => {
    const outside = [...document.querySelectorAll<HTMLElement>(
      'header, main, section, nav, dialog, h1, h2, label, input, button, a, li, span:not(.truncate), strong, p',
    )].filter(el => {
      const { left, right, width } = el.getBoundingClientRect()
      const clipped = el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !(el instanceof HTMLInputElement)
      return width > 1 && (left < -1 || right > innerWidth + 1 || clipped)
    })
    return outside.map(el => el.tagName + '.' + el.className + ' ' + el.textContent?.slice(0, 24))
  })
  expect.soft(overflow, page.url()).toEqual([])
}

for (const [width, scale] of [[320, 1], [360, 1], [1200, 1], [320, 2], [360, 2], [1200, 2]]) {
  test('Ширина ' + width + ' пикселей, размер текста ' + scale * 100 + '%', async ({ page, request }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript(size => {
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = size * 100 + '%' })
    }, scale)
    const login = () => newLogin().padEnd(32, 'w')
    const me = await createUser(request, undefined, login())
    const friend = await createUser(request, me.referralCode, login())
    const pending = await createUser(request, undefined, login())
    const accepted = await offer(request, me, friend)
    const response = await request.post('/api/v1/friend-requests/' + accepted.id + '/accept', {
      headers: { 'X-User-Id': String(friend.id) },
    })
    expect(response.status()).toBe(200)
    await offer(request, pending, me)
    await page.goto('/join?ref=' + me.referralCode)
    await page.getByLabel('Логин').fill(login())
    await checkWidth(page)
    await enter(page, me)
    await expect(page.getByText(friend.login)).toBeVisible()
    await checkWidth(page)
    await button(page, /^Удалить .* из друзей/).click()
    await expect(button(page, 'Оставить')).toBeFocused()
    await checkWidth(page)
    await page.keyboard.press('Escape')
    await expect(button(page, /^Удалить .* из друзей/)).toBeFocused()
    await profile(page).click()
    await expect(page.getByRole('region', { name: 'Мой профиль' })).toContainText(me.login)
    await checkWidth(page)
    await page.keyboard.press('Escape')
    await link(page, /^Заявки/).click()
    await expect(page.getByText(pending.login)).toBeVisible()
    await checkWidth(page)
    await link(page, 'Исходящие').click()
    await expect(page.getByText('Дружба действует')).toBeVisible()
    await checkWidth(page)
    await link(page, 'Приглашения').click()
    await expect(page.getByText(friend.login)).toBeVisible()
    await checkWidth(page)
  })
}
