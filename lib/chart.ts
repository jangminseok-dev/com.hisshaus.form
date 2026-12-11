import type { Applicant } from './applicants'
import type { ChartEvent } from './chart-store'
import { formatKoreanPhone } from './phone'

// 예약신청과 시트 '차트' 탭의 기록을 합쳐 손님 리스트를 만든다. 손님 하나 = 연락처 하나. 순수 함수: 입출력·환경변수 없음.

/** 손님 열쇠: 연락처 숫자만. 'id:{신청 ID}'(연락처가 없는 신청의 손님)는 그대로. */
export const customerKey = (phone: string): string => (phone.startsWith('id:') ? phone : phone.replace(/\D/g, ''))

export interface Visit {
  /** 신청 ID 또는 직접 더한 방문 ID */
  id: string
  /** YYYY-MM-DD */
  date: string
  manual: boolean
  cancelled: boolean
}

export interface Note {
  id: string
  date: string
  text: string
  at: string
}

export interface Customer {
  key: string
  /** 010-0000-0000 모양. 'id:' 손님은 빈 문자열 */
  phone: string
  guardianName: string
  petName: string
  breed: string
  /** 사장님이 고친 값인지('정보' 줄이 있는지) */
  edited: boolean
  /** 날짜 최신 먼저 */
  visits: Visit[]
  /** 취소하지 않은 방문 수 */
  count: number
  /** 취소하지 않은 가장 최근 방문 날짜(없으면 취소한 것까지, 방문이 없으면 '') */
  lastDate: string
  /** 지운 메모를 뺀 것. 날짜 최신, 같으면 기록 시각 최신 먼저 */
  notes: Note[]
  /** 이 손님에게 쓴 적 있는 모든 메모 ID(지운 것 포함) */
  noteIds: Set<string>
  /** 직접 더한 방문 ID */
  visitIds: Set<string>
  hidden: boolean
}

const desc = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0)

/** 앞뒤 공백을 빼고 빈 값·겹치는 값을 뺀 채 순서대로 잇는다. */
const joinDistinct = (values: string[], sep: string) =>
  [...new Set(values.map((v) => v.trim()).filter(Boolean))].join(sep)

interface Draft {
  key: string
  applications: Applicant[]
  info: { guardianName: string; petName: string; breed: string } | null
  manual: Map<string, string> // 방문 ID → 날짜
  cancelled: Map<string, boolean>
  notes: Map<string, Note>
  deleted: Set<string>
  hidden: boolean
  real: boolean
}

export function buildCustomers(applicants: Applicant[], events: ChartEvent[]): Customer[] {
  const drafts = new Map<string, Draft>()
  const draft = (key: string): Draft => {
    let d = drafts.get(key)
    if (!d) {
      d = { key, applications: [], info: null, manual: new Map(), cancelled: new Map(), notes: new Map(), deleted: new Set(), hidden: false, real: false }
      drafts.set(key, d)
    }
    return d
  }

  // 예약신청 탭에 같은 신청 ID 줄이 두 번 있으면 첫 줄만 쓴다.
  const seen = new Set<string>()
  for (const a of applicants) {
    if (seen.has(a.applyId)) continue
    seen.add(a.applyId)
    const digits = customerKey(a.phone)
    const d = draft(digits || `id:${a.applyId}`)
    d.applications.push(a)
    d.real = true
  }

  for (const e of events) {
    const d = draft(customerKey(e.phone))
    switch (e.kind) {
      case '정보':
        d.info = { guardianName: e.guardianName, petName: e.petName, breed: e.breed }
        d.real = true
        break
      case '방문':
        if (!d.manual.has(e.id)) d.manual.set(e.id, e.date)
        d.real = true
        break
      case '취소':
      case '취소 되돌림':
        d.cancelled.set(e.id, e.kind === '취소')
        break
      case '메모':
        if (!d.notes.has(e.id)) d.notes.set(e.id, { id: e.id, date: e.date, text: e.text, at: e.at })
        break
      case '메모 지움':
        d.deleted.add(e.id)
        break
      case '숨김':
      case '숨김 취소':
        d.hidden = e.kind === '숨김'
        break
    }
  }

  const customers: Customer[] = []
  for (const d of drafts.values()) {
    if (!d.real) continue
    const apps = [...d.applications].sort((x, y) => desc(x.receivedAt, y.receivedAt))
    const visits: Visit[] = [
      ...[...d.manual].map(([id, date]) => ({ id, date, manual: true, cancelled: d.cancelled.get(id) ?? false })),
      ...apps.map((a) => ({ id: a.applyId, date: a.receivedAt.slice(0, 10), manual: false, cancelled: d.cancelled.get(a.applyId) ?? false })),
    ].sort((x, y) => desc(x.date, y.date))
    const live = visits.filter((v) => !v.cancelled)
    customers.push({
      key: d.key,
      phone: d.key.startsWith('id:') ? '' : formatKoreanPhone(d.key),
      guardianName: d.info ? d.info.guardianName : joinDistinct(apps.map((a) => a.guardianName), ' · '),
      petName: d.info ? d.info.petName : joinDistinct(apps.map((a) => a.petName), ', '),
      breed: d.info ? d.info.breed : joinDistinct(apps.map((a) => a.breed), ', '),
      edited: d.info !== null,
      visits,
      count: live.length,
      lastDate: (live[0] ?? visits[0])?.date ?? '',
      notes: [...d.notes.values()].filter((n) => !d.deleted.has(n.id)).sort((x, y) => desc(x.date, y.date) || desc(x.at, y.at)),
      noteIds: new Set(d.notes.keys()),
      visitIds: new Set(d.manual.keys()),
      hidden: d.hidden,
    })
  }
  return customers.sort((x, y) => desc(x.lastDate, y.lastDate))
}
