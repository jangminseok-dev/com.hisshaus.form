import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHART_HEADER, chartRow, loadChartEvents, parseChartRows, type ChartEvent } from '../lib/chart-store'

beforeEach(() => vi.stubEnv('GOOGLE_SHEET_ID', 'sheet123'))
afterEach(() => vi.unstubAllEnvs())

const AT = '2026-12-12 10:00:00'
const P = '010-1234-5678'
const events: ChartEvent[] = [
  { kind: '정보', at: AT, phone: P, guardianName: '홍길동', petName: '보리, 콩이', breed: '푸들' },
  { kind: '방문', at: AT, phone: P, id: 'AAAAAAAAAA', date: '2026-12-01' },
  { kind: '취소', at: AT, phone: P, id: 'BBBBBBBBBB' },
  { kind: '취소 되돌림', at: AT, phone: P, id: 'BBBBBBBBBB' },
  { kind: '메모', at: AT, phone: P, id: 'CCCCCCCCCC', date: '2026-12-11', text: '털 엉킴\n주의' },
  { kind: '메모 지움', at: AT, phone: P, id: 'CCCCCCCCCC' },
  { kind: '숨김', at: AT, phone: P },
  { kind: '숨김 취소', at: AT, phone: P },
]

describe('차트 기록 줄', () => {
  it('머리글은 아홉 칸이다', () => {
    expect(CHART_HEADER).toEqual(['기록 시각', '종류', '연락처', 'ID', '보호자 성함', '반려견 이름', '견종', '날짜', '내용'])
  })

  it('여덟 종류 모두 줄로 적었다가 되돌려 같은 값이 된다', () => {
    const rows = events.map(chartRow)
    rows.forEach((r) => expect(r).toHaveLength(CHART_HEADER.length))
    expect(parseChartRows(rows)).toEqual(events)
  })

  it('신청 ID 로 가른 손님(id:…)의 연락처 칸도 읽는다', () => {
    const e: ChartEvent = { kind: '숨김', at: AT, phone: 'id:DDDDDDDDDD' }
    expect(parseChartRows([chartRow(e)])).toEqual([e])
  })

  it('머리글·모르는 종류·앞선 설계의 줄·연락처가 빈 줄·ID 가 틀린 줄은 건너뛴다', () => {
    const rows = [
      CHART_HEADER,
      ['x', '모름'],
      // 앞선 설계(반려견 카드)의 줄들
      [AT, '카드', 'AAAAAAAAAA', '', '', '보리', '푸들', '홍길동', P],
      [AT, '신청', 'AAAAAAAAAA', 'BBBBBBBBBB'],
      [AT, '제외', '', 'BBBBBBBBBB'],
      [AT, '메모', 'AAAAAAAAAA', '', 'CCCCCCCCCC', '', '', '', '', '2026-12-11', '옛 메모'],
      [AT, '숨김', ''],
      [AT, '방문', P, 'bad', '', '', '', '2026-12-01'],
      chartRow(events[6]),
    ]
    expect(parseChartRows(rows)).toEqual([events[6]])
  })

  it('숫자가 짧은 연락처(손으로 적은 번호)의 줄도 읽는다', () => {
    expect(parseChartRows([[AT, '숨김', '1234']])).toEqual([{ kind: '숨김', at: AT, phone: '1234' }])
  })

  it('빈 칸이 모자란 줄도 읽는다', () => {
    expect(parseChartRows([[AT, '숨김', P]])).toEqual([{ kind: '숨김', at: AT, phone: P }])
  })

  it("loadChartEvents 는 '차트'!A:I 를 읽는다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ values: [chartRow(events[6])] })))
    const got = await loadChartEvents({ fetch: fetchMock as unknown as typeof fetch, token: async () => 't' })
    expect(got).toEqual([events[6]])
    expect(decodeURIComponent(String((fetchMock.mock.calls[0] as unknown[])[0]))).toContain("'차트'!A:I")
  })
})
