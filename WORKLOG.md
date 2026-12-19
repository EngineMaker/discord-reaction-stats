# 作業ログ — discord-reaction-stats

> **迷ったらここだけ読めば戻れます。** 詳細は下に追記式で続きます。

## 🔖 いまの状況（2026-12-19 時点）

**このプロジェクトは何**: Discord サーバー（シェアハウス EngineMaker）のリアクションを
「もらった数 / 付けた数 / 投稿数」でメンバー別に月イチ集計し、HTML レポートとして
メンバー限定で見せるツール。公開先は https://reactions.emaker.dev/（Discord OAuth でサーバーメンバーのみ閲覧可）。

| | 状態 |
|---|---|
| **月イチ自動集計** | ✅ **em105 の systemd タイマー**で毎月1日 9:00 JST（2026-12 に GitHub Actions から移行・Actions は廃止） |
| **データ** | ✅ 2026-06〜11 が Neon に揃っている（9・10月は #入室ログ 以外完了 = 実質完了） |
| **閲覧ページ（本番）** | ✅ **Cloudflare Workers** で稼働（2026-12-19 に Pages から付け替え）。公開は `npm run deploy` |
| **通知** | ✅ 成功・失敗とも Discord `#alert` に送る（em105 の `.env` の Webhook）。12/12 のテスト送信はエラーなし。**届いたかどうかはユーザー未確認** |
| **cf CLI 移行** | ⏳ Workers への作り替えは完了。`cf migrate` は未着手（急がない） |
| **常駐 Bot 化** | 💤 構想のみ |

### 👉 次にやること

1. **Discord に登録した仮 URL の Redirect を消す**（ユーザーの作業。残っていても実害はない）:
   OAuth2 画面の Redirects から `https://emaker-reactions.mktoho.workers.dev/auth/callback` だけを削除
   - **cf への移行**（急がない）: wrangler を 4.163.0 以上に上げて `cf migrate --dry-run` から
2. **2027-01-01 9:00 の初回自動実行を見届ける**（`#alert` に ✅ が来るか。`journalctl --user -u discord-reaction-stats`）
3. 使わなくなった GitHub Secrets（`DATABASE_URL` / `GUILD_ID` / `DISCORD_ALERT_WEBHOOK_URL`）の削除はユーザー判断待ち

---

## 復帰用コマンド

```sh
# 開発
npm install
npm run whoami                 # Bot がどのサーバーにいるか（GUILD_ID の切り分け）
npm run scan -- 2026-08        # 履歴スキャン → Neon に蓄積（中断しても同じコマンドで再開）
npm run scan -- 2026-08 --fresh  # 進捗だけリセットして最初から
npm run report                 # report.html を生成（gitignore 済み）
npm run typecheck              # tsc（Node 側 + functions 側の両方）
npm test                       # 偽 Discord API でのスレッド収集 + 期間外チャンネル判定のテスト

# 月イチ自動集計（em105）
systemctl --user list-timers discord-reaction-stats.timer
systemctl --user start discord-reaction-stats.service   # 前月分を今すぐ
journalctl --user -u discord-reaction-stats -n 100

# 閲覧ページ（Cloudflare Workers）
npm run dev                    # ローカル。localhost:8788。.dev.vars を読む
npm run deploy                 # 本番へ公開

# 運用スクリプト（すべて DATABASE_URL を使うのでユーザー実行）
node --env-file-if-exists=.env --import tsx scripts/progress.ts 2026-08       # Neon の実数を確認
node --env-file-if-exists=.env --import tsx scripts/delete-period.ts 2026-08  # dry-run 既定
node --env-file-if-exists=.env --import tsx scripts/delete-period.ts 2026-08 --commit
```

`.env`（`DISCORD_TOKEN` / `GUILD_ID` / `DATABASE_URL`）と `.dev.vars`（`.env` の内容 + `SESSION_SECRET`）
はどちらも gitignore 済み。`.dev.vars` は em105 には無い（ローカルで `npm run dev` するときに作る）。**中身は読まない・書き写さない。**

## 押さえておく座標

