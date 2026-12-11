import { describe, expect, it } from 'vitest'

import type { Applicant } from '../lib/applicants'
import { buildCustomers, type Customer } from '../lib/chart'
import {
  addCustomer,
  addNote,
  addVisit,
  deleteNote,
  editInfo,
  setHidden,
  setVisitCancelled,
  type CustomerInput,
} from '../lib/chart-admin'
import type { ChartEvent } from '../lib/chart-store'

const P = '010-1234-5678'
const KEY = '01012345678'
const STALE = '화면이 오래됐어요. 새로고침한 뒤 다시 저장해 주세요.'
const AT = '2026-12-12 10:00:00'
const A1: Applicant = { applyId: 'AAAAAAAAA1', receivedAt: '2026-12-01 10:00:00', guardianName: '김하나', phone: P, petName: '보리', breed: '푸들' }
const input = (over: Partial<CustomerInput> = {}): CustomerInput => ({
  phone: '010-9999-8888',
  guardianName: '이둘',
  petName: '콩이',
  breed: '',
  date: '',
  visitId: 'VVVVVVVVV1',
  ...over,
})

// 가짜 의존성: 읽기는 고정된 신청·기록으로 만든 손님, 쓰기는 줄을 모은다.
function setup(applicants: Applicant[] = [A1], events: ChartEvent[] = []) {
  const rows: string[][] = []
  const deps = {
    now: () => AT,
    read: async (): Promise<Customer[]> => buildCustomers(applicants, events),
    append: async (row: string[]) => {
      rows.push(row)
    },
  }
  return { rows, deps }
}

describe('addCustomer', () => {
  it('정보 줄을 쓰고, 첫 방문 날짜가 있으면 방문 줄도 쓴다(연락처는 하이픈 모양)', async () => {
    const { rows, deps } = setup()
    expect(await addCustomer(input({ phone: '01099998888', breed: ' 푸들 ', date: '2026-12-10' }), deps)).toBe('ok')
    expect(rows).toEqual([
      [AT, '정보', '010-9999-8888', '', '이둘', '콩이', '푸들', '', ''],
      [AT, '방문', '010-9999-8888', 'VVVVVVVVV1', '', '', '', '2026-12-10', ''],
    ])
  })

  it('연락처·성함·반려견 이름이 비었거나 날짜 모양이 틀리면 쓰지 않는다', async () => {
    const { rows, deps } = setup()
    const r = await addCustomer(input({ phone: '123', guardianName: ' ', petName: '', date: '12/10' }), deps)
    expect(r).toEqual({
      errors: {
        phone: '전화번호를 숫자 9~11자리로 적어 주세요',
        guardianName: '보호자 성함을 적어 주세요',
        petName: '반려견 이름을 적어 주세요',
        date: '날짜를 골라 주세요',
      },
    })
    expect(rows).toEqual([])
  })

  it('같은 연락처의 손님이 있으면 막는다. 숨긴 손님이면 숨긴 손님에서 찾게 안내한다', async () => {
    const shown = setup([A1])
    expect(await addCustomer(input({ phone: P }), shown.deps)).toEqual({
      errors: { form: '같은 연락처의 손님이 이미 있어요. 리스트에서 찾아 주세요.' },
    })
    const hidden = setup([A1], [{ kind: '숨김', at: AT, phone: P }])
    expect(await addCustomer(input({ phone: P }), hidden.deps)).toEqual({
      errors: { form: "같은 연락처의 손님이 이미 있어요. 맨 아래 '숨긴 손님'에 있어요." },
    })
    expect([...shown.rows, ...hidden.rows]).toEqual([])
  })

  it('정보 줄만 쓰이고 방문 줄이 실패한 뒤 다시 누르면 방문 줄만 더한다', async () => {
    const info: ChartEvent = { kind: '정보', at: AT, phone: '010-9999-8888', guardianName: '이둘', petName: '콩이', breed: '' }
    const { rows, deps } = setup([], [info])
    expect(await addCustomer(input({ date: '2026-12-10' }), deps)).toBe('ok')
    expect(rows).toEqual([[AT, '방문', '010-9999-8888', 'VVVVVVVVV1', '', '', '', '2026-12-10', '']])
  })

  it('같은 값이라도 방문이 이미 있는 손님을 날짜와 함께 또 넣으면 막는다', async () => {
    const info: ChartEvent = { kind: '정보', at: AT, phone: '010-9999-8888', guardianName: '이둘', petName: '콩이', breed: '' }
    const visit: ChartEvent = { kind: '방문', at: AT, phone: '010-9999-8888', id: 'VVVVVVVVV0', date: '2026-12-01' }
    const { rows, deps } = setup([], [info, visit])
    expect(await addCustomer(input({ date: '2026-12-10' }), deps)).toEqual({
      errors: { form: '같은 연락처의 손님이 이미 있어요. 리스트에서 찾아 주세요.' },
    })
    expect(rows).toEqual([])
  })

  it('9자리 지역번호(02-123-4567)도 받는다', async () => {
    const { rows, deps } = setup([])
    expect(await addCustomer(input({ phone: '021234567' }), deps)).toBe('ok')
    expect(rows[0][2]).toBe('02-123-4567')
  })

  it('두 번 누르기(같은 방문 ID, 또는 같은 값의 정보 줄)는 쓰지 않고 성공', async () => {
    const info: ChartEvent = { kind: '정보', at: AT, phone: '010-9999-8888', guardianName: '이둘', petName: '콩이', breed: '' }
    const withVisit = setup([], [info, { kind: '방문', at: AT, phone: '010-9999-8888', id: 'VVVVVVVVV1', date: '2026-12-10' }])
    expect(await addCustomer(input({ date: '2026-12-10' }), withVisit.deps)).toBe('ok')
    const noVisit = setup([], [info])
    expect(await addCustomer(input(), noVisit.deps)).toBe('ok')
    expect([...withVisit.rows, ...noVisit.rows]).toEqual([])
  })
})

