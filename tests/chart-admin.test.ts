import { describe, expect, it, vi } from 'vitest'

import type { Applicant } from '../lib/applicants'
import { addCard, addNote, deleteNote, detachApplication, resolveApplication, restoreApplication, validateCard, type CardInput } from '../lib/chart-admin'
import { buildChart, type Chart } from '../lib/chart'
import type { ChartEvent } from '../lib/chart-store'

const id = (n: number) => `A${String(n).padStart(9, '0')}`
const ap = (n: number, petName: string, phone = '01012345678'): Applicant => ({
  applyId: id(n),
  receivedAt: `2026-12-0${n} 10:00:00`,
  guardianName: '보호자',
  phone,
  petName,
  breed: '말티즈',
})
const input = (n: number, over: Partial<CardInput> = {}): CardInput => ({
  cardId: id(n),
  petName: '초코',
  breed: '말티즈',
  guardianName: '보호자',
  phone: '01012345678',
  ...over,
})
const cardEv = (n: number, petName: string, phone = '010-1234-5678'): ChartEvent => ({
  kind: '카드',
  at: '2026-12-01 09:00:00',
  cardId: id(n),
  petName,
  breed: '말티즈',
  guardianName: '보호자',
  phone,
})

// 가짜 의존성: 읽기는 고정된 차트, 쓰기는 줄을 모은다.
function setup(applicants: Applicant[], events: ChartEvent[] = []) {
  const rows: string[][] = []
  const deps = {
    now: () => '2026-12-12 10:00:00',
    read: async (): Promise<Chart> => buildChart(applicants, events),
    append: vi.fn(async (row: string[]) => {
      rows.push(row)
    }),
  }
  return { deps, rows }
}
const kinds = (rows: string[][]) => rows.map((r) => r[1])
const STALE = '화면이 오래됐어요. 새로고침한 뒤 다시 저장해 주세요.'

describe('validateCard', () => {
  it('문구 그대로', () => {
    expect(validateCard(input(1, { petName: ' ' })).petName).toBe('반려견 이름을 적어 주세요')
    expect(validateCard(input(1, { petName: 'a'.repeat(41) })).petName).toBe('반려견 이름은 40자까지 적을 수 있어요')
    expect(validateCard(input(1, { phone: '123' })).phone).toBe('전화번호를 숫자 10~11자리로 적어 주세요')
    expect(validateCard(input(1, { phone: '' })).phone).toBe('전화번호를 숫자 10~11자리로 적어 주세요')
    expect(validateCard(input(1, { phone: '0101234567890' })).phone).toBe('전화번호를 숫자 10~11자리로 적어 주세요')
    expect(validateCard(input(1, { breed: 'a'.repeat(41) })).breed).toBe('40자까지 적을 수 있어요')
    expect(validateCard(input(1, { guardianName: 'a'.repeat(41) })).guardianName).toBe('40자까지 적을 수 있어요')
    expect(validateCard(input(1, { cardId: 'x' })).form).toBe('다시 시도해 주세요')
    expect(validateCard(input(1, { petName: 'a'.repeat(40), phone: '010-1234-5678' }))).toEqual({})
  })
})

