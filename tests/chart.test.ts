import { describe, expect, it } from 'vitest'
import type { Applicant } from '../lib/applicants'
import { buildChart, findDuplicate, nameKey, phoneKey } from '../lib/chart'
import type { ChartEvent } from '../lib/chart-store'

const id = (n: number) => `A${String(n).padStart(11, '0')}`
const ap = (n: number, petName: string, phone = '01012345678', receivedAt = `2026-12-0${n} 10:00:00`): Applicant => ({
  applyId: id(n),
  receivedAt,
  guardianName: '보호자',
  phone,
  petName,
  breed: '말티즈',
})
const card = (n: number, petName: string, phone = '010-1234-5678', at = '2026-12-01 09:00:00'): ChartEvent => ({
  kind: '카드',
  at,
  cardId: id(n),
  petName,
  breed: '말티즈',
  guardianName: '보호자',
  phone,
})
const link = (kind: '신청' | '신청 뗌', c: number, a: number, at = '2026-12-09 00:00:00'): ChartEvent => ({
  kind,
  at,
  cardId: id(c),
  applyId: id(a),
})
const memo = (c: number, noteId: string, date: string, at: string, text = '메모'): ChartEvent => ({
  kind: '메모',
  at,
  cardId: id(c),
  noteId,
  date,
  text,
})

describe('키', () => {
  it('연락처는 숫자만, 이름은 앞뒤 공백만 뺀다', () => {
    expect(phoneKey('010-1234 5678')).toBe('01012345678')
    expect(nameKey('  크림 ')).toBe('크림')
  })
})

