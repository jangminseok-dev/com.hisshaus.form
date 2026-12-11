// 시트 '차트' 탭: 덧붙이기만 하는 기록. 카드·신청 묶기·제외·메모 줄이 쌓이고, 읽는 쪽이 줄 차례대로 합친다.
import { isSubmissionId } from './id'
import { readRange, type SheetsDeps } from './sheets'

export const CHART_HEADER = [
  '기록 시각',
  '종류',
  '카드 ID',
  '신청 ID',
  '메모 ID',
  '반려견 이름',
  '견종',
  '보호자 성함',
  '연락처',
  '날짜',
  '내용',
]

export type ChartEvent =
  | { kind: '카드'; at: string; cardId: string; petName: string; breed: string; guardianName: string; phone: string }
  | { kind: '신청' | '신청 뗌'; at: string; cardId: string; applyId: string }
  | { kind: '제외' | '제외 취소'; at: string; applyId: string }
  | { kind: '메모'; at: string; cardId: string; noteId: string; date: string; text: string }
  | { kind: '메모 지움'; at: string; cardId: string; noteId: string }

// 열 번호
const C = {
  at: 0,
  kind: 1,
  cardId: 2,
  applyId: 3,
  noteId: 4,
  petName: 5,
  breed: 6,
  guardianName: 7,
  phone: 8,
  date: 9,
  text: 10,
}

export function chartRow(e: ChartEvent): string[] {
  const row = Array<string>(CHART_HEADER.length).fill('')
  row[C.at] = e.at
  row[C.kind] = e.kind
  if ('cardId' in e) row[C.cardId] = e.cardId
  if ('applyId' in e) row[C.applyId] = e.applyId
  if ('noteId' in e) row[C.noteId] = e.noteId
  if (e.kind === '카드') {
    row[C.petName] = e.petName
    row[C.breed] = e.breed
    row[C.guardianName] = e.guardianName
    row[C.phone] = e.phone
  }
  if (e.kind === '메모') {
    row[C.date] = e.date
    row[C.text] = e.text
  }
  return row
}

/** 줄들을 차례 그대로 사건으로 읽는다. 머리글·모르는 종류·ID 모양이 틀린 줄은 건너뛴다. */
export function parseChartRows(rows: string[][]): ChartEvent[] {
  const out: ChartEvent[] = []
  for (const raw of rows) {
    const r = Array.from({ length: CHART_HEADER.length }, (_, i) => raw[i] ?? '')
    const at = r[C.at]
    const cardId = r[C.cardId]
    const applyId = r[C.applyId]
    const noteId = r[C.noteId]
    switch (r[C.kind]) {
      case '카드':
        if (!isSubmissionId(cardId)) break
        out.push({
          kind: '카드',
          at,
          cardId,
          petName: r[C.petName],
          breed: r[C.breed],
          guardianName: r[C.guardianName],
          phone: r[C.phone],
        })
        break
      case '신청':
      case '신청 뗌':
        if (!isSubmissionId(cardId) || !isSubmissionId(applyId)) break
        out.push({ kind: r[C.kind] as '신청' | '신청 뗌', at, cardId, applyId })
        break
      case '제외':
      case '제외 취소':
        if (!isSubmissionId(applyId)) break
        out.push({ kind: r[C.kind] as '제외' | '제외 취소', at, applyId })
        break
      case '메모':
        if (!isSubmissionId(cardId) || !isSubmissionId(noteId)) break
        out.push({ kind: '메모', at, cardId, noteId, date: r[C.date], text: r[C.text] })
        break
      case '메모 지움':
        if (!isSubmissionId(cardId) || !isSubmissionId(noteId)) break
        out.push({ kind: '메모 지움', at, cardId, noteId })
        break
    }
  }
  return out
}

export async function loadChartEvents(deps: SheetsDeps = {}): Promise<ChartEvent[]> {
  return parseChartRows(await readRange("'차트'!A:K", deps))
}