- **リポジトリ**: https://github.com/EngineMaker/discord-reaction-stats（パブリック・org は EngineMaker）
- **本番**: https://reactions.emaker.dev/（Cloudflare Workers。名前 `emaker-reactions`）
- **DB**: Neon プロジェクト `emaker` / DB `neondb`
- **ドメイン**: `emaker.dev`（2026-07-23 に Cloudflare Registrar で取得。$12.20/年）。
  **失効するとシェアハウス全体のサービスが止まる**ので auto-renew は ON にしておくこと
- **集計期間の定義**: JST 6:00 始まりの月。`2026-06` 期 = `2026/6/1 06:00 JST 〜 2026/7/1 06:00 JST`

設計上の判断・踏んだエラーの手引きは `CLAUDE.md`、移行時の実装詳細は `docs/cloud-migration.md` に
アーカイブしてある。このファイルは「経緯と現在地」だけを持つ。

---

## 2026-07-22 — クラウド移行の方針が固まる

書き捨てローカルスクリプト（Node + SQLite）だったものを、仕様追加に耐える形へ移す方針を決定。
**① TypeScript化 → ② Neon化 → ③ Actions 月イチ → ④ OAuth 閲覧ページ** の順で1つずつ進める
（同時に変えると問題の切り分けができなくなるため）。

- 言語は TypeScript。`discord.js` で積んだ資産（レート制限 / ページング / スレッド展開 /
  キーキャップ絵文字 10014 対処 / 再開ロジック）を捨てずに運べるのが理由
- DB は Neon。scale-to-zero が月イチ実行と相性がよい。**CockroachDB は不採用**（分散が解く問題が
  この規模で発生せず過剰）
- 閲覧の認証は **Discord OAuth 一択**。ユーザーは対象メンバーの GitHub / Google / メールを一切
  把握しておらず、分かるのは Discord アカウントだけ。集計対象サーバーと認証サーバーが同一なので
  「レポートに載るサーバーのメンバーだけが見られる」と境界が閉じる
- **却下した案**: クエリ文字列パスワード・静的 JS チェック（データが手元にある時点でザル）、
  GitHub / Google 認証（アカウントを把握できない）

同日、`emaker.dev` を Cloudflare Registrar で取得。

## 2026-07-23 — ①〜④ を一気に完走、本番稼働へ

**1日で全部通した。** 検証結果込みの詳細は `docs/cloud-migration.md` にある。要点だけ:

- **①**: src 5ファイル + test を `.ts` 化。ビルドはせず `tsx` で `.ts` を直接実行する方式。
  `tsconfig` は `strict:false`（締める余地あり。次は `strictNullChecks`）
- **②**: 移行後の件数が SQLite と完全一致（users=178 / reactions=3819 / messages=4392 /
  scan_state=660）。レポート出力も旧版と同一であることを確認
- **③**: `workflow_dispatch` で `2026-07` を手動実行し success で完走（31分51秒）。
  **教訓**: `2026-07` 単独指定は `period_key` が前回の複合指定 `"2026-06,2026-07"` と別扱いになり
  新規スキャン扱いで最初から走る（設計通り）。GitHub の Web ログは滞留して止まって見えることが
  あるが、**Neon の実数が真実**（`scripts/progress.ts` で見る）
- **④**: デプロイで踏んだ罠 — Cloudflare Pages の環境変数 / Secret は **登録後に再デプロイして
  初めて反映される**。「デプロイ → Secret 登録」の順にすると env が undefined になる
  （`client_id=undefined` で発覚）。再デプロイで解決
- wrangler をローカル devDependency 化（npx の都度 DL を回避）。`sharp` の high 脆弱性は
  wrangler → miniflare の間接依存でアプリ実行経路になく、実害なし・放置でよい

### 同日: 7月分の疎通確認データを削除した

③ の疎通確認で Neon に入った 2026-07 のデータ（reactions 1943 / messages 2330 / scan_state 507）を
`scripts/delete-period.ts 2026-07 --commit` で削除。8/1 の月イチバッチに正しく取り直させるため。

