# goen / てんむすび プロジェクト運用ルール

## デプロイ環境

- **本番URL**: https://tenmusubi.net/
- **DB**: ローカル = SQLite (`prisma/dev.db`) / 本番 = Turso (libSQL)
- **ホスティング**: Vercel
- **ビルドコマンド (本番)**: `npm run build:prod`
  - 内部で `migrate:prod` → `prisma generate` → `next build` を実行

## スキーマ変更時の必須手順 ⚠️

**`prisma/schema.prisma` を変更する時は、必ず `prisma/migrate-prod.ts` も更新すること**。

本番Tursoは Prisma Migrate ではなく `prisma/migrate-prod.ts` の手動 `ALTER TABLE` 文で管理されているため、`schema.prisma` だけ変更すると本番のPrisma Clientが存在しない列を SELECT しようとして500エラーになる（過去に車両サイズ追加時に発生した本番障害の原因）。

### 標準フロー

1. `prisma/schema.prisma` を編集（列追加・テーブル追加など）
2. ローカル反映: `npx prisma db push`
3. **`prisma/migrate-prod.ts` の `alterStatements` または `createStatements` に対応する SQL を追加**
   - 列追加例: `if (!colNames.has("xxx")) alterStatements.push('ALTER TABLE "Store" ADD COLUMN "xxx" INTEGER');`
4. commit & push
5. Vercel が自動で `npm run build:prod` を実行 → 本番Tursoにマイグレーションが走る

### 手動マイグレーション

緊急時や `build:prod` を経由せずTursoだけ更新したい場合:
```bash
npm run migrate:prod
```
※ `.env` に本番用の `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` が必要。

## Prisma Client 再生成 (Next.js dev)

スキーマ変更後、ローカル dev サーバー (`npm run dev`) は **必ず再起動** すること。Prisma Client は `node_modules` 下の生成物で、Next.js のホットリロードでは再読み込みされない。再起動しないと `Unknown argument` エラーが発生する。

## 主要なAPI/設定の参照先

- 認証: `src/lib/auth.ts` (next-auth v5 + JWT)
- Prisma シングルトン: `src/lib/prisma.ts`
- メール: `src/lib/email.ts` (Resend)
- 画像ストレージ: Cloudflare R2 (`src/lib/storage.ts`)
- 決済: Stripe (`src/lib/stripe.ts`)
- 共通定数 (カテゴリ等): `src/lib/constants.ts`

## 出店申込パック（共有URL機能）

出店者が一度登録すれば、主催者向けの共有URL (`/s/[token]`) と申込書 (`/s/[token]/print`) を
出せる機能。データはすべて `Store` 単位で持つ。

### 書類の保管 ⚠️

申込書類 (`ApplicationDocument`) は **公開URLを一切持たない**。
既定バケットは `R2_PUBLIC_URL` で公開されているため、そこに置くとURLを知る誰でも取得できる。

- 保存先: `R2_PRIVATE_BUCKET_NAME`（**本番で必ず設定すること**）
  - 未設定の場合は既定バケットの `application-documents/` 配下に推測不能なキーで保存するが、
    バケットが公開されている以上、URLが漏れれば取得できてしまう。フォールバックであって正ではない。
- 配信: `src/lib/storage.ts` の `getPrivateFile()` 経由のストリーミングのみ
  - 本人・管理者: `/api/stores/[id]/application/documents/[docId]/file`
  - 主催者（共有トークン）: `/s/[token]/doc/[docId]` — `visibility=public` の書類だけ
- `fileKey` は API レスポンスに出さない（`src/lib/applicationView.ts` が唯一の公開判断場所）
- 本人確認の書類（`VerificationRequest.documentKey`）も同じ非公開バケットの `verification/` 配下に置き、
  `/api/admin/verification/[id]/file`（管理者のみ）からだけ配信する。旧形式の `documentUrl`（公開バケット）は
  `prisma/migrate-verification-docs.ts --apply` で移す

