'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { hideAction } from '../app/admin/chart/actions'
import styles from './Admin.module.css'
import { type CustomerView, CustomerSheet } from './CustomerSheet'
import { SearchField } from './SearchField'

/** 시트를 못 읽은 차트 화면. */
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

/** 손님 한 명을 '이름: … / 반려견 이름: … / 견종: … / 연락처: … / 최근 방문: …' 줄로. */
function CustomerLines({ c }: { c: CustomerView }) {
  return (
    <span className={styles.lines}>
      <span>이름: {c.guardianName || '(이름 없음)'}</span>
      <span>반려견 이름: {c.petName}</span>
      {c.breed && <span>견종: {c.breed}</span>}
      {c.phone && <span>연락처: {c.phone}</span>}
      {c.lastDate && <span>최근 방문: {c.lastDate}</span>}
    </span>
  )
}

/**
 * 손님 차트: 연락처로 묶은 손님 리스트. 줄을 누르면 주소가 바뀌지 않는 팝업 '손님 정보' 가 열린다(연락처가 주소에 남지 않게).
 * 저장하면 화면을 새로 그려도 팝업은 같은 손님을 새 값으로 보인다. 숨긴 손님은 맨 아래 접힌 목록에 있다.
 */
export function ChartHome({
  customers,
  ids,
  today,
}: {
  customers: CustomerView[]
  ids: { note: string; visit: string }
  today: string
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const shown = customers.filter((c) => !c.hidden)
  const hidden = customers.filter((c) => c.hidden)
  const open = shown.find((c) => c.key === openKey) ?? null

  // 보호자 성함·반려견 이름은 글자로, 연락처는 숫자만 견준다.
  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const hit = (c: CustomerView) =>
    !q ||
    [c.guardianName, c.petName].some((n) => n.toLowerCase().includes(q)) ||
    (digits !== '' && c.phone.replace(/\D/g, '').includes(digits))
  const found = shown.filter(hit)

  function unhide(key: string) {
    startTransition(async () => {
      const out = await hideAction(key, false)
      setError(out.error ?? '')
      router.refresh()
    })
  }

  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>손님 차트</h1>
      <p className={styles.text}>홈페이지 예약은 연락처가 같으면 한 손님으로 모여요. 손님을 누르면 방문 날짜와 메모를 볼 수 있어요.</p>
      <div className={styles.form}>
        <SearchField id="chart-search" label="이름·전화번호로 검색" placeholder="예: 홍길동, 5678" value={query} onChange={setQuery} />
        <div className={styles.action}>
          <Link className={styles.secondary} href="/admin/chart/new">
            + 손님 추가
          </Link>
          <p className={styles.muted}>카톡·전화로만 예약한 손님은 여기서 넣어요.</p>
        </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.heading}>손님 리스트 ({shown.length})</h2>
        {found.length === 0 ? (
          <p className={styles.muted}>
            {shown.length === 0 ? '아직 손님이 없어요.' : "검색 결과가 없어요. 처음 오신 손님이면 '손님 추가'로 넣어 주세요."}
          </p>
        ) : (
          <ul className={styles.list}>
            {found.map((c) => (
              <li key={c.key} data-customer={c.key}>
                <button className={`${styles.item} ${styles.customer}`} type="button" onClick={() => setOpenKey(c.key)}>
                  <CustomerLines c={c} />
                  <span className={styles.count}>방문 {c.count}번</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hidden.length > 0 && (
        <details className={`${styles.details} ${styles.section}`}>
          <summary className={styles.heading}>숨긴 손님 ({hidden.length})</summary>
          <ul className={styles.list}>
            {hidden.map((c) => (
              <li key={c.key} className={styles.item} data-hidden-customer={c.key}>
                <CustomerLines c={c} />
                <div className={styles.row}>
                  <button className={styles.small} type="button" disabled={pending} onClick={() => unhide(c.key)}>
                    다시 보이기
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </details>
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

      {open && <CustomerSheet key={open.key} c={open} ids={ids} today={today} onClose={() => setOpenKey(null)} />}
    </div>
  )
}
