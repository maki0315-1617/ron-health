import { MessageSquareText, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

const LIMIT = 200
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors disabled:opacity-60'
const normalize = (value: string) => value.trim()

export default function CommentEditor({ saved, draft, disabled, onDraft, onSave }: {
  saved: string
  draft: string | undefined
  disabled: boolean
  onDraft: (value: string | undefined) => void
  onSave: (value: string) => Promise<boolean>
}) {
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const value = draft ?? saved
  const next = normalize(value)
  const changed = next !== saved

  async function save(comment: string) {
    if (disabled || saving) return
    setSaving(true)
    setStatus(null)
    const ok = await onSave(comment)
    setSaving(false)
    if (ok) {
      onDraft(undefined)
      setStatus({ ok: true, text: comment ? 'コメントを保存しました。' : 'コメントを削除しました。' })
    } else setStatus({ ok: false, text: 'コメントを保存できませんでした。通信状態と Firestore のアクセスルールをご確認ください。' })
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (changed && next.length <= LIMIT) void save(next)
  }

  return <form onSubmit={submit} className="mt-5 border-t border-[#edf0e8] pt-4">
    <label htmlFor="day-comment" className="flex items-center gap-2.5 text-sm font-extrabold">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-[#fbf1d9] text-[#8a6414]"><MessageSquareText size={17} aria-hidden="true" /></span>コメント
    </label>
    <textarea id="day-comment" rows={3} maxLength={LIMIT} disabled={disabled || saving} aria-describedby="day-comment-count" placeholder="体調や気づいたことを記録できます" value={value}
      onChange={event => { setStatus(null); onDraft(event.target.value) }}
      className="mt-2 block w-full resize-y rounded-xl border border-[#bcc9b8] px-3 py-2 text-base leading-6 placeholder:text-[#7a8776] disabled:bg-[#f6f8f2]" />
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <span id="day-comment-count" className="text-sm tabular-nums text-[#52624f]">{value.length} / {LIMIT}文字</span>
      <div className="ml-auto flex gap-2">
        {saved && <button type="button" disabled={disabled || saving} aria-label="コメントを削除" className={`${button} size-11 border border-[#dfe6d9] bg-white px-0 text-[#66725d] hover:bg-[#faeee8] hover:text-[#a74a35]`} onClick={() => { if (window.confirm('この日のコメントを削除しますか？')) void save('') }}><Trash2 size={16} aria-hidden="true" /></button>}
        <button type="submit" disabled={disabled || saving || !changed} className={`${button} bg-[#294d36] text-white hover:bg-[#1d3c29]`}>{saving ? '保存中…' : 'コメントを保存'}</button>
      </div>
    </div>
    <p role="status" className={`mt-2 text-sm empty:mt-0 ${status && !status.ok ? 'text-[#8a3625]' : 'text-[#456144]'}`}>{status?.text ?? (changed ? '未保存の変更があります。' : '')}</p>
  </form>
}
