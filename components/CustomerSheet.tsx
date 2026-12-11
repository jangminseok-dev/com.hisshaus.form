'use client'

import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useState, useTransition } from 'react'

import {
  addNoteAction,
  addVisitAction,
  cancelVisitAction,
  type ChartState,
  deleteNoteAction,
  editInfoAction,
  hideAction,
} from '../app/admin/chart/actions'
import type { Visit } from '../lib/chart'
import styles from './Admin.module.css'

const NOTE_MAX = 1000

/** 화면에 넘기는 손님 한 명(시트에서 읽은 값 그대로). */
export interface CustomerView {
  key: string
  phone: string
  guardianName: string
  petName: string
  breed: string
  edited: boolean
  visits: Visit[]
  count: number
  lastDate: string
  notes: { id: string; date: string; text: string }[]
  hidden: boolean
}

type Action = (prev: ChartState, form: FormData) => Promise<ChartState>

/**
 * 서버가 만든 ID 로 한 줄을 쓰는 폼(방문 추가·메모). 저장하면 화면을 새로 그려 새 ID 를 받고, 새 ID 가 오면 onSaved 로
 * 부모가 key 를 올려 칸을 비운다. 그 전까지 저장 단추는 잠긴다(옛 ID 로 다시 나가면 같은 줄로 여겨져 묻힌다).
 */
function useIdForm(action: Action, id: string, onSaved: () => void) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState<ChartState, FormData>(action, {})
  const sent = useRef('')
  useEffect(() => {
    if (state.done) router.refresh()
  }, [state, router])
  useEffect(() => {
    if (state.done && id !== sent.current) onSaved()
  }, [state, id, onSaved])
  return {
    state,
    formAction,
    busy: pending || Boolean(state.done),
    mark: () => {
      sent.current = id
    },
  }
}

function Problem({ state }: { state: ChartState }) {
  const text = state.error ?? state.errors?.form
  return text ? (
    <p className={styles.error} role="alert">
      {text}
    </p>
  ) : null
}

function VisitForm({ customerKey, visitId, today, onSaved }: { customerKey: string; visitId: string; today: string; onSaved: () => void }) {
  const f = useIdForm(addVisitAction, visitId, onSaved)
  const [date, setDate] = useState(today)
  return (
    <form className={styles.form} action={f.formAction} onSubmit={f.mark}>
      <input type="hidden" name="key" value={customerKey} />
      <input type="hidden" name="visitId" value={visitId} />
      <label className={styles.label} htmlFor="visit-date">
        방문 날짜
      </label>
      <input id="visit-date" className={styles.input} type="date" name="date" value={date} onChange={(e) => setDate(e.target.value)} />
      {f.state.errors?.date && <p className={styles.error}>{f.state.errors.date}</p>}
      <Problem state={f.state} />
      <button className={styles.secondary} type="submit" disabled={f.busy}>
        {f.busy ? '저장하는 중…' : '방문 추가'}
      </button>
    </form>
  )
}

function NoteForm({ customerKey, noteId, today, onSaved }: { customerKey: string; noteId: string; today: string; onSaved: () => void }) {
  const f = useIdForm(addNoteAction, noteId, onSaved)
  const [date, setDate] = useState(today)
  const [text, setText] = useState('')
  return (
    <form className={styles.form} action={f.formAction} onSubmit={f.mark}>
      <input type="hidden" name="key" value={customerKey} />
      <input type="hidden" name="noteId" value={noteId} />
      <label className={styles.label} htmlFor="note-text">
        메모
      </label>
      <textarea
        id="note-text"
        className={styles.input}
        name="text"
        rows={3}
        maxLength={NOTE_MAX}
        placeholder="예: 귀 만지는 걸 싫어해요"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {f.state.errors?.text && <p className={styles.error}>{f.state.errors.text}</p>}
      <label className={styles.label} htmlFor="note-date">
        메모 날짜
      </label>
      <input id="note-date" className={styles.input} type="date" name="date" value={date} onChange={(e) => setDate(e.target.value)} />
      {f.state.errors?.date && <p className={styles.error}>{f.state.errors.date}</p>}
      <Problem state={f.state} />
      <button className={styles.primary} type="submit" disabled={f.busy}>
        {f.busy ? '저장하는 중…' : '메모 저장'}
      </button>
    </form>
  )
}

/** 보호자 성함·반려견 이름·견종 고치기. 저장하면 새 값으로 다시 그려지며 칸이 새 값으로 바뀐다(부모가 값으로 key 를 준다). */
function InfoForm({ c }: { c: CustomerView }) {
  const router = useRouter()
  const [state, action, pending] = useActionState<ChartState, FormData>(editInfoAction, {})
  const [v, setV] = useState({ guardianName: c.guardianName, petName: c.petName, breed: c.breed })
  useEffect(() => {
    if (state.done) router.refresh()
  }, [state, router])
  const field = (k: keyof typeof v, id: string, label: string) => (
    <>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input id={id} className={styles.input} name={k} value={v[k]} onChange={(e) => setV((cur) => ({ ...cur, [k]: e.target.value }))} />
      {state.errors?.[k] && <p className={styles.error}>{state.errors[k]}</p>}
    </>
  )
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="key" value={c.key} />
      {!c.edited && <p className={styles.muted}>예약 신청서에서 저절로 채운 값이에요. 이상하게 적힌 곳만 고쳐 주세요.</p>}
      {field('guardianName', 'info-guardian', '보호자 성함')}
      {field('petName', 'info-pet', '반려견 이름')}
      {field('breed', 'info-breed', '견종')}
      <Problem state={state} />
      {state.done && !pending && (
        <p className={styles.muted} role="status">
          저장했어요
        </p>
      )}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? '저장하는 중…' : '정보 저장'}
      </button>
    </form>
  )
}

