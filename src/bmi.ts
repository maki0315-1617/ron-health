export const HEIGHT_MIN = 50
export const HEIGHT_MAX = 250
export const BMI_LOW = 18.5
export const BMI_HIGH = 25
export const BMI_COLOR = '#3f6f86'
export const BMI_BAND = '#e3efdc'

// 表示と判定が食い違わないよう、小数第1位に丸めた値を使う。
export function calcBmi(weightKg: number, heightCm: number) {
  return Math.round((weightKg * 100000) / (heightCm * heightCm) + 1e-9) / 10
}

export function bmiLevel(bmi: number) {
  if (bmi < BMI_LOW) return { label: '標準値より低い', tint: 'bg-[#e6eff6] text-[#2f5673]', fill: '#e6eff6', ink: '#2f5673' }
  if (bmi < BMI_HIGH) return { label: '標準値', tint: 'bg-[#e7f0e2] text-[#2f5a37]', fill: '#e7f0e2', ink: '#2f5a37' }
  return { label: '標準値より高い', tint: 'bg-[#fbe9df] text-[#93401f]', fill: '#fbe9df', ink: '#93401f' }
}

export function parseHeight(input: string) {
  const value = Number(input)
  if (!input.trim() || !Number.isFinite(value) || value < HEIGHT_MIN || value > HEIGHT_MAX) return undefined
  return Math.round(value * 10) / 10
}

export type ChartMode = 'weight' | 'calories' | 'bmi'

export function chartRange(mode: ChartMode, values: number[]) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (mode === 'weight') return { low: Math.floor((min - .25) * 2) / 2, high: Math.ceil((max + .25) * 2) / 2 }
  // 標準の範囲（18.5〜25）が常に見える目盛りにする。
  if (mode === 'bmi') return { low: Math.max(0, Math.floor(Math.min(min - 1, 17))), high: Math.ceil(Math.max(max + 1, 27)) }
  return { low: 0, high: Math.max(500, Math.ceil(max / 500) * 500) }
}

export const emptyChartText = (mode: ChartMode) => `この月の${mode === 'weight' ? '体重' : mode === 'bmi' ? 'BMI' : 'カロリー'}の記録はありません。`
