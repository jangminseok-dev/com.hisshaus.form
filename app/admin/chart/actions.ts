'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { requireAdmin } from '../../../lib/admin-guard'
import {
  addCustomer,
  addNote,
  addVisit,
  deleteNote,
  editInfo,
  setHidden,
  setVisitCancelled,
} from '../../../lib/chart-admin'
import { isSubmissionId } from '../../../lib/id'

export type ChartState = { error?: string; errors?: Record<string, string>; done?: boolean }

const SHEET_WRITE_ERROR = '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
const NOT_FOUND = '손님을 찾지 못했어요. 새로고침해 주세요.'

const isSheetError = (e: unknown) => e instanceof Error && e.message === 'sheets'

// 규칙 모듈이 .trim() 을 부르므로 모든 칸은 문자열이어야 한다(문자열이 아니면 빈 문자열).
const str = (form: FormData, key: string) => {
  const v = form.get(key)
  return typeof v === 'string' ? v : ''
}

/**
 * 시트 오류만 안내한다. 그 밖의 예외는 던진다. 로그에는 기록 ID 하나만 남긴다 — ID 모양이 아니면(브라우저가 보낸 아무 값) 'chart'.
 * 규칙이 끝나면 차트 화면을 새로 그리게 한다: 저장하는 사이 팝업을 닫아 화면이 router.refresh() 를 못 불러도 새 메모·방문 ID 를 받는다.
 */
async function guarded(id: string, run: () => Promise<ChartState>): Promise<ChartState> {
  let out: ChartState
  try {
    out = await run()
  } catch (e) {
    if (!isSheetError(e)) throw e
    console.error('시트 저장 실패', isSubmissionId(id) ? id : 'chart')
    return { error: SHEET_WRITE_ERROR }
  }
  revalidatePath('/admin/chart')
  return out
}

/** 폼 액션의 결과를 화면 상태로. */
const toState = (r: 'ok' | 'not-found' | { errors: Record<string, string> }): ChartState =>
  r === 'ok' ? { done: true } : r === 'not-found' ? { error: NOT_FOUND } : r

export async function addCustomerAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const input = {
    phone: str(form, 'phone'),
    guardianName: str(form, 'guardianName'),
    petName: str(form, 'petName'),
    breed: str(form, 'breed'),
    date: str(form, 'date'),
    visitId: str(form, 'visitId'),
  }
  const out = await guarded(input.visitId, async () => toState(await addCustomer(input)))
  // redirect 는 던지는 함수라 try 밖에서 부른다.
  if (out.done) redirect('/admin/chart')
  return out
}

export async function editInfoAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const info = { guardianName: str(form, 'guardianName'), petName: str(form, 'petName'), breed: str(form, 'breed') }
  return guarded('chart', async () => toState(await editInfo(str(form, 'key'), info)))
}

export async function addVisitAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const visitId = str(form, 'visitId')
  return guarded(visitId, async () => toState(await addVisit(str(form, 'key'), visitId, str(form, 'date'))))
}

export async function addNoteAction(_prev: ChartState, form: FormData): Promise<ChartState> {
  await requireAdmin()
  const noteId = str(form, 'noteId')
  return guarded(noteId, async () => toState(await addNote(str(form, 'key'), noteId, str(form, 'date'), str(form, 'text'))))
}

// 아래 셋은 'not-found'(두 기기·두 번 누르기로 이미 처리된 경우)도 빈 상태를 돌려준다(화면이 새로 고쳐진다).
export async function cancelVisitAction(key: string, visitId: string, cancelled: boolean): Promise<ChartState> {
  await requireAdmin()
  if (typeof cancelled !== 'boolean') return {}
  return guarded(visitId, async () => {
    await setVisitCancelled(key, visitId, cancelled)
    return {}
  })
}

export async function deleteNoteAction(key: string, noteId: string): Promise<ChartState> {
  await requireAdmin()
  return guarded(noteId, async () => {
    await deleteNote(key, noteId)
    return {}
  })
}

export async function hideAction(key: string, hidden: boolean): Promise<ChartState> {
  await requireAdmin()
  if (typeof hidden !== 'boolean') return {}
  return guarded('chart', async () => {
    await setHidden(key, hidden)
    return {}
  })
}
