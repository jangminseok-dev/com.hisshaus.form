import { describe, expect, it } from 'vitest'

import type { Applicant } from '../lib/applicants'
import { buildCustomers, customerKey } from '../lib/chart'
import type { ChartEvent } from '../lib/chart-store'

const app = (applyId: string, receivedAt: string, phone: string, guardianName: string, petName: string, breed = ''): Applicant => ({
  applyId,
  receivedAt,
  phone,
  guardianName,
  petName,
  breed,
})

const P = '010-1234-5678'
const AT = '2026-12-12 10:00:00'
const A1 = app('AAAAAAAAA1', '2026-11-01 10:00:00', P, '김하나', '보리', '푸들')
const A2 = app('AAAAAAAAA2', '2026-12-01 10:00:00', '01012345678', 'ㅇ', '보리', '푸들')

describe('customerKey', () => {
  it('연락처는 숫자만 남기고, id: 로 시작하면 그대로 둔다', () => {
    expect(customerKey('010-1234-5678')).toBe('01012345678')
    expect(customerKey('id:AAAAAAAAA1')).toBe('id:AAAAAAAAA1')
  })
})

describe('buildCustomers', () => {
  it('규칙 1: 연락처 표기가 달라도 숫자가 같으면 한 손님, 숫자가 없는 신청은 혼자 손님', () => {
    const lone = app('AAAAAAAAA3', '2026-12-02 10:00:00', '', '박셋', '콩이')
    const out = buildCustomers([A1, A2, lone], [])
    expect(out.map((c) => c.key)).toEqual(['id:AAAAAAAAA3', '01012345678'])
    expect(out[1].count).toBe(2)
    expect(out[1].phone).toBe(P)
    expect(out[0].phone).toBe('')
  })

  it('규칙 2: 같은 신청 ID 줄이 두 번 있으면 하나로 센다', () => {
    expect(buildCustomers([A1, A1], [])[0].count).toBe(1)
  })

  it('규칙 3: 자동 값은 겹치지 않게 최신 신청부터 잇는다(성함 · , 반려견·견종 쉼표)', () => {
    const A3 = app('AAAAAAAAA3', '2026-12-05 10:00:00', P, ' 김하나 ', '크림', '말티즈')
    const [c] = buildCustomers([A1, A2, A3], [])
    expect(c.guardianName).toBe('김하나 · ㅇ')
    expect(c.petName).toBe('크림, 보리')
    expect(c.breed).toBe('말티즈, 푸들')
    expect(c.edited).toBe(false)
  })

  it('규칙 4: 마지막 정보 줄의 세 값이 자동 값을 대신한다(빈칸도 그대로)', () => {
    const ev: ChartEvent[] = [
      { kind: '정보', at: AT, phone: P, guardianName: '김하나', petName: '보리', breed: '푸들' },
      { kind: '정보', at: AT, phone: P, guardianName: '김하나', petName: '보리', breed: '' },
    ]
    const [c] = buildCustomers([A1, A2], ev)
    expect([c.guardianName, c.petName, c.breed, c.edited]).toEqual(['김하나', '보리', '', true])
  })

  it('규칙 5: 방문은 신청과 직접 더한 방문, 최신 먼저. 마지막 줄이 취소면 취소이고 횟수에서 빠진다', () => {
    const ev: ChartEvent[] = [
      { kind: '방문', at: AT, phone: P, id: 'VVVVVVVVV1', date: '2026-12-10' },
      { kind: '방문', at: AT, phone: P, id: 'VVVVVVVVV1', date: '2026-01-01' }, // 같은 ID 두 번은 첫 줄
      { kind: '취소', at: AT, phone: P, id: 'AAAAAAAAA1' },
      { kind: '취소', at: AT, phone: P, id: 'AAAAAAAAA2' },
      { kind: '취소 되돌림', at: AT, phone: P, id: 'AAAAAAAAA2' },
    ]
    const [c] = buildCustomers([A1, A2], ev)
    expect(c.visits).toEqual([
      { id: 'VVVVVVVVV1', date: '2026-12-10', manual: true, cancelled: false },
      { id: 'AAAAAAAAA2', date: '2026-12-01', manual: false, cancelled: false },
      { id: 'AAAAAAAAA1', date: '2026-11-01', manual: false, cancelled: true },
    ])
    expect(c.count).toBe(2)
    expect(c.visitIds.has('VVVVVVVVV1')).toBe(true)
  })

  it('규칙 6: 신청이나 정보·방문 줄이 있어야 손님이다(메모·숨김만 있는 연락처는 아니다)', () => {
    const other = '010-9999-8888'
    const ev: ChartEvent[] = [
      { kind: '메모', at: AT, phone: other, id: 'NNNNNNNNN1', date: '2026-12-01', text: '메모' },
      { kind: '숨김', at: AT, phone: other },
      { kind: '정보', at: AT, phone: '010-7777-6666', guardianName: '이둘', petName: '콩이', breed: '' },
    ]
    const out = buildCustomers([], ev)
    expect(out.map((c) => c.phone)).toEqual(['010-7777-6666'])
    expect(out[0].count).toBe(0)
  })

  it('메모: 지우면 목록에서 빠지되 ID 는 기억한다. 날짜·기록 시각 최신 먼저', () => {
    const ev: ChartEvent[] = [
      { kind: '메모', at: '2026-12-12 10:00:00', phone: P, id: 'NNNNNNNNN1', date: '2026-12-01', text: '첫 메모' },
      { kind: '메모', at: '2026-12-12 11:00:00', phone: P, id: 'NNNNNNNNN2', date: '2026-12-01', text: '둘째' },
      { kind: '메모', at: '2026-12-12 12:00:00', phone: P, id: 'NNNNNNNNN3', date: '2026-11-01', text: '셋째' },
      { kind: '메모 지움', at: AT, phone: P, id: 'NNNNNNNNN1' },
    ]
    const [c] = buildCustomers([A1], ev)
    expect(c.notes.map((n) => n.id)).toEqual(['NNNNNNNNN2', 'NNNNNNNNN3'])
    expect([...c.noteIds].sort()).toEqual(['NNNNNNNNN1', 'NNNNNNNNN2', 'NNNNNNNNN3'])
  })

  it('규칙 7: 마지막 숨김/숨김 취소 줄을 따른다', () => {
    const hide: ChartEvent = { kind: '숨김', at: AT, phone: P }
    const show: ChartEvent = { kind: '숨김 취소', at: AT, phone: P }
    expect(buildCustomers([A1], [hide])[0].hidden).toBe(true)
    expect(buildCustomers([A1], [hide, show])[0].hidden).toBe(false)
  })

  it('규칙 8: 취소하지 않은 최근 날짜 최신 먼저, 모두 취소면 취소한 것까지, 방문이 없으면 맨 뒤', () => {
    const B = app('BBBBBBBBB1', '2026-12-20 10:00:00', '010-2222-3333', '이둘', '콩이')
    const C = app('CCCCCCCCC1', '2026-12-25 10:00:00', '010-4444-5555', '박셋', '두부')
    const ev: ChartEvent[] = [
      { kind: '취소', at: AT, phone: '010-4444-5555', id: 'CCCCCCCCC1' },
      { kind: '정보', at: AT, phone: '010-6666-7777', guardianName: '최넷', petName: '밤이', breed: '' },
      { kind: '취소', at: AT, phone: P, id: 'AAAAAAAAA2' },
    ]
    const out = buildCustomers([A1, A2, B, C], ev)
    expect(out.map((c) => [c.guardianName, c.lastDate])).toEqual([
      ['박셋', '2026-12-25'],
      ['이둘', '2026-12-20'],
      ['ㅇ · 김하나', '2026-11-01'],
      ['최넷', ''],
    ])
  })
})
