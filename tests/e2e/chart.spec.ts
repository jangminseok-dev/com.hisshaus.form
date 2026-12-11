import { expect, test, type Page } from '@playwright/test'

import { E2E_ADMIN_PASSWORD, resetFake } from './fake'
import { GUARDIAN, writeApply } from './fill'

// 손님 차트(관리자 화면). 가짜 시트는 머리글 없이 줄만 돌려준다. 테스트마다 가짜 서비스를 비우고 시작한다.

const CHART = '/hisshaus/admin/chart'

async function login(page: Page): Promise<void> {
  await page.goto('/hisshaus/admin')
  await page.getByLabel('비밀번호').fill(E2E_ADMIN_PASSWORD)
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
}

/** 신청서를 내고 완료 화면까지 기다린다(시트에 줄이 쌓인 뒤다). 연락처는 늘 같은 번호다. */
async function apply(page: Page, pet: string): Promise<void> {
  await writeApply(page, { pet })
  await expect(page).toHaveURL(/\/apply\/done$/)
}

const row = (page: Page, text: string) => page.locator('[data-customer]').filter({ hasText: text })
const sheet = (page: Page) => page.getByRole('dialog', { name: '손님 정보' })

async function confirm(page: Page, button: string): Promise<void> {
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: button }).click()
  await expect(dialog).toHaveCount(0)
}

test('같은 연락처의 신청 둘은 한 손님 방문 2번이고, 팝업에서 취소·되돌리기·방문 추가·정보 고치기·메모·숨기기를 한다', async ({ page, request }) => {
  await resetFake(request)
  await apply(page, '보리')
  await apply(page, '크림')
  await login(page)
  await page.getByRole('link', { name: '손님 차트' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '손님 차트' })).toBeVisible()
  await expect(page.getByText('손님 리스트 (1)')).toBeVisible()
  await expect(row(page, GUARDIAN)).toContainText('반려견 이름: 크림, 보리')
  await expect(row(page, GUARDIAN)).toContainText('방문 2번')

  // 방문 횟수를 누르면 팝업에 두 날짜가 보인다. 하나를 취소하면 1번, 되돌리면 2번.
  await row(page, GUARDIAN).getByText('방문 2번').click()
  const s = sheet(page)
  await expect(s.locator('[data-visit]')).toHaveCount(2)
  await s.locator('[data-visit]').last().getByRole('button', { name: '취소' }).click()
  await expect(s.getByText('방문 기록 (1번)')).toBeVisible()
  await expect(s.getByText('취소됨')).toBeVisible()
  await s.getByRole('button', { name: '되돌리기' }).click()
  await expect(s.getByText('방문 기록 (2번)')).toBeVisible()

  // 방문을 직접 더하고 취소하면 기록은 남고 횟수만 빠진다.
  await s.getByLabel('방문 날짜').fill('2026-01-05')
  await s.getByRole('button', { name: '방문 추가' }).click()
  await expect(s.getByText('방문 기록 (3번)')).toBeVisible()
  const manual = s.locator('[data-visit]').filter({ hasText: '직접 추가' })
  await expect(manual).toContainText('2026-01-05')
  await manual.getByRole('button', { name: '취소' }).click()
  await expect(s.getByText('방문 기록 (2번)')).toBeVisible()
  await expect(s.locator('[data-visit]')).toHaveCount(3)

  // 정보 고치기: 저절로 채운 반려견 이름을 고친다.
  await s.getByText('정보 고치기').click()
  await s.getByLabel('반려견 이름').fill('보리')
  await s.getByRole('button', { name: '정보 저장' }).click()
  await expect(s.getByRole('heading', { name: /^보리/ })).toBeVisible()

  // 메모 둘을 잇달아 쓰고(새 메모 ID), 하나를 확인 팝업을 거쳐 지운다.
  await s.getByLabel('메모', { exact: true }).fill('귀 만지는 걸 싫어해요')
  await s.getByRole('button', { name: '메모 저장' }).click()
  await expect(s.locator('[data-note]')).toHaveCount(1)
  await expect(s.getByLabel('메모', { exact: true })).toHaveValue('')
  await s.getByLabel('메모', { exact: true }).fill('발톱 짧게')
  await s.getByRole('button', { name: '메모 저장' }).click()
  await expect(s.locator('[data-note]')).toHaveCount(2)
  await s.locator('[data-note]').filter({ hasText: '발톱 짧게' }).getByRole('button', { name: '지우기' }).click()
  await confirm(page, '지우기')
  await expect(s.locator('[data-note]')).toHaveCount(1)
  await expect(s.getByText('발톱 짧게')).toHaveCount(0)

  // 새로고침해도 남아 있다.
  await page.reload()
  await expect(row(page, GUARDIAN)).toContainText('반려견 이름: 보리')
  await expect(row(page, GUARDIAN)).toContainText('방문 2번')
  await row(page, GUARDIAN).getByRole('button').click()
  await expect(sheet(page).getByText('귀 만지는 걸 싫어해요')).toBeVisible()

  // 숨기면 리스트에서 빠지고 '숨긴 손님' 에서 다시 보이게 한다.
  await sheet(page).getByRole('button', { name: '이 손님 숨기기' }).click()
  await confirm(page, '숨기기')
  await expect(sheet(page)).toHaveCount(0)
  await expect(page.getByText('손님 리스트 (0)')).toBeVisible()
  await page.getByText('숨긴 손님 (1)').click()
  await page.getByRole('button', { name: '다시 보이기' }).click()
  await expect(page.getByText('손님 리스트 (1)')).toBeVisible()
})

test('카톡 손님을 직접 넣고, 같은 연락처로 또 넣으면 막힌다', async ({ page, request }) => {
  await resetFake(request)
  // 로그인 없이는 차트의 두 화면 모두 로그인 화면으로 간다.
  for (const path of [CHART, `${CHART}/new`]) {
    await page.goto(path)
    await expect(page.getByLabel('비밀번호')).toBeVisible()
    await expect(page).toHaveURL(/\/hisshaus\/admin$/)
  }
  await login(page)
  await page.goto(CHART)
  await expect(page.getByText('아직 손님이 없어요.')).toBeVisible()

  const add = async () => {
    await page.getByRole('link', { name: '+ 손님 추가' }).click()
    await page.getByLabel('연락처').fill('01099998888')
    await page.getByLabel('보호자 성함').fill('이둘')
    await page.getByLabel('반려견 이름').fill('콩이')
    await page.getByLabel('방문 날짜 (선택)').fill('2026-12-01')
    await page.getByRole('button', { name: '저장' }).click()
  }
  await add()
  await expect(page).toHaveURL(/\/admin\/chart$/)
  await expect(row(page, '이둘')).toContainText('연락처: 010-9999-8888')
  await expect(row(page, '이둘')).toContainText('방문 1번')

  await add()
  await expect(page.getByRole('alert').filter({ hasText: '같은 연락처의 손님이 이미 있어요. 리스트에서 찾아 주세요.' })).toBeVisible()
  await expect(page.getByLabel('반려견 이름')).toHaveValue('콩이')
  await page.getByRole('link', { name: '돌아가기' }).click()
  await expect(page.getByText('손님 리스트 (1)')).toBeVisible()
})