### 任意の環境変数

- `R2_PRIVATE_BUCKET_NAME`: 書類用の非公開バケット名
- `IP_HASH_SALT`: 閲覧ログのIPハッシュ用ソルト（未設定なら `AUTH_SECRET` を流用）

### アップロード検証

`src/lib/imageSanitize.ts` の `sanitizeUpload()` を通すこと。
拡張子やクライアント申告のMIMEではなくマジックナンバーで判定し、画像は sharp で
再エンコードして EXIF（GPS情報）を落とす。

## 出店料のオンライン決済（Stripe Connect）

出店が決まった応募に、主催者が出店料を請求し、出店者がカードで払う機能。
主催者ごとに Stripe Connect Express のアカウントを持ち、destination charge
（`on_behalf_of` = 主催者）で送金、運営の手数料を `application_fee_amount` で差し引く。
ロジックは `src/lib/eventPayments.ts` に集約。

- **既定では無効**。`ENABLE_EVENT_PAYMENTS=true` で有効になる（`src/lib/constants.ts` の `EVENT_PAYMENTS_ENABLED`）。
  本番は 2026-10-16 から有効（手数料 10%）。
  無効の間は口座設定・請求・支払いの入口と API を閉じるが、Webhook は止めない

- **支払いの確定は Webhook だけで行う**（`checkout.session.completed`）。支払い画面から戻ったことは根拠にしない
- Webhook はすべて `/api/stripe/webhook` で受ける。Stripe 側に2つのエンドポイントを設定すること
  - プラットフォーム用: `checkout.session.completed` / `charge.refunded`（＋既存のサブスク系） → `STRIPE_WEBHOOK_SECRET`
  - Connect 用（「連結アカウント」のイベント）: `account.updated` / `payout.failed` → `STRIPE_CONNECT_WEBHOOK_SECRET`
- **主催者への入金は開催後**（2026-09-10 MTG「Stripe 側でプール」）。主催者の Stripe アカウントは手動入金にしてあり、
  `/api/cron/event-payouts`（毎日 10:00 JST）が開催終了の2日後以降にまとめて入金する
  - この cron は本番で `CRON_SECRET` が無いと動かない（お金を動かすため、他の cron と違い素通しにしない）
  - 残高（available）が足りなければ翌日に回す。`payout.failed` が来たら印を外して翌日やり直す
  - Stripe は残高を原則90日以内に入金する必要があるため、入金予定が85日より先の募集には請求できない
- 出店者都合・主催者都合のキャンセルの返金は、画面の手続きから自動で行う（`src/lib/eventCancellation.ts`、`EventCancellation`）
  - 出店者が申し出る → 主催者が受け付ける（返金額は規定どおり以上）→ 出店者が承認で返金。どちらも3日動かなければ、入金の cron が自動で確定する
  - 合意できなければ「合意できない」→ 運営が応募のやり取り画面から額を決めて確定する
  - 手続き中（requested / accepted / disputed）は `runEventPayouts` が入金しない
  - 返金は `reverse_transfer` と `refund_application_fee` を付けて按分する。`refundedAmount` は `charge.refunded` の Webhook で写す
- それ以外（募集の中止など）の返金は、当面 Stripe ダッシュボードから運営が行う（「送金の取り消し」と「手数料の返金」も選ぶ）。結果は `charge.refunded` で反映される
- 手数料率: `EVENT_PAYMENT_FEE_PERCENT`（未設定なら 10%・税込。2026-09-22 決定）。請求時点の額を `EventPayment.platformFee` に確定させる

### キャンセル規定

- 本文は `src/lib/cancellationPolicy.ts`、ページは `/cancel-policy`。2026-10-06 にクライアントの了承を得て正式版
  （`CANCELLATION_POLICY_IS_DRAFT = false`）。決済と一体なので、`ENABLE_EVENT_PAYMENTS` が無い環境では出さない（404）
