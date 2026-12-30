import { Activity, ArrowUpRight, BookOpen, Leaf, LifeBuoy, Utensils } from 'lucide-react'
import { useState } from 'react'

const foods = [
  ['ご飯（白米）', '茶碗1杯の例・150 g', 156, 150, '1_01088_7'],
  ['ご飯（白米）', '多めの例・200 g', 156, 200, '1_01088_7'],
  ['食パン', '1枚の例・60 g', 248, 60, '1_01026_7'],
  ['バナナ', '皮を除いた部分・100 g', 93, 100, '7_07107_7'],
  ['鶏卵（全卵・生）', '殻を除いた部分・50 g', 142, 50, '12_12004_7'],
] as const
const activities = [
  ['散歩（平地・時速4 km）', 15, 3],
  ['ゆっくりした自転車（時速16.1 km未満）', 30, 4],
  ['ジョギング（一般）', 20, 7],
] as const
const steps = [
  ['ログインするか、デモで試す', '保存した記録を使うには「Googleでログイン」を選びます。「ログインせずデモを試す」でも操作できますが、デモで入力した内容はアカウントに保存されません。'],
  ['日付を選ぶ', 'カレンダーで記録したい日を選び、「記録を追加」を押します。'],
  ['食べた量で入力する', '「食事」に名前と摂取カロリーを入力します。包装の栄養成分表示は「100 g当たり」「1食当たり」などの単位を確認し、食べた量に合わせて換算します。よく使うものはクイック入力に追加できます。'],
  ['健康管理ウォッチの運動データを転記する', 'ウォッチや連携アプリで当該ワークアウトの「アクティブカロリー」を確認します。例：ウォーキングで80 kcalなら、「運動」に「ウォーキング」と「80」を入力します。安静時分を含む「総消費カロリー」と混同せず、ワークアウト分と一日の合計を重複登録しないようにします。ウォッチからの自動取り込みはありません。'],
  ['体重を記録して振り返る', '「体重」に体重計の値を入力します。「月間レポート」の「目標を設定」で目標体重と期限を決めると、体重グラフに目標線が表示されます。レポート画面では月の切り替え、CSV出力、印刷もできます。'],
  ['BMIを確認する', 'カレンダー画面の「身長を登録」で身長を入力すると、体重からBMIを自動で計算します。18.5未満は「標準値より低い」、18.5以上25未満は「標準値」、25以上は「標準値より高い」と表示します。日本肥満学会の基準による成人向けの目安です。その日の体重がない場合は、それ以前の最新の記録を使います。「月間レポート」ではBMIの推移をグラフで確認できます。'],
  ['コメントを残す', 'カレンダーで日付を選び、「コメント」欄に200文字まで入力して保存します。「月間レポート」にその月のコメントが一覧で表示され、グラフと一緒に印刷できます。印刷したくないときは「印刷にコメントを含める」のチェックを外してください。CSVにもBMIとコメントが含まれます。'],
] as const

export const copyright = `© ${new Date().getFullYear()} ロンAIシステムズ`

const card = 'min-w-0 rounded-[22px] border border-[#e5e8de] bg-white p-4 sm:p-6'
const link = 'inline-flex min-h-11 items-center gap-1 font-bold text-[#294d36] underline underline-offset-4 hover:text-[#152d1d]'
const heading = 'mb-3 flex items-center gap-2 text-lg font-extrabold'
const cell = 'px-2 py-3 text-left align-top sm:px-3'
const label = 'block text-sm leading-6 text-[#52624f]'

