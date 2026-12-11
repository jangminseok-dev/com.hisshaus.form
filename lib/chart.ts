import type { Applicant } from './applicants'
import type { ChartEvent } from './chart-store'

// 시트 '차트' 탭의 사건들과 신청들을 합쳐 손님 차트(강아지별 카드)를 만든다. 순수 함수: 입출력·환경변수 없음.

export const phoneKey = (s: string): string => s.replace(/\D/g, '')
export const nameKey = (s: string): string => s.trim()

/** 화면 제목 '크림 (말티즈)'. 견종이 없으면 이름만. */
export const petTitle = (petName: string, breed: string): string => (breed ? `${petName} (${breed})` : petName)

export interface Note {
  id: string
  date: string
  text: string
  at: string
}

export interface Card {
  id: string
  petName: string
  breed: string
  guardianName: string
  phone: string
  createdAt: string
  /** 접수 최신 먼저 */
  applications: Applicant[]
  /** 날짜 최신, 같으면 at 최신 먼저 */
  notes: Note[]
  /** 이 카드에 쓴 적 있는 모든 메모 ID(지운 것 포함) */
  noteIds: Set<string>
  /** YYYY-MM-DD */
  lastActive: string
}

export interface Chart {
  /** lastActive 최신 먼저, 같으면 createdAt 최신 먼저 */
  cards: Card[]
  /** 접수 이른 것 먼저 */
  inbox: Applicant[]
  /** 접수 최신 먼저 */
  excluded: Applicant[]
  /** 신청 ID → 붙은 카드 ID */
  cardsOf: Map<string, string[]>
}

const desc = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0)
const day = (s: string) => s.slice(0, 10)

export function buildChart(applicants: Applicant[], events: ChartEvent[]): Chart {
  const cards = new Map<string, Card>()
  for (const e of events) {
    if (e.kind !== '카드' || cards.has(e.cardId)) continue
    cards.set(e.cardId, {
      id: e.cardId,
      petName: e.petName,
      breed: e.breed,
      guardianName: e.guardianName,
      phone: e.phone,
      createdAt: e.at,
      applications: [],
      notes: [],
      noteIds: new Set(),
      lastActive: day(e.at),
    })
  }

  // 신청마다 카드별 마지막 신청/뗌, 마지막 제외/취소
  const linkState = new Map<string, Map<string, boolean>>() // applyId → cardId → 붙임 여부
  const excludedNow = new Map<string, boolean>()
  const notes = new Map<string, Map<string, Note>>() // cardId → noteId → 메모
  for (const e of events) {
    if (e.kind === '신청' || e.kind === '신청 뗌') {
      if (!cards.has(e.cardId)) continue
      const m = linkState.get(e.applyId) ?? new Map<string, boolean>()
      m.set(e.cardId, e.kind === '신청')
      linkState.set(e.applyId, m)
    } else if (e.kind === '제외' || e.kind === '제외 취소') {
      excludedNow.set(e.applyId, e.kind === '제외')
    } else if (e.kind === '메모') {
      const card = cards.get(e.cardId)
      if (!card) continue
      card.noteIds.add(e.noteId)
      const m = notes.get(e.cardId) ?? new Map<string, Note>()
      m.set(e.noteId, { id: e.noteId, date: e.date, text: e.text, at: e.at })
      notes.set(e.cardId, m)
    } else if (e.kind === '메모 지움') {
      notes.get(e.cardId)?.delete(e.noteId)
    }
  }

  // 예약신청 탭에 같은 신청 ID 줄이 두 번 있으면 첫 줄만 쓴다.
  const seen = new Set<string>()
  const unique = applicants.filter((a) => !seen.has(a.applyId) && seen.add(a.applyId))
  const sorted = unique.sort((a, b) => (a.receivedAt < b.receivedAt ? -1 : a.receivedAt > b.receivedAt ? 1 : 0))
  const cardsOf = new Map<string, string[]>()
  const inbox: Applicant[] = []
  const excluded: Applicant[] = []
  const lastByPair = new Map<string, string>() // 짝 → 가장 최근 앞선 신청 ID
  const cardList = [...cards.values()]

  for (const a of sorted) {
    const pair = `${phoneKey(a.phone)}|${nameKey(a.petName)}`
    const hasPhone = phoneKey(a.phone) !== ''
    const state = linkState.get(a.applyId)
    const cut = new Set([...(state ?? [])].filter(([, on]) => !on).map(([c]) => c))
    let target: string[] = []

    if (excludedNow.get(a.applyId)) {
      excluded.push(a)
    } else {
      target = [...(state ?? [])].filter(([, on]) => on).map(([c]) => c)
      if (target.length === 0 && hasPhone) {
        const prev = lastByPair.get(pair)
        target = (prev ? (cardsOf.get(prev) ?? []) : []).filter((c) => !cut.has(c))
      }
      if (target.length === 0 && hasPhone) {
        const same = cardList.filter(
          (c) => !cut.has(c.id) && phoneKey(c.phone) === phoneKey(a.phone) && nameKey(c.petName) === nameKey(a.petName),
        )
        if (same.length === 1) target = [same[0].id]
      }
      if (target.length === 0) inbox.push(a)
      else cardsOf.set(a.applyId, target)
    }
    if (hasPhone) lastByPair.set(pair, a.applyId)
  }

  for (const a of sorted) for (const c of cardsOf.get(a.applyId) ?? []) cards.get(c)?.applications.unshift(a)
  for (const card of cards.values()) {
    card.notes = [...(notes.get(card.id)?.values() ?? [])].sort((x, y) => desc(x.date, y.date) || desc(x.at, y.at))
    for (const a of card.applications) if (day(a.receivedAt) > card.lastActive) card.lastActive = day(a.receivedAt)
    for (const n of card.notes) if (n.date > card.lastActive) card.lastActive = n.date
  }

  return {
    cards: cardList.sort((x, y) => desc(x.lastActive, y.lastActive) || desc(x.createdAt, y.createdAt)),
    inbox,
    excluded: excluded.reverse(),
    cardsOf,
  }
}

export function findDuplicate(chart: Chart, phone: string, petName: string): Card | null {
  return (
    chart.cards.find((c) => phoneKey(c.phone) === phoneKey(phone) && nameKey(c.petName) === nameKey(petName)) ?? null
  )
}
