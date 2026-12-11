# 손님 리스트 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (사용자 선택: 직접 구현 + 마지막 검토 한 번). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 반려견 카드·'차트에 올리기' 를 없애고, 신청을 연락처로 자동으로 묶은 손님 리스트(방문 횟수·날짜 팝업·취소·특징 메모·정보 고치기·숨기기·손님 추가)로 바꾼다.

**Architecture:** 시트 '차트' 탭은 그대로 덧붙이기만 하는 기록장이고 머리글·종류를 새로 정한다. `buildCustomers` 가 신청과 기록을 손님으로 합치는 단일 출처다. 화면은 리스트 한 장과 주소 없는 팝업, 손님 추가 폼 한 장이다.

**Tech Stack:** Next.js 16 App Router 서버 액션, React 19, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-customer-list-design.md`

## Global Constraints

- 화면 문구 해요체, 주석·테스트 이름 한국어. 시트는 RAW 덧붙이기만. 로그는 `시트 저장 실패` + 기록 ID(없으면 `chart`)만, 연락처를 로그·주소에 넣지 않는다.
- 모든 차트 화면·액션은 `requireAdmin()` 을 먼저 부른다. 시트를 못 읽으면 '구글 시트를 불러오지 못했어요' 안내.
- 커밋은 사용자가 요청할 때만(작업 사이에는 커밋하지 않는다).

## Review Focus

- 같은 연락처를 다르게 적은 신청(`01012345678` 과 `010-1234-5678`)이 한 손님으로 묶이는지.
- 두 번 누르기: 같은 방문 ID·메모 ID 로 두 번 내도 한 줄.
- 취소한 방문만 있는 손님의 '최근 날짜'·순서.
- 저장 뒤 팝업이 같은 손님을 새 값으로 계속 보이는지, 숨기면 닫히는지.
- 앞선 설계의 옛 줄(카드·신청·제외, 카드 ID 메모)이 '차트' 탭에 남아 있어도 깨지지 않는지.

---

### Task 1: 기록장 형식 (`lib/chart-store.ts`)

**Produces:**
- `CHART_HEADER = ['기록 시각','종류','연락처','ID','보호자 성함','반려견 이름','견종','날짜','내용']`
- `ChartEvent` = `정보{phone,guardianName,petName,breed}` · `방문{phone,id,date}` · `취소|취소 되돌림{phone,id}` · `메모{phone,id,date,text}` · `메모 지움|메모 없앰{phone,id}` · `숨김|숨김 취소{phone}` (모두 `at`)
- `chartRow(e)`, `parseChartRows(rows)`(연락처 칸이 비었거나 ID 모양이 틀리거나 모르는 종류면 건너뜀), `loadChartEvents()` 는 `'차트'!A:I`.

- [ ] 시험: 종류마다 `chartRow` → `parseChartRows` 왕복, 옛 종류(카드·신청·제외)·머리글·ID 틀린 줄은 건너뜀. 실패 확인 → 구현 → 통과.

### Task 2: 손님 만들기 (`lib/chart.ts`)

**Produces:** `customerKey(phoneText)`(숫자만, 숫자가 없으면 `''`), `Visit{id,date,manual,cancelled}`, `Note{id,date,text,at,deleted}`, `Customer{key,phone,guardianName,petName,breed,edited,visits,count,lastDate,notes,noteIds,visitIds,hidden}`, `buildCustomers(applicants, events): Customer[]`(숨긴 손님 포함, 규칙 8 순서). 숫자 없는 신청은 열쇠 `id:{신청 ID}`.

- [ ] 시험: 설계 규칙 1~8 하나씩(연락처 표기 다른 두 신청이 한 손님, 중복 신청 ID, 자동 값 잇기, 정보 줄이 이김, 취소·되돌림과 횟수, 메모 지움·없앰, 숨김, 순서). 실패 확인 → 구현 → 통과.

### Task 3: 쓰기 규칙과 액션 (`lib/chart-admin.ts`, `app/admin/chart/actions.ts`)

**Produces:** `loadCustomers`, `addCustomer`, `editInfo`, `addVisit`, `setVisitCancelled`, `addNote`, `deleteNote`, `removeNote`, `setHidden` 와 같은 이름의 `…Action`. 결과·오류 문구는 설계 '쓰기 규칙' 그대로.

- [ ] 규칙 시험(주입한 read/append/now): 검사, 같은 연락처 손님 막기, 같은 ID 두 번, 이미 그 상태면 안 씀, 지우지 않은 메모 없애기 거절. 액션 시험: `requireAdmin` 먼저, 시트 오류 안내와 로그. 실패 확인 → 구현 → 통과.

### Task 4: 화면·e2e·문서

**Files:** `components/ChartHome.tsx`(리스트·팝업), `components/ChartNew.tsx`(손님 추가 폼), `app/admin/chart/page.tsx`, `app/admin/chart/new/page.tsx`. 지움: `app/admin/chart/[id]/page.tsx`, `components/ChartCard.tsx`, 옛 시험. 문서: `CLAUDE.md`, `docs/OPERATIONS.md`, `docs/SETUP.md`, `scripts/sheet-header.mjs`.

- [ ] e2e(설계 '문서·시험' 의 시나리오)를 먼저 써서 실패 확인 → 화면 → 통과. `pnpm test`, `tsc`, `pnpm build`, `pnpm e2e` 모두 통과.
