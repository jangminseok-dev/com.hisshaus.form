import type { Metadata } from 'next'
import Link from 'next/link'
import { cache } from 'react'

import styles from '../../../../components/Admin.module.css'
import { ChartCard } from '../../../../components/ChartCard'
import { ChartSheetError } from '../../../../components/ChartHome'
import { requireAdmin } from '../../../../lib/admin-guard'
import { type Chart, phoneKey } from '../../../../lib/chart'
import { loadChart } from '../../../../lib/chart-admin'
import { todayKst } from '../../../../lib/format'
import { newSubmissionId } from '../../../../lib/id'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }

// 제목과 화면이 한 요청에서 시트를 한 번만 읽게 한다. 실패는 null.
const readChart = cache(async (): Promise<Chart | null> => loadChart().catch(() => null))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // 로그인 없이 반려견 이름이 제목에 실리지 않게 여기서도 먼저 막는다.
  await requireAdmin()
  const { id } = await params
  const card = (await readChart())?.cards.find((c) => c.id === id)
  return { title: card?.petName || '손님 차트' }
}

export default async function Page({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const chart = await readChart()
  if (!chart) return <ChartSheetError title="손님 차트" />
  const card = chart.cards.find((c) => c.id === id)
  if (!card) {
    return (
      <div className={styles.screen}>
        <h1 className={styles.title}>손님 차트</h1>
        <p className={styles.muted}>카드를 찾지 못했어요.</p>
        <div className={styles.section}>
          <Link className={styles.secondary} href="/admin/chart">
            손님 차트로
          </Link>
        </div>
      </div>
    )
  }
  const siblings = chart.cards
    .filter((c) => c.id !== card.id && phoneKey(c.phone) === phoneKey(card.phone))
    .map((c) => ({ id: c.id, petName: c.petName }))
  return (
    <ChartCard
      card={{
        id: card.id,
        petName: card.petName,
        breed: card.breed,
        guardianName: card.guardianName,
        phone: card.phone,
        notes: card.notes,
        applications: card.applications.map((a) => ({ applyId: a.applyId, receivedAt: a.receivedAt, petName: a.petName })),
      }}
      siblings={siblings}
      noteId={newSubmissionId()}
      today={todayKst()}
    />
  )
}