- 出店者は応募時、主催者は「出店を決定する」時に同意する。どの版にいつ同意したかを
  `EventApplication.policyVersion` / `vendorPolicyAgreedAt` / `organizerPolicyAgreedAt` に残す
- **文面を変えたら `CANCELLATION_POLICY_VERSION` を上げ、同意欄の要点（`PolicyAgreement.tsx`）も直す**
- 天候などによる中止の返金割合（`Event.weatherRefundPercent`）は、主催者が募集ごとに 0〜100% で入力する（2026-12-17 MTG。それまでは全額・半額の2択）。
  応募がある募集では下げられない（`/api/events/[id]` の PUT。運営は例外）。出店者都合の段階制（第2条）はそのまま
- 文面を草案に戻して確認を取り直す間だけ `CANCELLATION_POLICY_IS_DRAFT` を true にする（ページと同意欄に「草案」と出る）

## イベント掲載と開催カレンダー

運営（Hump）が公開情報をもとに千葉県のイベントを載せ、イベント名の検索から人を呼ぶ（2026-11-17 決定）。

- データは `EventListing`。主催者の募集（`Event`）とは別に持つ。`Event` は応募・決済・入金・主催者の実績に
  つながっているため、主催者のいない行を混ぜない。共通処理は `src/lib/eventListing.ts`
- 入力: `/admin/listings`（運営のみ）。載せるのは事実（名前・日時・場所）だけで、紹介文や写真は転載しない。情報元URLは必須
- 開催日は `EventListingDate` に1回ずつ持つ。毎月の朝市なども**1イベント1ページ**にまとめ、日付ごとに別の掲載にしない
  （名前が同じで日付だけ違うページが並ぶと重複に見え、終わるたびに価値が消えるため。SEO の方針、2026-11-17）。
  `EventListing.startAt/endAt` は最初の開始・最後の終了の写し。カレンダーは回ごとに並べ、構造化データも回ごとに出す
- 公開: `/calendar`（期間と市町村で絞り込み。`Event` の公開中の募集も混ぜて出す）、`/listings/[id]`
  - 終わったイベントは noindex・sitemap から外す。取り下げ（`status=hidden`）は運営以外 404
  - 主催者が引き取ったら `claimedEventId` を入れる → `/listings/[id]` は `/events/[id]` へ恒久転送
- 主催者にはこちらから連絡する（掲載を伝え、引き取りと出店募集を案内する）。連絡した日を管理画面で記録する
- 構造化データ（schema.org/Event）は `/listings/[id]` と公開中の `/events/[id]` に出す
- サムネイルは `/listings/[id]/thumbnail` が名前・開催日・市町村から作る（`next/og`、字体は Zen Maru Gothic を必要な字だけ取り寄せ）。
  情報元の写真は使わない。主催者から写真をもらったときの差し替え（アップロード）はまだ無い

## 出店募集の一覧ページ（SEO）

「キッチンカー 出店募集」「千葉 マルシェ 出店者募集」の検索から出店者を呼ぶための固定ページ（2026-11-18）。

- `/boshu`（全国）と `/boshu/[pref]`（都道府県。URL は英字、`src/lib/boshu.ts` の `PREFECTURE_SLUGS`）
- 並べるのは公開中で受け付け中・募集開始前の募集だけ。締切の判定は `isAcceptingApplications` に合わせる
- 募集が0件の県のページは noindex・sitemap から外す（中身の無いページを検索に出さない）
- ヘッダー・フッターの「出店募集を探す」はここへ。絞り込みは従来どおり `/search?type=event`

## 出店者の管理（主催者向け）

主催者が LINE・Instagram の DM・Google フォームに散らばっていた出店者とのやり取りを、
てんむすびだけで済ませられるようにする（2026-12-11 MTG）。画面は `/events/[id]/applications`（「出店者の管理」）。