describe('addCard', () => {
  it('카드 줄 하나를 붙이고 연락처는 하이픈 모양으로 적는다', async () => {
    const { deps, rows } = setup([])
    expect(await addCard(input(1), deps)).toBe('ok')
    expect(rows).toEqual([['2026-12-12 10:00:00', '카드', id(1), '', '', '초코', '말티즈', '보호자', '010-1234-5678', '', '']])
  })
  it('같은 카드 ID 두 번 → 한 번만 쓴다', async () => {
    const { deps, rows } = setup([], [cardEv(1, '초코')])
    expect(await addCard(input(1), deps)).toBe('ok')
    expect(rows).toHaveLength(0)
  })
  it('연락처 모양만 다른 같은 이름 → Dup', async () => {
    const { deps, rows } = setup([], [cardEv(1, '초코')])
    expect(await addCard(input(2, { phone: '010 1234 5678' }), deps)).toEqual({ duplicate: id(1) })
    expect(rows).toHaveLength(0)
  })
  it('같은 카드 ID 에 다른 내용(뒤로 가기로 되살아난 옛 화면) → 쓰지 않고 새로고침 안내', async () => {
    const { deps, rows } = setup([], [cardEv(1, '초코')])
    expect(await addCard(input(1, { petName: '보리', phone: '010-7777-6666' }), deps)).toEqual({ errors: { form: STALE } })
    expect(await addCard(input(1, { phone: '010-7777-6666' }), deps)).toEqual({ errors: { form: STALE } })
    expect(rows).toHaveLength(0)
  })
  it('같은 카드 ID 에 연락처 모양·이름 공백만 다름 → 두 번 누르기로 보고 ok', async () => {
    const { deps, rows } = setup([], [cardEv(1, '초코')])
    expect(await addCard(input(1, { petName: ' 초코 ', phone: '010 1234 5678' }), deps)).toBe('ok')
    expect(rows).toHaveLength(0)
  })
  it('빈 연락처는 중복 검사에 닿기 전에 오류', async () => {
    const { deps, rows } = setup([], [cardEv(1, '초코', '')])
    expect(await addCard(input(2, { phone: '' }), deps)).toEqual({ errors: { phone: '전화번호를 숫자 10~11자리로 적어 주세요' } })
    expect(rows).toHaveLength(0)
  })
})

