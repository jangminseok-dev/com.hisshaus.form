import { loadApplicants } from './applicants'
import { buildChart, findDuplicate, nameKey, phoneKey, type Chart } from './chart'
import { chartRow, loadChartEvents, type ChartEvent } from './chart-store'
import { nowKst } from './format'
import { isSubmissionId } from './id'
import { formatKoreanPhone } from './phone'
import { appendRow, type SheetsDeps } from './sheets'

// 사장님이 손님 차트를 고치는 규칙. 시트 '차트' 탭에는 줄을 덧붙이기만 한다. 시트 실패는 `Error('sheets')` 로 그대로 던진다(여기서 로그 없음).

export interface ChartDeps extends SheetsDeps {
  now?: () => string
  read?: () => Promise<Chart>
  append?: (row: string[]) => Promise<void>
}

/** 신청과 '차트' 탭을 읽어 차트를 만든다. */
export async function loadChart(deps: SheetsDeps = {}): Promise<Chart> {
  const [applicants, events] = await Promise.all([loadApplicants(deps), loadChartEvents(deps)])
  return buildChart(applicants, events)
}

const readOf = (deps: ChartDeps) => (deps.read ?? (() => loadChart(deps)))()
const appendOf = (deps: ChartDeps) => deps.append ?? ((row: string[]) => appendRow('차트', row, deps))
const clockOf = (deps: ChartDeps) => deps.now ?? nowKst

async function write(deps: ChartDeps, events: ChartEvent[]): Promise<void> {
  const append = appendOf(deps)
  for (const e of events) await append(chartRow(e))
}

export interface CardInput {
  cardId: string
  petName: string
  breed: string
  guardianName: string
  phone: string
}

const NAME_MAX = 40
const NOTE_MAX = 1000
const PHONE_ERROR = '전화번호를 숫자 10~11자리로 적어 주세요'

/** 연락처 검사가 먼저다: 빈 연락처·이상한 연락처가 중복 검사에 닿지 않게. */
export function validateCard(i: CardInput): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!isSubmissionId(i.cardId)) errors.form = '다시 시도해 주세요'
  const name = i.petName.trim()
  if (!name) errors.petName = '반려견 이름을 적어 주세요'
  else if (name.length > NAME_MAX) errors.petName = `반려견 이름은 ${NAME_MAX}자까지 적을 수 있어요`
  const digits = phoneKey(i.phone)
  if (digits.length < 10 || digits.length > 11) errors.phone = PHONE_ERROR
  if (i.breed.trim().length > NAME_MAX) errors.breed = `${NAME_MAX}자까지 적을 수 있어요`
  if (i.guardianName.trim().length > NAME_MAX) errors.guardianName = `${NAME_MAX}자까지 적을 수 있어요`
  return errors
}

export type Dup = { duplicate: string }

const cardEvent = (i: CardInput, at: string): ChartEvent => ({
  kind: '카드',
  at,
  cardId: i.cardId,
  petName: i.petName.trim(),
  breed: i.breed.trim(),
  guardianName: i.guardianName.trim(),
  phone: formatKoreanPhone(phoneKey(i.phone)),
})

const STALE = '화면이 오래됐어요. 새로고침한 뒤 다시 저장해 주세요.'

/**
 * 같은 카드 ID 의 카드가 이미 있는지. 연락처·이름까지 같으면 'same'(두 번 누르기, 신청 줄만 실패한 뒤의 재시도),
 * 다르면 'stale'(뒤로 가기로 되살아난 옛 화면이 옛 카드 ID 를 다시 냈다).
 */
function existing(chart: Chart, i: CardInput): 'none' | 'same' | 'stale' {
  const c = chart.cards.find((x) => x.id === i.cardId)
  if (!c) return 'none'
  return phoneKey(c.phone) === phoneKey(i.phone) && nameKey(c.petName) === nameKey(i.petName) ? 'same' : 'stale'
}

export async function addCard(i: CardInput, deps: ChartDeps = {}): Promise<'ok' | { errors: Record<string, string> } | Dup> {
  const errors = validateCard(i)
  if (Object.keys(errors).length > 0) return { errors }
  const chart = await readOf(deps)
  const ex = existing(chart, i)
  if (ex === 'same') return 'ok'
  if (ex === 'stale') return { errors: { form: STALE } }
  const dup = findDuplicate(chart, i.phone, i.petName)
  if (dup) return { duplicate: dup.id }
  await write(deps, [cardEvent(i, clockOf(deps)())])
  return 'ok'
}

export type Resolve =
  | { type: 'attach'; cardIds: string[] }
  | { type: 'new'; card: CardInput }
  | { type: 'split'; cards: [CardInput, CardInput] }
  | { type: 'exclude' }

