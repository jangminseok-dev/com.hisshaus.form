import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  addCard: vi.fn(),
  resolveApplication: vi.fn(),
  addNote: vi.fn(),
  deleteNote: vi.fn(),
  detachApplication: vi.fn(),
  restoreApplication: vi.fn(),
  // 진짜 redirect 처럼 던져서 이어지는 코드가 실행되지 않게 한다.
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  }),
}))

vi.mock('../lib/admin-guard', () => ({ requireAdmin: m.requireAdmin }))
vi.mock('../lib/chart-admin', () => ({
  addCard: m.addCard,
  resolveApplication: m.resolveApplication,
  addNote: m.addNote,
  deleteNote: m.deleteNote,
  detachApplication: m.detachApplication,
  restoreApplication: m.restoreApplication,
}))
vi.mock('next/navigation', () => ({ redirect: m.redirect }))

import { addCardAction, addNoteAction, deleteNoteAction, detachAction, resolveAction, restoreAction } from '../app/admin/chart/actions'

const SHEET_ERROR = '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
const fd = (o: Record<string, string | string[]>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x)
  return f
}
const sheetErr = () => new Error('sheets')

let errorSpy: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.clearAllMocks()
  m.requireAdmin.mockResolvedValue({})
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})

const allCalls = [
  ['addCardAction', () => addCardAction({}, fd({ cardId: 'c1' }))],
  ['resolveAction', () => resolveAction({}, fd({ applyId: 'a1', type: 'exclude' }))],
  ['addNoteAction', () => addNoteAction({}, fd({ cardId: 'c1' }))],
  ['deleteNoteAction', () => deleteNoteAction('c1', 'n1')],
  ['detachAction', () => detachAction('c1', 'a1')],
  ['restoreAction', () => restoreAction('a1')],
] as const

describe('requireAdmin', () => {
  it.each(allCalls)('%s: 거절되면 아무것도 부르지 않는다', async (_n, call) => {
    m.requireAdmin.mockRejectedValue(new Error('REDIRECT:/admin'))
    await expect(call()).rejects.toThrow('REDIRECT:/admin')
    for (const k of ['addCard', 'resolveApplication', 'addNote', 'deleteNote', 'detachApplication', 'restoreApplication'] as const) {
      expect(m[k]).not.toHaveBeenCalled()
    }
  })
})

describe('addCardAction', () => {
  const input = { cardId: 'c1', petName: '보리', breed: '푸들', guardianName: '김', phone: '010-1' }
  it('폼을 입력으로 바꿔 부르고 성공이면 카드 화면으로 보낸다', async () => {
    m.addCard.mockResolvedValue('ok')
    await expect(addCardAction({}, fd(input))).rejects.toThrow('REDIRECT:/admin/chart/c1')
    expect(m.addCard).toHaveBeenCalledWith(input)
  })
  it('문자열이 아닌 칸은 빈 문자열이다', async () => {
    m.addCard.mockResolvedValue({ errors: { petName: 'x' } })
    const f = fd({ cardId: 'c1' })
    f.set('petName', new File(['a'], 'a.txt'))
    await addCardAction({}, f)
    expect(m.addCard).toHaveBeenCalledWith({ cardId: 'c1', petName: '', breed: '', guardianName: '', phone: '' })
  })
  it('errors 와 duplicate 를 그대로 돌려준다', async () => {
    m.addCard.mockResolvedValueOnce({ errors: { phone: 'p' } }).mockResolvedValueOnce({ duplicate: 'c9' })
    expect(await addCardAction({}, fd(input))).toEqual({ errors: { phone: 'p' } })
    expect(await addCardAction({}, fd(input))).toEqual({ duplicate: 'c9' })
    expect(m.redirect).not.toHaveBeenCalled()
  })
  it('시트 오류는 안내하고 카드 ID 만 기록한다', async () => {
    m.addCard.mockRejectedValue(sheetErr())
    expect(await addCardAction({}, fd(input))).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', 'c1')
  })
  it('다른 예외는 던진다', async () => {
    m.addCard.mockRejectedValue(new Error('boom'))
    await expect(addCardAction({}, fd(input))).rejects.toThrow('boom')
    expect(errorSpy).not.toHaveBeenCalled()
  })
})

