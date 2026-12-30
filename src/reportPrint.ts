import { BMI_BAND, BMI_HIGH, BMI_LOW, bmiLevel, chartRange, emptyChartText, type ChartMode } from './bmi'

export type PrintSeries = { label: string; color: string; dot: string; points: { index: number; value: number }[] }
export type PrintChart = {
  title: string
  unit: string
  mode: ChartMode
  series: PrintSeries[]
  target?: { value: number; label: string }
}
export type PrintComment = { date: string; text: string }
export type PrintReport = { monthKey: string; monthLabel: string; demo: boolean; count: number; charts: PrintChart[]; comments: PrintComment[] }
export type PrintFiles = { previews: string[]; pdf: File; images: File[] }

export const isIosDevice = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// iOS のホーム画面アプリなどでは window.print() が何も起こさずに戻る。
// 印刷開始の合図が届かなければ onBlocked を呼ぶ。
let nativePrintWorks = false
let stopWatching: (() => void) | undefined

export function tryNativePrint(onStarted: () => void, onBlocked: () => void) {
  stopWatching?.()
  const media = window.matchMedia('print')
  let started = false
  let blocked = false
  const stop = () => {
    window.clearTimeout(timer)
    window.removeEventListener('beforeprint', start)
    window.removeEventListener('afterprint', start)
    media.removeEventListener('change', start)
    if (stopWatching === stop) stopWatching = undefined
  }
  const start = () => {
    if (started) return
    started = true
    nativePrintWorks = true
    stop()
    onStarted()
  }
  const timer = window.setTimeout(() => {
    if (started || nativePrintWorks) return
    blocked = true
    onBlocked()
  }, 1500)
  stopWatching = stop
  window.addEventListener('beforeprint', start)
  window.addEventListener('afterprint', start)
  media.addEventListener('change', start)
  if (nativePrintWorks) {
    window.clearTimeout(timer)
    onStarted()
  }
  try {
    window.print()
  } catch {
    nativePrintWorks = false
    if (!started && !blocked) {
      window.clearTimeout(timer)
      blocked = true
      onBlocked()
    }
  }
  return stop
}

export const canShareFiles = (files: File[]) => {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files })
  } catch {
    return false
  }
}

