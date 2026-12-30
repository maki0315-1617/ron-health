import { Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BMI_HIGH, BMI_LOW, HEIGHT_MAX, HEIGHT_MIN, parseHeight } from './bmi'

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors disabled:opacity-60'
const softButton = `${button} border border-[#dfe6d9] bg-white text-[#344a36] hover:bg-[#edf3e9]`
const greenButton = `${button} bg-[#294d36] text-white hover:bg-[#1d3c29]`

export default function HeightDialog({ height, demo, onSave, onClose }: { height: number | null; demo: boolean; onSave: (height: number | null) => Promise<boolean>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(height === null ? '' : String(height))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) {
      element.showModal()
      input.current?.focus()
    }
  }, [])

  async function save(next: number | null) {
    if (busy) return
    setBusy(true)
    setError('')
    if (await onSave(next)) {
      dialog.current?.close()
      return
    }
    setBusy(false)
    setError('身長を保存できませんでした。通信状態と Firestore のアクセスルールをご確認ください。')
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = parseHeight(value)
    if (next === undefined) {
      setError(`身長は${HEIGHT_MIN}〜${HEIGHT_MAX} cmの範囲で入力してください。`)
      return
    }
    void save(next)
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={event => { if (busy) event.preventDefault() }} aria-labelledby="height-dialog-title" className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-3xl border border-[#e5e8de] bg-white p-5 text-[#233a2b] shadow-2xl backdrop:bg-[#16271c]/50 open:block sm:p-6 print:hidden">
    <div className="flex items-center justify-between gap-2"><h2 id="height-dialog-title" className="text-2xl font-extrabold">{height === null ? '身長を登録' : '身長を修正'}</h2><button type="button" aria-label="閉じる" disabled={busy} className={`${softButton} size-11 shrink-0 px-0`} onClick={() => dialog.current?.close()}><X size={20} /></button></div>
    <form onSubmit={submit} className="mt-4 space-y-4">
      <p className="text-sm leading-6 text-[#52624f]">身長と記録した体重からBMIを自動で計算します。身長を修正すると、過去のBMIも計算し直されます。{demo && 'デモで登録した身長は再読み込みすると消えます。'}</p>
      <label className="block text-sm font-bold">身長（cm）<input ref={input} type="number" inputMode="decimal" min={HEIGHT_MIN} max={HEIGHT_MAX} step={0.1} required placeholder="例：165.0" disabled={busy} className="mt-1 block min-h-11 w-full rounded-xl border border-[#bcc9b8] px-3" value={value} onChange={event => setValue(event.target.value)} /></label>
      <p className="rounded-xl bg-[#f6f8f2] px-3 py-2 text-sm leading-relaxed text-[#52624f]">BMIが{BMI_LOW}以上{BMI_HIGH}未満を「標準値」とします。日本肥満学会の基準による成人向けの目安です。</p>
      {error && <p role="alert" className="text-sm text-[#8a3625]">{error}</p>}
      <button disabled={busy} type="submit" className={`${greenButton} w-full rounded-xl`}>{busy ? '処理中…' : '身長を保存'}</button>
      {height !== null && <button type="button" disabled={busy} className={`${softButton} w-full rounded-xl text-[#8a3625]`} onClick={() => { if (window.confirm('登録した身長を削除しますか？体重の記録は残ります。')) void save(null) }}><Trash2 size={16} aria-hidden="true" />身長を削除</button>}
    </form>
  </dialog>
}