describe('resolveAction', () => {
  it('attach: 여러 cardId 를 모은다(문자열만)', async () => {
    m.resolveApplication.mockResolvedValue('ok')
    await expect(resolveAction({}, fd({ applyId: 'a1', type: 'attach', cardId: ['c1', 'c2'] }))).rejects.toThrow('REDIRECT:/admin/chart')
    expect(m.resolveApplication).toHaveBeenCalledWith('a1', { type: 'attach', cardIds: ['c1', 'c2'] })
  })
  it('new: 카드 칸을 읽는다', async () => {
    m.resolveApplication.mockResolvedValue('ok')
    const c = { cardId: 'c1', petName: '보리', breed: '푸들', guardianName: '김', phone: '010' }
    await expect(resolveAction({}, fd({ applyId: 'a1', type: 'new', ...c }))).rejects.toThrow('REDIRECT:/admin/chart')
    expect(m.resolveApplication).toHaveBeenCalledWith('a1', { type: 'new', card: c })
  })
  it('split: 1·2 접미 칸과 공통 칸을 읽는다', async () => {
    m.resolveApplication.mockResolvedValue('ok')
    const f = fd({ applyId: 'a1', type: 'split', cardId1: 'c1', petName1: '보리', breed1: '푸들', cardId2: 'c2', petName2: '콩이', breed2: '말티', guardianName: '김', phone: '010' })
    await expect(resolveAction({}, f)).rejects.toThrow('REDIRECT:/admin/chart')
    expect(m.resolveApplication).toHaveBeenCalledWith('a1', {
      type: 'split',
      cards: [
        { cardId: 'c1', petName: '보리', breed: '푸들', guardianName: '김', phone: '010' },
        { cardId: 'c2', petName: '콩이', breed: '말티', guardianName: '김', phone: '010' },
      ],
    })
  })
  it('exclude', async () => {
    m.resolveApplication.mockResolvedValue('ok')
    await expect(resolveAction({}, fd({ applyId: 'a1', type: 'exclude' }))).rejects.toThrow('REDIRECT:/admin/chart')
    expect(m.resolveApplication).toHaveBeenCalledWith('a1', { type: 'exclude' })
  })
  it('알 수 없는 type 은 규칙을 부르지 않는다', async () => {
    expect(await resolveAction({}, fd({ applyId: 'a1', type: 'zzz' }))).toEqual({ error: '다시 시도해 주세요.' })
    expect(m.resolveApplication).not.toHaveBeenCalled()
  })
  it('handled 는 ?handled=1 로 보낸다', async () => {
    m.resolveApplication.mockResolvedValue('handled')
    await expect(resolveAction({}, fd({ applyId: 'a1', type: 'exclude' }))).rejects.toThrow('REDIRECT:/admin/chart?handled=1')
  })
  it('not-found·errors·duplicate 대응', async () => {
    m.resolveApplication.mockResolvedValueOnce('not-found').mockResolvedValueOnce({ errors: { a: 'b' } }).mockResolvedValueOnce({ duplicate: 'c9' })
    const f = () => fd({ applyId: 'a1', type: 'exclude' })
    expect(await resolveAction({}, f())).toEqual({ error: '신청을 찾지 못했어요.' })
    expect(await resolveAction({}, f())).toEqual({ errors: { a: 'b' } })
    expect(await resolveAction({}, f())).toEqual({ duplicate: 'c9' })
  })
  it('시트 오류는 신청 ID 만 기록한다', async () => {
    m.resolveApplication.mockRejectedValue(sheetErr())
    expect(await resolveAction({}, fd({ applyId: 'a1', type: 'exclude' }))).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', 'a1')
  })
  it('다른 예외는 던진다', async () => {
    m.resolveApplication.mockRejectedValue(new Error('boom'))
    await expect(resolveAction({}, fd({ applyId: 'a1', type: 'exclude' }))).rejects.toThrow('boom')
  })
})

describe('addNoteAction', () => {
  const f = () => fd({ cardId: 'c1', noteId: 'n1', date: '2026-12-12', text: '메모' })
  it('성공이면 done', async () => {
    m.addNote.mockResolvedValue('ok')
    expect(await addNoteAction({}, f())).toEqual({ done: true })
    expect(m.addNote).toHaveBeenCalledWith('c1', 'n1', '2026-12-12', '메모')
  })
  it('not-found·errors', async () => {
    m.addNote.mockResolvedValueOnce('not-found').mockResolvedValueOnce({ errors: { text: 't' } })
    expect(await addNoteAction({}, f())).toEqual({ error: '카드를 찾지 못했어요.' })
    expect(await addNoteAction({}, f())).toEqual({ errors: { text: 't' } })
  })
  it('시트 오류는 카드 ID 만 기록한다', async () => {
    m.addNote.mockRejectedValue(sheetErr())
    expect(await addNoteAction({}, f())).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', 'c1')
  })
  it('다른 예외는 던진다', async () => {
    m.addNote.mockRejectedValue(new Error('boom'))
    await expect(addNoteAction({}, f())).rejects.toThrow('boom')
  })
})

describe.each([
  ['deleteNoteAction', () => deleteNoteAction('c1', 'n1'), m.deleteNote, ['c1', 'n1'], 'c1', 'not-found'],
  ['detachAction', () => detachAction('c1', 'a1'), m.detachApplication, ['c1', 'a1'], 'c1', 'not-attached'],
  ['restoreAction', () => restoreAction('a1'), m.restoreApplication, ['a1'], 'a1', 'not-excluded'],
] as const)('%s', (_n, call, rule, args, logId, miss) => {
  it('ok 와 이미 처리된 결과는 빈 상태다', async () => {
    rule.mockResolvedValueOnce('ok').mockResolvedValueOnce(miss)
    expect(await call()).toEqual({})
    expect(await call()).toEqual({})
    expect(rule).toHaveBeenCalledWith(...args)
  })
  it('시트 오류는 ID 만 기록한다', async () => {
    rule.mockRejectedValue(sheetErr())
    expect(await call()).toEqual({ error: SHEET_ERROR })
    expect(errorSpy).toHaveBeenCalledWith('시트 저장 실패', logId)
  })
  it('다른 예외는 던진다', async () => {
    rule.mockRejectedValue(new Error('boom'))
    await expect(call()).rejects.toThrow('boom')
  })
})
