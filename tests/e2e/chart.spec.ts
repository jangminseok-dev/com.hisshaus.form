import { expect, test, type Page } from '@playwright/test'

import { E2E_ADMIN_PASSWORD, resetFake } from './fake'
import { writeApply } from './fill'

// 손님 차트(관리자 화면). 가짜 시트는 머리글 없이 줄만 돌려준다. 테스트마다 가짜 서비스를 비우고 시작한다.

const CHART = '/hisshaus/admin/chart'

async function login(page: Page): Promise<void> {
  await page.goto('/hisshaus/admin')
  await page.getByLabel('비밀번호').fill(E2E_ADMIN_PASSWORD)
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
}

/** 신청서를 내고 완료 화면까지 기다린다(시트에 줄이 쌓인 뒤다). */
async function apply(page: Page, pet: string): Promise<void> {
  await writeApply(page, { pet })
  await expect(page).toHaveURL(/\/apply\/done$/)
}

const inboxRow = (page: Page, pet: string) => page.locator('[data-inbox]').filter({ hasText: pet })

test('신청이 새로 온 신청에 뜨고, 새 카드로 만들면 같은 연락처·이름의 다음 신청은 그 카드에 저절로 붙는다', async ({ page, request }) => {
  await resetFake(request)
  await apply(page, '크림')
  await login(page)
  await page.getByRole('link', { name: '손님 차트' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '손님 차트' })).toBeVisible()
  await expect(page.getByText('새로 온 신청 (1)')).toBeVisible()

  await page.getByRole('link', { name: '차트에 올리기' }).click()
  await page.getByRole('button', { name: '새 카드 만들기' }).click()
  await expect(page.getByLabel('반려견 이름', { exact: true })).toHaveValue('크림')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('새로 온 신청 (0)')).toBeVisible()
  await expect(page.locator('[data-card]')).toHaveCount(1)

  await apply(page, '크림')
  await page.goto(CHART)
  await expect(page.getByText('새로 온 신청 (0)')).toBeVisible()
  await page.getByRole('link', { name: /크림/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: /크림/ })).toBeVisible()
  await expect(page.locator('[data-application]')).toHaveCount(2)
})

