'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { restoreAction } from '../app/admin/chart/actions'
import type { Applicant } from '../lib/applicants'
import { petTitle } from '../lib/chart'
import styles from './Admin.module.css'
import { SearchField } from './SearchField'

/** 목록 한 줄에 보이는 카드 값. memo 는 최근 메모 앞 40자. */
export interface CardRow {
  id: string
  petName: string
  breed: string
  guardianName: string
  phone: string
  lastActive: string
  memo: string
}

/** 시트를 못 읽은 차트 화면. 세 화면이 같이 쓴다. */
export function ChartSheetError({ title }: { title: string }) {
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.muted}>구글 시트를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
      <div className={styles.section}>
        <Link className={styles.secondary} href="/admin">
          관리자 화면으로
        </Link>
      </div>
    </div>
  )
}

/** 'YYYY-MM-DD…' → 'MM/DD' */
const monthDay = (s: string) => s.slice(5, 10).replace('-', '/')

/** 신청 한 건을 '날짜: … / 이름: … / 반려견 이름: … / 연락처: …' 줄로. 반려견 이름은 보호자가 적은 그대로. */
function ApplicantLines({ a }: { a: Applicant }) {
  return (
    <>
      <span>날짜: {monthDay(a.receivedAt)}</span>
      <span>이름: {a.guardianName || '(이름 없음)'}</span>
      <span>반려견 이름: {a.petName}</span>
      {a.phone && <span>연락처: {a.phone}</span>}
    </>
  )
}

/** 손님 차트 목록: 검색, 새로 온 신청, 반려견 카드, 올리지 않은 신청. */
export function ChartHome({
  inbox,
  cards,
  excluded,
  handled,
}: {
  inbox: Applicant[]
  cards: CardRow[]
  excluded: Applicant[]
  handled: boolean
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // 보호자 성함·반려견 이름은 글자로, 전화번호는 숫자만 견준다.
  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const hit = (names: string[], phone: string) =>
    !q || names.some((n) => n.toLowerCase().includes(q)) || (digits !== '' && phone.replace(/\D/g, '').includes(digits))
  const shownInbox = inbox.filter((a) => hit([a.guardianName, a.petName], a.phone))
  const shownCards = cards.filter((c) => hit([c.guardianName, c.petName], c.phone))

  function restore(applyId: string) {
    startTransition(async () => {
      const out = await restoreAction(applyId)
      setError(out.error ?? '')
      router.refresh()
    })
  }

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>손님 차트</h1>
      <p className={styles.text}>강아지마다 카드 한 장에 예약 기록과 메모를 모아 둬요. 다시 예약하면 지난 특이사항을 바로 볼 수 있어요.</p>
      {handled && (
        <p className={styles.muted} role="status">
          이미 정리된 신청이에요
        </p>
      )}
      <div className={styles.form}>
        <SearchField id="chart-search" label="이름·전화번호로 검색" placeholder="예: 홍길동, 5678" value={query} onChange={setQuery} />
        <div className={styles.action}>
          <Link className={styles.secondary} href="/admin/chart/new">
            + 직접 추가
          </Link>
          <p className={styles.muted}>카톡·전화로만 예약한 손님은 여기서 카드를 만들어요.</p>
        </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.heading}>새로 온 신청 ({inbox.length})</h2>
        <p className={styles.muted}>홈페이지로 들어온 예약 중 아직 카드에 넣지 않은 신청이에요.</p>
        {inbox.length > 0 && shownInbox.length === 0 && <p className={styles.muted}>검색 결과가 없어요.</p>}
        {shownInbox.length > 0 && (
          <ul className={styles.list}>
            {shownInbox.map((a) => (
              <li key={a.applyId} className={styles.item} data-inbox={a.applyId}>
                <ApplicantLines a={a} />
                <div className={styles.row}>
                  <Link className={styles.small} href={`/admin/chart/new?apply=${a.applyId}`}>
                    차트에 올리기
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>반려견 카드</h2>
        <p className={styles.muted}>카드를 누르면 지난 예약과 메모를 볼 수 있어요.</p>
        {shownCards.length === 0 ? (
          <p className={styles.muted}>{cards.length === 0 ? '아직 카드가 없어요.' : "검색 결과가 없어요. 처음 오신 손님이면 '직접 추가'로 카드를 만들어 주세요."}</p>
        ) : (
          <ul className={styles.list}>
            {shownCards.map((c) => (
              <li key={c.id} data-card={c.id}>
                <Link className={styles.item} href={`/admin/chart/${c.id}`}>
                  <span className={styles.itemTitle}>
                    {[petTitle(c.petName, c.breed), c.guardianName, c.phone].filter(Boolean).join(' · ')}
                  </span>
                  <span className={styles.muted}>
                    최근 기록 {monthDay(c.lastActive)}
                    {c.memo && ` · "${c.memo}"`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {excluded.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.heading}>올리지 않은 신청</h2>
          <p className={styles.muted}>차트에 넣지 않기로 한 신청이에요. 잘못 골랐으면 '다시 올리기'를 눌러 주세요.</p>
          <ul className={styles.list}>
            {excluded.map((a) => (
              <li key={a.applyId} className={styles.item} data-excluded={a.applyId}>
                <ApplicantLines a={a} />
                <div className={styles.row}>
                  <button className={styles.small} type="button" disabled={pending} onClick={() => restore(a.applyId)}>
                    다시 올리기
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.section}>
        <Link className={styles.secondary} href="/admin">
          관리자 화면으로
        </Link>
      </div>
    </div>
  )
}
