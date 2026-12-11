import type { Metadata } from 'next'

import { ChartHome, ChartSheetError } from '../../../components/ChartHome'
import type { CustomerView } from '../../../components/CustomerSheet'
import { requireAdmin } from '../../../lib/admin-guard'
import type { Customer } from '../../../lib/chart'
import { loadCustomers } from '../../../lib/chart-admin'
import { todayKst } from '../../../lib/format'
import { newSubmissionId } from '../../../lib/id'

export const metadata: Metadata = { title: '손님 차트' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  await requireAdmin()
  let customers: Customer[] | null = null
  try {
    customers = await loadCustomers()
  } catch {
    // 시트를 못 읽으면 아래 안내만 보인다.
  }
  if (!customers) return <ChartSheetError title="손님 차트" />
  const views: CustomerView[] = customers.map((c) => ({
    key: c.key,
    phone: c.phone,
    guardianName: c.guardianName,
    petName: c.petName,
    breed: c.breed,
    edited: c.edited,
    visits: c.visits,
    count: c.count,
    lastDate: c.lastDate,
    notes: c.notes.map((n) => ({ id: n.id, date: n.date, text: n.text })),
    hidden: c.hidden,
  }))
  // 메모·방문 ID 는 화면을 그릴 때마다 새로 만든다(두 번 눌러도 한 줄, 저장 뒤 새로 그리면 새 ID).
  return <ChartHome customers={views} ids={{ note: newSubmissionId(), visit: newSubmissionId() }} today={todayKst()} />
}
