'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'

import { addCardAction, type ChartState, resolveAction } from '../app/admin/chart/actions'
import type { Applicant } from '../lib/applicants'
import styles from './Admin.module.css'
import { SearchField } from './SearchField'

/** 붙이기에서 고를 카드 한 장. same 은 신청과 같은 전화번호. */
export interface CardOption {
  id: string
  label: string
  phone: string
  same: boolean
}

type Kind = 'attach' | 'new' | 'split' | 'exclude'

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'attach', label: '기존 카드에 붙이기' },
  { kind: 'new', label: '새 카드 만들기' },
  { kind: 'split', label: '두 마리로 나누기' },
  { kind: 'exclude', label: '차트에 올리지 않기' },
]

function Field(p: {
  id: string
  label: string
  name: string
  value: string
  onChange: (v: string) => void
  error?: string
  tel?: boolean
}) {
  return (
    <>
      <label className={styles.label} htmlFor={p.id}>
        {p.label}
      </label>
      <input
        id={p.id}
        className={styles.input}
        name={p.name}
        type={p.tel ? 'tel' : 'text'}
        inputMode={p.tel ? 'numeric' : undefined}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
      />
      {p.error && <p className={styles.error}>{p.error}</p>}
    </>
  )
}

/** 저장 실패·같은 카드 안내·저장 버튼·돌아가기. 두 폼이 같이 쓴다. */
function Footer({ state, pending }: { state: ChartState; pending: boolean }) {
  return (
    <>
      {state.duplicate && (
        <p className={styles.error} role="alert">
          이미 같은 이름·연락처의 카드가 있어요.{' '}
          <Link href={`/admin/chart/${state.duplicate}`}>그 카드 보기</Link>
        </p>
      )}
      {(state.error || state.errors?.form || state.errors?.form2) && (
        <p className={styles.error} role="alert">
          {state.error ?? state.errors?.form ?? state.errors?.form2}
        </p>
      )}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? '저장하는 중…' : '저장'}
      </button>
      <Link className={styles.secondary} href="/admin/chart">
        돌아가기
      </Link>
    </>
  )
}

type Values = { petName: string; breed: string; guardianName: string; phone: string; petName2: string; breed2: string }

/**
 * 차트에 추가. applicant 가 없으면 직접 추가(카톡·전화 손님), 있으면 새로 온 신청을 차트에 올리기(네 동작 중 하나).
 * 카드 ID 두 개는 서버 화면이 만들어 넘긴다(새 카드는 첫째, 두 마리로 나누기는 둘 다). 칸은 제어 컴포넌트라 저장이 실패해도 남는다.
 */