describe('buildChart', () => {
  it('연락처·이름이 같은 카드에 자동으로 붙고 inbox 는 비어 있다', () => {
    const c = buildChart([ap(2, ' 크림 ')], [card(100, '크림')])
    expect(c.cards[0].applications.map((a) => a.applyId)).toEqual([id(2)])
    expect(c.inbox).toEqual([])
    expect(c.cardsOf.get(id(2))).toEqual([id(100)])
  })

  it('맞는 카드가 없거나 연락처가 비면 inbox 로 간다', () => {
    const c = buildChart([ap(2, '초코'), ap(3, '쿠키', ''), ap(4, '쿠키', '')], [card(100, '크림'), card(101, '쿠키', '')])
    expect(c.inbox.map((a) => a.applyId)).toEqual([id(2), id(3), id(4)])
  })

  it('inbox 는 접수 이른 것 먼저다', () => {
    const c = buildChart([ap(5, 'a'), ap(2, 'b')], [])
    expect(c.inbox.map((a) => a.applyId)).toEqual([id(2), id(5)])
  })

  it('기억: 손으로 붙인 신청과 같은 짝은 뒤 신청이 줄 없이 같은 카드에 붙는다', () => {
    const c = buildChart([ap(2, '크림이'), ap(3, '크림이')], [card(100, '크림'), link('신청', 100, 2)])
    expect(c.cards[0].applications.map((a) => a.applyId)).toEqual([id(3), id(2)])
    expect(c.inbox).toEqual([])
  })

  it('기억: 두 카드에 붙인 신청의 짝은 뒤에도 두 카드에 붙는다', () => {
    const c = buildChart(
      [ap(2, '크림 켄토'), ap(3, '크림 켄토')],
      [card(100, '크림'), card(101, '켄토'), link('신청', 100, 2), link('신청', 101, 2)],
    )
    expect(c.cardsOf.get(id(3))).toEqual([id(100), id(101)])
  })

  it('떼기: 자동으로 붙은 신청을 떼면 inbox, 다시 붙이면 붙는다', () => {
    const base = [ap(2, '크림')]
    const cut = buildChart(base, [card(100, '크림'), link('신청 뗌', 100, 2)])
    expect(cut.inbox.map((a) => a.applyId)).toEqual([id(2)])
    expect(cut.cards[0].applications).toEqual([])
    const back = buildChart(base, [card(100, '크림'), link('신청 뗌', 100, 2), link('신청', 100, 2)])
    expect(back.inbox).toEqual([])
    expect(back.cards[0].applications).toHaveLength(1)
  })

  it('제외하면 excluded, 제외 취소하면 규칙을 다시 타 붙는다', () => {
    const base = [ap(2, '크림')]
    const ex = buildChart(base, [card(100, '크림'), { kind: '제외', at: 'x', applyId: id(2) }])
    expect(ex.excluded.map((a) => a.applyId)).toEqual([id(2)])
    expect(ex.inbox).toEqual([])
    expect(ex.cards[0].applications).toEqual([])
    const back = buildChart(base, [
      card(100, '크림'),
      { kind: '제외', at: 'x', applyId: id(2) },
      { kind: '제외 취소', at: 'y', applyId: id(2) },
    ])
    expect(back.excluded).toEqual([])
    expect(back.cards[0].applications).toHaveLength(1)
  })

  it('나눠 만들기: 한 신청이 두 카드에 붙는다', () => {
    const c = buildChart(
      [ap(2, '크림 켄토')],
      [card(100, '크림'), card(101, '켄토'), link('신청', 100, 2), link('신청', 101, 2)],
    )
    expect(c.cards.every((k) => k.applications.length === 1)).toBe(true)
    expect(c.cardsOf.get(id(2))).toEqual([id(100), id(101)])
  })

  it('메모는 지운 것을 빼고 날짜 최신, 같은 날은 at 최신 먼저다', () => {
    const c = buildChart([], [
      card(100, '크림'),
      memo(100, 'n1', '2026-12-05', '2026-12-05 10:00:00'),
      memo(100, 'n2', '2026-12-05', '2026-12-05 11:00:00'),
      memo(100, 'n3', '2026-12-07', '2026-12-05 09:00:00'),
      { kind: '메모 지움', at: 'z', cardId: id(100), noteId: 'n3' },
    ])
    expect(c.cards[0].notes.map((n) => n.id)).toEqual(['n2', 'n1'])
    expect(c.cards[0].noteIds).toEqual(new Set(['n1', 'n2', 'n3']))
  })

  it('카드는 lastActive 최신 먼저, 같으면 createdAt 최신 먼저다', () => {
    const c = buildChart([], [
      card(100, 'a', '010', '2026-12-01 09:00:00'),
      card(101, 'b', '011', '2026-12-03 09:00:00'),
      card(102, 'c', '012', '2026-12-01 10:00:00'),
      memo(100, 'n1', '2026-12-10', '2026-12-10 00:00:00'),
    ])
    expect(c.cards.map((k) => k.id)).toEqual([id(100), id(101), id(102)])
    expect(c.cards[0].lastActive).toBe('2026-12-10')
    expect(c.cards[1].lastActive).toBe('2026-12-03')
  })

  it('카드 줄 없는 카드 ID 와 없는 신청 ID 의 줄은 무시한다', () => {
    const c = buildChart([ap(2, '초코')], [
      card(100, '크림'),
      link('신청', 999, 2),
      memo(999, 'n', '2026-12-01', 'x'),
      link('신청', 100, 77),
    ])
    expect(c.cards).toHaveLength(1)
    expect(c.cards[0].applications).toEqual([])
    expect(c.cards[0].notes).toEqual([])
    expect(c.inbox.map((a) => a.applyId)).toEqual([id(2)])
    expect(c.cardsOf.has(id(77))).toBe(false)
  })

  it('예약신청 탭에 같은 신청 ID 줄이 두 번 있으면 첫 줄만 쓴다', () => {
    const again = { ...ap(2, '크림'), receivedAt: '2026-12-05 10:00:00' }
    const c = buildChart([ap(2, '크림'), again, ap(3, '초코')], [card(100, '크림')])
    expect(c.cards[0].applications).toEqual([ap(2, '크림')])
    expect(c.inbox.map((a) => a.applyId)).toEqual([id(3)])
    const e = buildChart([ap(4, '보리'), { ...ap(4, '보리'), receivedAt: '2026-12-01 10:00:00' }], [])
    expect(e.inbox).toEqual([ap(4, '보리')])
  })
})

describe('findDuplicate', () => {
  it('연락처 모양·이름 공백이 달라도 같은 카드를 찾는다', () => {
    const c = buildChart([], [card(100, '크림')])
    expect(findDuplicate(c, '01012345678', ' 크림 ')?.id).toBe(id(100))
    expect(findDuplicate(c, '01012345678', '초코')).toBeNull()
  })
})