const W = 794
const H = 1123
const SCALE = 2
const FONT = "'Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', system-ui, sans-serif"
const INK = '#233a2b'
const MUTED = '#52624f'
const number = (n: number) => n.toLocaleString('ja-JP', { maximumFractionDigits: 1 })

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, weight = 500, align: CanvasTextAlign = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(value, x, y)
  return ctx.measureText(value).width
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width: number, dash: number[] = []) {
  ctx.beginPath()
  ctx.setLineDash(dash)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.setLineDash([])
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.beginPath()
  ctx.fillStyle = color
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function drawChart(ctx: CanvasRenderingContext2D, chart: PrintChart, count: number, top: number, height: number) {
  const left = 48
  const width = W - left * 2
  roundedRect(ctx, left, top, width, height, 22)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.strokeStyle = '#d9dfd0'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const innerLeft = left + 28
  const innerRight = left + width - 28
  const titleWidth = text(ctx, chart.title, innerLeft, top + 36, 20, INK, 800)
  text(ctx, chart.unit, innerRight, top + 36, 15, MUTED, 500, 'right')

  const values = chart.series.flatMap(series => series.points.map(point => point.value))
  const hasRecords = values.length > 0
  if (chart.target) values.push(chart.target.value)
  if (!values.length) {
    const boxTop = top + 66
    const boxHeight = height - 90
    roundedRect(ctx, innerLeft, boxTop, innerRight - innerLeft, boxHeight, 16)
    ctx.fillStyle = '#f7f9f4'
    ctx.fill()
    text(ctx, emptyChartText(chart.mode), W / 2, boxTop + boxHeight / 2, 16, '#51634e', 500, 'center')
    return
  }

  if (chart.mode === 'bmi') {
    const points = chart.series[0].points
    const latest = points[points.length - 1]
    const level = bmiLevel(latest.value)
    const labelX = innerLeft + titleWidth + 20
    const used = text(ctx, `${latest.index + 1}日 ${latest.value.toFixed(1)}`, labelX, top + 36, 16, INK, 700)
    ctx.font = `700 14px ${FONT}`
    const badgeX = labelX + used + 12
    roundedRect(ctx, badgeX, top + 23, ctx.measureText(level.label).width + 24, 26, 13)
    ctx.fillStyle = level.fill
    ctx.fill()
    text(ctx, level.label, badgeX + 12, top + 36, 14, level.ink, 700)
  }

  const { low, high } = chartRange(chart.mode, values)
  const plotLeft = innerLeft + 72
  const plotRight = innerRight - 12
  const plotTop = top + 78
  const plotBottom = top + height - (hasRecords ? 92 : 120)
  const x = (i: number) => plotLeft + (i / (count - 1)) * (plotRight - plotLeft)
  const y = (n: number) => plotBottom - ((n - low) / (high - low)) * (plotBottom - plotTop)

  if (chart.mode === 'bmi') {
    ctx.fillStyle = BMI_BAND
    ctx.fillRect(plotLeft, y(BMI_HIGH), plotRight - plotLeft, y(BMI_LOW) - y(BMI_HIGH))
  }
  for (const n of [high, (high + low) / 2, low]) {
    line(ctx, plotLeft, y(n), plotRight, y(n), '#d5dccb', 1.2, [5, 5])
    text(ctx, number(n), plotLeft - 14, y(n), 14, '#52644f', 500, 'right')
  }
  if (chart.target) line(ctx, plotLeft, y(chart.target.value), plotRight, y(chart.target.value), '#a14c36', 2.2, [8, 6])
  for (const series of chart.series) {
    ctx.beginPath()
    ctx.strokeStyle = series.color
    ctx.lineWidth = 3
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    series.points.forEach((point, i) => i ? ctx.lineTo(x(point.index), y(point.value)) : ctx.moveTo(x(point.index), y(point.value)))
    ctx.stroke()
    for (const point of series.points) dot(ctx, x(point.index), y(point.value), 4, series.color)
  }
  for (const day of [1, 7, 14, 21, count]) text(ctx, `${day}日`, x(day - 1), plotBottom + 24, 14, '#52644f', 500, 'center')

  const legendY = plotBottom + 60
  let cursor = innerLeft
  for (const series of chart.series) {
    dot(ctx, cursor + 5, legendY, 5, series.dot)
    cursor += 18 + text(ctx, series.label, cursor + 18, legendY, 15, '#50604d') + 24
  }
  if (chart.mode === 'bmi') {
    ctx.fillStyle = BMI_BAND
    ctx.fillRect(cursor, legendY - 7, 24, 14)
    text(ctx, `標準の範囲（${BMI_LOW}以上${BMI_HIGH}未満）`, cursor + 32, legendY, 15, '#50604d')
  }
  if (chart.target) {
    line(ctx, cursor, legendY, cursor + 24, legendY, '#a14c36', 2.2, [6, 4])
    text(ctx, chart.target.label, cursor + 32, legendY, 15, '#8a422f', 700)
  }
  if (!hasRecords) text(ctx, 'この月の体重記録はまだありません。破線は目標の目安です。', innerLeft, legendY + 28, 15, MUTED)
}

const graphemes = (value: string) => typeof Intl.Segmenter === 'function'
  ? Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(value), part => part.segment)
  : Array.from(value)

function wrap(ctx: CanvasRenderingContext2D, value: string, maxWidth: number) {
  const lines: string[] = []
  for (const paragraph of value.split(/\r?\n/)) {
    let current = ''
    for (const char of graphemes(paragraph)) {
      if (current && ctx.measureText(current + char).width > maxWidth) {
        lines.push(current)
        current = char
      } else current += char
    }
    lines.push(current)
  }
  return lines
}

