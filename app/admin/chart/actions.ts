'use server'

import { redirect } from 'next/navigation'

import { requireAdmin } from '../../../lib/admin-guard'
import {
  addCard,
  addNote,
  deleteNote,
  detachApplication,
  resolveApplication,
  restoreApplication,
  type CardInput,
  type Resolve,
} from '../../../lib/chart-admin'

export type ChartState = { error?: string; errors?: Record<string, string>; duplicate?: string; done?: boolean }

const SHEET_WRITE_ERROR = '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'

const isSheetError = (e: unknown) => e instanceof Error && e.message === 'sheets'

// 규칙 모듈이 .trim() 을 부르므로 모든 칸은 문자열이어야 한다(문자열이 아니면 빈 문자열).
const str = (form: FormData, key: string) => {
  const v = form.get(key)
  return typeof v === 'string' ? v : ''
}

const cardOf = (form: FormData, suffix = ''): CardInput => ({
  cardId: str(form, `cardId${suffix}`),
  petName: str(form, `petName${suffix}`),
  breed: str(form, `breed${suffix}`),
  guardianName: str(form, 'guardianName'),
  phone: str(form, 'phone'),
})

/** 시트 오류만 안내한다. 그 밖의 예외는 던진다. 로그에는 ID 하나만 남긴다. */
async function guarded(id: string, run: () => Promise<ChartState>): Promise<ChartState> {
  try {
    return await run()
  } catch (e) {
    if (!isSheetError(e)) throw e
    console.error('시트 저장 실패', id)
    return { error: SHEET_WRITE_ERROR }
  }
}

export async function addCardAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const card = cardOf(form)
  const out = await guarded(card.cardId, async () => {
    const r = await addCard(card)
    if (r === 'ok') return { done: true }
    return r
  })
  // redirect 는 던지는 함수라 try 밖에서 부른다.
  if (out.done) redirect('/admin/chart/' + card.cardId)
  return out
}

export async function resolveAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const applyId = str(form, 'applyId')
  const type = str(form, 'type')
  let resolve: Resolve
  if (type === 'attach') {
    resolve = { type, cardIds: form.getAll('cardId').filter((v): v is string => typeof v === 'string') }
  } else if (type === 'new') {
    resolve = { type, card: cardOf(form) }
  } else if (type === 'split') {
    resolve = { type, cards: [cardOf(form, '1'), cardOf(form, '2')] }
  } else if (type === 'exclude') {
    resolve = { type }
  } else {
    return { error: '다시 시도해 주세요.' }
  }
  let handled = false
  const out = await guarded(applyId, async () => {
    const r = await resolveApplication(applyId, resolve)
    if (r === 'not-found') return { error: '신청을 찾지 못했어요.' }
    if (r === 'handled') handled = true
    if (r === 'ok' || r === 'handled') return { done: true }
    return r
  })
  if (out.done) redirect(handled ? '/admin/chart?handled=1' : '/admin/chart')
  return out
}

export async function addNoteAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const cardId = str(form, 'cardId')
  return guarded(cardId, async () => {
    const r = await addNote(cardId, str(form, 'noteId'), str(form, 'date'), str(form, 'text'))
    if (r === 'ok') return { done: true }
    if (r === 'not-found') return { error: '카드를 찾지 못했어요.' }
    return r
  })
}

// 아래 셋은 'ok' 가 아닌 결과('not-found'·'not-attached'·'not-excluded')도 이미 처리된 것으로 보고 빈 상태를 돌려준다(화면이 새로 고쳐진다).
export async function deleteNoteAction(cardId: string, noteId: string): Promise<ChartState> {
  await requireAdmin()
  return guarded(cardId, async () => {
    await deleteNote(cardId, noteId)
    return {}
  })
}

export async function detachAction(cardId: string, applyId: string): Promise<ChartState> {
  await requireAdmin()
  return guarded(cardId, async () => {
    await detachApplication(cardId, applyId)
    return {}
  })
}

export async function restoreAction(applyId: string): Promise<ChartState> {
  await requireAdmin()
  return guarded(applyId, async () => {
    await restoreApplication(applyId)
    return {}
  })
}