export async function resolveApplication(
  applyId: string,
  r: Resolve,
  deps: ChartDeps = {},
): Promise<'ok' | 'handled' | 'not-found' | { errors: Record<string, string> } | Dup> {
  const chart = await readOf(deps)
  const known = chart.inbox.some((a) => a.applyId === applyId) || chart.excluded.some((a) => a.applyId === applyId) || chart.cardsOf.has(applyId)
  if (!known) return 'not-found'
  if (!chart.inbox.some((a) => a.applyId === applyId)) return 'handled'

  const at = clockOf(deps)()
  const events: ChartEvent[] = []

  if (r.type === 'exclude') {
    events.push({ kind: '제외', at, applyId })
  } else if (r.type === 'attach') {
    const ids = [...new Set(r.cardIds)]
    if (ids.length === 0 || !ids.every((id) => chart.cards.some((c) => c.id === id))) {
      return { errors: { cardIds: '붙일 카드를 골라 주세요' } }
    }
    for (const cardId of ids) events.push({ kind: '신청', at, cardId, applyId })
  } else {
    const cards = r.type === 'new' ? [r.card] : r.cards
    const errors: Record<string, string> = {}
    cards.forEach((c, n) => {
      for (const [k, v] of Object.entries(validateCard(c))) errors[n === 0 ? k : `${k}${n + 1}`] = v
    })
    if (Object.keys(errors).length > 0) return { errors }
    if (cards.length === 2 && cards[0].cardId === cards[1].cardId) return { errors: { form: STALE } }
    if (cards.length === 2 && nameKey(cards[0].petName) === nameKey(cards[1].petName)) {
      return { errors: { petName2: '두 반려견 이름이 같아요' } }
    }
    // 이미 있는 같은 카드는 카드 줄을 건너뛰고 신청 줄만 쓴다.
    const fresh: CardInput[] = []
    for (const [n, c] of cards.entries()) {
      const ex = existing(chart, c)
      if (ex === 'stale') return { errors: { [n === 0 ? 'form' : 'form2']: STALE } }
      if (ex === 'same') continue
      const dup = findDuplicate(chart, c.phone, c.petName)
      if (dup) return { duplicate: dup.id }
      fresh.push(c)
    }
    for (const c of fresh) events.push(cardEvent(c, at))
    for (const c of cards) events.push({ kind: '신청', at, cardId: c.cardId, applyId })
  }
  await write(deps, events)
  return 'ok'
}

export async function addNote(
  cardId: string,
  noteId: string,
  date: string,
  text: string,
  deps: ChartDeps = {},
): Promise<'ok' | 'not-found' | { errors: Record<string, string> }> {
  const errors: Record<string, string> = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = '날짜를 골라 주세요'
  const body = text.trim()
  if (!body) errors.text = '메모를 적어 주세요'
  else if (body.length > NOTE_MAX) errors.text = `메모는 ${NOTE_MAX}자까지 적을 수 있어요`
  if (Object.keys(errors).length > 0) return { errors }
  const card = (await readOf(deps)).cards.find((c) => c.id === cardId)
  if (!card) return 'not-found'
  if (card.noteIds.has(noteId)) return 'ok'
  await write(deps, [{ kind: '메모', at: clockOf(deps)(), cardId, noteId, date, text: body }])
  return 'ok'
}

export async function deleteNote(cardId: string, noteId: string, deps: ChartDeps = {}): Promise<'ok' | 'not-found'> {
  const card = (await readOf(deps)).cards.find((c) => c.id === cardId)
  if (!card || !card.noteIds.has(noteId)) return 'not-found'
  if (!card.notes.some((n) => n.id === noteId)) return 'ok'
  await write(deps, [{ kind: '메모 지움', at: clockOf(deps)(), cardId, noteId }])
  return 'ok'
}

export async function detachApplication(cardId: string, applyId: string, deps: ChartDeps = {}): Promise<'ok' | 'not-attached'> {
  const chart = await readOf(deps)
  if (!chart.cardsOf.get(applyId)?.includes(cardId)) return 'not-attached'
  await write(deps, [{ kind: '신청 뗌', at: clockOf(deps)(), cardId, applyId }])
  return 'ok'
}

export async function restoreApplication(applyId: string, deps: ChartDeps = {}): Promise<'ok' | 'not-excluded'> {
  const chart = await readOf(deps)
  if (!chart.excluded.some((a) => a.applyId === applyId)) return 'not-excluded'
  await write(deps, [{ kind: '제외 취소', at: clockOf(deps)(), applyId }])
  return 'ok'
}
