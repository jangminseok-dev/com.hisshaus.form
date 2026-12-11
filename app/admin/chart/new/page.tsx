import type { Metadata } from 'next'
import Link from 'next/link'

import styles from '../../../../components/Admin.module.css'
import { ChartSheetError } from '../../../../components/ChartHome'
import { type CardOption, ChartNew } from '../../../../components/ChartNew'
import { requireAdmin } from '../../../../lib/admin-guard'
import { type Chart, petTitle, phoneKey } from '../../../../lib/chart'
import { loadChart } from '../../../../lib/chart-admin'
import { isSubmissionId, newSubmissionId } from '../../../../lib/id'

export const metadata: Metadata = { title: '차트에 추가' }
export const dynamic = 'force-dynamic'

/** 서로 다른 새 카드 ID 두 개(두 마리로 나누기가 둘 다 쓴다). */
function twoIds(): [string, string] {
  const a = newSubmissionId()
  let b = newSubmissionId()
  while (b === a) b = newSubmissionId()
  return [a, b]
}

function Notice({ text }: { text: string }) {
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>차트에 추가</h1>
      <p className={styles.muted}>{text}</p>
      <div className={styles.section}>
        <Link className={styles.secondary} href="/admin/chart">
          손님 차트로
        </Link>
      </div>
    </div>
  )
}

// ?apply= 가 없으면 직접 추가, 있으면 그 신청을 정한다(아직 '새로 온 신청' 일 때만).
export default async function Page({ searchParams }: { searchParams: Promise<{ apply?: string | string[] }> }) {
  await requireAdmin()
  const { apply } = await searchParams
  const applyId = Array.isArray(apply) ? apply[0] : apply
  if (applyId === undefined) return <ChartNew applicant={null} cards={[]} ids={twoIds()} />
  if (!isSubmissionId(applyId)) return <Notice text="신청을 찾지 못했어요." />

  let chart: Chart | null = null
  try {
    chart = await loadChart()
  } catch {
    // 시트를 못 읽으면 아래 안내만 보인다.
  }
  if (!chart) return <ChartSheetError title="차트에 추가" />
  const applicant = chart.inbox.find((a) => a.applyId === applyId)
  if (!applicant) {
    const handled = chart.cardsOf.has(applyId) || chart.excluded.some((a) => a.applyId === applyId)
    return <Notice text={handled ? '이미 정리된 신청이에요.' : '신청을 찾지 못했어요.'} />
  }
  const digits = phoneKey(applicant.phone)
  const cards: CardOption[] = chart.cards
    .map((c) => ({
      id: c.id,
      label: [petTitle(c.petName, c.breed), c.guardianName, c.phone].filter(Boolean).join(' · '),
      phone: c.phone,
      same: digits !== '' && phoneKey(c.phone) === digits,
    }))
    .sort((x, y) => Number(y.same) - Number(x.same))
  return <ChartNew applicant={applicant} cards={cards} ids={twoIds()} />
}
