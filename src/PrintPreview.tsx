import { Image, Share, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { canShareFiles, type PrintFiles } from './reportPrint'

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors'
const softButton = `${button} border border-[#dfe6d9] bg-white text-[#344a36] hover:bg-[#edf3e9]`
const greenButton = `${button} bg-[#294d36] text-white hover:bg-[#1d3c29]`

export default function PrintPreview({ files, monthLabel, onClose }: { files: PrintFiles | null; monthLabel: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const canSharePdf = !!files && canShareFiles([files.pdf])
  const canShareImage = !!files && canShareFiles(files.images)

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  function share(shared: File[]) {
    setError('')
    // 共有メニューに「プリント」を出すため、ファイルだけを渡す。
    navigator.share({ files: shared }).catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setError('共有メニューを開けませんでした。もう一度お試しいただくか、下の画像を長押しして保存してください。')
    })
  }

  return <dialog ref={dialog} onClose={onClose} aria-labelledby="print-dialog-title" className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-3xl border border-[#e5e8de] bg-white p-5 text-[#233a2b] shadow-2xl backdrop:bg-[#16271c]/50 open:block sm:p-6 print:hidden">
    <div className="flex items-center justify-between gap-2"><div><p className="text-sm font-bold text-[#587451]">{monthLabel}</p><h2 id="print-dialog-title" className="mt-1 text-2xl font-extrabold">レポートを印刷</h2></div><button type="button" aria-label="閉じる" className={`${softButton} size-11 shrink-0 px-0`} onClick={() => dialog.current?.close()}><X size={20} /></button></div>
    {!files ? <p role="alert" className="mt-4 text-sm leading-6 text-[#8a3625]">印刷用のデータを作成できませんでした。Safariでこのサイトを開いて、もう一度お試しください。</p> : <div className="mt-4 space-y-3">
      {canSharePdf || canShareImage ? <>
        <p className="text-sm leading-6 text-[#52624f]">下のボタンを押し、共有メニューから<strong className="text-[#233a2b]">「プリント」</strong>を選んでください。</p>
        <button type="button" className={`${greenButton} w-full rounded-xl`} onClick={() => share(canSharePdf ? [files.pdf] : files.images)}><Share size={17} aria-hidden="true" />共有メニューを開く</button>
        {canSharePdf && canShareImage && <button type="button" className={`${softButton} w-full rounded-xl`} onClick={() => share(files.images)}><Image size={17} aria-hidden="true" />画像として共有する</button>}
        {error && <p role="alert" className="text-sm leading-6 text-[#8a3625]">{error}</p>}
        <p className="text-sm leading-6 text-[#52624f]">「プリント」が見つからないときは、メニューを下へスクロールしてください。{canSharePdf && canShareImage ? 'それでも無い場合は「画像として共有する」をお試しください。' : ''}</p>
      </> : <p className="text-sm leading-6 text-[#52624f]">この画面では印刷メニューを開けません。下の画像を長押しして保存し、写真アプリから印刷してください。Safariでこのサイトを開いても印刷できます。</p>}
      {files.previews.map((preview, i) => <img key={i} src={preview} alt={`${monthLabel}の月間レポートの印刷プレビュー（${i + 1}/${files.previews.length}ページ）`} width={794} height={1123} className="h-auto w-full rounded-xl border border-[#e5e8de]" />)}
    </div>}
  </dialog>
}