**この時点で Neon にあるのは 2026-06 のみ**（rx 2408 / msg 3374 / done_ch 507）だった。

削除スクリプトは `reactions` / `messages` / `scan_state` を 1 トランザクションでまとめて消す。
**`scan_state` を消し忘れると次のバッチが走査済みと誤判定してスキップする**ので、この 3 点セットは崩さないこと。

同日の最終コミット `c3f4f5d`「ドキュメント刷新: README を現構成に合わせ、CLAUDE.md をスリム化」で
一段落。**以降このリポジトリにコミットは無い（= 作業ツリーもクリーン）。**

## 2026-08-01 — 「7月分の集計がされてない気がする」→ 誤報だった

ユーザーから「8月になったのに7月分の集計がなされてない気がするよ」。調べた結論は
**まだ実行時刻が来ていなかっただけ**。

- cron は `0 22 1 * *` = UTC 8/1 22:00 = **JST 8/2 07:00**。質問時点は JST 8/1 16:59 で、
  予定まであと 14 時間あった。JST 6 時始まりの月境界を確実に跨いでから走らせる意図的な設計
- ワークフローの state は `active`（60日無コミットの自動無効化はまだ起きていなかった）
- 当時の実行履歴は 7/22 の `workflow_dispatch` 1件（疎通確認）のみで、scheduled は未発火

**この日の会話はここで途切れている。** 「明日を待たずに今すぐ手動実行しますか?」と聞いたが、
ユーザーの返事はない（結果的に手動実行は不要だった。下記）。

## 2026-08-22 — 現状確認（このログ作成時点で調べたこと）

WORKLOG 作成にあたって実際に叩いて確認した事実:

- **2026-08-02 の初回 scheduled 実行は success で完走している**
  （run id `30722307042`、trigger `schedule`、開始 2026-08-01T22:55:47Z、所要 **1時間17分25秒**）。
  → 8/1 のユーザーの心配は杞憂で、**7月分は自動で取れた**。月イチ自動集計は実績として動いた
- ただしこの run に **`Node.js 20 is deprecated` の annotation** が付いている
  （`actions/checkout@v4` / `actions/setup-node@v4` が Node 24 に強制されて動いている）。
  現時点で失敗はしていないが、いずれ対応が要る
- ワークフローの state は今も `active`。ただし**最終コミットが 2026-07-23 で 30 日経過**。
  60 日無コミットの自動無効化まで残り約 30 日（**目安 2026-09-21**）
- git: ブランチ `main`、`origin/main` と同期済み、**作業ツリーはクリーン**（未コミットの変更なし）

**未確認 / 不明なこと（推測で埋めていない）**:
- Neon に 2026-07 のデータが実際に何件入ったかは未確認（`DATABASE_URL` を使うため、確認は
  `scripts/progress.ts 2026-07` をユーザー実行してもらう必要がある）
- 8/2 の run の詳細ログは `gh run view --log` で取得できなかった（ログ保持期間切れとみられる）
- 本番ページ https://reactions.emaker.dev/ の稼働は今回ブラウザで確認していない
- ユーザーが 7 月分のレポートを実際に見たかどうかは不明

---

## 2026-12-11〜12 — Mac から em105 へ移設、月イチ集計を em105 に移行

HQ の依頼で Mac から em105 にケースを移した（GitHub から clone。Mac の旧コピーは LAN 外で未確認 —
Mac にだけ未 push のものが残っている可能性はある。9/23 までの作業は WORKLOG に書かれていなかった）。

**何が壊れていたか**
- 10/1・11/1 の Actions は 2 時間の上限で cancelled。止まっていたのではなく、最後の 1 チャンネル **#入室ログ**
  （8/31 作成、Bot「さばがに105」が人物検出のたびに投稿し、毎投稿に 6 個リアクションを付ける）が
  月 2,600 投稿 × 6 = 約 15,700 回のリアクション問い合わせ（1 回約 1 秒）を要していた。
  途中経過を改行なしで出していたので Actions のログでは止まって見えた
