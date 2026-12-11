import { loadApplicants } from './applicants'
import { buildCustomers, customerKey, type Customer } from './chart'
import { chartRow, loadChartEvents, type ChartEvent } from './chart-store'
import { nowKst } from './format'
import { isSubmissionId } from './id'
import { formatKoreanPhone } from './phone'
import { appendRow, type SheetsDeps } from './sheets'

// 사장님이 손님 리스트를 고치는 규칙. 시트 '차트' 탭에는 줄을 덧붙이기만 한다. 시트 실패는 `Error('sheets')` 로 그대로 던진다(여기서 로그 없음).

export interface ChartDeps extends SheetsDeps {
  now?: () => string
  read?: () => Promise<Customer[]>
  append?: (row: string[]) => Promise<void>
}

/** 신청과 '차트' 탭을 읽어 손님 리스트(숨긴 손님 포함)를 만든다. */
export async function loadCustomers(deps: SheetsDeps = {}): Promise<Customer[]> {
  const [applicants, events] = await Promise.all([loadApplicants(deps), loadChartEvents(deps)])
  return buildCustomers(applicants, events)
}

const readOf = (deps: ChartDeps) => (deps.read ?? (() => loadCustomers(deps)))()
const appendOf = (deps: ChartDeps) => deps.append ?? ((row: string[]) => appendRow('차트', row, deps))
const clockOf = (deps: ChartDeps) => deps.now ?? nowKst

async function write(deps: ChartDeps, events: ChartEvent[]): Promise<void> {
  const append = appendOf(deps)
  for (const e of events) await append(chartRow(e))
}

const find = async (deps: ChartDeps, key: string) => (await readOf(deps)).find((c) => c.key === key)

/** 연락처 칸에 적을 값: 숫자 열쇠는 하이픈 모양, 'id:' 열쇠는 그대로. 하이픈 모양이 숫자를 바꾸면(12자리 등) 숫자 그대로. */
function phoneCell(key: string): string {
  if (key.startsWith('id:')) return key
  const formatted = formatKoreanPhone(key)
  return formatted.replace(/\D/g, '') === key ? formatted : key
}

type Errors = { errors: Record<string, string> }

const NAME_MAX = 100
const NOTE_MAX = 1000
const PHONE_ERROR = '전화번호를 숫자 9~11자리로 적어 주세요'
const STALE = '화면이 오래됐어요. 새로고침한 뒤 다시 저장해 주세요.'
const DATE_ERROR = '날짜를 골라 주세요'
const RETRY = '다시 시도해 주세요.'
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)

export interface InfoInput {
  guardianName: string
  petName: string
  breed: string
}

function infoErrors(i: InfoInput, guardianRequired: boolean): Record<string, string> {
  const errors: Record<string, string> = {}
  const guardian = i.guardianName.trim()
  if (guardianRequired && !guardian) errors.guardianName = '보호자 성함을 적어 주세요'
  else if (guardian.length > NAME_MAX) errors.guardianName = `${NAME_MAX}자까지 적을 수 있어요`
  const pet = i.petName.trim()
  if (!pet) errors.petName = '반려견 이름을 적어 주세요'
  else if (pet.length > NAME_MAX) errors.petName = `${NAME_MAX}자까지 적을 수 있어요`
  if (i.breed.trim().length > NAME_MAX) errors.breed = `${NAME_MAX}자까지 적을 수 있어요`
  return errors
}

const trimmed = (i: InfoInput): InfoInput => ({ guardianName: i.guardianName.trim(), petName: i.petName.trim(), breed: i.breed.trim() })
const sameInfo = (c: Customer, i: InfoInput) => c.guardianName === i.guardianName && c.petName === i.petName && c.breed === i.breed

export interface CustomerInput extends InfoInput {
  phone: string
  /** 첫 방문 날짜(YYYY-MM-DD, 없으면 빈 문자열) */
  date: string
  /** 서버 화면이 만든 방문 ID(두 번 누르기 막기) */
  visitId: string
}

/** 카톡·전화로만 예약한 손님을 만든다. 같은 연락처의 손님(숨긴 손님 포함)이 있으면 막는다. */
export async function addCustomer(i: CustomerInput, deps: ChartDeps = {}): Promise<'ok' | Errors> {
  const errors: Record<string, string> = {}
  const digits = customerKey(i.phone.startsWith('id:') ? '' : i.phone)
  if (digits.length < 9 || digits.length > 11) errors.phone = PHONE_ERROR
  Object.assign(errors, infoErrors(i, true))
  if (i.date !== '' && !isDate(i.date)) errors.date = DATE_ERROR
  if (!isSubmissionId(i.visitId)) errors.form = RETRY
  if (Object.keys(errors).length > 0) return { errors }

  const info = trimmed(i)
  const found = await find(deps, digits)
  const at = clockOf(deps)()
  const phone = phoneCell(digits)
  if (found) {
    if (found.visitIds.has(i.visitId)) return 'ok' // 두 번 누르기
    // 같은 값으로 만든 방문 없는 손님: 방문 없이 낸 두 번 누르기, 또는 정보 줄만 쓰이고 방문 줄이 실패한 뒤의 재시도. 없는 방문 줄만 더한다.
    if (found.edited && sameInfo(found, info) && found.visits.length === 0) {
      if (i.date) await write(deps, [{ kind: '방문', at, phone, id: i.visitId, date: i.date }])
      return 'ok'
    }
    const where = found.hidden ? "맨 아래 '숨긴 손님'에 있어요." : '리스트에서 찾아 주세요.'
    return { errors: { form: `같은 연락처의 손님이 이미 있어요. ${where}` } }
  }
  const events: ChartEvent[] = [{ kind: '정보', at, phone, ...info }]
  if (i.date) events.push({ kind: '방문', at, phone, id: i.visitId, date: i.date })
  await write(deps, events)
  return 'ok'
}

