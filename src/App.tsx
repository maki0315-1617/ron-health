import { Activity, ArrowDownRight, ArrowRight, BarChart3, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Download, Flame, Gauge, Leaf, LockKeyhole, LogIn, LogOut, MessageSquareText, Pencil, Plus, Printer, Ruler, Scale, Target, Trash2, Utensils, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { FirebaseError } from 'firebase/app'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { collection, deleteDoc, doc, onSnapshot, runTransaction, setDoc, writeBatch } from 'firebase/firestore'
import { auth, db } from './firebase'
import Help, { BrandMark, copyright } from './Help'
import PrintPreview from './PrintPreview'
import HeightDialog from './HeightDialog'
import CommentEditor from './CommentEditor'
import { BMI_BAND, BMI_COLOR, BMI_HIGH, BMI_LOW, bmiLevel, calcBmi, chartRange, emptyChartText, type ChartMode } from './bmi'
import { createPrintFiles, isIosDevice, tryNativePrint, type PrintChart, type PrintFiles, type PrintSeries } from './reportPrint'

type Kind = 'food' | 'exercise' | 'weight'
type Entry = { id: string; kind: Kind; name: string; value: number }
type Days = Record<string, Entry[]>
type Goal = { weight: number; month: string }
type Comments = Record<string, string>
const meta = {
  food: { name: '摂取カロリー', icon: Utensils, unit: 'kcal', dot: 'bg-[#d66a4c]', tint: 'bg-[#fbede5] text-[#9e442f]', color: '#a74a35' },
  exercise: { name: '消費カロリー', icon: Flame, unit: 'kcal', dot: 'bg-[#65946a]', tint: 'bg-[#ebf3e7] text-[#3e6944]', color: '#426c48' },
  weight: { name: '体重', icon: Scale, unit: 'kg', dot: 'bg-[#aa80bc]', tint: 'bg-[#f1eaf6] text-[#74538a]', color: '#79568e' },
}
const weekdays = ['日', '月', '火', '水', '木', '金', '土']
const kinds: Kind[] = ['food', 'exercise', 'weight']
const foodCategories = [
  { id: 'staple', label: '主食' },
  { id: 'snack', label: 'おやつ' },
  { id: 'drink', label: '飲みもの' },
  { id: 'fruit', label: '果物' },
  { id: 'other', label: 'その他' },
] as const
type FoodCategory = typeof foodCategories[number]['id']
type Preset = { kind: 'food'; category: FoodCategory; name: string; value: number }
  | { kind: 'exercise'; category: 'exercise'; name: string; value: number }
type PresetRecord = Preset & { hidden?: true }
const defaultPresets: Preset[] = [
  { kind: 'food', category: 'staple', name: 'おにぎり', value: 180 },
  { kind: 'food', category: 'snack', name: 'せんべい', value: 10 },
  { kind: 'food', category: 'snack', name: 'あんまん', value: 360 },
  { kind: 'food', category: 'fruit', name: 'バナナ', value: 90 },
  { kind: 'exercise', category: 'exercise', name: 'ウォーキング', value: 150 },
  { kind: 'exercise', category: 'exercise', name: 'ランニング', value: 500 },
  { kind: 'exercise', category: 'exercise', name: 'サイクリング', value: 300 },
]
const presetKey = ({ category, name, value }: Preset) => `${category}-${value}-${encodeURIComponent(name.normalize('NFC'))}`
const isDefaultPreset = (key: string) => defaultPresets.some(preset => presetKey(preset) === key)
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseDay = (key: string) => new Date(`${key}T12:00:00`)
const monthOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const total = (rows: Entry[], kind: Kind) => rows.filter(row => row.kind === kind).reduce((sum, row) => sum + row.value, 0)
const weight = (rows: Entry[]) => rows.find(row => row.kind === 'weight')?.value
const number = (n: number) => n.toLocaleString('ja-JP', { maximumFractionDigits: 1 })
const previousDay = (key: string) => { const date = parseDay(key); date.setDate(date.getDate() - 1); return keyOf(date) }
const changeText = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)} kg`
const monthLabel = (date: Date) => `${date.getFullYear()}年 ${date.getMonth() + 1}月`
const dateLabel = (date: Date) => `${date.getMonth() + 1}月${date.getDate()}日（${weekdays[date.getDay()]}）`
const goalDeadline = (month: string) => `${month.slice(0, 4)}年${Number(month.slice(5))}月末`
const csvText = (value: string) => {
  // 表計算ソフトで数式として実行されないようにする。
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}


function demoDays(today: Date): Days {
  const data: Days = {}
  for (let i = 0; i < 31; i++) {
    if (i > 2 && i % 7 === 0) continue
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const foods = i === 0 ? [['おにぎり', 180], ['あんまん', 360], ['せんべい', 10]] as const : [['食事', 1360 + (i * 137) % 530]] as const
    data[keyOf(d)] = [
      ...foods.map(([name, value], j): Entry => ({ id: `f-${j}`, kind: 'food', name, value })),
      ...(i % 4 === 0 || i % 4 === 2 ? [{ id: 'e', kind: 'exercise' as const, name: i === 0 ? 'ランニング' : 'ウォーキング', value: i === 0 ? 500 : 140 + (i * 19) % 370 }] : []),
      ...(i % 3 !== 2 ? [{ id: 'w', kind: 'weight' as const, name: '体重', value: i === 0 ? 62.4 : Number((62.7 + i * .041 + (i % 4) * .07 - .07).toFixed(1)) }] : []),
    ]
  }
  return data
}

function demoComments(today: Date): Comments {
  const ago = (i: number) => keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i))
  return { [ago(2)]: 'よく眠れて、朝から体が軽い。', [ago(5)]: '外食が続いたので、明日は野菜を多めにしたい。', [ago(9)]: '久しぶりに長めに歩いた。' }
}

const card = 'rounded-[22px] border border-[#e5e8de] bg-white shadow-[0_2px_4px_#25342206]'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors'
const softButton = `${button} border border-[#dfe6d9] bg-white text-[#344a36] hover:bg-[#edf3e9]`
const greenButton = `${button} bg-[#294d36] text-white hover:bg-[#1d3c29]`

const pages = [
  { key: 'calendar', title: 'カレンダー', icon: CalendarDays },
  { key: 'report', title: '月間レポート', icon: BarChart3 },
  { key: 'help', title: 'ヘルプ', icon: CircleHelp },
] as const
type Page = typeof pages[number]['key']
type Route = Page | 'login' | 'home'
const pageFromHash = (): Route => {
  const hash = window.location.hash.slice(1)
  if (hash === 'login') return hash
  return pages.find(page => page.key === hash)?.key ?? 'home'
}

function GoogleMark() {
  return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.8-3.5 6.1-8.7 6.1-14.9z" />
    <path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.5-4.9l-6.6-5c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20.4 20.4 0 0 0 24 44z" />
    <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.2H5.8a20 20 0 0 0 0 17.6l6.8-5.2z" />
    <path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20.4 20.4 0 0 0 5.8 15.2l6.8 5.2C14.2 15.6 18.7 12 24 12z" />
  </svg>
}

const features = [
  { icon: Utensils, title: 'カロリー管理', text: '食事の摂取カロリーと運動の消費カロリーを、カレンダーで日ごとに記録できます。よく使う食事や運動はクイック入力で簡単に追加できます。' },
  { icon: Scale, title: '体重管理と目標体重', text: '体重を記録すると前日比がわかります。目標体重と期限を決めて、ダイエットや減量の進み具合をグラフで確認できます。' },
  { icon: Gauge, title: 'BMIの自動計算', text: '身長を一度登録すれば、体重からBMIを自動で計算し、標準の範囲かどうかを表示します。BMIの推移もグラフで振り返れます。' },
  { icon: BarChart3, title: '月間レポートと印刷', text: '1か月のカロリー・体重・BMIの変化と、日ごとのコメントをまとめて確認できます。CSV出力や印刷にも対応しています。' },
]

function LoginScreen({ ready, signing, error, onSignIn }: { ready: boolean; signing: boolean; error: string; onSignIn: () => void }) {
  return <div className="mx-auto max-w-280 px-4 py-6 sm:px-8 md:py-12">
    <div className="grid overflow-hidden rounded-[28px] border border-[#dfe7da] bg-white shadow-[0_18px_55px_#294d3612] md:grid-cols-[1.08fr_1fr]">
      <aside className="relative overflow-hidden bg-[#234632] px-6 py-7 text-white sm:px-9 md:p-10 lg:p-12">
        <svg aria-hidden="true" viewBox="0 0 510 520" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 size-full">
          <circle cx="480" cy="490" r="240" fill="#315840" /><circle cx="480" cy="490" r="187" fill="none" stroke="#55775a" /><circle cx="480" cy="490" r="122" fill="none" stroke="#55775a" />
        </svg>
        <div className="relative">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold tracking-[.14em] text-[#d4e7cb]"><Leaf size={17} aria-hidden="true" /> HEALTH JOURNAL</div>
          <p className="text-2xl leading-snug font-extrabold sm:text-[32px] md:text-[34px]">毎日の記録から、<br className="hidden md:block" />小さな変化が見えてくる。</p>
          <p className="mt-3 max-w-86.25 text-sm leading-7 text-[#e1eee0]">食事・運動・体重をひとつに。月間レポートで、記録の変化を振り返れます。</p>
          <div aria-hidden="true" className="mt-8 hidden max-w-85 rounded-2xl border border-[#dbe7d7] bg-[#fcfdf9] p-5 text-[#294d36] md:block">
            <div className="flex items-center justify-between gap-2 text-sm font-bold">
              <span className="flex items-center gap-2"><Activity size={17} /> 体重の推移</span>
              <span className="rounded-full bg-[#e7f0e2] px-2.5 py-1 text-xs">サンプル</span>
            </div>
            <svg viewBox="0 0 280 92" className="mt-4 w-full" fill="none">
              <path d="M0 17H280M0 42H280M0 67H280M0 91H280" stroke="#dfe8da" strokeDasharray="4 4" />
              <path d="m4 23 37 12 39-8 39 22 39-8 39 20 39-9 40 18v21H4z" fill="#edf4e9" />
              <path d="m4 23 37 12 39-8 39 22 39-8 39 20 39-9 40 18" stroke="#4b7852" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="276" cy="70" r="4" fill="#4b7852" />
            </svg>
          </div>
        </div>
      </aside>
      <section className="flex min-w-0 flex-col justify-center px-6 py-7 sm:px-9 md:p-10 lg:p-12" aria-labelledby="login-title">
        <p className="mb-2 text-sm font-bold tracking-[.12em] text-[#4c714b]">RON HEALTH ACCOUNT</p>
        <h1 id="login-title" className="text-[32px] leading-tight font-extrabold tracking-tight sm:text-[40px]">ログイン</h1>
        <p className="mt-3 text-sm leading-7 text-[#52624f]">Googleアカウントでログインして、自分の記録を保存しましょう。はじめての方も同じボタンから始められます。</p>
        <button type="button" disabled={!ready || signing} aria-busy={signing} onClick={onSignIn} className={`${softButton} mt-6 min-h-13 w-full rounded-xl border-[#bacbb7] disabled:bg-[#f1f4ee]`}>{!ready || signing ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <GoogleMark />}{!ready ? 'ログイン状態を確認中…' : signing ? 'Googleに接続中…' : 'Googleでログイン'}</button>
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#fae9e1] px-3 py-2.5 text-sm leading-6 text-[#8a3625]">{error}</p>}
        <p className="mt-3 flex items-center gap-2 text-sm text-[#52624f]"><LockKeyhole size={15} className="shrink-0" aria-hidden="true" />パスワードはGoogleの画面でのみ入力します。</p>
        <div className="mt-5 border-t border-[#e5e8de] pt-5">
          <a href="#calendar" className={`${button} w-full justify-between rounded-xl bg-[#edf3e9] text-[#294d36] hover:bg-[#e1ecdc]`}>ログインせずデモを試す <ArrowRight size={17} aria-hidden="true" /></a>
          <p className="mt-2 text-sm leading-6 text-[#52624f]">デモで入力した内容はアカウントに保存されません。</p>
        </div>
      </section>
    </div>
    <section aria-labelledby="features-title" className="mt-10 mb-8">
      <h2 id="features-title" className="text-xl font-extrabold sm:text-2xl">Ron Healthでできること</h2>
      <p className="mt-2 text-sm leading-7 text-[#52624f]">Ron Healthは、食事・運動・体重をひとつにまとめて記録できる健康管理アプリです。スマートフォンでもパソコンでも使えます。</p>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(({ icon: Icon, title, text }) => <li key={title} className={`${card} p-5`}>
          <span className="grid size-10 place-items-center rounded-xl bg-[#e7f0e2] text-[#294d36]"><Icon size={20} aria-hidden="true" /></span>
          <h3 className="mt-3 font-extrabold">{title}</h3>
          <p className="mt-2 text-sm leading-6 text-[#52624f]">{text}</p>
        </li>)}
      </ul>
    </section>
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-x-4 text-sm text-[#52624f]">
      <span>{copyright}</span><a href="#help" className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4"><CircleHelp size={16} aria-hidden="true" />使い方・ヘルプ</a>
    </footer>
  </div>
}

function SiteNav({ active, mobile = false }: { active: Page; mobile?: boolean }) {
  return <nav aria-label="メインナビゲーション" className={mobile
    ? 'fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-[#dfe6d9] bg-[#fcfdf9] px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-[0_-4px_18px_#233a2b0c] md:hidden print:hidden'
    : 'hidden items-center gap-4 md:flex lg:gap-8'}>
    {pages.map(({ key, title, icon: Icon }) => <a key={key} href={`#${key}`} aria-current={active === key ? 'page' : undefined}
      className={`relative flex items-center justify-center text-sm font-bold ${mobile ? 'mx-0.5 min-h-14 flex-col gap-0.5 rounded-xl px-0.5 text-center' : 'min-h-18 gap-1.5 px-1'} ${active === key ? mobile ? 'bg-[#e7f0e2] text-[#284f32]' : 'text-[#284f32] after:absolute after:inset-x-0 after:bottom-0 after:h-0.75 after:rounded-t-full after:bg-[#4c794d]' : 'text-[#52624f] hover:text-[#284f32]'}`}>
      <Icon size={mobile ? 19 : 16} aria-hidden="true" />{title}
    </a>)}
  </nav>
}

function MonthControls({ month, today, onPick }: { month: Date; today: Date; onPick: (month: Date) => void }) {
  return <div className="flex items-center gap-1.5" role="group" aria-label="表示月を変更">
    <button className={`${softButton} px-3`} aria-label="今月を表示" onClick={() => onPick(monthOf(today))}>今月</button>
    <button aria-label="前の月" className={`${softButton} size-11 px-0`} onClick={() => onPick(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={19} /></button>
    <button aria-label="次の月" className={`${softButton} size-11 px-0`} onClick={() => onPick(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={19} /></button>
  </div>
}

function BmiBadge({ bmi }: { bmi: number }) {
  const { label, tint } = bmiLevel(bmi)
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-sm font-bold ${tint}`}>{label}</span>
}

function Chart({ days, count, mode, goal, month, height }: { days: Entry[][]; count: number; mode: ChartMode; goal?: Goal | null; month: string; height?: number | null }) {
  const series = mode === 'bmi' ? [{ kind: 'weight' as const, color: BMI_COLOR }] : mode === 'weight' ? [{ kind: 'weight' as const, color: '#79568e' }] : [{ kind: 'food' as const, color: '#b8573f' }, { kind: 'exercise' as const, color: '#4d7850' }]
  const values = series.map(({ kind, color }) => ({ kind, color, points: days.flatMap((rows, index) => kind === 'weight' ? (weight(rows) !== undefined ? [{ index, value: mode === 'bmi' && height ? calcBmi(weight(rows)!, height) : weight(rows)! }] : []) : (rows.some(row => row.kind === kind) ? [{ index, value: total(rows, kind) }] : [])) }))
  const all = values.flatMap(item => item.points.map(point => point.value))
  const target = mode === 'weight' ? goal : null
  const hasRecords = all.length > 0
  if (target) all.push(target.weight)
  if (!all.length) return <div className="grid min-h-52 place-items-center rounded-2xl bg-[#f7f9f4] px-4 text-center text-sm text-[#51634e]">{emptyChartText(mode)}</div>
  const { low, high } = chartRange(mode, all)
  const x = (i: number) => 8 + (i / (count - 1)) * 572
  const y = (n: number) => 132 - ((n - low) / (high - low)) * 120
  const latest = values[0].points[values[0].points.length - 1]
  return <div>
    {mode === 'bmi' && <p className="mb-4 flex flex-wrap items-center gap-2 text-sm font-bold text-[#52624f]">{latest.index + 1}日の記録<span className="font-display text-2xl leading-none text-[#233a2b] tabular-nums">{latest.value.toFixed(1)}</span><BmiBadge bmi={latest.value} /></p>}
    <div className="flex gap-2" role="img" aria-label={`${mode === 'bmi' ? 'BMI' : mode === 'weight' ? '体重（kg）' : '摂取・消費カロリー（kcal）'}の月間推移。${mode === 'bmi' ? `標準の範囲は${BMI_LOW}以上${BMI_HIGH}未満です。` : ''}${target ? `目標は${target.weight.toFixed(1)} kg、期限は${goalDeadline(target.month)}です。` : ''}記録の数値はCSVでも確認できます。`}>
      <div aria-hidden="true" className="flex h-40 w-11 shrink-0 flex-col justify-between pt-1 pb-1 text-right text-xs tabular-nums text-[#52644f]">{[high, (high + low) / 2, low].map((n) => <span key={n}>{number(n)}</span>)}</div>
      <div aria-hidden="true" className="min-w-0 flex-1">
        <svg viewBox="0 0 588 144" preserveAspectRatio="none" className="h-40 w-full overflow-visible">
          {mode === 'bmi' && <rect x="8" width="572" y={y(BMI_HIGH)} height={y(BMI_LOW) - y(BMI_HIGH)} fill={BMI_BAND} />}
          {[12, 72, 132].map(i => <line key={i} x1="8" x2="580" y1={i} y2={i} stroke="#e0e6d9" strokeDasharray="4 4" />)}
          {target && <line x1="8" x2="580" y1={y(target.weight)} y2={y(target.weight)} stroke="#a14c36" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
          {values.map(({ kind, color, points }) => <g key={kind}>
            <polyline points={points.map(point => `${x(point.index)},${y(point.value)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {points.map(point => <circle key={point.index} cx={x(point.index)} cy={y(point.value)} r="3" fill={color}><title>{mode === 'bmi' ? `${point.index + 1}日: BMI ${point.value.toFixed(1)}（${bmiLevel(point.value).label}）` : `${point.index + 1}日: ${number(point.value)} ${meta[kind].unit}`}</title></circle>)}
          </g>)}
        </svg>
        <div className="flex justify-between px-1 text-xs text-[#52644f]">{[1, 7, 14, 21, count].map(day => <span key={day}>{day}日</span>)}</div>
      </div>
    </div>
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">{mode === 'bmi' ? <><span className="inline-flex items-center gap-2 text-sm font-medium text-[#50604d]"><span className="size-2 rounded-full bg-[#3f6f86]" />BMI</span><span className="inline-flex items-center gap-2 text-sm font-medium text-[#50604d]"><span className="h-3 w-5 rounded-sm border border-[#c5d9ba] bg-[#e3efdc]" />標準の範囲（{BMI_LOW}以上{BMI_HIGH}未満）</span></> : series.map(({ kind }) => <Legend key={kind} kind={kind} />)}{target && <span className="inline-flex items-center gap-2 text-sm font-bold text-[#8a422f]"><span className="w-5 border-t-2 border-dashed" />目標 {target.weight.toFixed(1)} kg（{goalDeadline(target.month)}{target.month === month ? '・期限月' : ''}）</span>}</div>
    {!hasRecords && <p className="mt-3 text-sm text-[#52624f]">この月の体重記録はまだありません。破線は目標の目安です。</p>}
  </div>
}

function Legend({ kind }: { kind: Kind }) {
  return <span className="inline-flex items-center gap-2 text-sm font-medium text-[#50604d]"><span className={`size-2 rounded-full ${meta[kind].dot}`} />{meta[kind].name}</span>
}

function FoodTabs({ category, onChange }: { category: FoodCategory; onChange: (category: FoodCategory) => void }) {
  const tabs = useRef<HTMLDivElement>(null)
  return <div ref={tabs} role="tablist" aria-label="食事のカテゴリ" className="mb-3 flex flex-wrap gap-1 border-b border-[#e5e8de] pb-1">
    {foodCategories.map(({ id, label }, index) => <button
      key={id} id={`quick-tab-${id}`} type="button" role="tab" aria-selected={id === category} aria-controls={`quick-panel-${id}`} tabIndex={id === category ? 0 : -1}
      className={`min-h-11 rounded-lg px-2 text-sm font-bold sm:px-3 ${id === category ? 'bg-[#e7f0e2] text-[#294d36]' : 'text-[#52624f] hover:bg-[#f1f4eb]'}`}
      onClick={() => onChange(id)}
      onKeyDown={event => {
        const last = foodCategories.length - 1
        const next = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
          : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
          : event.key === 'Home' ? 0 : event.key === 'End' ? last : undefined
        if (next === undefined) return
        event.preventDefault()
        onChange(foodCategories[next].id)
        tabs.current?.querySelectorAll('button')[next]?.focus()
      }}
    >{label}</button>)}
  </div>
}

export default function App() {
  const [today] = useState(() => new Date())
  const todayKey = keyOf(today)
  const [selected, setSelected] = useState(todayKey)
  const [month, setMonth] = useState(() => monthOf(today))
  const [demo, setDemo] = useState(() => demoDays(today))
  const [cloud, setCloud] = useState<Days>({})
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(!auth)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [signing, setSigning] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [error, setError] = useState('')
  const [demoPresets, setDemoPresets] = useState<PresetRecord[]>([])
  const [cloudPresets, setCloudPresets] = useState<PresetRecord[]>([])
  const [presetStatus, setPresetStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [managePresets, setManagePresets] = useState(false)
  const [presetNotice, setPresetNotice] = useState('')
  const [editor, setEditor] = useState<Kind>('food')
  const [foodTab, setFoodTab] = useState<FoodCategory>('staple')
  const [saveCategory, setSaveCategory] = useState<FoodCategory>('staple')
  const [addPreset, setAddPreset] = useState(false)
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [route, setRoute] = useState(pageFromHash)
  const active = route === 'home' || route === 'login' ? (user ? 'calendar' : 'login') : route
  const [demoGoal, setDemoGoal] = useState<Goal | null>(null)
  const [cloudGoal, setCloudGoal] = useState<Goal | null>(null)
  const [goalStatus, setGoalStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [goalWeight, setGoalWeight] = useState('')
  const [goalMonth, setGoalMonth] = useState('')
  const [goalBusy, setGoalBusy] = useState(false)
  const [goalError, setGoalError] = useState('')
  const [demoHeight, setDemoHeight] = useState<number | null>(null)
  const [cloudHeight, setCloudHeight] = useState<number | null>(null)
  const [heightStatus, setHeightStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [editingHeight, setEditingHeight] = useState(false)
  const [demoNotes, setDemoNotes] = useState(() => demoComments(today))
  const [cloudNotes, setCloudNotes] = useState<Comments>({})
  const [drafts, setDrafts] = useState<Comments>({})
  const [printComments, setPrintComments] = useState(true)
  const [printWaiting, setPrintWaiting] = useState(false)
  const [printPreview, setPrintPreview] = useState<{ files: PrintFiles | null; monthLabel: string } | null>(null)
  const stopPrintWatch = useRef<(() => void) | undefined>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const goalDialog = useRef<HTMLDialogElement>(null)
  const manageButton = useRef<HTMLButtonElement>(null)
  const dailyPanel = useRef<HTMLElement>(null)
  const main = useRef<HTMLElement>(null)
  const previousPage = useRef(active)
  const days = user ? cloud : demo
  const goal = user ? cloudGoal : demoGoal
  const canEditGoal = authReady && (!user || goalStatus === 'ready') && !goalBusy
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const monthKeys = useMemo(() => Array.from({ length: count }, (_, i) => keyOf(new Date(month.getFullYear(), month.getMonth(), i + 1))), [month, count])
  const monthDays = monthKeys.map(key => days[key] ?? [])
  const visibleMonth = keyOf(month).slice(0, 7)
  const currentMonth = todayKey.slice(0, 7)
  const rows = days[selected] ?? []
  const personalPresets = user ? cloudPresets : demoPresets
  const presetOverrides = new Map(personalPresets.map(preset => [presetKey(preset), preset]))
  const presets = [
    ...defaultPresets.flatMap(preset => presetOverrides.get(presetKey(preset))?.hidden ? [] : [preset]),
    ...personalPresets.filter(preset => !preset.hidden && !isDefaultPreset(presetKey(preset))),
  ]
  const canManagePresets = !user || presetStatus === 'ready'
  const selectedDate = parseDay(selected)
  const currentWeight = weight(rows)
  const latestWeight = useMemo(() => {
    let latest: { day: string; value: number } | undefined
    for (const [day, entries] of Object.entries(days)) {
      const amount = weight(entries)
      if (amount !== undefined && (!latest || day > latest.day)) latest = { day, value: amount }
    }
    return latest
  }, [days])
  const priorWeight = weight(days[previousDay(selected)] ?? [])
  const change = currentWeight !== undefined && priorWeight !== undefined ? currentWeight - priorWeight : undefined
  const goalGap = goal && latestWeight ? Math.round((latestWeight.value - goal.weight) * 10) / 10 : undefined
  const height = user ? cloudHeight : demoHeight
  const canEditHeight = authReady && (!user || heightStatus === 'ready')
  const comments = user ? cloudNotes : demoNotes
  const monthComments = monthKeys.filter(key => comments[key]).map(key => ({ key, date: dateLabel(parseDay(key)), text: comments[key] }))
  const bmiSource = useMemo(() => {
    let source: { day: string; value: number } | undefined
    for (const [day, entries] of Object.entries(days)) {
      const amount = weight(entries)
      if (amount !== undefined && day <= selected && (!source || day > source.day)) source = { day, value: amount }
    }
    return source
  }, [days, selected])
  const bmi = height && bmiSource ? calcBmi(bmiSource.value, height) : undefined
  const inputWeight = Number(value)
  const inputBmi = editor === 'weight' && height && Number.isFinite(inputWeight) && inputWeight > 0 && inputWeight <= 1000 ? calcBmi(inputWeight, height) : undefined

  useEffect(() => {
    const updatePage = () => setRoute(pageFromHash())
    window.addEventListener('hashchange', updatePage)
    return () => window.removeEventListener('hashchange', updatePage)
  }, [])
  useEffect(() => {
    if (previousPage.current === active) return
    previousPage.current = active
    stopPrintWatch.current?.()
    setEditingHeight(false)
    setPrintWaiting(false)
    setPrintPreview(null)
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [active])
  useEffect(() => {
    if (route !== 'login' || !user) return
    window.history.replaceState(null, '', '#calendar')
    setRoute('calendar')
  }, [route, user])

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, account => { setCloud({}); setLoaded(false); setCloudPresets([]); setPresetStatus('loading'); setCloudGoal(null); setGoalStatus('loading'); setCloudHeight(null); setHeightStatus('loading'); setEditingHeight(false); setCloudNotes({}); setDrafts({}); setError(''); setUser(account); setAuthReady(true) }, () => { setAuthReady(true); setLoginError('ログイン状態を確認できませんでした。通信環境を確認してから、もう一度お試しください。') })
  }, [])
  useEffect(() => {
    if (!user || !db) return
    return onSnapshot(collection(db, 'users', user.uid, 'days'), snapshot => {
      setCloud(Object.fromEntries(snapshot.docs.map(item => [item.id, item.data().entries as Entry[]])))
      setCloudNotes(Object.fromEntries(snapshot.docs.flatMap(item => { const note: unknown = item.data().comment; return typeof note === 'string' && note ? [[item.id, note]] : [] })))
      setLoaded(true)
    }, () => { setLoaded(false); setError('記録を読み込めません。Firestore の設定とアクセスルールをご確認ください。') })
  }, [user])
  useEffect(() => {
    if (!user || !db) return
    return onSnapshot(doc(db, 'users', user.uid, 'settings', 'weightGoal'), snapshot => {
      setCloudGoal(snapshot.exists() ? snapshot.data() as Goal : null)
      setGoalStatus('ready')
    }, () => { setCloudGoal(null); setGoalStatus('unavailable') })
  }, [user])

  useEffect(() => {
    if (!user || !db) return
    return onSnapshot(doc(db, 'users', user.uid, 'settings', 'profile'), snapshot => {
      const stored: unknown = snapshot.data()?.height
      setCloudHeight(typeof stored === 'number' && stored > 0 ? stored : null)
      setHeightStatus('ready')
    }, () => { setCloudHeight(null); setHeightStatus('unavailable') })
  }, [user])

  async function saveHeight(next: number | null) {
    if (!canEditHeight) return false
    if (!user) {
      setDemoHeight(next)
      return true
    }
    if (!db) return false
    try {
      const ref = doc(db, 'users', user.uid, 'settings', 'profile')
      if (next === null) await deleteDoc(ref)
      else await setDoc(ref, { height: next })
      return true
    } catch { return false }
  }
  async function saveComment(key: string, comment: string) {
    if (!user) {
      setDemoNotes(previous => {
        const { [key]: _, ...rest } = previous
        return comment ? { ...rest, [key]: comment } : rest
      })
      return true
    }
    if (!db || !loaded || busy) return false
    const store = db
    setBusy(true)
    try {
      const ref = doc(store, 'users', user.uid, 'days', key)
      await runTransaction(store, async transaction => {
        const snapshot = await transaction.get(ref)
        const entries = (snapshot.data()?.entries as Entry[] | undefined) ?? []
        transaction.set(ref, comment ? { entries, comment } : { entries })
      })
      return true
    } catch { return false }
    finally { setBusy(false) }
  }
  function setDraft(key: string, draft: string | undefined) {
    setDrafts(previous => {
      const { [key]: _, ...rest } = previous
      return draft === undefined ? rest : { ...rest, [key]: draft }
    })
  }

  function openGoal() {
    setGoalWeight(goal ? goal.weight.toFixed(1) : latestWeight?.value.toFixed(1) ?? '')
    setGoalMonth(goal?.month ?? currentMonth)
    setGoalError('')
    goalDialog.current?.showModal()
  }
  async function saveGoal(next: Goal | null) {
    if (!canEditGoal) return
    setGoalError('')
    if (!user) {
      setDemoGoal(next)
      goalDialog.current?.close()
      return
    }
    if (!db) return
    setGoalBusy(true)
    try {
      const ref = doc(db, 'users', user.uid, 'settings', 'weightGoal')
      if (next) await setDoc(ref, next)
      else await deleteDoc(ref)
      goalDialog.current?.close()
    } catch {
      setGoalError('目標を保存できませんでした。通信状態と Firestore のアクセスルールをご確認ください。')
    } finally { setGoalBusy(false) }
  }
  function submitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(goalWeight)
    if (!Number.isFinite(amount) || amount < .1 || amount > 1000 || !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(goalMonth) || goalMonth.startsWith('0000')) {
      setGoalError('目標体重と期限を確認してください。期限は YYYY-MM の形式で入力できます。')
      return
    }
    void saveGoal({ weight: Math.round(amount * 10) / 10, month: goalMonth })
  }
  useEffect(() => {
    if (!user || !db) return
    return onSnapshot(collection(db, 'users', user.uid, 'quickEntries'), snapshot => {
      setCloudPresets(snapshot.docs.map(item => item.data() as PresetRecord).sort((a, b) => a.name.localeCompare(b.name, 'ja') || a.value - b.value))
      setPresetStatus('ready')
    }, () => {
      setCloudPresets([])
      setPresetStatus('unavailable')
      setAddPreset(false)
    })
  }, [user])

  function pickMonth(next: Date) {
    setMonth(next)
    setSelected(keyOf(next) === keyOf(monthOf(today)) ? todayKey : keyOf(next))
  }
  async function login() {
    if (!authReady || signing || user) return
    if (!auth) { setLoginError('Firebaseの接続設定が見つかりません。Makeの環境変数を確認してください。'); return }
    setSigning(true)
    setLoginError('')
    try {
      await signInWithPopup(auth, new GoogleAuthProvider())
    } catch (cause) {
      const code = cause instanceof FirebaseError ? cause.code : ''
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return
      setLoginError(code === 'auth/popup-blocked'
        ? 'Googleの画面を開けませんでした。公開URLを別タブで開き、ポップアップを許可してから再度お試しください。'
        : code === 'auth/unauthorized-domain'
          ? 'このURLはFirebaseの承認済みドメインに登録されていません。公開URLのホスト名をご確認ください。'
          : code === 'auth/network-request-failed'
            ? 'Googleに接続できませんでした。インターネット接続を確認してから再度お試しください。'
            : code === 'auth/operation-not-allowed'
              ? 'このFirebaseプロジェクトでGoogleログインが有効になっていません。'
              : 'Googleログインを完了できませんでした。時間をおいて再度お試しください。')
    } finally { setSigning(false) }
  }
  async function logout() {
    if (!auth || !user || signing) return
    setSigning(true)
    setError('')
    setLoginError('')
    try {
      await signOut(auth)
      window.history.replaceState(null, '', '#login')
      setRoute('login')
    } catch {
      setError('ログアウトできませんでした。もう一度お試しください。')
    } finally { setSigning(false) }
  }
  function setKind(kind: Kind) {
    setEditor(kind)
    setName('')
    const initialWeight = currentWeight ?? latestWeight?.value
    setValue(kind === 'weight' && initialWeight !== undefined ? String(initialWeight) : '')
    setManagePresets(false)
    setPresetNotice('')
    setAddPreset(false)
    setSaveCategory(foodTab)
  }
  async function removePreset(preset: Preset) {
    if (busy || !canManagePresets) return
    if (!window.confirm(`「${preset.name} ${number(preset.value)} kcal」をクイック入力から削除しますか？過去の記録は残ります。`)) return
    const key = presetKey(preset)
    const hiddenPreset = isDefaultPreset(key) ? { ...preset, hidden: true as const } : undefined
    manageButton.current?.focus()
    setPresetNotice('')
    setError('')
    if (!user) {
      setDemoPresets(previous => {
        const remaining = previous.filter(item => presetKey(item) !== key)
        return hiddenPreset ? [...remaining, hiddenPreset] : remaining
      })
      setPresetNotice(`「${preset.name}」をクイック入力から削除しました。`)
      return
    }
    if (!db) return
    setBusy(true)
    try {
      const ref = doc(db, 'users', user.uid, 'quickEntries', key)
      if (hiddenPreset) await setDoc(ref, hiddenPreset)
      else await deleteDoc(ref)
      setPresetNotice(`「${preset.name}」をクイック入力から削除しました。`)
    } catch {
      setError('候補を削除できませんでした。通信状態と Firestore のアクセスルールをご確認ください。')
    } finally {
      setBusy(false)
      manageButton.current?.focus()
    }
  }
  function openEditor(kind: Kind = 'food') {
    setError('')
    setKind(kind)
    dialog.current?.showModal()
  }
  async function saveRows(next: Entry[], preset?: Preset) {
    if (user && (!db || !loaded)) return false
    const key = selected
    setError('')
    if (!user) {
      setDemo(previous => ({ ...previous, [key]: next }))
      if (preset) setDemoPresets(previous => [...previous.filter(item => presetKey(item) !== presetKey(preset)), preset])
      return true
    }
    setBusy(true)
    try {
      const dayRef = doc(db!, 'users', user.uid, 'days', key)
      if (preset) {
        const batch = writeBatch(db!)
        batch.set(dayRef, { entries: next }, { merge: true })
        batch.set(doc(db!, 'users', user.uid, 'quickEntries', presetKey(preset)), preset)
        await batch.commit()
      } else {
        // 同じ日のコメントを消さないよう、entries だけを更新する。
        await setDoc(dayRef, { entries: next }, { merge: true })
      }
      return true
    } catch { setError('保存できませんでした。通信状態と Firestore の設定をご確認ください。'); return false }
    finally { setBusy(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || (addPreset && !canManagePresets)) return
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount <= 0 || (editor !== 'weight' && !name.trim())) return
    const entry: Entry = { id: crypto.randomUUID(), kind: editor, name: editor === 'weight' ? '体重' : name.trim(), value: amount }
    const next = [...(editor === 'weight' ? rows.filter(row => row.kind !== 'weight') : rows), entry]
    if (next.length > 200) { setError('1日の記録は200件までです。'); return }
    const preset: Preset | undefined = !addPreset || editor === 'weight' ? undefined : editor === 'food'
      ? { kind: 'food', category: saveCategory, name: entry.name, value: amount }
      : { kind: 'exercise', category: 'exercise', name: entry.name, value: amount }
    const newPreset = preset && !presets.some(item => presetKey(item) === presetKey(preset)) ? preset : undefined
    if (await saveRows(next, newPreset)) {
      if (preset?.kind === 'food') setFoodTab(preset.category)
      dialog.current?.close()
    }
  }
  function renderPresets(category: Preset['category']) {
    const choices = presets.filter(preset => preset.category === category)
    if (!choices.length) return <p className="px-2 py-2 text-sm leading-6 text-[#52624f]">このカテゴリにはまだ候補がありません。下の入力欄から新しく追加できます。</p>
    return <div className="flex max-h-40 flex-wrap items-start gap-2 overflow-y-auto p-1">
      {choices.map(preset => {
        const label = `${preset.name} ${number(preset.value)} kcal`
        return managePresets
          ? <button key={presetKey(preset)} type="button" disabled={busy || !canManagePresets} aria-label={`${label}をクイック入力から削除`} className={`${button} max-w-full border border-[#efdbd1] bg-[#fff7f3] py-2 text-left text-[#8a3625] hover:bg-[#fae9e1] disabled:opacity-60`} onClick={() => void removePreset(preset)}><Trash2 size={16} className="shrink-0" aria-hidden="true" /><span className="min-w-0 wrap-anywhere">{label}</span></button>
          : <button key={presetKey(preset)} type="button" disabled={busy} aria-pressed={preset.name === name && preset.value === Number(value)} className={`${softButton} max-w-full flex-wrap justify-start gap-x-2 gap-y-0 py-2 text-left aria-pressed:bg-[#e4eee0]`} onClick={() => { setName(preset.name); setValue(String(preset.value)); if (preset.kind === 'food') setSaveCategory(preset.category) }}><span className="min-w-0 wrap-anywhere">{preset.name}</span><span className="whitespace-nowrap font-medium">{number(preset.value)} kcal</span></button>
      })}
    </div>
  }
  function download() {
    const values = [['日付', '摂取カロリー (kcal)', '消費カロリー (kcal)', '体重 (kg)', '体重前日比 (kg)', 'BMI', 'BMI判定', 'コメント'], ...monthKeys.map((key, index) => {
      const entries = monthDays[index], w = weight(entries), prior = weight(days[previousDay(key)] ?? [])
      const dayBmi = w !== undefined && height ? calcBmi(w, height) : undefined
      return [key, ...(['food', 'exercise'] as const).map(kind => entries.some(row => row.kind === kind) ? total(entries, kind) : ''), w ?? '', w !== undefined && prior !== undefined ? (w - prior).toFixed(1) : '',
        dayBmi?.toFixed(1) ?? '', dayBmi !== undefined ? bmiLevel(dayBmi).label : '', csvText(comments[key] ?? '')]
    })]
    const url = URL.createObjectURL(new Blob(['\ufeff', values.map(row => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url; link.download = `ron-health-${keyOf(month).slice(0, 7)}.csv`; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function printReport() {
    if (!isIosDevice()) {
      window.print()
      return
    }
    if (printWaiting) return
    const series = (kind: Kind, color: string, dot: string): PrintSeries => ({
      label: meta[kind].name, color, dot,
      points: monthDays.flatMap((entries, index) => entries.some(row => row.kind === kind) ? [{ index, value: kind === 'weight' ? weight(entries)! : total(entries, kind) }] : []),
    })
    setPrintWaiting(true)
    stopPrintWatch.current = tryNativePrint(() => {
      setPrintWaiting(false)
      setPrintPreview(null)
    }, () => {
      setPrintWaiting(false)
      let files: PrintFiles | null = null
      try {
        const weights = series('weight', '#79568e', '#aa80bc')
        const bmiCharts: PrintChart[] = height ? [{ title: 'BMIの推移', unit: `身長 ${height.toFixed(1)} cm`, mode: 'bmi',
          series: [{ label: 'BMI', color: BMI_COLOR, dot: BMI_COLOR, points: weights.points.map(point => ({ index: point.index, value: calcBmi(point.value, height) })) }] }] : []
        files = createPrintFiles({
          monthKey: visibleMonth, monthLabel: monthLabel(month), demo: !user, count,
          charts: [
            { title: '体重の推移', unit: 'kg', mode: 'weight', series: [weights],
              target: goal ? { value: goal.weight, label: `目標 ${goal.weight.toFixed(1)} kg（${goalDeadline(goal.month)}${goal.month === visibleMonth ? '・期限月' : ''}）` } : undefined },
            ...bmiCharts,
            { title: 'カロリーの推移', unit: 'kcal', mode: 'calories', series: [series('food', '#b8573f', '#d66a4c'), series('exercise', '#4d7850', '#65946a')] },
          ],
          comments: printComments ? monthComments : [],
        })
      } catch { /* ダイアログで案内する */ }
      setPrintPreview({ files, monthLabel: monthLabel(month) })
    })
  }
  const canEdit = authReady && (!user || loaded) && !busy
  const heightNotice = !authReady || (user && heightStatus === 'loading') ? '身長を読み込み中…' : user && heightStatus === 'unavailable' ? '身長を読み込めません。Firestore のアクセスルールをご確認ください。' : '身長を登録すると、体重からBMIを自動で計算します。'
  const heightButton = <button type="button" className={`${softButton} disabled:opacity-60 print:hidden`} disabled={!canEditHeight} onClick={() => setEditingHeight(true)}>{height ? <Pencil size={16} aria-hidden="true" /> : <Ruler size={16} aria-hidden="true" />}{height ? '身長を修正' : '身長を登録'}</button>

  const goalSection = <section aria-labelledby="goal-title" className={`${card} mb-5 bg-[#f9fbf6] p-4 sm:p-5 print:hidden`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#e7f0e2] text-[#294d36]"><Target size={22} aria-hidden="true" /></span>
        <div><h2 id="goal-title" className="text-lg font-extrabold">体重の目標</h2>
          <p className="text-sm leading-6 text-[#52624f]">{!authReady || (user && goalStatus === 'loading') ? '目標を読み込み中…' : user && goalStatus === 'unavailable' ? '目標を読み込めません。Firestore のアクセスルールをご確認ください。' : goal ? `期限：${goalDeadline(goal.month)}${currentMonth > goal.month ? '（期限経過）' : ''}` : '目標体重と期限を設定して、記録と比べましょう。'}</p></div>
      </div>
      <button type="button" className={`${softButton} disabled:opacity-60`} disabled={!canEditGoal} onClick={openGoal}>{goal ? <Pencil size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}{goal ? '目標を編集' : '目標を設定'}</button>
    </div>
    {goal && <dl className="mt-4 grid gap-2 border-t border-[#e1e8dc] pt-4 sm:grid-cols-3 sm:gap-4">
      <div className="rounded-xl bg-white px-3 py-2"><dt className="text-sm font-bold text-[#52624f]">最新の体重{latestWeight ? `（${latestWeight.day.replaceAll('-', '/')}）` : ''}</dt><dd className="mt-1 text-lg font-extrabold tabular-nums">{latestWeight ? `${latestWeight.value.toFixed(1)} kg` : '記録なし'}</dd></div>
      <div className="rounded-xl bg-white px-3 py-2"><dt className="text-sm font-bold text-[#52624f]">目標体重</dt><dd className="mt-1 text-lg font-extrabold tabular-nums">{goal.weight.toFixed(1)} kg</dd></div>
      <div className="rounded-xl bg-[#e7f0e2] px-3 py-2"><dt className="text-sm font-bold text-[#38563e]">最新の体重と目標の差</dt><dd className="mt-1 text-lg font-extrabold tabular-nums">{goalGap === undefined ? '体重を記録してください' : goalGap === 0 ? '目標体重と一致' : `${Math.abs(goalGap).toFixed(1)} kg ${goalGap > 0 ? '上回っています' : '下回っています'}`}</dd></div>
    </dl>}
  </section>

  return <div className="min-h-screen bg-[#f6f7f1] text-[#233a2b] print:bg-white">
    <header className="border-b border-[#e2e7db] bg-[#fcfdf9] print:hidden">
      <div className="mx-auto flex min-h-16 max-w-345 flex-wrap items-center justify-between gap-x-3 px-4 sm:px-8 md:min-h-18 lg:px-12">
        <a href={active === 'login' ? '#login' : '#calendar'} className="flex min-h-11 items-center gap-2.5 rounded-lg"><BrandMark /><span className="font-display text-[23px] font-bold tracking-tight">Ron Health<span className="text-[#6c9160]">.</span></span></a>
        {active !== 'login' && <SiteNav active={active} />}
        {user ? <button onClick={() => void logout()} disabled={signing || busy || goalBusy} className={`${softButton} px-3 sm:px-4 disabled:opacity-60`}><LogOut size={16} aria-hidden="true" />ログアウト</button>
          : active !== 'login' && <a href="#login" className={`${softButton} px-3 sm:px-4`}><LogIn size={16} aria-hidden="true" />ログイン</a>}
      </div>
    </header>
    {active !== 'login' && <SiteNav active={active} mobile />}

    {active === 'login' ? <main key="login" ref={main} tabIndex={-1} aria-labelledby="login-title" className="focus:outline-none">
      <LoginScreen ready={authReady} signing={signing} error={loginError} onSignIn={() => void login()} />
    </main> :
    <main key="app" ref={main} tabIndex={-1} aria-labelledby={active === 'calendar' ? 'dashboard-title' : active === 'report' ? 'report-title' : 'help-title'} className="mx-auto max-w-345 px-4 pt-7 pb-[calc(5.5rem+env(safe-area-inset-bottom))] focus:outline-none sm:px-8 sm:pt-10 md:pb-12 lg:px-12 print:max-w-none print:p-0">
      {error && <p role="alert" className="mb-4 rounded-xl bg-[#fae9e1] px-4 py-3 text-sm font-medium text-[#8a3625] print:hidden">{error}</p>}
      {active === 'calendar' && <>
      <section className="print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-bold tracking-widest text-[#4c714b]"><span className="h-px w-6 bg-[#678c5e]" /> HEALTH JOURNAL</div>
            <h1 id="dashboard-title" className="text-[30px] leading-tight font-extrabold tracking-[-.065em] sm:text-[40px]">ヘルスダッシュボード</h1>
            <p className="mt-3 text-sm leading-6 text-[#52624f]">食事と運動、体重をひとつに。毎日の小さな変化を記録しましょう。</p>
          </div>
          <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#dce7d4] bg-[#eef3e8] px-3 text-sm font-bold text-[#486347]"><span className="size-2 rounded-full bg-[#64855b]" />{!authReady ? '接続を確認中' : user ? 'マイ記録' : 'デモモード'}</span>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3 sm:gap-4">
          {kinds.map(kind => {
            const { icon: Icon, name: label, tint, unit } = meta[kind]
            const amount = kind === 'weight' ? currentWeight : total(rows, kind)
            return <div key={kind} className={`${card} flex min-h-27 items-start gap-3.5 p-4 sm:p-5`}>
              <span className={`grid size-11 shrink-0 place-items-center rounded-[14px] ${tint}`}><Icon size={21} strokeWidth={1.8} /></span>
              <div className="min-w-0 grow"><p className="text-sm font-bold text-[#4a5d48]">{label}</p><p className="mt-1 flex flex-wrap items-baseline gap-1.5"><span className="font-display text-[33px] leading-none font-bold tracking-tight tabular-nums">{amount === undefined ? '—' : kind === 'weight' ? amount.toFixed(1) : number(amount)}</span><span className="text-sm font-medium text-[#52624f]">{unit}</span></p></div>
              {kind === 'weight' && change !== undefined && <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f1ecf5] px-2 py-1 text-xs font-bold text-[#705284]">{change < 0 && <ArrowDownRight size={13} />}{changeText(change)}</span>}
            </div>
          })}
        </div>
        <section aria-labelledby="bmi-title" className={`${card} mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:mt-4 sm:px-5`}>
          <div className="flex min-w-0 grow items-center gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-[#e6eff3] text-[#3f6f86]"><Gauge size={21} strokeWidth={1.8} aria-hidden="true" /></span>
            <div className="min-w-0">
              <h2 id="bmi-title" className="text-sm font-bold text-[#4a5d48]">BMI</h2>
              {bmi !== undefined && bmiSource ? <>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-display text-[33px] leading-none font-bold tracking-tight tabular-nums">{bmi.toFixed(1)}</span><BmiBadge bmi={bmi} /></p>
                <p className="mt-2 text-sm leading-6 text-[#52624f]">身長 {height!.toFixed(1)} cm・{bmiSource.day === selected ? '' : `${bmiSource.day.slice(0, 4) === selected.slice(0, 4) ? '' : `${bmiSource.day.slice(0, 4)}年`}${dateLabel(parseDay(bmiSource.day))}の`}体重 {bmiSource.value.toFixed(1)} kg から計算（標準は{BMI_LOW}以上{BMI_HIGH}未満、成人向けの目安）</p>
              </> : <p className="mt-1 text-sm leading-6 text-[#52624f]">{height ? `身長 ${height.toFixed(1)} cm。体重を記録するとBMIを表示します。` : heightNotice}</p>}
            </div>
          </div>
          {heightButton}
        </section>
      </section>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)] print:hidden">
        <section aria-labelledby="calendar-title" className={`${card} min-w-0 overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5">
            <div><p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#587451]"><CalendarDays size={15} /> カレンダー</p><h2 id="calendar-title" className="text-[25px] font-extrabold tracking-tight sm:text-[29px]">{monthLabel(month)}</h2></div>
            <MonthControls month={month} today={today} onPick={pickMonth} />
          </div>
          <div className="mx-3 sm:mx-6">
            <div className="grid grid-cols-7 rounded-t-xl bg-[#f0f3ea]">{weekdays.map((day, i) => <span key={day} className={`py-2.5 text-center text-sm font-bold ${i === 0 ? 'text-[#9c4b3e]' : i === 6 ? 'text-[#436679]' : 'text-[#52624f]'}`}>{day}</span>)}</div>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-b-xl border border-[#e8ece2] bg-[#e8ece2]">
              {Array.from({ length: Math.ceil((month.getDay() + count) / 7) * 7 }, (_, i) => {
                const day = i - month.getDay() + 1
                if (day < 1 || day > count) return <div key={i} aria-hidden="true" className="min-h-12.75 bg-[#f8f9f5] sm:min-h-15.5" />
                const key = monthKeys[day - 1], selectedDay = key === selected, entryKinds = kinds.filter(kind => (days[key] ?? []).some(row => row.kind === kind)), marks = [...entryKinds.map(kind => meta[kind].name), ...(comments[key] ? ['コメント'] : [])]
                return <button key={i} onClick={() => setSelected(key)} aria-pressed={selectedDay} aria-current={key === todayKey ? 'date' : undefined} aria-label={`${dateLabel(parseDay(key))}、${marks.length ? marks.join('・') + 'の記録あり' : '記録なし'}`} className={`relative flex min-h-12.75 min-w-0 flex-col items-center justify-center gap-1 rounded-none px-0.5 text-sm font-bold focus-visible:z-10 focus-visible:outline-offset-[-3px] sm:min-h-15.5 ${selectedDay ? 'z-1 bg-[#e7f0e2] ring-1 ring-inset ring-[#759574]' : 'bg-white hover:bg-[#f0f5ec]'}`}>
                  <span className={`grid size-6 place-items-center rounded-full sm:size-7 ${selectedDay ? 'bg-[#33583d] text-white' : i % 7 === 0 ? 'text-[#9c4b3e]' : i % 7 === 6 ? 'text-[#436679]' : ''}`}>{day}</span>
                  <span className="flex h-1.5 gap-0.5 sm:gap-1">{entryKinds.map(kind => <span key={kind} className={`size-1.5 rounded-full ${meta[kind].dot}`} />)}{comments[key] && <span className="size-1.5 rounded-[1px] bg-[#c8962c]" />}</span>
                </button>
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 px-4 py-4 sm:px-6">{kinds.map(kind => <Legend key={kind} kind={kind} />)}<span className="inline-flex items-center gap-2 text-sm font-medium text-[#50604d]"><span className="size-2 rounded-xs bg-[#c8962c]" />コメント</span>
            <button onClick={() => { dailyPanel.current?.focus({ preventScroll: true }); dailyPanel.current?.scrollIntoView({ block: 'start' }) }} className={`${softButton} w-full justify-between lg:hidden`}>{dateLabel(selectedDate)}の記録へ <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </section>

        <section ref={dailyPanel} tabIndex={-1} aria-labelledby="day-title" className={`${card} min-w-0 scroll-mt-4 p-4 sm:p-6`}>
          <div className="flex items-start justify-between gap-2"><div><p className="mb-1 text-sm font-bold text-[#587451]">選択した日の記録</p><h2 id="day-title" className="text-[25px] font-extrabold tracking-tight">{dateLabel(selectedDate)}</h2></div>{selected === todayKey && <span className="mt-1 rounded-full bg-[#edf3e7] px-3 py-1 text-sm font-bold text-[#456144]">今日</span>}</div>
          <button disabled={!canEdit} className={`${greenButton} mt-4 w-full rounded-xl disabled:opacity-60`} onClick={() => openEditor()}><Plus size={19} />記録を追加</button>
          <div className="mt-5 space-y-4">
            {kinds.map(kind => {
              const { icon: Icon, name: label, tint, unit } = meta[kind]
              const items = rows.filter(row => row.kind === kind)
              return <div key={kind} className="border-b border-[#edf0e8] pb-3 last:border-b-0 last:pb-0">
                <div className="flex items-center gap-2.5">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-[10px] ${tint}`}><Icon size={17} /></span>
                  <h3 className="grow text-sm font-extrabold">{label}</h3>
                  <span className="whitespace-nowrap text-sm font-bold tabular-nums">{items.length ? `${kind === 'weight' ? items[0].value.toFixed(1) : number(total(items, kind))} ${unit}` : '—'}</span>
                  <button aria-label={`${label}を${kind === 'weight' && items.length ? '修正' : '追加'}`} disabled={!canEdit} className="grid size-11 shrink-0 place-items-center rounded-full text-[#456445] hover:bg-[#ecf3e8] disabled:opacity-60" onClick={() => openEditor(kind)}>{kind === 'weight' && items.length ? <Pencil size={16} /> : <Plus size={17} />}</button>
                </div>
                {!items.length && <p className="pl-10.5 text-sm leading-6 text-[#596953]">{user && !loaded ? '読み込み待ち' : '記録はまだありません'}</p>}
                {items.map(row => <div key={row.id} className="flex min-h-9 items-center gap-2 pl-10.5 text-sm text-[#52624f]">
                  <span className="min-w-0 flex-1 wrap-break-word">{kind === 'weight' ? (change !== undefined ? `前日比 ${changeText(change)}` : '前日の記録なし') : row.name}</span>
                  {kind !== 'weight' && items.length > 1 && <span className="shrink-0 tabular-nums">{number(row.value)} {unit}</span>}
                  <button disabled={!canEdit} aria-label={`${row.name}の記録を削除`} className="grid size-11 shrink-0 place-items-center rounded-full text-[#66725d] hover:bg-[#faeee8] hover:text-[#a74a35] disabled:opacity-60" onClick={() => void saveRows(rows.filter(item => item.id !== row.id))}><Trash2 size={15} /></button>
                </div>)}
              </div>
            })}
          </div>
          <CommentEditor key={`${user?.uid ?? 'demo'}-${selected}`} saved={comments[selected] ?? ''} draft={drafts[selected]} disabled={!canEdit} onDraft={draft => setDraft(selected, draft)} onSave={comment => saveComment(selected, comment)} />
        </section>
      </div>
      </>}

      {active === 'report' && <section id="monthly-report" aria-labelledby="report-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#587451]"><Activity size={16} /> MONTHLY INSIGHTS</p><h1 id="report-title" className="text-[30px] font-extrabold tracking-tight sm:text-[40px]">月間レポート</h1></div>
          <div className="flex flex-wrap gap-2 print:hidden"><button className={softButton} disabled={!!user && !loaded} onClick={download}><Download size={16} /> CSV出力</button><button type="button" className={softButton} aria-busy={printWaiting} onClick={printReport}><Printer size={16} /> {printWaiting ? '準備中…' : '印刷'}</button></div>
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e5e8de] bg-white px-4 py-2 print:border-0 print:px-0">
          <p aria-live="polite" className="text-lg font-extrabold">{monthLabel(month)}{!user && <span className="ml-2 text-sm font-medium text-[#52624f]">デモ記録</span>}</p>
          <div className="print:hidden"><MonthControls month={month} today={today} onPick={pickMonth} /></div>
        </div>
        {goalSection}
        <div className="grid gap-4 md:grid-cols-2 print:grid-cols-1">
          {([{ mode: 'weight', title: '体重の推移', icon: Scale, unit: 'kg' }, { mode: 'bmi', title: 'BMIの推移', icon: Gauge, unit: height ? `身長 ${height.toFixed(1)} cm` : '' }, { mode: 'calories', title: 'カロリーの推移', icon: Flame, unit: 'kcal' }] as const).map(({ mode, title, icon: Icon, unit }) => <div key={mode} className={`${card} min-w-0 p-4 sm:p-6 print:break-inside-avoid ${mode === 'calories' ? 'md:col-span-2' : ''} ${mode === 'bmi' && !height ? 'print:hidden' : ''}`}><h3 className="mb-5 flex items-center gap-2 font-extrabold"><Icon size={19} /> {title}<span className="ml-auto text-sm font-medium text-[#52624f]">{unit}</span></h3>
            {mode === 'bmi' && !height ? <div className="grid min-h-52 place-content-center justify-items-center gap-4 rounded-2xl bg-[#f7f9f4] px-4 text-center text-sm text-[#51634e]"><p>{heightNotice}</p>{heightButton}</div>
              : <Chart days={monthDays} count={count} mode={mode} goal={goal} month={visibleMonth} height={height} />}
            {mode === 'bmi' && height && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 print:hidden"><p className="text-sm text-[#52624f]">成人向けの目安です。</p>{heightButton}</div>}
          </div>)}
        </div>
        <section aria-labelledby="comments-title" className={`${card} mt-4 p-4 sm:p-6 ${printComments && monthComments.length ? '' : 'print:hidden'}`}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h3 id="comments-title" className="flex items-center gap-2 font-extrabold"><MessageSquareText size={19} aria-hidden="true" />コメント一覧<span className="text-sm font-medium text-[#52624f]">{monthComments.length}件</span></h3>
            {monthComments.length > 0 && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium print:hidden"><input type="checkbox" checked={printComments} onChange={event => setPrintComments(event.target.checked)} className="size-4 accent-[#294d36]" />印刷にコメントを含める</label>}
          </div>
          {monthComments.length ? <dl className="mt-3 divide-y divide-[#edf0e8] border-t border-[#edf0e8]">
            {monthComments.map(({ key, date, text }) => <div key={key} className="grid gap-1 py-3 text-sm sm:grid-cols-[8.5rem_1fr] sm:gap-4 print:grid-cols-[8.5rem_1fr] print:gap-4 print:break-inside-avoid"><dt className="font-bold">{date}</dt><dd className="min-w-0 leading-6 wrap-anywhere whitespace-pre-wrap text-[#3d4f3c]">{text}</dd></div>)}
          </dl> : <p className="mt-3 text-sm leading-6 text-[#52624f]">この月のコメントはありません。カレンダーで日付を選ぶと入力できます。</p>}
        </section>
      </section>}

      {active === 'help' && <section aria-labelledby="help-title"><Help /></section>}

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#e0e6d9] pt-4 text-sm text-[#52624f] print:hidden">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><Leaf size={16} aria-hidden="true" /> <span className="font-bold">Ron Health</span><span>{copyright}</span></span>
        {!user && active === 'calendar' && <a href="#login" className="flex min-h-11 items-center gap-2 text-left font-bold hover:underline">デモの変更は保存されません。ログインして記録する <ArrowRight size={16} /></a>}
      </footer>
    </main>}

    <dialog ref={goalDialog} onCancel={event => { if (goalBusy) event.preventDefault() }} aria-labelledby="goal-dialog-title" className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-3xl border border-[#e5e8de] bg-white p-5 text-[#233a2b] shadow-2xl backdrop:bg-[#16271c]/50 open:block sm:p-6 print:hidden">
      <div className="flex items-center justify-between gap-2"><h2 id="goal-dialog-title" className="text-2xl font-extrabold">{goal ? '体重の目標を編集' : '体重の目標を設定'}</h2><button type="button" aria-label="閉じる" disabled={goalBusy} className={`${softButton} size-11 px-0`} onClick={() => goalDialog.current?.close()}><X size={20} /></button></div>
      <form onSubmit={submitGoal} className="mt-4 space-y-4">
        <p className="text-sm leading-6 text-[#52624f]">指定した月の末日を期限とします。目標は月間レポートの体重グラフに破線で表示されます。{!user && 'デモの目標は再読み込みすると消えます。'}</p>
        <label className="block text-sm font-bold">目標体重（kg）<input type="number" inputMode="decimal" min={0.1} max={1000} step={0.1} required disabled={goalBusy} className="mt-1 block min-h-11 w-full rounded-xl border border-[#bcc9b8] px-3" value={goalWeight} onChange={event => setGoalWeight(event.target.value)} /></label>
        <label className="block text-sm font-bold">期限（年・月）<input type="month" required placeholder="YYYY-MM" pattern="[0-9]{4}-(0[1-9]|1[0-2])" disabled={goalBusy} className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-[#bcc9b8] px-3" value={goalMonth} onChange={event => setGoalMonth(event.target.value)} /></label>
        {goalError && <p role="alert" className="text-sm text-[#8a3625]">{goalError}</p>}
        <button disabled={!canEditGoal} type="submit" className={`${greenButton} w-full rounded-xl disabled:opacity-60`}>{goalBusy ? '処理中…' : '目標を保存'}</button>
        {goal && <button type="button" disabled={!canEditGoal} className={`${softButton} w-full rounded-xl text-[#8a3625] disabled:opacity-60`} onClick={() => { if (window.confirm('目標体重を削除しますか？体重の記録は残ります。')) void saveGoal(null) }}><Trash2 size={16} aria-hidden="true" />目標を削除</button>}
      </form>
    </dialog>

    <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault() }} aria-labelledby="editor-title" className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-3xl border border-[#e5e8de] bg-white p-5 text-[#233a2b] shadow-2xl backdrop:bg-[#16271c]/50 open:block sm:p-6 print:hidden">
      <div className="flex items-center justify-between gap-2"><div><p className="text-sm font-bold text-[#587451]">{dateLabel(selectedDate)}</p><h2 id="editor-title" className="mt-1 text-2xl font-extrabold">{editor === 'weight' && currentWeight !== undefined ? '体重を修正' : '記録を追加'}</h2></div><button aria-label="閉じる" disabled={busy} className={`${softButton} size-11 px-0`} onClick={() => dialog.current?.close()}><X size={20} /></button></div>
      <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-[#f1f4eb] p-1" aria-label="記録の種類">
        {kinds.map((kind, i) => <button key={kind} type="button" disabled={busy} aria-pressed={editor === kind} onClick={() => setKind(kind)} className={`min-h-11 rounded-lg text-sm font-bold ${editor === kind ? 'bg-[#294d36] text-white' : 'text-[#456144] hover:bg-white'}`}>{['食事', '運動', '体重'][i]}</button>)}
      </div>
      <form onSubmit={submit} className="mt-4 space-y-4">
        {editor !== 'weight' && <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold">クイック入力 <span className="font-normal text-[#52624f]">（目安）</span></p>
            <button ref={manageButton} type="button" disabled={!canManagePresets} aria-pressed={managePresets} className={`${softButton} disabled:opacity-60 aria-pressed:border-[#b8c9b3] aria-pressed:bg-[#e7f0e2]`} onClick={() => { if (!busy) { setManagePresets(!managePresets); setPresetNotice('') } }}>{managePresets ? '削除モードを終了' : '候補を削除'}</button>
          </div>
          {managePresets && <p className="mb-2 text-sm text-[#52624f]">削除する候補を選んでください。過去の記録は削除されません。</p>}
          {editor === 'food' ? <>
            <FoodTabs category={foodTab} onChange={category => { setFoodTab(category); if (!busy) setSaveCategory(category) }} />
            {foodCategories.map(({ id }) => <div key={id} id={`quick-panel-${id}`} role="tabpanel" aria-labelledby={`quick-tab-${id}`} tabIndex={0} hidden={foodTab !== id}>{foodTab === id && renderPresets(id)}</div>)}
          </> : renderPresets('exercise')}
          <p role="status" className="mt-2 text-sm text-[#456144] empty:mt-0">{presetNotice}</p>
        </div>}
        {editor !== 'weight' && <label className="block text-sm font-bold">{editor === 'food' ? '食べたもの' : '運動の内容'}<input className="mt-1 block min-h-11 w-full rounded-xl border border-[#bcc9b8] px-3" value={name} maxLength={80} onChange={event => setName(event.target.value)} required /></label>}
        <label className="block text-sm font-bold">{meta[editor].name}（{meta[editor].unit}）<input type="number" inputMode={editor === 'weight' ? 'decimal' : 'numeric'} min={editor === 'weight' ? .1 : 1} max={editor === 'weight' ? 1000 : 50000} step={editor === 'weight' ? .1 : 1} required className="mt-1 block min-h-11 w-full rounded-xl border border-[#bcc9b8] px-3" value={value} onChange={event => setValue(event.target.value)} /></label>
        {editor === 'weight' && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e8de] px-3 py-2 text-sm">
          {height ? <p aria-live="polite" className="flex min-h-11 flex-wrap items-center gap-2 font-bold text-[#4a5d48]">BMI {inputBmi !== undefined ? <><span className="font-display text-xl text-[#233a2b] tabular-nums">{inputBmi.toFixed(1)}</span><BmiBadge bmi={inputBmi} /></> : '—'}</p>
            : <p className="min-w-0 flex-1 basis-40 leading-6 text-[#52624f]">{heightNotice}</p>}
          {heightButton}
        </div>}
        {editor === 'weight' && latestWeight && <p className="rounded-xl bg-[#f6f8f2] px-3 py-2 text-sm leading-relaxed text-[#52624f]">最新の記録：{latestWeight.value.toFixed(1)} kg（{parseDay(latestWeight.day).getFullYear()}年{dateLabel(parseDay(latestWeight.day))}）{currentWeight === undefined ? '。この値をもとに、選択した日の体重を入力できます。' : '。入力欄には選択した日の体重を表示しています。'}</p>}
        {editor !== 'weight' && <fieldset disabled={busy || !canManagePresets} className="min-w-0 rounded-xl border border-[#e5e8de] bg-[#f6f8f2] px-3 pb-3">
          <legend className="px-1 text-sm font-bold">クイック入力にも追加しますか？</legend>
          <div className="flex flex-wrap gap-x-4">
            {[{ add: false, label: '追加しない' }, { add: true, label: '追加する' }].map(({ add, label }) => <label key={label} className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input type="radio" name="save-quick-entry" checked={addPreset === add} onChange={() => setAddPreset(add)} className="size-4 accent-[#294d36]" />{label}
            </label>)}
          </div>
          {addPreset && editor === 'food' && <label className="block text-sm font-bold">追加先のカテゴリ
            <select value={saveCategory} onChange={event => setSaveCategory(event.target.value as FoodCategory)} className="mt-1 block min-h-11 w-full rounded-xl border border-[#bcc9b8] bg-white px-3">
              {foodCategories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>}
          {user && !canManagePresets && <p role="status" className="text-sm text-[#52624f]">{presetStatus === 'loading' ? 'クイック入力を読み込み中…' : 'クイック入力の候補を変更できません。Firestore のアクセスルールをご確認ください。日々の記録は追加できます。'}</p>}
        </fieldset>}
        {error && <p role="alert" className="text-sm text-[#8a3625]">{error}</p>}
        <button disabled={!canEdit || managePresets} type="submit" className={`${greenButton} w-full rounded-xl disabled:opacity-60`}>{busy ? '処理中…' : editor === 'weight' && currentWeight !== undefined ? '修正を保存' : '記録する'}</button>
      </form>
    </dialog>

    {editingHeight && <HeightDialog height={height} demo={!user} onSave={saveHeight} onClose={() => setEditingHeight(false)} />}

    {printPreview && <PrintPreview files={printPreview.files} monthLabel={printPreview.monthLabel} onClose={() => { stopPrintWatch.current?.(); setPrintPreview(null) }} />}
  </div>
}