export function ChartNew({ applicant, cards, ids }: { applicant: Applicant | null; cards: CardOption[]; ids: [string, string] }) {
  const [state, action, pending] = useActionState<ChartState, FormData>(applicant ? resolveAction : addCardAction, {})
  const [kind, setKind] = useState<Kind | null>(null)
  const [v, setV] = useState<Values>({
    petName: applicant?.petName ?? '',
    breed: applicant?.breed ?? '',
    guardianName: applicant?.guardianName ?? '',
    phone: applicant?.phone ?? '',
    petName2: '',
    breed2: '',
  })
  const [checked, setChecked] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const errors = state.errors ?? {}
  const set = (k: keyof Values) => (value: string) => setV((cur) => ({ ...cur, [k]: value }))
  const split = kind === 'split'

  const owner = (
    <>
      <Field id="c-guardian" label="보호자 성함" name="guardianName" value={v.guardianName} onChange={set('guardianName')} error={errors.guardianName} />
      <Field id="c-phone" label="전화번호" name="phone" value={v.phone} onChange={set('phone')} error={errors.phone ?? errors.phone2} tel />
    </>
  )
  const pet = (n: '' | '1') => (
    <>
      <Field id="c-pet" label={split ? '첫째 반려견 이름' : '반려견 이름'} name={`petName${n}`} value={v.petName} onChange={set('petName')} error={errors.petName} />
      <Field id="c-breed" label={split ? '첫째 견종' : '견종'} name={`breed${n}`} value={v.breed} onChange={set('breed')} error={errors.breed} />
    </>
  )

  if (!applicant) {
    return (
      <div className={styles.screen}>
        <h1 className={styles.title}>차트에 추가</h1>
        <p className={styles.text}>카카오톡·전화로 예약한 손님의 카드를 만들어요. 반려견 이름과 전화번호는 꼭 적어 주세요.</p>
        <form className={styles.form} action={action}>
          <input type="hidden" name="cardId" value={ids[0]} />
          {pet('')}
          {owner}
          <Footer state={state} pending={pending} />
        </form>
      </div>
    )
  }

  // 다른 카드는 이름·보호자로 찾거나 전화번호 숫자로 찾는다.
  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const hit = (c: CardOption) =>
    q !== '' && (c.label.toLowerCase().includes(q) || (digits !== '' && c.phone.replace(/\D/g, '').includes(digits)))
  const toggle = (id: string) => setChecked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  const same = cards.filter((c) => c.same)
  const others = cards.filter((c) => !c.same && (checked.includes(c.id) || hit(c)))
  const box = (c: CardOption) => (
    <li key={c.id} className={styles.item}>
      <label className={styles.row}>
        <input type="checkbox" checked={checked.includes(c.id)} onChange={() => toggle(c.id)} />
        <span>{c.label}</span>
      </label>
    </li>
  )

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>차트에 올리기</h1>
      <p className={styles.text}>이 신청을 어느 반려견 카드에 넣을지 골라 주세요.</p>
      <ul className={styles.list}>
        <li className={styles.item}>
          <span>날짜: {applicant.receivedAt.slice(0, 10)}</span>
          <span>이름: {applicant.guardianName || '(이름 없음)'}</span>
          <span>반려견 이름: {applicant.petName}</span>
          {applicant.breed && <span>견종: {applicant.breed}</span>}
          {applicant.phone && <span>연락처: {applicant.phone}</span>}
        </li>
      </ul>
      <div className={`${styles.chips} ${styles.section}`} role="group" aria-label="정하는 방법">
        {KINDS.map((k) => (
          <button key={k.kind} type="button" className={styles.chip} aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}>
            {k.label}
          </button>
        ))}
      </div>

      {kind && (
        <form className={`${styles.form} ${styles.section}`} action={action}>
          <input type="hidden" name="applyId" value={applicant.applyId} />
          <input type="hidden" name="type" value={kind} />
          {kind === 'attach' && (
            <>
              {checked.map((id) => (
                <input key={id} type="hidden" name="cardId" value={id} />
              ))}
              {same.length > 0 && (
                <>
                  <h2 className={styles.heading}>같은 전화번호의 카드</h2>
                  <ul className={styles.list}>{same.map(box)}</ul>
                </>
              )}
              <SearchField id="c-search" label="다른 카드 찾기" placeholder="예: 홍길동, 5678" value={query} onChange={setQuery} />
              {others.length > 0 && <ul className={styles.list}>{others.map(box)}</ul>}
              {errors.cardIds && <p className={styles.error}>{errors.cardIds}</p>}
            </>
          )}
          {kind === 'new' && (
            <>
              <input type="hidden" name="cardId" value={ids[0]} />
              {pet('')}
              {owner}
            </>
          )}
          {kind === 'split' && (
            <>
              <input type="hidden" name="cardId1" value={ids[0]} />
              <input type="hidden" name="cardId2" value={ids[1]} />
              {pet('1')}
              <Field id="c-pet2" label="둘째 반려견 이름" name="petName2" value={v.petName2} onChange={set('petName2')} error={errors.petName2} />
              <Field id="c-breed2" label="둘째 견종" name="breed2" value={v.breed2} onChange={set('breed2')} error={errors.breed2} />
              {owner}
            </>
          )}
          {kind === 'exclude' && (
            <p className={styles.text}>이 신청은 차트에 올리지 않아요. 나중에 손님 차트 맨 아래 &apos;올리지 않은 신청&apos; 에서 다시 올릴 수 있어요.</p>
          )}
          <Footer state={state} pending={pending} />
        </form>
      )}
    </div>
  )
}
