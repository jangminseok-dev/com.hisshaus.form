import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  addCustomer: vi.fn(),
  editInfo: vi.fn(),
  addVisit: vi.fn(),
  setVisitCancelled: vi.fn(),
  addNote: vi.fn(),
  deleteNote: vi.fn(),
  setHidden: vi.fn(),
  revalidatePath: vi.fn(),
  // 진짜 redirect 처럼 던져서 이어지는 코드가 실행되지 않게 한다.
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  }),
}))

vi.mock('../lib/admin-guard', () => ({ requireAdmin: m.requireAdmin }))
vi.mock('../lib/chart-admin', () => ({
  addCustomer: m.addCustomer,
  editInfo: m.editInfo,
  addVisit: m.addVisit,
  setVisitCancelled: m.setVisitCancelled,
  addNote: m.addNote,
  deleteNote: m.deleteNote,
  setHidden: m.setHidden,
}))
vi.mock('next/navigation', () => ({ redirect: m.redirect }))
vi.mock('next/cache', () => ({ revalidatePath: m.revalidatePath }))

import {
  addCustomerAction,
  addNoteAction,
  addVisitAction,
  cancelVisitAction,
  deleteNoteAction,
  editInfoAction,
  hideAction,
} from '../app/admin/chart/actions'

const V = 'VVVVVVVVV1'
const N = 'NNNNNNNNN1'
const SHEET_ERROR = '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
const fd = (o: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.append(k, v)
  return f
}
const sheetErr = () => new Error('sheets')
const RULES = ['addCustomer', 'editInfo', 'addVisit', 'setVisitCancelled', 'addNote', 'deleteNote', 'setHidden'] as const

let errorSpy: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.clearAllMocks()
  m.requireAdmin.mockResolvedValue({})
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})

const customer = { phone: '010-9999-8888', guardianName: '이둘', petName: '콩이', breed: '', date: '', visitId: V }
const allCalls = [
  ['addCustomerAction', () => addCustomerAction({}, fd(customer))],
  ['editInfoAction', () => editInfoAction({}, fd({ key: 'k' }))],
  ['addVisitAction', () => addVisitAction({}, fd({ key: 'k' }))],
  ['addNoteAction', () => addNoteAction({}, fd({ key: 'k' }))],
  ['cancelVisitAction', () => cancelVisitAction('k', V, true)],
  ['deleteNoteAction', () => deleteNoteAction('k', N)],
  ['hideAction', () => hideAction('k', true)],
] as const

describe('requireAdmin', () => {
  it.each(allCalls)('%s: 거절되면 아무것도 부르지 않는다', async (_n, call) => {
    m.requireAdmin.mockRejectedValue(new Error('REDIRECT:/admin'))
    await expect(call()).rejects.toThrow('REDIRECT:/admin')
    for (const k of RULES) expect(m[k]).not.toHaveBeenCalled()
  })
})

describe('addCustomerAction', () => {
  it('폼을 입력으로 바꿔 부르고 성공이면 리스트로 보낸다', async () => {
    m.addCustomer.mockResolvedValue('ok')
    await expect(addCustomerAction({}, fd(customer))).rejects.toThrow('REDIRECT:/admin/chart')
    expect(m.addCustomer).toHaveBeenCalledWith(customer)
  })
  it('문자열이 아닌 칸은 빈 문자열이고, errors 는 그대로 돌려준다', async () => {
    m.addCustomer.mockResolvedValue({ errors: { petName: 'x' } })
    const f = fd({ visitId: V })
    f.set('petName', new File(['a'], 'a.txt'))
    expect(await addCustomerAction({}, f)).toEqual({ errors: { petName: 'x' } })
    expect(m.addCustomer).toHaveBeenCalledWith({ phone: '', guardianName: '', petName: '', breed: '', date: '', visitId: V })
    expect(m.redirect).not.toHaveBeenCalled()
  })
  it('시트 오류는 안내하고 방문 ID 만 기록한다(연락처는 남기지 않는다)', async () => {
    m.addCustomer.mockRejectedValue(sheetErr())
    expect(await addCustomerAction({}, fd(customer))).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', V)
  })
  it('다른 예외는 던진다', async () => {
    m.addCustomer.mockRejectedValue(new Error('boom'))
    await expect(addCustomerAction({}, fd(customer))).rejects.toThrow('boom')
    expect(errorSpy).not.toHaveBeenCalled()
  })
})

