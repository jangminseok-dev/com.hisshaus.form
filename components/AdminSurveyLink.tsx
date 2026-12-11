'use client'

import { useActionState } from 'react'

import { type ActionState, createSurveyLinkAction } from '../app/admin/actions'
import styles from './Admin.module.css'
import { CopyLink } from './ConsentCreate'

/** 누를 때마다 새 신청 ID 의 검사지 링크를 만든다. 슬랙에 링크가 없는 손님(카카오톡으로만 예약)에게 보낸다. */
export function AdminSurveyLink() {
  const [state, action, pending] = useActionState<ActionState & { url?: string }, FormData>(createSurveyLinkAction, {})
  return (
    <form className={styles.form} action={action}>
      <div className={styles.action}>
        <button className={styles.secondary} type="submit" disabled={pending}>
          {pending ? '만드는 중…' : '새 검사지 링크 만들기'}
        </button>
        <p className={styles.muted}>교육미용 손님에게 카톡으로 보낼 검사지 링크를 만들어요.</p>
      </div>
      {state.url && (
        <>
          {/* 링크가 바뀌면 복사 결과를 비운다: 앞 링크의 '복사했어요' 를 보고 새 링크를 복사한 줄 알면 앞 링크를 다른 손님에게 보낸다. */}
          <CopyLink key={state.url} url={state.url} showField label="검사지 링크" />
          <p className={styles.muted}>보호자 한 분께만 보내 주세요. 제출하고 나면 다시 열 수 없어요.</p>
        </>
      )}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
    </form>
  )
}