describe('resolveApplication', () => {
  it('없는 신청 → not-found', async () => {
    const { deps, rows } = setup([ap(1, '초코')])
    expect(await resolveApplication(id(9), { type: 'exclude' }, deps)).toBe('not-found')
    expect(rows).toHaveLength(0)
  })
  it('inbox 아닌 신청 → handled, 쓰지 않음', async () => {
    const { deps, rows } = setup([ap(1, '초코')], [cardEv(1, '초코')]) // 자동으로 카드에 붙음
    expect(await resolveApplication(id(1), { type: 'exclude' }, deps)).toBe('handled')
    expect(rows).toHaveLength(0)
  })
  it('exclude → 제외 한 줄', async () => {
    const { deps, rows } = setup([ap(1, '초코')])
    expect(await resolveApplication(id(1), { type: 'exclude' }, deps)).toBe('ok')
    expect(rows).toEqual([['2026-12-12 10:00:00', '제외', '', id(1), '', '', '', '', '', '', '']])
  })
  it('attach → 카드마다 신청 줄, 모르는 카드·빈 목록은 오류', async () => {
    const { deps, rows } = setup([ap(1, '다른')], [cardEv(5, '초코'), cardEv(6, '보리', '010-9999-9999')])
    expect(await resolveApplication(id(1), { type: 'attach', cardIds: [] }, deps)).toEqual({ errors: { cardIds: '붙일 카드를 골라 주세요' } })
    expect(await resolveApplication(id(1), { type: 'attach', cardIds: [id(7)] }, deps)).toEqual({ errors: { cardIds: '붙일 카드를 골라 주세요' } })
    expect(rows).toHaveLength(0)
    expect(await resolveApplication(id(1), { type: 'attach', cardIds: [id(5), id(6)] }, deps)).toBe('ok')
    expect(rows).toEqual([
      ['2026-12-12 10:00:00', '신청', id(5), id(1), '', '', '', '', '', '', ''],
      ['2026-12-12 10:00:00', '신청', id(6), id(1), '', '', '', '', '', '', ''],
    ])
  })
  it('new → 카드+신청', async () => {
    const { deps, rows } = setup([ap(1, '초코')])
    expect(await resolveApplication(id(1), { type: 'new', card: input(2) }, deps)).toBe('ok')
    expect(kinds(rows)).toEqual(['카드', '신청'])
    expect(rows[0][2]).toBe(id(2))
    expect(rows[1].slice(2, 4)).toEqual([id(2), id(1)])
  })
  it('new 가 기존 카드와 같으면 Dup, 검증 오류는 errors', async () => {
    const { deps, rows } = setup([ap(1, '다른')], [cardEv(5, '초코')])
    expect(await resolveApplication(id(1), { type: 'new', card: input(2) }, deps)).toEqual({ duplicate: id(5) })
    expect(await resolveApplication(id(1), { type: 'new', card: input(2, { petName: '' }) }, deps)).toEqual({
      errors: { petName: '반려견 이름을 적어 주세요' },
    })
    expect(rows).toHaveLength(0)
  })
  it('split → 카드×2+신청×2, 같은 이름은 막는다', async () => {
    const { deps, rows } = setup([ap(1, '초코,보리')])
    const same = await resolveApplication(id(1), { type: 'split', cards: [input(2), input(3, { petName: ' 초코 ' })] }, deps)
    expect(same).toEqual({ errors: { petName2: '두 반려견 이름이 같아요' } })
    expect(rows).toHaveLength(0)
    expect(await resolveApplication(id(1), { type: 'split', cards: [input(2), input(3, { petName: '보리' })] }, deps)).toBe('ok')
    expect(kinds(rows)).toEqual(['카드', '카드', '신청', '신청'])
    expect(new Set(rows.map((r) => r[0]))).toEqual(new Set(['2026-12-12 10:00:00']))
  })
  it('split 의 두 카드 ID 가 같으면 쓰지 않고 새로고침 안내', async () => {
    const { deps, rows } = setup([ap(1, '초코,보리')])
    const r = await resolveApplication(id(1), { type: 'split', cards: [input(2), input(2, { petName: '보리' })] }, deps)
    expect(r).toEqual({ errors: { form: STALE } })
    expect(rows).toHaveLength(0)
  })
  it('new·split 의 카드 ID 가 이미 다른 내용의 카드면 쓰지 않고 새로고침 안내(둘째는 form2)', async () => {
    const { deps, rows } = setup([ap(1, '초코,보리')], [cardEv(2, '크림', '010-5555-4444')])
    expect(await resolveApplication(id(1), { type: 'new', card: input(2) }, deps)).toEqual({ errors: { form: STALE } })
    const r = await resolveApplication(id(1), { type: 'split', cards: [input(3), input(2, { petName: '보리' })] }, deps)
    expect(r).toEqual({ errors: { form2: STALE } })
    expect(rows).toHaveLength(0)
  })
  it('new: 카드 줄만 쓰이고 신청 줄이 실패한 뒤 다시 내면 신청 줄만 쓴다', async () => {
    // 신청 이름 '초코,보리' 를 '초코' 로 고쳐 만든 카드라 자동으로 붙지 않아 신청은 아직 새로 온 신청에 있다.
    const { deps, rows } = setup([ap(1, '초코,보리')], [cardEv(2, '초코')])
    expect(await resolveApplication(id(1), { type: 'new', card: input(2) }, deps)).toBe('ok')
    expect(rows).toEqual([['2026-12-12 10:00:00', '신청', id(2), id(1), '', '', '', '', '', '', '']])
  })
  it('split: 첫째 카드 줄만 남은 뒤 다시 내면 둘째 카드 줄과 신청 줄 둘을 쓴다', async () => {
    const { deps, rows } = setup([ap(1, '초코,보리')], [cardEv(2, '초코')])
    expect(await resolveApplication(id(1), { type: 'split', cards: [input(2), input(3, { petName: '보리' })] }, deps)).toBe('ok')
    expect(kinds(rows)).toEqual(['카드', '신청', '신청'])
    expect(rows[0][2]).toBe(id(3))
  })
})

