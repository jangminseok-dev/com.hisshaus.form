# 사장님 화면 검사지 링크 만들기 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사장님 홈에 '새 검사지 링크 만들기' 버튼을 두어, 누를 때마다 새 신청 ID 의 검사지 링크를 만들어 복사할 수 있게 한다.

**Architecture:** 서버 액션 `createSurveyLinkAction` 이 `requireAdmin()` 뒤에 `surveyUrl(newSubmissionId())` 를 돌려준다. 클라이언트 조각 `AdminSurveyLink` 가 `useActionState` 로 그 액션을 부르고, 동의서의 `CopyLink` 로 복사 버튼을 보인다. 시트·슬랙은 부르지 않는다.

**Tech Stack:** Next.js 16 App Router(서버 액션) · React 19 · Vitest · Playwright

**Spec:** `docs/superpowers/specs/2026-12-11-admin-survey-link-design.md`

## Global Constraints

- 화면 문구는 해요체. 테스트 이름·주석은 한국어.
- `process.env` 는 `lib/config.ts` 에서만 읽는다(여기서는 `surveyUrl` 이 이미 그렇게 한다).
- 로그에 링크·비밀값·오류 객체를 넣지 않는다. 이 기능은 로그를 남기지 않는다.
- 사장님 서버 액션은 맨 먼저 `requireAdmin()` 을 부른다.
- 새 폴더를 만들지 않는다.
- 커밋은 사용자가 요청할 때만 한다(이 계획에는 커밋 단계가 없다).

## Review Focus

1. 비밀값(`SURVEY_LINK_SECRET`)이 없거나 짧은 서버 — 액션이 던지지 않고 안내 문구를 돌려줘야 한다(Task 1 시험).
2. 잠긴 기기(이 기기에서 바로 서명 중) — `requireAdmin` 이 막아 링크가 만들어지지 않는다(Task 1 시험: `requireAdmin` 먼저).
3. 두 번 누르기 — 누를 때마다 다른 링크여야 한다(같은 링크를 두 손님에게 주는 오늘의 사고를 되풀이하지 않게)(Task 1 시험).
4. 카카오톡 앱 안 브라우저처럼 복사가 막힌 환경 — `CopyLink` 의 길게 눌러 복사 안내와 칸이 보인다(기존 동작, `showField` 로 칸을 늘 보인다).
5. 만든 링크가 운영 주소(`SITE_ORIGIN`)라 e2e 서버(localhost)에서는 경로만 떼어 연다(Task 2 e2e).

---

### Task 1: 서버 액션 `createSurveyLinkAction`

**Files:**
- Modify: `app/admin/actions.ts` (끝에 추가, import 에 `newSubmissionId`(`lib/id`)·`surveyUrl`(`lib/survey-link`))
- Test: `tests/admin-actions.test.ts` (새 `describe`)

**Interfaces:**
- Produces: `export async function createSurveyLinkAction(): Promise<ActionState & { url?: string }>` — 성공 `{ url }`, 실패 `{ error: '링크를 만들지 못했어요. 설정을 확인해 주세요.' }`. `useActionState` 에 그대로 쓰려고 인자는 받지 않아도 되게 둔다(`sendTestMail` 과 같은 모양).

- [ ] **Step 1: 실패하는 시험 쓰기** — `describe('createSurveyLinkAction — 검사지 링크 만들기')`

```ts
it('로그인(잠금 해제)을 먼저 확인한다', async () => {
  requireAdmin.mockRejectedValueOnce(new Error('REDIRECT:/admin'))
  await expect(createSurveyLinkAction()).rejects.toThrow('REDIRECT:/admin')
})

it('누를 때마다 새 신청 ID 로 열리는 링크를 돌려준다', async () => {
  const a = await createSurveyLinkAction()
  const b = await createSurveyLinkAction()
  const prefix = 'https://chagocnote.com/hisshaus/survey/'
  expect(a.url!.startsWith(prefix)).toBe(true)
  const idA = applyIdOf(a.url!.slice(prefix.length))
  const idB = applyIdOf(b.url!.slice(prefix.length))
  expect(idA).not.toBeNull()
  expect(idB).not.toBeNull()
  expect(idA).not.toBe(idB)
})

it('비밀값이 없으면 던지지 않고 안내 문구를 돌려주며 로그를 남기지 않는다', async () => {
  vi.stubEnv('SURVEY_LINK_SECRET', '')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await createSurveyLinkAction()).toEqual({ error: '링크를 만들지 못했어요. 설정을 확인해 주세요.' })
  expect(log).not.toHaveBeenCalled()
})
```

`applyIdOf` 는 `../lib/survey-link` 에서 import(파일 beforeEach 가 같은 비밀값을 넣는다).

- [ ] **Step 2: 실패 확인** — `pnpm test tests/admin-actions.test.ts` → `createSurveyLinkAction` 이 없어 FAIL.