test('직접 추가한 카드에 메모를 쓰고 지우며, 같은 이름·연락처로 또 추가하면 막힌다', async ({ page, request }) => {
  await resetFake(request)
  // 로그인 없이는 차트의 세 화면 모두 로그인 화면으로 간다.
  for (const path of [CHART, `${CHART}/new`, `${CHART}/AAAAAAAAAA`]) {
    await page.goto(path)
    await expect(page.getByLabel('비밀번호')).toBeVisible()
    await expect(page).toHaveURL(/\/hisshaus\/admin$/)
  }
  await login(page)
  await page.goto(CHART)
  await page.getByRole('link', { name: '+ 직접 추가' }).click()
  await page.getByLabel('반려견 이름', { exact: true }).fill('콩이')
  await page.getByLabel('전화번호', { exact: true }).fill('010-9999-8888')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '콩이' })).toBeVisible()
  await expect(page.getByText('보호자 010-9999-8888')).toBeVisible()

  // 메모 두 개: 저장한 뒤 새 메모 ID 를 받아야 둘째가 첫째에 묻히지 않는다.
  await page.getByLabel('메모', { exact: true }).fill('귀 만지면 예민해요')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('[data-note]')).toHaveCount(1)
  await expect(page.getByLabel('메모', { exact: true })).toHaveValue('')
  await page.getByLabel('메모', { exact: true }).fill('산책을 좋아해요')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('[data-note]')).toHaveCount(2)

  await page.goto(CHART)
  await expect(page.locator('[data-card]').filter({ hasText: '콩이' })).toBeVisible()
  await expect(page.getByText(/귀 만지면 예민해요|산책을 좋아해요/)).toBeVisible()

  await page.getByRole('link', { name: /콩이/ }).click()
  // 메모를 적는 중에 다른 메모를 지워도 적던 글은 남고, 그 글을 저장할 수 있다.
  await page.getByLabel('메모', { exact: true }).fill('발톱은 짧게')
  await page.locator('[data-note]').filter({ hasText: '귀 만지면 예민해요' }).getByRole('button', { name: '지우기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '지우기' }).click()
  await expect(page.locator('[data-note]')).toHaveCount(1)
  await expect(page.getByText('귀 만지면 예민해요')).toHaveCount(0)
  await expect(page.getByLabel('메모', { exact: true })).toHaveValue('발톱은 짧게')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.locator('[data-note]')).toHaveCount(2)
  await expect(page.getByLabel('메모', { exact: true })).toHaveValue('')
  await page.locator('[data-note]').filter({ hasText: '발톱은 짧게' }).getByRole('button', { name: '지우기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '지우기' }).click()
  await expect(page.locator('[data-note]')).toHaveCount(1)

  await page.goto(CHART)
  await page.getByRole('link', { name: '+ 직접 추가' }).click()
  await page.getByLabel('반려견 이름', { exact: true }).fill('콩이')
  await page.getByLabel('전화번호', { exact: true }).fill('01099998888')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('이미 같은 이름·연락처의 카드가 있어요')).toBeVisible()
  await page.getByRole('link', { name: '그 카드 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '콩이' })).toBeVisible()
  await expect(page.locator('[data-note]')).toHaveCount(1)
})

test('올리지 않은 신청은 다시 올리면 새로 온 신청으로, 카드에서 뗀 신청도 새로 온 신청으로 돌아온다', async ({ page, request }) => {
  await resetFake(request)
  await apply(page, '크림')
  await apply(page, '보리')
  await login(page)
  await page.goto(CHART)
  await expect(page.getByText('새로 온 신청 (2)')).toBeVisible()

  // 크림: 올리지 않기 → 다시 올리기
  await inboxRow(page, '크림').getByRole('link', { name: '차트에 올리기' }).click()
  await page.getByRole('button', { name: '차트에 올리지 않기' }).click()
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('새로 온 신청 (1)')).toBeVisible()
  const excluded = page.locator('[data-excluded]').filter({ hasText: '크림' })
  await expect(excluded).toBeVisible()
  await excluded.getByRole('button', { name: '다시 올리기' }).click()
  await expect(page.getByText('새로 온 신청 (2)')).toBeVisible()
  await expect(page.locator('[data-excluded]')).toHaveCount(0)

  // 보리: 새 카드 → 카드에서 떼기
  await inboxRow(page, '보리').getByRole('link', { name: '차트에 올리기' }).click()
  await page.getByRole('button', { name: '새 카드 만들기' }).click()
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('새로 온 신청 (1)')).toBeVisible()
  await page.getByRole('link', { name: /보리/ }).click()
  await expect(page.locator('[data-application]')).toHaveCount(1)
  await page.locator('[data-application]').getByRole('button', { name: '떼기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '떼기' }).click()
  await expect(page.locator('[data-application]')).toHaveCount(0)

  await page.goto(CHART)
  await expect(page.getByText('새로 온 신청 (2)')).toBeVisible()
  await expect(inboxRow(page, '보리')).toBeVisible()
})

test('직접 추가 뒤 뒤로 가서 옛 화면으로 다른 카드를 내면 새로고침 안내가 뜨고, 새로고침하면 만들 수 있다', async ({ page, request }) => {
  await resetFake(request)
  await login(page)
  await page.goto(CHART)
  await page.getByRole('link', { name: '+ 직접 추가' }).click()
  await page.getByLabel('반려견 이름', { exact: true }).fill('콩이')
  await page.getByLabel('전화번호', { exact: true }).fill('010-9999-8888')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '콩이' })).toBeVisible()

  // 뒤로 가기는 옛 화면(옛 카드 ID)을 되살린다.
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: '차트에 추가' })).toBeVisible()
  await page.getByLabel('반려견 이름', { exact: true }).fill('보리')
  await page.getByLabel('전화번호', { exact: true }).fill('010-7777-6666')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByText('화면이 오래됐어요. 새로고침한 뒤 다시 저장해 주세요.')).toBeVisible()

  await page.reload()
  await page.getByLabel('반려견 이름', { exact: true }).fill('보리')
  await page.getByLabel('전화번호', { exact: true }).fill('010-7777-6666')
  await page.getByRole('button', { name: '저장' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '보리' })).toBeVisible()
  await expect(page.getByText('보호자 010-7777-6666')).toBeVisible()

  await page.goto(CHART)
  await expect(page.locator('[data-card]')).toHaveCount(2)
  await page.getByRole('link', { name: /콩이/ }).click()
  await expect(page.getByText('보호자 010-9999-8888')).toBeVisible()
})
