export type PrintSeries = { label: string; color: string; dot: string; points: { index: number; value: number }[] }
export type PrintChart = {
  title: string
  unit: string
  mode: 'weight' | 'calories'
  series: PrintSeries[]
  target?: { value: number; label: string }
}
export type PrintReport = { monthKey: string; monthLabel: string; demo: boolean; count: number; charts: PrintChart[] }
export type PrintFiles = { preview: string; pdf: File; image: File }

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

export const canShareFile = (file: File) => {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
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
  text(ctx, chart.title, innerLeft, top + 40, 20, INK, 800)
  text(ctx, chart.unit, innerRight, top + 40, 15, MUTED, 500, 'right')

  const values = chart.series.flatMap(series => series.points.map(point => point.value))
  const hasRecords = values.length > 0
  if (chart.target) values.push(chart.target.value)
  if (!values.length) {
    const boxTop = top + 76
    const boxHeight = height - 104
    roundedRect(ctx, innerLeft, boxTop, innerRight - innerLeft, boxHeight, 16)
    ctx.fillStyle = '#f7f9f4'
    ctx.fill()
    text(ctx, `この月の${chart.mode === 'weight' ? '体重' : 'カロリー'}の記録はありません。`, W / 2, boxTop + boxHeight / 2, 16, '#51634e', 500, 'center')
    return
  }

  const low = chart.mode === 'weight' ? Math.floor((Math.min(...values) - .25) * 2) / 2 : 0
  const high = chart.mode === 'weight' ? Math.ceil((Math.max(...values) + .25) * 2) / 2 : Math.max(500, Math.ceil(Math.max(...values) / 500) * 500)
  const plotLeft = innerLeft + 72
  const plotRight = innerRight - 12
  const plotTop = top + 88
  const plotBottom = top + height - (hasRecords ? 108 : 136)
  const x = (i: number) => plotLeft + (i / (count - 1)) * (plotRight - plotLeft)
  const y = (n: number) => plotBottom - ((n - low) / (high - low)) * (plotBottom - plotTop)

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
  for (const day of [1, 7, 14, 21, count]) text(ctx, `${day}日`, x(day - 1), plotBottom + 26, 14, '#52644f', 500, 'center')

  const legendY = plotBottom + 68
  let cursor = innerLeft
  for (const series of chart.series) {
    dot(ctx, cursor + 5, legendY, 5, series.dot)
    cursor += 18 + text(ctx, series.label, cursor + 18, legendY, 15, '#50604d') + 24
  }
  if (chart.target) {
    line(ctx, cursor, legendY, cursor + 24, legendY, '#a14c36', 2.2, [6, 4])
    text(ctx, chart.target.label, cursor + 32, legendY, 15, '#8a422f', 700)
  }
  if (!hasRecords) text(ctx, 'この月の体重記録はまだありません。破線は目標の目安です。', innerLeft, legendY + 28, 15, MUTED)
}

function bytesOf(dataUrl: string) {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// JPEG 1枚を A4 1ページに配置した PDF を作る。
function pdfOf(jpeg: Uint8Array<ArrayBuffer>, pixelWidth: number, pixelHeight: number) {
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
  push('%PDF-1.4\n')
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  object('<< /Type /Catalog /Pages 2 0 R >>')
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`)
  object(`<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg)
  object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  const xref = length
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`)
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return parts
}

export function createPrintFiles(report: PrintReport): PrintFiles {
  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)

  text(ctx, 'MONTHLY INSIGHTS', 48, 66, 15, '#587451', 700)
  text(ctx, 'Ron Health', W - 48, 66, 15, '#587451', 700, 'right')
  text(ctx, '月間レポート', 48, 112, 38, INK, 800)
  const monthWidth = text(ctx, report.monthLabel, 48, 166, 22, INK, 800)
  if (report.demo) text(ctx, 'デモ記録', 48 + monthWidth + 12, 168, 15, MUTED)

  report.charts.forEach((chart, i) => drawChart(ctx, chart, report.count, 204 + i * 446, 422))

  const preview = canvas.toDataURL('image/jpeg', .92)
  if (!preview.startsWith('data:image/jpeg')) throw new Error('JPEG unavailable')
  const jpeg = bytesOf(preview)
  const name = `ron-health-${report.monthKey}`
  return {
    preview,
    pdf: new File(pdfOf(jpeg, canvas.width, canvas.height), `${name}.pdf`, { type: 'application/pdf' }),
    image: new File([jpeg], `${name}.jpg`, { type: 'image/jpeg' }),
  }
}
