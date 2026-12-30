# Ron Health

食事・運動・体重を日ごとに記録する PWA。ログイン前のデモはサンプルデータを使い、変更は再読み込みすると消えます。ログイン後の記録は Firebase に保存され、デモからは引き継がれません。

## Firebase（Ron Helth）

1. プロジェクトのウェブアプリの SDK 設定を、Make の環境変数 `VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID` に登録します。
2. Firebase Console → Authentication → Sign-in method で Google を有効にし、Authentication → Settings → Authorized domains に実際に利用する公開サイトのホスト名を追加します。プレビューでログインする場合は、プレビューのホスト名も追加します。
3. デフォルトの Cloud Firestore データベースを作成し、`firestore.rules` を公開します。既存プロジェクトに別のコレクションがある場合は、既存ルールに `/users/{userId}/days/{day}`、`/users/{userId}/quickEntries/{entryId}`、`/users/{userId}/settings/weightGoal`、`/users/{userId}/settings/profile` のルールを統合してください。このアプリ専用のプロジェクトなら、Firebase CLI の `firebase deploy --only firestore:rules --project <projectId>` でも公開できます。

記録は `users/{uid}/days/{YYYY-MM-DD}` に保存されます。CSV と印刷は選択月が対象です。前日比は暦上の前日の記録がある場合のみ表示します。消費カロリーは運動で入力した分の合計です。

食事と運動の記録時に「追加する」を選ぶと、名前とカロリーが `users/{uid}/quickEntries/{entryId}` にも保存されます。食事は主食・おやつ・飲みもの・果物・その他に分類し、運動は運動用の候補に保存します。ログイン前の候補の追加はデモ中のみ有効です。

「候補を削除」でクイック入力の候補を削除できます。初期候補はユーザーごとに非表示になり、自分で追加した候補は削除されます。日々の記録には影響しません。体重の入力欄は、選択した日の登録値を優先し、未登録の場合は最新の記録を初期値にします。

体重の目標はログイン時に `users/{uid}/settings/weightGoal` へ保存します。期限は選んだ月の末日です。月間体重グラフに目標線を表示します。デモで設定した目標は再読み込みで消えます。ヘルプに利用ガイド、カロリーの目安と公的資料へのリンク、問い合わせ先があります。

身長（cm）は `users/{uid}/settings/profile` に保存します。BMI は保存せず、身長と体重から表示のたびに計算し、小数第1位に丸めた値で判定します（18.5未満／18.5以上25未満／25以上）。コメントは1日1件・200文字までで、日ごとの記録の `comment` に保存します。月間レポートではコメント一覧を印刷に含めるか選べます。CSV には BMI、BMI判定、コメントの列が含まれます。身長とコメントの保存には更新後の `firestore.rules` が必要なので、アプリより先にルールを公開してください。

PWA のインストールは HTTPS で公開した本番版を対応ブラウザで開き、ブラウザの「インストール」または「ホーム画面に追加」を使います。Firebase のログイン、読み込み、保存にはインターネット接続が必要です。

## Google 検索（Search Console）

公開 URL は `https://ron-health.vercel.app/` です。`public/google146bc8fe0fc28f5a.html` は所有権確認用のファイルなので、確認後も削除しないでください。`public/robots.txt` でクロールを許可し、`public/sitemap.xml` で URL を伝えています。タイトルと検索ワードは `index.html`、説明文とインデックス許可は `.figma/make/site.json` で設定します。公開 URL を変えるときは、これらのファイル内の URL をすべて書き換えてください。