describe('addNote', () => {
  const base = [cardEv(1, '초코')]
  it('검증 문구와 1000자 경계', async () => {
    const { deps, rows } = setup([], base)
    expect(await addNote(id(1), id(2), '12/12', '내용', deps)).toEqual({ errors: { date: '날짜를 골라 주세요' } })
    expect(await addNote(id(1), id(2), '2026-12-12', '  ', deps)).toEqual({ errors: { text: '메모를 적어 주세요' } })
    expect(await addNote(id(1), id(2), '2026-12-12', 'a'.repeat(1001), deps)).toEqual({ errors: { text: '메모는 1000자까지 적을 수 있어요' } })
    expect(rows).toHaveLength(0)
    expect(await addNote(id(1), id(2), '2026-12-12', 'a'.repeat(1000), deps)).toBe('ok')
    expect(rows).toHaveLength(1)
  })
  it('없는 카드 → not-found', async () => {
    const { deps } = setup([], base)
    expect(await addNote(id(9), id(2), '2026-12-12', '내용', deps)).toBe('not-found')
  })
  it('같은 메모 ID(지운 것 포함)는 쓰지 않는다', async () => {
    const events: ChartEvent[] = [
      ...base,
      { kind: '메모', at: '2026-12-02 10:00:00', cardId: id(1), noteId: id(2), date: '2026-12-02', text: 'a' },
      { kind: '메모 지움', at: '2026-12-03 10:00:00', cardId: id(1), noteId: id(2) },
    ]
    const { deps, rows } = setup([], events)
    expect(await addNote(id(1), id(2), '2026-12-12', '다시', deps)).toBe('ok')
    expect(rows).toHaveLength(0)
  })
})

describe('deleteNote', () => {
  const memo: ChartEvent = { kind: '메모', at: '2026-12-02 10:00:00', cardId: id(1), noteId: id(2), date: '2026-12-02', text: 'a' }
  it('상태별 결과', async () => {
    let s = setup([], [cardEv(1, '초코'), memo])
    expect(await deleteNote(id(1), id(3), s.deps)).toBe('not-found')
    expect(await deleteNote(id(9), id(2), s.deps)).toBe('not-found')
    expect(s.rows).toHaveLength(0)
    expect(await deleteNote(id(1), id(2), s.deps)).toBe('ok')
    expect(s.rows).toEqual([['2026-12-12 10:00:00', '메모 지움', id(1), '', id(2), '', '', '', '', '', '']])
    s = setup([], [cardEv(1, '초코'), memo, { kind: '메모 지움', at: '2026-12-03 10:00:00', cardId: id(1), noteId: id(2) }])
    expect(await deleteNote(id(1), id(2), s.deps)).toBe('ok')
    expect(s.rows).toHaveLength(0)
  })
})

describe('detachApplication·restoreApplication', () => {
  it('detach: 붙은 카드만 뗀다', async () => {
    const { deps, rows } = setup([ap(1, '초코')], [cardEv(5, '초코')])
    expect(await detachApplication(id(6), id(1), deps)).toBe('not-attached')
    expect(rows).toHaveLength(0)
    expect(await detachApplication(id(5), id(1), deps)).toBe('ok')
    expect(rows).toEqual([['2026-12-12 10:00:00', '신청 뗌', id(5), id(1), '', '', '', '', '', '', '']])
  })
  it('restore: 제외된 신청만 되돌린다', async () => {
    let s = setup([ap(1, '초코')])
    expect(await restoreApplication(id(1), s.deps)).toBe('not-excluded')
    expect(s.rows).toHaveLength(0)
    s = setup([ap(1, '초코')], [{ kind: '제외', at: '2026-12-02 10:00:00', applyId: id(1) }])
    expect(await restoreApplication(id(1), s.deps)).toBe('ok')
    expect(s.rows).toEqual([['2026-12-12 10:00:00', '제외 취소', '', id(1), '', '', '', '', '', '', '']])
  })
})

describe('시트 실패', () => {
  it('read 가 던진 Error(sheets) 를 그대로 던진다', async () => {
    const deps = { read: async () => { throw new Error('sheets') }, append: vi.fn() }
    await expect(addCard(input(1), deps)).rejects.toThrow('sheets')
    await expect(resolveApplication(id(1), { type: 'exclude' }, deps)).rejects.toThrow('sheets')
    expect(deps.append).not.toHaveBeenCalled()
  })
})
