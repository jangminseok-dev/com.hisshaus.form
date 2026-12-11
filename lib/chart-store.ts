// 시트 '차트' 탭: 덧붙이기만 하는 기록. 손님 정보·방문·취소·메모·숨김 줄이 쌓이고, 읽는 쪽(lib/chart.ts)이 줄 차례대로 합친다.
// 손님은 연락처로 가른다. 연락처 칸에는 사람이 읽게 010-0000-0000 모양을, 연락처가 없는 신청의 손님은 'id:{신청 ID}' 를 적는다.
import { isSubmissionId } from './id'
import { readRange, type SheetsDeps } from './sheets'

export const CHART_HEADER = ['기록 시각', '종류', '연락처', 'ID', '보호자 성함', '반려견 이름', '견종', '날짜', '내용']

export type ChartEvent =
  | { kind: '정보'; at: string; phone: string; guardianName: string; petName: string; breed: string }
  | { kind: '방문'; at: string; phone: string; id: string; date: string }
  | { kind: '취소' | '취소 되돌림'; at: string; phone: string; id: string }
  | { kind: '메모'; at: string; phone: string; id: string; date: string; text: string }
  | { kind: '메모 지움'; at: string; phone: string; id: string }
  | { kind: '숨김' | '숨김 취소'; at: string; phone: string }

// 열 번호
const C = { at: 0, kind: 1, phone: 2, id: 3, guardianName: 4, petName: 5, breed: 6, date: 7, text: 8 }

export function chartRow(e: ChartEvent): string[] {
  const row = Array<string>(CHART_HEADER.length).fill('')
  row[C.at] = e.at
  row[C.kind] = e.kind
  row[C.phone] = e.phone
  if ('id' in e) row[C.id] = e.id
  if (e.kind === '정보') {
    row[C.guardianName] = e.guardianName
    row[C.petName] = e.petName
    row[C.breed] = e.breed
  }
  if (e.kind === '방문' || e.kind === '메모') row[C.date] = e.date
  if (e.kind === '메모') row[C.text] = e.text
  return row
}

/** 연락처 칸: 숫자·하이픈·+ 로 된 전화번호 또는 'id:{신청 ID}'. 앞선 설계의 카드 ID(글자가 섞임) 같은 값은 아니다. */
function isCustomerCell(s: string): boolean {
  if (s.startsWith('id:')) return isSubmissionId(s.slice(3))
  return /^\+?[\d-]+$/.test(s) && /\d/.test(s)
}

/** 줄들을 차례 그대로 사건으로 읽는다. 머리글·모르는 종류(앞선 설계의 카드·신청·제외 포함)·연락처나 ID 모양이 틀린 줄은 건너뛴다. */
export function parseChartRows(rows: string[][]): ChartEvent[] {
  const out: ChartEvent[] = []
  for (const raw of rows) {
    const r = Array.from({ length: CHART_HEADER.length }, (_, i) => raw[i] ?? '')
    const at = r[C.at]
    const phone = r[C.phone]
    const id = r[C.id]
    const kind = r[C.kind]
    if (!isCustomerCell(phone)) continue
    switch (kind) {
      case '정보':
        out.push({ kind, at, phone, guardianName: r[C.guardianName], petName: r[C.petName], breed: r[C.breed] })
        break
      case '방문':
        if (isSubmissionId(id)) out.push({ kind, at, phone, id, date: r[C.date] })
        break
      case '취소':
      case '취소 되돌림':
      case '메모 지움':
        if (isSubmissionId(id)) out.push({ kind, at, phone, id })
        break
      case '메모':
        if (isSubmissionId(id)) out.push({ kind, at, phone, id, date: r[C.date], text: r[C.text] })
        break
      case '숨김':
      case '숨김 취소':
        out.push({ kind, at, phone })
        break
    }
  }
  return out
}

export async function loadChartEvents(deps: SheetsDeps = {}): Promise<ChartEvent[]> {
  return parseChartRows(await readRange("'차트'!A:I", deps))
}