- cancelled は `failure()` にならず、失敗通知が飛ばなかった
- 12/1 は Discord トークン無効（TokenInvalid）で即失敗。その後 60 日無コミットで Actions が自動無効化
- 12/12 には「EM住民のみ」が 0 件に。Discord 側で「EM住民」ロールが EM新宿 / EM沼津 に分かれ、
  11月分の集計時にロールを取り直したため

**やったこと（ユーザー承認済み）**
- Discord Bot トークンは lifelog の Bot（EM105-Claw）を共用（ユーザー指示）。Neon は neonctl でログインして
  接続文字列を `.env` へ（DB 名は `neondb`。docs の `discord_reaction_stats` は誤記だった）
- 集計しないチャンネル: #入室ログ / #em新宿_天気 / #管理（ユーザー指定）
- 高速化: 期間外チャンネルを API なしで飛ばす・4 並列・DB 書き込みを 1 文に → **11月分は 9 分半**で完了
- em105 の systemd タイマー + `#alert` 通知（ExecStopPost なので時間切れでも通知される）。手動起動で成功（通知の送信もエラーなし。着信はユーザー未確認）
- `.github/` を削除し Actions を廃止。GitHub Secret `DISCORD_TOKEN` は削除
- `FOCUS_ROLES = ['EM新宿', 'EM沼津']`（EM成田は含めない＝ユーザー指定）。wrangler で Cloudflare Pages に再公開

**分かったこと**
- EM105-Claw に見えないチャンネルは API の一覧に出てこない（#管理 など）。見えている範囲は 11月までの旧 Bot とほぼ同じ
- このリポジトリは公開なので、以前の Actions ログにはチャンネル名・スレッド名が出ていた
- wrangler login / neonctl auth をリモートから行うときは、転送先の `127.0.0.1:...` の URL を em105 側で `curl` すれば通る

## 2026-12-12〜15 — 閲覧ページを Pages から Workers へ作り替え中（途中で区切り）

**なぜ**: ユーザーが wrangler の後継 cf CLI への移行を希望。公式ドキュメントを読むと cf は Workers 専用で
Pages への公開の記載がなく、`cf migrate` も `functions/` や Pages 設定を扱わない。そのため先に Workers へ作り替える。
「今は wrangler のまま」を勧めたうえで、ユーザーが作り替えを選んだ（更新は月1回で、ふだん誰も見ないため）。

**できたこと**
- `worker/index.ts` を追加。4 つの入口（`/` `/auth/login` `/auth/callback` `/auth/logout`）を振り分けるだけで、`functions/` の処理はそのまま使う
- `wrangler.jsonc` を Workers 用に変更。**この状態では `wrangler pages deploy` に設定が効かない**ので、Pages を直すときは main で作業する
- Worker `emaker-reactions` を https://emaker-reactions.mktoho.workers.dev に公開。secret は 4 つ登録済み
  （`DATABASE_URL` `GUILD_ID` `DISCORD_CLIENT_ID` `SESSION_SECRET`。`SESSION_SECRET` は新規生成）
- 手元と仮 URL で、未ログイン時はログイン画面だけ・テスト用に署名した Cookie ではレポート全体が出ることを確認。
  **Discord ログインの通しは未確認**（Client Secret が無いため）

**12/15 時点で確かめたこと**: Worker に `DISCORD_CLIENT_SECRET` は未登録。本番・仮 URL とも 200。タイマーは次回 2027-01-01 9:00。
(このあと HQ 経由で Reset 済みと判明。下の追記を参照)

**Client Secret を Reset してよいか**: アプリ 1491125421297631272 は lifelog の Bot（EM105-Claw）と同じもの。
Bot トークンは別物なので影響しないはず。HQ の検索（em105・GitHub）と Cloudflare Pages 全 6 件の確認で、この Client Secret を
使うのはこのケースだけだった。Mac のケースと Cloudflare のほかの Workers は未確認。

**ドメイン付け替えの公式手順の要点**: Pages のドメイン設定と DNS を記録 → Pages の CNAME とカスタムドメインを外す →
すぐ Worker の Custom Domain を付ける。戻すときは逆。Pages プロジェクトは確認が済むまで消さない。
https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/