describe('editInfo', () => {
  it('세 값을 정보 줄로 쓴다. 지금 값과 같으면 쓰지 않는다', async () => {
    const { rows, deps } = setup()
    expect(await editInfo(KEY, { guardianName: '김하나', petName: '보리', breed: '푸들' }, deps)).toBe('ok')
    expect(rows).toEqual([])
    expect(await editInfo(KEY, { guardianName: ' 김하나 ', petName: '보리, 크림', breed: '' }, deps)).toBe('ok')
    expect(rows).toEqual([[AT, '정보', P, '', '김하나', '보리, 크림', '', '', '']])
  })

  it('반려견 이름은 비울 수 없고, 없는 손님은 not-found', async () => {
    const { rows, deps } = setup()
    expect(await editInfo(KEY, { guardianName: '', petName: ' ', breed: '' }, deps)).toEqual({ errors: { petName: '반려견 이름을 적어 주세요' } })
    expect(await editInfo('01000000000', { guardianName: '', petName: '보리', breed: '' }, deps)).toBe('not-found')
    expect(rows).toEqual([])
  })
})

describe('방문', () => {
  it('방문을 더하고, 같은 방문 ID 는 한 줄만', async () => {
    const { rows, deps } = setup([A1], [{ kind: '방문', at: AT, phone: P, id: 'VVVVVVVVV1', date: '2026-12-02' }])
    expect(await addVisit(KEY, 'VVVVVVVVV1', '2026-12-02', deps)).toBe('ok')
    expect(await addVisit(KEY, 'VVVVVVVVV2', '2026-12-03', deps)).toBe('ok')
    expect(rows).toEqual([[AT, '방문', P, 'VVVVVVVVV2', '', '', '', '2026-12-03', '']])
    expect(await addVisit(KEY, 'VVVVVVVVV3', '', deps)).toEqual({ errors: { date: '날짜를 골라 주세요' } })
    expect(await addVisit(KEY, 'bad', '2026-12-03', deps)).toEqual({ errors: { form: '다시 시도해 주세요.' } })
  })

  it('같은 방문 ID 인데 날짜가 다르면(옛 화면의 ID) 조용히 넘기지 않고 새로고침을 안내한다', async () => {
    const { rows, deps } = setup([A1], [{ kind: '방문', at: AT, phone: P, id: 'VVVVVVVVV1', date: '2026-12-02' }])
    expect(await addVisit(KEY, 'VVVVVVVVV1', '2026-12-09', deps)).toEqual({ errors: { form: STALE } })
    expect(rows).toEqual([])
  })

  it('취소·되돌리기는 그 손님의 방문만, 이미 그 상태면 쓰지 않는다', async () => {
    const { rows, deps } = setup([A1], [{ kind: '취소', at: AT, phone: P, id: 'AAAAAAAAA1' }])
    expect(await setVisitCancelled(KEY, 'AAAAAAAAA1', true, deps)).toBe('ok')
    expect(rows).toEqual([])
    expect(await setVisitCancelled(KEY, 'AAAAAAAAA1', false, deps)).toBe('ok')
    expect(rows).toEqual([[AT, '취소 되돌림', P, 'AAAAAAAAA1', '', '', '', '', '']])
    expect(await setVisitCancelled(KEY, 'ZZZZZZZZZ1', true, deps)).toBe('not-found')
  })
})

