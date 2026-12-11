import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHART_HEADER, chartRow, loadChartEvents, parseChartRows, type ChartEvent } from '../lib/chart-store'

beforeEach(() => vi.stubEnv('GOOGLE_SHEET_ID', 'sheet123'))
afterEach(() => vi.unstubAllEnvs())

const AT = '2026-12-12 10:00:00'
const events: ChartEvent[] = [
  { kind: '카드', at: AT, cardId: 'AAAAAAAAAA', petName: '보리', breed: '푸들', guardianName: '홍길동', phone: '010-1234-5678' },
  { kind: '신청', at: AT, cardId: 'AAAAAAAAAA', applyId: 'BBBBBBBBBB' },
  { kind: '신청 뗌', at: AT, cardId: 'AAAAAAAAAA', applyId: 'BBBBBBBBBB' },
  { kind: '제외', at: AT, applyId: 'BBBBBBBBBB' },
  { kind: '제외 취소', at: AT, applyId: 'BBBBBBBBBB' },
  { kind: '메모', at: AT, cardId: 'AAAAAAAAAA', noteId: 'CCCCCCCCCC', date: '2026-12-11', text: '털 엉킴\n주의' },
  { kind: '메모 지움', at: AT, cardId: 'AAAAAAAAAA', noteId: 'CCCCCCCCCC' },
]

describe('차트 기록 줄', () => {
  it('일곱 종류 모두 줄로 적었다가 되돌려 같은 값이 된다', () => {
    const rows = events.map(chartRow)
    rows.forEach((r) => expect(r).toHaveLength(CHART_HEADER.length))
    expect(parseChartRows(rows)).toEqual(events)
  })

  it('머리글·모르는 종류·잘못된 ID 줄은 건너뛴다', () => {
    const rows = [
      CHART_HEADER,
      ['x', '모름'],
      [AT, '카드', 'abc', '', '', '보리'],
      [AT, '신청', 'AAAAAAAAAA', 'bad'],
      chartRow(events[3]),
    ]
    expect(parseChartRows(rows)).toEqual([events[3]])
  })

  it('빈 칸이 모자란 줄도 읽는다', () => {
    expect(parseChartRows([[AT, '제외', '', 'AAAAAAAAAA']])).toEqual([{ kind: '제외', at: AT, applyId: 'AAAAAAAAAA' }])
  })

  it("loadChartEvents 는 '차트'!A:K 를 읽는다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ values: [chartRow(events[3])] })))
    const got = await loadChartEvents({ fetch: fetchMock as unknown as typeof fetch, token: async () => 't' })
    expect(got).toEqual([events[3]])
    expect(decodeURIComponent(String((fetchMock.mock.calls[0] as unknown[])[0]))).toContain("'차트'!A:K")
  })
})