### 12/15 夕方の追記 — Reset 済みと判明、本番はログイン不可

HQ 経由でユーザーから「Reset はもう押した」と連絡。偽の code を callback に送り、Discord の返すエラーで確かめた。
- Pages（本番と同じ中身の emaker-reactions.pages.dev）: 401 `invalid_client` = 古い Secret は無効。**新しいログインはできない**
- Worker: 同じく `invalid_client`。`DISCORD_CLIENT_SECRET` は 17:50 の再確認でも未登録
- Redirects は 3 つ（localhost / reactions.emaker.dev / workers.dev）とも登録済み
- Bot トークンは有効なまま（API が 200）。lifelog と月イチ集計への影響はない
- 新しい Secret をユーザーが控えているかは未確認

## 2026-12-19 — 本番ログインの 502 を解消、Workers へ付け替え完了

**症状**: 21:20 ごろ、Discord ログインから戻る `/auth/callback` で 502 Bad gateway。
**原因**: Client Secret の Reset 後も Pages に古い値が残り、Discord が 401 `invalid_client` を返していた。
callback は失敗を 502 で返す作りで、独自ドメインでは Cloudflare が自前のエラー画面に差し替えるため障害のように見えた。

**やったこと**
- 前回 Reset した値は em105 にも 1Password にも見つからず、ユーザーがもう一度 Reset。
  1Password「Discord EM105-Claw Client Secret」に保存し、`op read ... | npx wrangler secret put DISCORD_CLIENT_SECRET` で Worker に登録
- 仮 URL でユーザーがログインを確認 → ユーザーが Pages からドメインを外す → `wrangler.jsonc` に custom domain を足して `wrangler deploy`
- 本番で確認: トップ 200、`/auth/login` の転送先が正しい、偽コードへの返答が `invalid_grant`（= Secret は有効）

**Client Secret の影響範囲**（Reset の前に調べたこと）
- EM105-Claw の **Bot トークン**を使うのは lifelog / kitchen-occupancy / sharehouse-network / EngineMaker / このケースの月イチ集計。
  **Client Secret** を使うのは、調べた範囲ではこの閲覧ページだけ（Mac のケースは未確認）
- rain-alert は Webhook のみ。world-issue-tracker と social-checklist は Clerk を使うが、Discord ログインは未使用（ユーザー確認）
- Reset 後も Bot トークンは有効で、lifelog と rain-alert も正常

**後片付け**: 本番でのログインをユーザーが確認。古い Pages プロジェクト `emaker-reactions` と空の `public/` を削除し、
README / CLAUDE.md の説明を Workers に合わせた。削除後も本番は正常。

## 2026-12-19 — 表示状態を URL で指定できるようにした

ユーザーの要望。`?period=2026-11&sort=given&em=1` の形で、月・並び順・「EM住民のみ」を指定できる。
画面で切り替えると URL も追随する。未ログインで開いても、ログイン後に指定どおり表示される。
使い方は README、設計上の注意は CLAUDE.md。ログインを挟む動きは `test/view-query.test.ts` で検証（偽の Discord API）。

## 積み残し・アイデア（急がないもの）

- **常駐 Bot 化（リアルタイム収集）**: 履歴スキャン方式の根本制約として
  **取り消されたリアクションは復元できない**（スキャン時点で残っているものしか見えない）。
  月イチ運用にするとこの制約はより顕在化する。`messageReactionAdd` / `messageReactionRemove` を
  購読する常駐 Bot を足せば正確に取れる。**既存の `reactions` テーブルにそのまま書けるので
  レポート側は変更不要。** ユーザーは「運用を始めたら検討したい」と言っていた
- `tsconfig` の `strict` を段階的に締める（次は `strictNullChecks`）
- `.env` の `sslmode=verify-full` 化（pg の SSL 警告が消えるだけ。実害なし）
- `data.sqlite` と `better-sqlite3` 依存は Neon への一回限りの移行のためだけに残っている。
  移行は完了しているので、いずれ落とせる