type Confirm = { kind: 'note'; id: string } | { kind: 'hide' }

/**
 * 손님 정보 팝업: 방문 기록(취소·되돌리기·방문 추가), 특징 메모, 정보 고치기, 숨기기. 휴대폰에서는 아래에서 올라오는 시트다.
 * 메모 지우기와 숨기기는 확인 팝업을 한 번 거친다.
 */
export function CustomerSheet({
  c,
  ids,
  today,
  onClose,
}: {
  c: CustomerView
  ids: { note: string; visit: string }
  today: string
  onClose: () => void
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState<Confirm | null>(null)
  const [savedVisits, setSavedVisits] = useState(0)
  const [savedNotes, setSavedNotes] = useState(0)
  const [pending, startTransition] = useTransition()

  function run(task: () => Promise<ChartState>, after?: () => void) {
    startTransition(async () => {
      const out = await task()
      setConfirming(null)
      setError(out.error ?? '')
      router.refresh()
      if (!out.error) after?.()
    })
  }

  return (
    <div className={styles.sheetBackdrop} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="손님 정보"
        onKeyDown={(e) => e.key === 'Escape' && !confirming && onClose()}
      >
        <div className={styles.sheetHead}>
          <h2 className={styles.title}>{c.breed ? `${c.petName} (${c.breed})` : c.petName}</h2>
          <button className={styles.small} type="button" onClick={onClose} autoFocus>
            닫기
          </button>
        </div>
        <div className={styles.lines}>
          <span>이름: {c.guardianName || '(이름 없음)'}</span>
          {c.phone && <span>연락처: {c.phone}</span>}
        </div>

        <section className={styles.form}>
          <h3 className={styles.heading}>방문 기록 ({c.count}번)</h3>
          {c.visits.length === 0 ? (
            <p className={styles.muted}>아직 방문 기록이 없어요.</p>
          ) : (
            <ul className={styles.list}>
              {c.visits.map((v) => (
                <li key={v.id} className={`${styles.item} ${styles.visit}`} data-visit={v.id}>
                  <span className={v.cancelled ? styles.cancelled : undefined}>
                    {v.date}
                    {v.manual && <span className={styles.tag}>직접 추가</span>}
                    {v.cancelled && <span className={styles.tag}>취소됨</span>}
                  </span>
                  <button
                    className={styles.small}
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => cancelVisitAction(c.key, v.id, !v.cancelled))}
                  >
                    {v.cancelled ? '되돌리기' : '취소'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.muted}>예약이 취소됐으면 &apos;취소&apos;를 눌러 주세요. 기록은 남고 횟수에서만 빠져요.</p>
          <VisitForm key={savedVisits} customerKey={c.key} visitId={ids.visit} today={today} onSaved={() => setSavedVisits((n) => n + 1)} />
        </section>

        <section className={styles.form}>
          <h3 className={styles.heading}>특징 메모</h3>
          <NoteForm key={savedNotes} customerKey={c.key} noteId={ids.note} today={today} onSaved={() => setSavedNotes((n) => n + 1)} />
          {c.notes.length === 0 ? (
            <p className={styles.muted}>아직 메모가 없어요.</p>
          ) : (
            <ul className={styles.list}>
              {c.notes.map((n) => (
                <li key={n.id} className={styles.item} data-note={n.id}>
                  <span className={styles.muted}>{n.date}</span>
                  <span className={styles.preWrap}>{n.text}</span>
                  <div className={styles.row}>
                    <button className={styles.small} type="button" onClick={() => setConfirming({ kind: 'note', id: n.id })}>
                      지우기
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <details className={styles.details}>
          <summary className={styles.heading}>정보 고치기</summary>
          <InfoForm key={`${c.guardianName}|${c.petName}|${c.breed}`} c={c} />
        </details>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button className={styles.secondary} type="button" onClick={() => setConfirming({ kind: 'hide' })}>
          이 손님 숨기기
        </button>
      </div>

      {confirming && (
        <div className={styles.backdrop} onKeyDown={(e) => e.key === 'Escape' && !pending && setConfirming(null)}>
          <div className={styles.dialog} role="alertdialog" aria-modal="true" aria-label={confirming.kind === 'note' ? '메모 지우기' : '손님 숨기기'}>
            <p>
              {confirming.kind === 'note'
                ? '이 메모를 지울까요? 지우면 화면에서 사라져요.'
                : "이 손님을 리스트에서 숨길까요? 맨 아래 '숨긴 손님'에서 다시 보이게 할 수 있어요."}
            </p>
            <button
              className={styles.primary}
              type="button"
              disabled={pending}
              onClick={() =>
                confirming.kind === 'note'
                  ? run(() => deleteNoteAction(c.key, confirming.id))
                  : run(() => hideAction(c.key, true), onClose)
              }
            >
              {confirming.kind === 'note' ? '지우기' : '숨기기'}
            </button>
            {/* 초점은 지우지 않는 쪽(닫기)에 둔다. */}
            <button className={styles.secondary} type="button" disabled={pending} onClick={() => setConfirming(null)} autoFocus>
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