/** 보호자 성함·반려견 이름·견종을 고친다. 지금 값과 같으면 쓰지 않는다. */
export async function editInfo(key: string, i: InfoInput, deps: ChartDeps = {}): Promise<'ok' | 'not-found' | Errors> {
  const errors = infoErrors(i, false)
  if (Object.keys(errors).length > 0) return { errors }
  const c = await find(deps, key)
  if (!c) return 'not-found'
  const info = trimmed(i)
  if (sameInfo(c, info)) return 'ok'
  await write(deps, [{ kind: '정보', at: clockOf(deps)(), phone: phoneCell(key), ...info }])
  return 'ok'
}

export async function addVisit(key: string, visitId: string, date: string, deps: ChartDeps = {}): Promise<'ok' | 'not-found' | Errors> {
  if (!isSubmissionId(visitId)) return { errors: { form: RETRY } }
  if (!isDate(date)) return { errors: { date: DATE_ERROR } }
  const c = await find(deps, key)
  if (!c) return 'not-found'
  // 같은 ID 가 이미 있으면 두 번 누르기(같은 날짜)이거나, 새로 그리지 못한 옛 화면의 ID(다른 날짜)다. 뒤의 것은 조용히 묻히지 않게 알린다.
  if (c.visitIds.has(visitId)) return c.visits.some((v) => v.id === visitId && v.date === date) ? 'ok' : { errors: { form: STALE } }
  await write(deps, [{ kind: '방문', at: clockOf(deps)(), phone: phoneCell(key), id: visitId, date }])
  return 'ok'
}

/** 방문(신청이든 직접 더한 것이든)을 취소로 표시하거나 되돌린다. 기록은 지우지 않는다. */
export async function setVisitCancelled(key: string, visitId: string, cancelled: boolean, deps: ChartDeps = {}): Promise<'ok' | 'not-found'> {
  const v = (await find(deps, key))?.visits.find((x) => x.id === visitId)
  if (!v) return 'not-found'
  if (v.cancelled === cancelled) return 'ok'
  await write(deps, [{ kind: cancelled ? '취소' : '취소 되돌림', at: clockOf(deps)(), phone: phoneCell(key), id: visitId }])
  return 'ok'
}

export async function addNote(key: string, noteId: string, date: string, text: string, deps: ChartDeps = {}): Promise<'ok' | 'not-found' | Errors> {
  const errors: Record<string, string> = {}
  if (!isSubmissionId(noteId)) errors.form = RETRY
  if (!isDate(date)) errors.date = DATE_ERROR
  const body = text.trim()
  if (!body) errors.text = '메모를 적어 주세요'
  else if (body.length > NOTE_MAX) errors.text = `메모는 ${NOTE_MAX}자까지 적을 수 있어요`
  if (Object.keys(errors).length > 0) return { errors }
  const c = await find(deps, key)
  if (!c) return 'not-found'
  if (c.noteIds.has(noteId)) {
    const same = c.notes.some((n) => n.id === noteId && n.date === date && n.text === body)
    return same ? 'ok' : { errors: { form: STALE } }
  }
  await write(deps, [{ kind: '메모', at: clockOf(deps)(), phone: phoneCell(key), id: noteId, date, text: body }])
  return 'ok'
}

/** 메모를 지운다(화면에서 사라지고, 시트에는 메모 줄과 지움 줄이 남는다). */
export async function deleteNote(key: string, noteId: string, deps: ChartDeps = {}): Promise<'ok' | 'not-found'> {
  const c = await find(deps, key)
  if (!c || !c.noteIds.has(noteId)) return 'not-found'
  if (!c.notes.some((x) => x.id === noteId)) return 'ok'
  await write(deps, [{ kind: '메모 지움', at: clockOf(deps)(), phone: phoneCell(key), id: noteId }])
  return 'ok'
}

export async function setHidden(key: string, hidden: boolean, deps: ChartDeps = {}): Promise<'ok' | 'not-found'> {
  const c = await find(deps, key)
  if (!c) return 'not-found'
  if (c.hidden === hidden) return 'ok'
  await write(deps, [{ kind: hidden ? '숨김' : '숨김 취소', at: clockOf(deps)(), phone: phoneCell(key) }])
  return 'ok'
}