- [ ] **Step 3: 구현** — `requireAdmin()` 을 `try` 밖에서 먼저 부르고(리다이렉트는 그대로 던진다), `try { return { url: surveyUrl(newSubmissionId()) } } catch { return { error: … } }`.

- [ ] **Step 4: 통과 확인** — `pnpm test tests/admin-actions.test.ts` → PASS.

### Task 2: 사장님 홈 버튼 · e2e · 문서

**Files:**
- Modify: `components/ConsentCreate.tsx` — `CopyLink` 에 `label?: string`(기본 `'동의서 링크'`)을 받아 칸의 `aria-label` 로 쓴다.
- Create: `components/AdminSurveyLink.tsx`
- Modify: `app/admin/page.tsx` — `<AdminHome …/>` 바로 위에 `<AdminSurveyLink />`.
- Test: `tests/e2e/admin.spec.ts` (새 test)
- Modify: `docs/OPERATIONS.md` (45·46행 '검사지 링크 보내기' 절), `CLAUDE.md` (검사지 링크 줄)

**Interfaces:**
- Consumes: Task 1 의 `createSurveyLinkAction`. `CopyLink({ url, showField, label })`.
- Produces: `export function AdminSurveyLink()` (인자 없음).

- [ ] **Step 1: 실패하는 e2e 쓰기**

```ts
test('새 검사지 링크 만들기를 누르면 링크가 나오고, 그 링크로 검사지가 열린다', async ({ page }) => {
  await page.goto(ADMIN)
  await page.getByLabel('비밀번호').fill(E2E_ADMIN_PASSWORD)
  await page.getByRole('button', { name: '들어가기' }).click()
  await page.getByRole('button', { name: '새 검사지 링크 만들기' }).click()
  const field = page.getByLabel('검사지 링크')
  const url = await field.inputValue()
  expect(url).toMatch(/^https:\/\/chagocnote\.com\/hisshaus\/survey\/[A-Za-z0-9]{10}-[0-9a-f]{32}$/)
  await expect(page.getByText('한 손님에게만 보내 주세요. 제출하면 닫혀요.')).toBeVisible()

  // 다시 누르면 다른 링크다.
  await page.getByRole('button', { name: '새 검사지 링크 만들기' }).click()
  await expect(field).not.toHaveValue(url)

  // 운영 주소라 경로만 떼어 이 e2e 서버에서 연다. 닫힌 안내·잠긴 안내가 아니다.
  await page.goto(new URL(url).pathname)
  await expect(page.locator('[data-group]')).toBeVisible()
  await expect(page.locator('[data-notice]')).toHaveCount(0)
})
```

- [ ] **Step 2: 실패 확인** — 개발 서버(3020)를 끄고 `pnpm exec playwright test tests/e2e/admin.spec.ts -g '새 검사지 링크'` → 버튼이 없어 FAIL.

- [ ] **Step 3: 구현**
  - `AdminSurveyLink`: `'use client'`, `useActionState(createSurveyLinkAction, {})`. `<form className={styles.form} action={action}>` 안에 제목 없이 버튼 `새 검사지 링크 만들기`(보내는 중 `만드는 중…`, `styles.secondary`). `state.url` 이 있으면 `<CopyLink url={state.url} showField label="검사지 링크" />` 와 `<p className={styles.muted}>한 손님에게만 보내 주세요. 제출하면 닫혀요.</p>`. `state.error` 는 `AdminTestMail` 처럼 `role="alert"`. 스타일은 `Admin.module.css` 의 기존 이름만 쓴다.
  - `CopyLink` 의 `label` 기본값으로 동의서 화면은 그대로다.

- [ ] **Step 4: 통과 확인** — 같은 e2e 명령 → PASS. 이어서 `pnpm test`, `pnpm exec tsc --noEmit` → 모두 통과.

- [ ] **Step 5: 문서**
  - `docs/OPERATIONS.md` 46행: 슬랙에 링크가 없는 신청(카톡으로만 예약한 손님 등)은 사장님 화면의 '새 검사지 링크 만들기' 로 만든다. 링크는 손님 한 명에게만 보내고 저장해 돌려 쓰지 않는다(첫 제출 뒤 닫힌다 — 2026-12-11 사고). 예약신청 탭에 같은 ID 가 없다. `pnpm survey:link <신청 ID>` 는 옛 신청의 링크를 다시 꺼낼 때만 쓴다.
  - `CLAUDE.md` 검사지 링크 줄에 "사장님 화면의 '새 검사지 링크 만들기'(`createSurveyLinkAction`)도 새 신청 ID 로 링크를 만든다(설계 `docs/superpowers/specs/2026-12-11-admin-survey-link-design.md`)" 를 더한다.

- [ ] **Step 6: 전체 e2e** — `pnpm e2e` → 모두 통과(동의서 화면의 `CopyLink` 기본 이름이 그대로인지 포함).