function bytesOf(dataUrl: string) {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// JPEG を1枚ずつ A4 の各ページに配置した PDF を作る。
function pdfOf(jpegs: Uint8Array<ArrayBuffer>[], pixelWidth: number, pixelHeight: number) {
  const pageW = 595.28
  const pageH = 841.89
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  const offsets: number[] = []
  let length = 0
  const push = (part: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) as Uint8Array<ArrayBuffer> : part
    parts.push(bytes)
    length += bytes.length
  }
  const object = (body: string, stream?: Uint8Array<ArrayBuffer>) => {
    offsets.push(length)
    push(`${offsets.length} 0 obj\n${body}\n`)
    if (stream) {
      push('stream\n')
      push(stream)
      push('\nendstream\n')
    }
    push('endobj\n')
  }
  const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`
  const pageId = (i: number) => 3 + i * 3
  push('%PDF-1.4\n')
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object(`<< /Type /Pages /Kids [${jpegs.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /Count ${jpegs.length} >>`)
  jpegs.forEach((jpeg, i) => {
    const id = pageId(i)
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`)
    object(`<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg)
    object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  })
  const xref = length
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`)
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return parts
}

export function createPrintFiles(report: PrintReport): PrintFiles {
  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  const ctx = context
  ctx.scale(SCALE, SCALE)

  const margin = 48
  const lineHeight = 26
  const dateWidth = 140
  const listTop = 124
  ctx.font = `500 16px ${FONT}`
  const commentPages: { date: string; lines: string[]; top: number }[][] = []
  let cursor = listTop
  const listBottom = H - 72
  const maxLines = Math.floor((listBottom - listTop - 24) / lineHeight)
  for (const comment of report.comments) {
    const all = wrap(ctx, comment.text, W - margin * 2 - dateWidth)
    for (let start = 0; start < all.length; start += maxLines) {
      const lines = all.slice(start, start + maxLines)
      const height = lines.length * lineHeight + 24
      if (!commentPages.length || cursor + height > listBottom) {
        commentPages.push([])
        cursor = listTop
      }
      commentPages[commentPages.length - 1].push({ date: comment.date, lines, top: cursor })
      cursor += height
    }
  }
  const total = 1 + commentPages.length
  const previews: string[] = []
  const begin = () => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, W, H)
    text(ctx, 'MONTHLY INSIGHTS', margin, 60, 15, '#587451', 700)
    text(ctx, 'Ron Health', W - margin, 60, 15, '#587451', 700, 'right')
  }
  const end = () => {
    if (total > 1) text(ctx, `${previews.length + 1} / ${total}`, W / 2, H - 36, 13, MUTED, 500, 'center')
    const url = canvas.toDataURL('image/jpeg', .92)
    if (!url.startsWith('data:image/jpeg')) throw new Error('JPEG unavailable')
    previews.push(url)
  }

  begin()
  text(ctx, '月間レポート', margin, 104, 38, INK, 800)
  const monthWidth = text(ctx, report.monthLabel, margin, 154, 22, INK, 800)
  if (report.demo) text(ctx, 'デモ記録', margin + monthWidth + 12, 156, 15, MUTED)
  const gap = 18
  const areaTop = 186
  const areaHeight = (total > 1 ? H - 60 : H - 44) - areaTop
  const chartHeight = (areaHeight - gap * (report.charts.length - 1)) / report.charts.length
  report.charts.forEach((chart, i) => drawChart(ctx, chart, report.count, areaTop + i * (chartHeight + gap), chartHeight))
  end()

  commentPages.forEach((page, i) => {
    begin()
    const used = text(ctx, i ? 'コメント一覧（続き）' : 'コメント一覧', margin, 98, 24, INK, 800)
    text(ctx, `${report.monthLabel}${report.demo ? '　デモ記録' : ''}`, margin + used + 16, 100, 16, MUTED, 700)
    line(ctx, margin, listTop, W - margin, listTop, '#d9dfd0', 1.5)
    for (const { date, lines, top } of page) {
      text(ctx, date, margin, top + 12 + lineHeight / 2, 16, INK, 700)
      lines.forEach((value, n) => text(ctx, value, margin + dateWidth, top + 12 + lineHeight / 2 + n * lineHeight, 16, INK))
      const bottom = top + lines.length * lineHeight + 24
      line(ctx, margin, bottom, W - margin, bottom, '#e5e8de', 1)
    }
    end()
  })

  const jpegs = previews.map(bytesOf)
  const pdf = new File(pdfOf(jpegs, canvas.width, canvas.height), `ron-health-${report.monthKey}.pdf`, { type: 'application/pdf' })
  canvas.width = canvas.height = 0
  return {
    previews,
    pdf,
    images: jpegs.map((jpeg, i) => new File([jpeg], `ron-health-${report.monthKey}${total > 1 ? `-${i + 1}` : ''}.jpg`, { type: 'image/jpeg' })),
  }
}
