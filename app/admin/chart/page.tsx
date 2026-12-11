import type { Metadata } from 'next'

import { ChartHome, ChartSheetError, type CardRow } from '../../../components/ChartHome'
import { requireAdmin } from '../../../lib/admin-guard'
import type { Chart } from '../../../lib/chart'
import { loadChart } from '../../../lib/chart-admin'

export const metadata: Metadata = { title: '손님 차트' }
export const dynamic = 'force-dynamic'

const MEMO_PREVIEW = 40

const preview = (s: string) => (s.length > MEMO_PREVIEW ? `${s.slice(0, MEMO_PREVIEW)}…` : s)

export default async function Page({ searchParams }: { searchParams: Promise<{ handled?: string | string[] }> }) {
  await requireAdmin()
  const { handled } = await searchParams
  let chart: Chart | null = null
  try {
    chart = await loadChart()
  } catch {
    // 시트를 못 읽으면 아래 안내만 보인다.
  }
  if (!chart) return <ChartSheetError title="손님 차트" />
  const cards: CardRow[] = chart.cards.map((c) => ({
    id: c.id,
    petName: c.petName,
    breed: c.breed,
    guardianName: c.guardianName,
    phone: c.phone,
    lastActive: c.lastActive,
    memo: preview(c.notes[0]?.text ?? ''),
  }))
  return <ChartHome inbox={chart.inbox} cards={cards} excluded={chart.excluded} handled={handled === '1'} />
}
