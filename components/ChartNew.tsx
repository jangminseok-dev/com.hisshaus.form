'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'

import { addCustomerAction, type ChartState } from '../app/admin/chart/actions'
import styles from './Admin.module.css'

function Field(p: {
  id: string
  label: string
  name: string
  value: string
  onChange: (v: string) => void
  error?: string
  type?: 'text' | 'tel' | 'date'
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
        type={p.type ?? 'text'}
        inputMode={p.type === 'tel' ? 'numeric' : undefined}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
      />
      {p.error && <p className={styles.error}>{p.error}</p>}
    </>
  )
}

type Values = { phone: string; guardianName: string; petName: string; breed: string; date: string }

/**
 * 손님 추가(카톡·전화로만 예약한 손님). 방문 ID 는 서버 화면이 만들어 넘긴다(두 번 눌러도 한 줄).
 * 칸은 제어 컴포넌트라 저장이 실패해도 적은 값이 남는다. 저장하면 리스트로 돌아간다.
 */
export function ChartNew({ visitId }: { visitId: string }) {
  const [state, action, pending] = useActionState<ChartState, FormData>(addCustomerAction, {})
  const [v, setV] = useState<Values>({ phone: '', guardianName: '', petName: '', breed: '', date: '' })
  const errors = state.errors ?? {}
  const set = (k: keyof Values) => (value: string) => setV((cur) => ({ ...cur, [k]: value }))

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>손님 추가</h1>
      <p className={styles.text}>카톡·전화로만 예약한 손님을 리스트에 넣어요. 홈페이지로 예약한 손님은 저절로 들어가요.</p>
      <form className={styles.form} action={action}>
        <input type="hidden" name="visitId" value={visitId} />
        <Field id="n-phone" label="연락처" name="phone" value={v.phone} onChange={set('phone')} error={errors.phone} type="tel" />
        <Field id="n-guardian" label="보호자 성함" name="guardianName" value={v.guardianName} onChange={set('guardianName')} error={errors.guardianName} />
        <Field id="n-pet" label="반려견 이름" name="petName" value={v.petName} onChange={set('petName')} error={errors.petName} />
        <Field id="n-breed" label="견종 (선택)" name="breed" value={v.breed} onChange={set('breed')} error={errors.breed} />
        <Field id="n-date" label="방문 날짜 (선택)" name="date" value={v.date} onChange={set('date')} error={errors.date} type="date" />
        {(state.error || errors.form) && (
          <p className={styles.error} role="alert">
            {state.error ?? errors.form}
          </p>
        )}
        <button className={styles.primary} type="submit" disabled={pending}>
          {pending ? '저장하는 중…' : '저장'}
        </button>
        <Link className={styles.secondary} href="/admin/chart">
          돌아가기
        </Link>
      </form>
    </div>
  )
}