describe.each([
  ['editInfoAction', editInfoAction, m.editInfo, { key: 'k', guardianName: '김', petName: '보리', breed: '푸들' }, ['k', { guardianName: '김', petName: '보리', breed: '푸들' }], 'chart'],
  ['addVisitAction', addVisitAction, m.addVisit, { key: 'k', visitId: V, date: '2026-12-12' }, ['k', V, '2026-12-12'], V],
  ['addNoteAction', addNoteAction, m.addNote, { key: 'k', noteId: N, date: '2026-12-12', text: '메모' }, ['k', N, '2026-12-12', '메모'], N],
] as const)('%s', (_n, action, rule, form, args, logId) => {
  it('성공이면 done, 손님이 없으면 안내, errors 는 그대로', async () => {
    rule.mockResolvedValueOnce('ok').mockResolvedValueOnce('not-found').mockResolvedValueOnce({ errors: { a: 'b' } })
    expect(await action({}, fd(form))).toEqual({ done: true })
    expect(rule).toHaveBeenCalledWith(...args)
    expect(await action({}, fd(form))).toEqual({ error: '손님을 찾지 못했어요. 새로고침해 주세요.' })
    expect(await action({}, fd(form))).toEqual({ errors: { a: 'b' } })
  })
  it('시트 오류는 기록 ID 만 남긴다', async () => {
    rule.mockRejectedValue(sheetErr())
    expect(await action({}, fd(form))).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', logId)
  })
})

describe.each([
  ['cancelVisitAction', () => cancelVisitAction('k', V, true), m.setVisitCancelled, ['k', V, true], V],
  ['deleteNoteAction', () => deleteNoteAction('k', N), m.deleteNote, ['k', N], N],
  ['hideAction', () => hideAction('k', true), m.setHidden, ['k', true], 'chart'],
] as const)('%s', (_n, call, rule, args, logId) => {
  it('ok 와 not-found(이미 처리됨)는 빈 상태다', async () => {
    rule.mockResolvedValueOnce('ok').mockResolvedValueOnce('not-found')
    expect(await call()).toEqual({})
    expect(await call()).toEqual({})
    expect(rule).toHaveBeenCalledWith(...args)
  })
  it('시트 오류는 기록 ID 만 남긴다', async () => {
    rule.mockRejectedValue(sheetErr())
    expect(await call()).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', logId)
  })
  it('다른 예외는 던진다', async () => {
    rule.mockRejectedValue(new Error('boom'))
    await expect(call()).rejects.toThrow('boom')
  })
})

describe('저장 뒤 화면 새로 그리기·로그', () => {
  it('규칙이 끝나면 차트 화면을 새로 그리게 한다(팝업을 닫아 화면이 새로 고치지 못해도 새 ID 를 받게)', async () => {
    m.addNote.mockResolvedValue('ok')
    m.setHidden.mockResolvedValue('ok')
    await addNoteAction({}, fd({ key: 'k', noteId: N, date: '2026-12-12', text: '메모' }))
    await hideAction('k', true)
    expect(m.revalidatePath).toHaveBeenCalledTimes(2)
    expect(m.revalidatePath).toHaveBeenCalledWith('/admin/chart')
  })
  it('시트 오류면 새로 그리지 않는다', async () => {
    m.addNote.mockRejectedValue(sheetErr())
    await addNoteAction({}, fd({ key: 'k', noteId: N, date: '2026-12-12', text: '메모' }))
    expect(m.revalidatePath).not.toHaveBeenCalled()
  })
  it('ID 모양이 아닌 값(예: 연락처)은 로그에 남기지 않고 chart 로 적는다', async () => {
    m.setVisitCancelled.mockRejectedValue(sheetErr())
    m.deleteNote.mockRejectedValue(sheetErr())
    await cancelVisitAction('k', '010-1234-5678', true)
    await deleteNoteAction('k', '01012345678')
    expect(errorSpy.mock.calls).toEqual([
      ['시트 저장 실패', 'chart'],
      ['시트 저장 실패', 'chart'],
    ])
  })
  it('불리언이 아닌 cancelled·hidden 은 규칙을 부르지 않는다', async () => {
    expect(await cancelVisitAction('k', V, 'yes' as unknown as boolean)).toEqual({})
    expect(await hideAction('k', 1 as unknown as boolean)).toEqual({})
    expect(m.setVisitCancelled).not.toHaveBeenCalled()
    expect(m.setHidden).not.toHaveBeenCalled()
  })
})