- 主催者だけのメモ: `EventApplication.organizerNote`。出店者向けの API には返さない（`/api/applications/[id]` は role で出し分け）
- 一斉連絡: `/api/events/[id]/broadcast`。出店決定（または、やり取り中も含む）の全応募のやり取りに主催者の投稿として載せ、通知・メールも送る
- まとめて結果を出す: `/api/events/[id]/applications/bulk-status`。状態変更は `src/lib/eventApplicationStatus.ts` に集約（1件ずつの操作も同じ処理）。
  返事前のスカウト（`kind=scout` で snapshot なし）は、まとめての決定では飛ばす
- てんむすび外の出店者: `EventOffsiteVendor`（`src/lib/offsiteVendor.ts`）。主催者が手で入れる。出店決定の数は枠の集計に含める。やり取り・決済とはつながらない
- 主催者本人かの判定は `src/lib/eventOrganizerAccess.ts`（運営は見るだけで、送信・結果の操作はしない）

## 開催後アンケート

開催後に出店者へ客数・売上の感触・出店料の感じ方を聞き、主催者が次回の出店料や呼ぶ店を決める材料にする（2026-12-11 MTG）。

- 回答は `EventSurveyResponse`（出店決定の応募ごとに1件）。売上は金額ではなく幅で聞き、答えなくてもよい。回答は店名つきで主催者に見える
- 依頼は `/api/cron/event-surveys`（毎日 9:00 JST）が、終了から6時間〜3日の募集に1回だけ送る（`Event.surveyRequestedAt`）。主催者が画面から先に送ることもできる
- 受付は開催終了から7日間（2026-12-17 MTG で30日から短縮）。期間中は書き直せる
- 選択肢・検証・集計は `src/lib/eventSurveyOptions.ts`（画面からも読むので DB・メールの処理を置かない）。依頼の送信は `src/lib/eventSurvey.ts`
- 画面: 出店者 `/events/applications/[id]/survey`、主催者 `/events/[id]/survey`（業種ごとの集計つき）

## 出店予定のお店（集客の補助）

来場者の多くは「気になっていた店が来るから」来る。どの店が出るかを、その店のファンに届ける（2026-12-11 MTG）。処理は `src/lib/eventLineup.ts`。

- 出店決定の応募は、既定でイベントのページ（`/events/[id]` の「出店予定のお店」）と店のページ（「出店予定」）に載る。
  出店者がやり取りの画面で外せる（`EventApplication.lineupHidden`）。応募画面でも載ることを伝えている
- 載せるのは、募集が公開中か締切済みで中止していないとき、かつ店が公開（`isActive`）のときだけ
- 出店が決まると、店をお気に入りに入れている人へ通知する（`notifyStoreFans`、1応募1回・`fansNotifiedAt`）。
  店の持ち主と主催者には送らない。通知の種類は `event`（通知設定「フォロー中の主催者・お気に入りの店のお知らせ」）
- 告知用の画像: `/events/[id]/lineup-image`（1080×1350、`next/og`）。出店予定のお店を1枚にまとめる。リンクは主催者と出店決定の出店者にだけ出す。
  字体の取り寄せは `src/lib/ogFont.ts`（開催カレンダーのサムネイルと共通）
- スカウトの候補の並び: フォロー中 → 地元（同じ市町村・同じ県・出店可能な県）→ 人気・実績（てんむすびでの出店回数・お気に入り・レビュー・チェックイン）。
  判定は `src/lib/scoutRanking.ts`。市町村は募集の住所から `cityFromAddress` で取る（千葉県の市町村のみ）

## 業種カテゴリ

- 業種カテゴリは `src/lib/constants.ts` の `VENDOR_CATEGORIES` / `VENDOR_CATEGORY_LABELS` に一元化。新規登録・編集・検索・トップは全てこの定数を参照する（ハードコードしない）。
- 編集画面 (`src/app/stores/[id]/edit/page.tsx`) は、既存店舗が定数に無い旧カテゴリ値を持つ場合のみ、その値を末尾に追加表示して選択状態を保持する。