describe('메모', () => {
  const memo = (id: string): ChartEvent => ({ kind: '메모', at: AT, phone: P, id, date: '2026-12-01', text: '예민해요' })

  it('메모를 쓰고, 같은 메모 ID 는 한 줄만. 내용이 비면 쓰지 않는다', async () => {
    const { rows, deps } = setup([A1], [memo('NNNNNNNNN1')])
    expect(await addNote(KEY, 'NNNNNNNNN1', '2026-12-01', '예민해요', deps)).toBe('ok')
    expect(await addNote(KEY, 'NNNNNNNNN2', '2026-12-02', ' 귀 조심 ', deps)).toBe('ok')
    expect(rows).toEqual([[AT, '메모', P, 'NNNNNNNNN2', '', '', '', '2026-12-02', '귀 조심']])
    expect(await addNote(KEY, 'NNNNNNNNN3', '2026-12-02', ' ', deps)).toEqual({ errors: { text: '메모를 적어 주세요' } })
    expect(await addNote('01000000000', 'NNNNNNNNN4', '2026-12-02', '메모', deps)).toBe('not-found')
  })

  it('같은 메모 ID 인데 내용이 다르거나 지운 메모면(옛 화면의 ID) 새로고침을 안내한다', async () => {
    const { rows, deps } = setup([A1], [memo('NNNNNNNNN1'), memo('NNNNNNNNN2'), { kind: '메모 지움', at: AT, phone: P, id: 'NNNNNNNNN2' }])
    expect(await addNote(KEY, 'NNNNNNNNN1', '2026-12-01', '다른 메모', deps)).toEqual({ errors: { form: STALE } })
    expect(await addNote(KEY, 'NNNNNNNNN2', '2026-12-01', '예민해요', deps)).toEqual({ errors: { form: STALE } })
    expect(rows).toEqual([])
  })

  it('지우기는 한 번만 쓴다. 이미 지운 메모는 쓰지 않고 성공, 모르는 메모는 not-found', async () => {
    const { rows, deps } = setup([A1], [memo('NNNNNNNNN1'), memo('NNNNNNNNN2'), { kind: '메모 지움', at: AT, phone: P, id: 'NNNNNNNNN2' }])
    expect(await deleteNote(KEY, 'NNNNNNNNN2', deps)).toBe('ok')
    expect(await deleteNote(KEY, 'NNNNNNNNN1', deps)).toBe('ok')
    expect(await deleteNote(KEY, 'NNNNNNNNN9', deps)).toBe('not-found')
    expect(rows).toEqual([[AT, '메모 지움', P, 'NNNNNNNNN1', '', '', '', '', '']])
  })
})

describe('setHidden', () => {
  it('숨기고 되돌린다. 이미 그 상태면 쓰지 않는다', async () => {
    const { rows, deps } = setup()
    expect(await setHidden(KEY, false, deps)).toBe('ok')
    expect(await setHidden(KEY, true, deps)).toBe('ok')
    expect(await setHidden('01000000000', true, deps)).toBe('not-found')
    expect(rows).toEqual([[AT, '숨김', P, '', '', '', '', '', '']])
  })

  it("연락처가 없는 신청의 손님은 연락처 칸에 'id:신청 ID' 를 적는다", async () => {
    const lone: Applicant = { ...A1, applyId: 'AAAAAAAAA2', phone: '' }
    const { rows, deps } = setup([lone])
    expect(await setHidden('id:AAAAAAAAA2', true, deps)).toBe('ok')
    expect(rows[0][2]).toBe('id:AAAAAAAAA2')
  })

  it('하이픈 모양으로 바꾸면 숫자가 달라지는 연락처(12자리 등)는 숫자 그대로 적어 같은 손님에 붙는다', async () => {
    const odd: Applicant = { ...A1, applyId: 'AAAAAAAAA3', phone: '010 1234 56789' }
    const { rows, deps } = setup([odd])
    expect(await setHidden('010123456789', true, deps)).toBe('ok')
    expect(rows[0][2]).toBe('010123456789')
  })
})
