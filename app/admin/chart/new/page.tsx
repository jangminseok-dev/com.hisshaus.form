import type { Metadata } from 'next'

import { ChartNew } from '../../../../components/ChartNew'
import { requireAdmin } from '../../../../lib/admin-guard'
import { newSubmissionId } from '../../../../lib/id'

export const metadata: Metadata = { title: '손님 추가' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  await requireAdmin()
  return <ChartNew visitId={newSubmissionId()} />
}
