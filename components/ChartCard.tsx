'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useState, useTransition } from 'react'

import { addNoteAction, type ChartState, deleteNoteAction, detachAction } from '../app/admin/chart/actions'
import { type Note, petTitle } from '../lib/chart'
import styles from './Admin.module.css'

const NOTE_MAX = 1000

export interface CardView {
  id: string
  petName: string
  breed: string
  guardianName: string
  phone: string
  notes: Note[]
  applications: { applyId: string; receivedAt: string; petName: string }[]
}

/**
 * 메모 쓰기. 메모 ID 는 서버 화면이 만들어 넘긴다(두 번 눌러도 한 줄). 저장하면 화면을 새로 그려 새 메모 ID 를 받고,
 * 새 ID 가 오면 onSaved 로 부모가 key(저장에 성공한 횟수)를 올려 칸이 비워진다. 다른 메모 지우기·신청 떼기로 화면이 새로 그려져도
 * 메모 ID 만 숨은 칸에서 바뀌고 적던 글은 남는다. 칸은 제어 컴포넌트라 저장이 실패해도 적은 글이 남는다.
 */
function NoteForm({ cardId, noteId, today, onSaved }: { cardId: string; noteId: string; today: string; onSaved: () => void }) {
  const router = useRouter()
  const [state, action, pending] = useActionState<ChartState, FormData>(addNoteAction, {})
  const [date, setDate] = useState(today)
  const [text, setText] = useState('')
  const sent = useRef('')
  const errors = state.errors ?? {}

  useEffect(() => {
    if (state.done) router.refresh()
  }, [state, router])

  // 저장한 메모 ID 와 다른 새 ID 가 와야 칸을 비운다(그 전에 비우면 둘째 메모가 옛 ID 로 나가 묻힌다).
  useEffect(() => {
    if (state.done && noteId !== sent.current) onSaved()
  }, [state, noteId, onSaved])

  return (
    <form
      className={styles.form}
      action={action}
      onSubmit={() => {
        sent.current = noteId
      }}
    >
      <input type="hidden" name="cardId" value={cardId} />
      <input type="hidden" name="noteId" value={noteId} />
      <label className={styles.label} htmlFor="note-date">
        날짜
      </label>
      <input
        id="note-date"
        className={styles.input}
        type="date"
        name="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      {errors.date && <p className={styles.error}>{errors.date}</p>}
      <label className={styles.label} htmlFor="note-text">
        메모
      </label>
      <textarea
        id="note-text"
        className={styles.input}
        name="text"
        rows={3}
        maxLength={NOTE_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {errors.text && <p className={styles.error}>{errors.text}</p>}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <button className={styles.primary} type="submit" disabled={pending || state.done}>
        {pending ? '저장하는 중…' : '저장'}
      </button>
    </form>
  )
}

type Confirm = { kind: 'note'; id: string } | { kind: 'apply'; id: string }

/** 반려견 카드 한 장: 보호자, 같은 보호자의 다른 반려견, 메모 쓰기·목록·지우기, 신청 기록과 떼기. */
export function ChartCard({
  card,
  siblings,
  noteId,
  today,
}: {
  card: CardView
  siblings: { id: string; petName: string }[]
  noteId: string
  today: string
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState<Confirm | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(0)
  const [pending, startTransition] = useTransition()

  function run(c: Confirm) {
    startTransition(async () => {
      const out = c.kind === 'note' ? await deleteNoteAction(card.id, c.id) : await detachAction(card.id, c.id)
      setConfirming(null)
      setError(out.error ?? '')
      router.refresh()
    })
  }

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>{petTitle(card.petName, card.breed)}</h1>
      <p className={styles.text}>보호자 {[card.guardianName, card.phone].filter(Boolean).join(' · ')}</p>
      {siblings.length > 0 && (
        <p className={styles.text}>
          같은 보호자:{' '}
          {siblings.map((s, i) => (
            <span key={s.id}>
              {i > 0 && ', '}
              <Link href={`/admin/chart/${s.id}`}>{s.petName} →</Link>
            </span>
          ))}
        </p>
      )}

      <NoteForm key={saved} cardId={card.id} noteId={noteId} today={today} onSaved={() => setSaved((n) => n + 1)} />

      <section className={styles.section}>
        <h2 className={styles.heading}>메모</h2>
        {card.notes.length === 0 ? (
          <p className={styles.muted}>아직 메모가 없어요.</p>
        ) : (
          <ul className={styles.list}>
            {card.notes.map((n) => (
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

      <section className={styles.section}>
        <h2 className={styles.heading}>신청 기록</h2>
        {card.applications.length === 0 ? (
          <p className={styles.muted}>붙은 신청이 없어요.</p>
        ) : (
          <ul className={styles.list}>
            {card.applications.map((a) => (
              <li key={a.applyId} className={styles.item} data-application={a.applyId}>
                <span>
                  {a.receivedAt.slice(0, 10)} 접수 · {a.petName}
                </span>
                <div className={styles.row}>
                  <button className={styles.small} type="button" onClick={() => setConfirming({ kind: 'apply', id: a.applyId })}>
                    떼기
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.section}>
        <Link className={styles.secondary} href="/admin/chart">
          손님 차트로
        </Link>
      </div>

      {confirming && (
        <div className={styles.backdrop}>
          <div
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-label={confirming.kind === 'note' ? '메모 지우기' : '신청 떼기'}
          >
            <p>
              {confirming.kind === 'note'
                ? '이 메모를 지울까요? 지우면 되돌릴 수 없어요.'
                : '이 신청을 이 카드에서 뗄까요?'}
            </p>
            <button className={styles.primary} type="button" disabled={pending} onClick={() => run(confirming)}>
              {confirming.kind === 'note' ? '지우기' : '떼기'}
            </button>
            <button className={styles.secondary} type="button" disabled={pending} onClick={() => setConfirming(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