export function BrandMark({ className = 'size-10' }: { className?: string }) {
  const [failed, setFailed] = useState(false)
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-[13px] border border-[#e2e7db] bg-white ${className}`}>
    {failed ? <Leaf size={22} className="text-[#294d36]" /> : <img src="/ron-ai-systems-mark.png" alt="" width={1024} height={1152} onError={() => setFailed(true)} className="h-[74%] w-[74%] object-contain" />}
  </span>
}

export default function Help() {
  return <>
    <div className="mb-4 flex items-center gap-4">
      <BrandMark className="size-16" />
      <div><p className="text-sm font-bold tracking-widest text-[#4c714b]">RON HEALTH GUIDE</p><h1 id="help-title" className="text-[30px] font-extrabold tracking-tight sm:text-[40px]">使い方・ヘルプ</h1></div>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={`${card} lg:col-span-2`}>
        <h3 className={heading}><BookOpen size={20} aria-hidden="true" />かんたん利用ガイド</h3>
        <ol className="grid gap-4 lg:grid-cols-2">
          {steps.map(([title, text], i) => <li key={title} className="flex gap-3"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[#e7f0e2] text-sm font-bold">{i + 1}</span><div><h4 className="text-sm font-extrabold">{title}</h4><p className={label}>{text}</p></div></li>)}
        </ol>
      </div>
      <div className={card}>
        <h3 className={heading}><Utensils size={20} aria-hidden="true" />摂取カロリーの入力例</h3>
        <p className={label}>下表は記載量で計算した目安です。白米は150 gで234 kcal、200 gなら312 kcal。茶碗の大きさではなく、実際に食べた重さで換算します。</p>
        <table className="mt-3 w-full table-fixed text-sm">
          <thead className="bg-[#f1f4eb]"><tr><th scope="col" className={`${cell} w-[35%]`}>食品</th><th scope="col" className={cell}>入力例の量</th><th scope="col" className={`${cell} w-[24%] !text-right`}>目安<br className="sm:hidden" /> (kcal)</th></tr></thead>
          <tbody>{foods.map(([name, serving, base, grams, code]) => <tr key={serving} className="border-b border-[#e5e8de]"><th scope="row" className={cell}><a className={link} href={`https://fooddb.mext.go.jp/details/details.pl?ITEM_NO=${code}`}>{name}<span className="sr-only">（食品成分データベース）</span></a></th><td className={cell}>{serving}</td><td className={`${cell} !text-right font-bold tabular-nums`}>{Math.round(base * grams / 100)}</td></tr>)}</tbody>
        </table>
        <p className={`${label} mt-3`}>出典：<a className={link} href="https://fooddb.mext.go.jp/">文部科学省「食品成分データベース」</a><br />各食品の可食部100 g当たりのエネルギーから換算し、整数に丸めています。</p>
      </div>
      <div className={card}>
        <h3 className={heading}><Activity size={20} aria-hidden="true" />消費カロリーの入力例</h3>
        <p className={label}>体重60 kgの人が運動した場合の、安静時に消費する分を除いた概算です。散歩15分を一律200 kcalとせず、体重・時間・運動の強さに合わせて入力します。</p>
        <table className="mt-3 w-full table-fixed text-sm">
          <thead className="bg-[#f1f4eb]"><tr><th scope="col" className={`${cell} w-[50%]`}>運動</th><th scope="col" className={cell}>時間</th><th scope="col" className={`${cell} w-[24%] !text-right`}>目安<br className="sm:hidden" /> (kcal)</th></tr></thead>
          <tbody>{activities.map(([name, minutes, mets]) => <tr key={name} className="border-b border-[#e5e8de]"><th scope="row" className={cell}>{name}<span className={label}>{mets.toFixed(1)} METs</span></th><td className={cell}>{minutes}分</td><td className={`${cell} !text-right font-bold tabular-nums`}>{Math.round((mets - 1) * 60 * minutes / 60 * 1.05)}</td></tr>)}</tbody>
        </table>
        <p className={`${label} mt-3`}>概算式： (METs − 1) × 体重 (kg) × 時間 (時間単位) × 1.05。実際の消費量は個人差があります。</p>
        <p className={label}>METsの出典：<a className={link} href="https://www.nibn.go.jp/eiken/programs/2011mets.pdf">国立健康・栄養研究所「改訂版 身体活動のメッツ（METs）表」（PDF）</a></p>
      </div>
      <div className={`${card} lg:col-span-2`}>
        <h3 className={heading}><LifeBuoy size={20} aria-hidden="true" />お問い合わせ</h3>
        <p className={label}>Ron Healthの使い方やご意見については、ロンAIシステムズのサイトをご覧ください。</p>
        <a className={`${link} mt-3`} href="https://ron-home-app.vercel.app/">ロンAIシステムズ <ArrowUpRight size={16} aria-hidden="true" /></a>
        <p className={`${label} mt-3 border-t border-[#e5e8de] pt-3`}>カロリーの例は入力の目安であり、推奨摂取量・運動量ではありません。製品の表示や実測値がある場合はそちらを参考にしてください。</p>
      </div>
      <div className={`${card} lg:col-span-2`}>
        <h3 className={heading}>アプリ情報</h3>
        <p className={label}>Ron Health バージョン 1.00</p>
        <p className={label}>{copyright}</p>
      </div>
    </div>
  </>
}
