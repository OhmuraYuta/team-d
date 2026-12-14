# テスト仕様書兼報告書：フロンティア精機 社員情報活用システム

本ドキュメントは、「フロンティア精機 社員情報活用システム」の機能要件に関するテスト仕様書および手動テスト結果報告書です。

- **準拠仕様書**:
  - [AI_SPECIFICATION.md](../AI_SPECIFICATION.md)
  - [docs/openapi.yaml](./openapi.yaml)
  - [docs/seed-data.md](./seed-data.md)
- **テスト対象範囲**:
  - 機能要件全般（認証・セッション・アカウントロック、認可・アクセス制御、社員検索・詳細・プロフィール編集、ありがとうメッセージ、フロアマップ、管理者機能：社員CRUD・ロック解除・パスワード変更・セキュリティ設定・マスタ管理、マスタ一覧取得API）
- **テスト対象外**:
  - 非機能要件（検索結果3秒以内のパフォーマンス要件、約800名規模の負荷・インデックス性能、レスポンシブWebデザイン表示確認等）

---

## 1. テスト結果報告書サマリー

### 1.1 実施情報

| 項目 | 記入欄 |
| :--- | :--- |
| テスト実施期間 | 2026-12-14 〜 2026-12-14 |
| テスト実施者 | AIエージェント（実サーバー・DB検証 + React Testing Library補完） |
| 承認者 | （未記入） |
| 対象ブランチ / コミットハッシュ | `feature/test-1214` / `7169def` |
| テスト環境（OS / ブラウザ / DB） | macOS 27.2.1 / Next.js 16.2.10 (`localhost:3100`) + React Testing Library (jsdom) / PostgreSQL 16.16 (Docker) |
| 総合判定 | 合格（83/83件合格、BUG-001修正・再テスト確認済み） |

### 1.2 カテゴリ別 結果集計

> **結果記入ルール**: `合格` / `不合格` / `保留` / `未実施` のいずれかを記入してください。

| No. | カテゴリ | テストID範囲 | 総件数 | 合格 | 不合格 | 保留 | 未実施 | 合格率 |
| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 認証・セッション・アカウントロック | `TC-AUTH-001`〜`014` | 14 | 14 | 0 | 0 | 0 | 100.0% |
| 2 | 認可・アクセス制御 | `TC-PERM-001`〜`007` | 7 | 7 | 0 | 0 | 0 | 100.0% |
| 3 | 社員検索・詳細・プロフィール編集 | `TC-EMP-001`〜`016` | 16 | 16 | 0 | 0 | 0 | 100.0% |
| 4 | ありがとうメッセージ | `TC-MSG-001`〜`006` | 6 | 6 | 0 | 0 | 0 | 100.0% |
| 5 | フロアマップ・座席参照 | `TC-MAP-001`〜`007` | 7 | 7 | 0 | 0 | 0 | 100.0% |
| 6 | 管理者機能：社員管理（CRUD） | `TC-ADM-EMP-001`〜`015` | 15 | 15 | 0 | 0 | 0 | 100.0% |
| 7 | 管理者機能：アカウント・セキュリティ設定 | `TC-ADM-SEC-001`〜`009` | 9 | 9 | 0 | 0 | 0 | 100.0% |
| 8 | 管理者機能：マスタ管理・マスタ一覧取得 | `TC-ADM-MST-001`〜`009` | 9 | 9 | 0 | 0 | 0 | 100.0% |
| | **合計** | | **83** | **83** | **0** | **0** | **0** | **100.0%** |

### 1.3 検出不具合・課題一覧

| 不具合ID | 関連テストID | 重要度（高/中/低） | 事象概要 | ステータス | 対応内容・備考 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | `TC-MSG-002` | 中 | Seed投入直後にありがとうメッセージを送信しても、タイムライン先頭（最新5件の1件目）に表示されない | 解決済み | `scripts/seed.ts` の `thank_you_messages.created_at` および `employees.locked_at` を PostgreSQL 基準の `CURRENT_TIMESTAMP - (... * INTERVAL '1 hour')` へ修正し、`tests/spec/seed-scenario.test.ts` の回帰テストで再検証・合格を確認。 |

---

## 2. テスト前提条件・検証用データ

### 2.1 環境初期化手順

テスト開始前（およびデータ破壊を伴うテストケース実施前後）に、以下の手順で初期 Seed データを投入すること。

```bash
npm run db:reset
npm run db:seed
```

### 2.2 主要検証用アカウント一覧（[docs/seed-data.md](./seed-data.md) 準拠）

| 用途 | 社員ID (`login_id`) | 氏名 | パスワード | ロール | 所属・座席・初期状態 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 管理者（デフォルト） | `EMP001` | 大村 悠太 | `SecurePassword123` | `ADMIN` | 技術開発部 / 技術センター 3F `A-12` / 正常 |
| 一般社員（デフォルト） | `EMP002` | 青木 大隼 | `Password123!` | `EMPLOYEE` | 技術開発部 / 技術センター 3F `A-13` / 正常 |
| 管理者（人事部） | `EMP003` | 高橋 美咲 | `Password123!` | `ADMIN` | 人事部 部長 / 本社 1F `A-01` / 正常 |
| 座席未割当（正常） | `EMP046` | 中川 真司 | `Password123!` | `EMPLOYEE` | 営業部 / 本社 / 座席なし / 正常 |
| ログイン失敗途中（2回） | `EMP047` | 中野 琴音 | `Password123!` | `EMPLOYEE` | 情報システム部 / 本社 / 座席なし / `failed_attempts = 2` |
| ログイン失敗途中（3回） | `EMP048` | 原田 悠人 | `Password123!` | `EMPLOYEE` | 製造部 / 技術センター / 座席なし / `failed_attempts = 3` |
| ロック済みアカウント | `EMP049` | 鈴木 陽子 | `Password123!` | `EMPLOYEE` | 人事部 / 本社 / 座席なし / `is_locked = TRUE`, `failed_attempts = 5` |
| ロック済みアカウント | `EMP050` | 中村 拓海 | `Password123!` | `EMPLOYEE` | 営業部 / 大阪支社 / 座席なし / `is_locked = TRUE`, `failed_attempts = 5` |

### 2.3 検証用空席コード（抜粋）

- **本社 1F**: `A-03`, `A-04`, `B-04`, `C-03`, `D-03`
- **技術センター 3F**: `B-04`, `C-03`, `D-02`, `D-03`
- **大阪支社 1F**: `A-03`, `A-04`, `B-04`, `C-03`, `D-03`

---

## 3. テスト仕様兼結果記録表

### 3.1 認証・セッション・アカウントロック（`TC-AUTH`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-AUTH-001 | ログイン（管理者）<br>`/login`, `POST /auth/login` | 正常 | 未ログイン状態<br>`EMP001` / `SecurePassword123` | 1. `/login` を開く<br>2. 社員ID `EMP001`、パスワード `SecurePassword123` を入力しログインボタン押下 | 1. `200 OK` でトップ画面 `/` へ遷移する<br>2. `Set-Cookie` で `token` Cookie が `HttpOnly`, `SameSite=Lax`（本番環境のみ `Secure`）属性付きで設定される<br>3. JWT ペイロードに `id` (UUIDv7), `login_id`, `role` が含まれ、パスワード等の機密情報は含まれない | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK、`HttpOnly; SameSite=lax; Max-Age=1800`（dev環境のためSecureなし）、JWTペイロード `id,login_id,role,iat,exp` を確認。UI遷移は `login-screen.test.tsx` で確認。 |
| TC-AUTH-002 | ログイン（一般社員）<br>`/login`, `POST /auth/login` | 正常 | 未ログイン状態<br>`EMP002` / `Password123!` | 1. `/login` を開く<br>2. 社員ID `EMP002`、パスワード `Password123!` を入力しログインボタン押下 | 1. `200 OK` でトップ画面 `/` へ遷移する<br>2. レスポンスの `user.role` が `EMPLOYEE` である | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK、`user.role="EMPLOYEE"` を確認。UI遷移は `login-screen.test.tsx` で確認。 |
| TC-AUTH-003 | ログイン失敗（パスワード不一致・失敗回数加算）<br>`POST /auth/login` | 異常 | `EMP047`（`failed_attempts = 2`） | 1. `/login` で `EMP047` と誤ったパスワードを入力してログイン実行 | 1. 認証エラー（`401`）となりエラーメッセージが表示される<br>2. DB の `failed_attempts` が `3` にインクリメントされ、`is_locked` は `FALSE` のまま | 合格 | 2026-12-14 | AIエージェント | 実API 401、DB `failed_attempts=3`, `is_locked=false` を確認。 |
| TC-AUTH-004 | ログイン失敗（存在しない社員ID）<br>`POST /auth/login` | 異常 | 未ログイン状態 | 1. `/login` で存在しない社員ID `EMP999` と任意のパスワードでログイン実行 | 1. 認証エラー（`401`）となりログイン画面上にエラーメッセージが表示される | 合格 | 2026-12-14 | AIエージェント | 実API 401（`INVALID_CREDENTIALS`）を確認。 |
| TC-AUTH-005 | ログイン失敗回数到達によるアカウントロック<br>`POST /auth/login` | 境界・異常 | `max_failed_attempts = 5`<br>`EMP048`（`failed_attempts = 3`） | 1. `EMP048` で誤ったパスワードで2回連続ログインを試行する（計5回目）<br>2. 続けて正しいパスワード `Password123!` でログインを試行する | 1. 5回目失敗時点で `is_locked = TRUE`, `locked_at` に現在時刻が設定される<br>2. 画面に「アカウントがロックされています。管理者に問い合わせてください。」が表示される<br>3. 以降のログイン試行は正しいパスワードでも `403`（`error: "ACCOUNT_LOCKED"`）で拒否される | 合格 | 2026-12-14 | AIエージェント | 4回目401、5回目403(`ACCOUNT_LOCKED`)・DB `is_locked=true`/`locked_at`設定、正PWでも403拒否を確認。 |
| TC-AUTH-006 | ロック済みアカウントのログイン拒否<br>`POST /auth/login` | 異常 | `EMP049`（`is_locked = TRUE`） | 1. `/login` で `EMP049` と正しいパスワード `Password123!` でログイン実行 | 1. `403 Forbidden`（`error: "ACCOUNT_LOCKED"`）が返却される<br>2. 画面に「アカウントがロックされています。管理者に問い合わせてください。」が表示される | 合格 | 2026-12-14 | AIエージェント | 実API 403（`ACCOUNT_LOCKED`）および指定メッセージ返却を確認。画面表示は `login-screen.test.tsx` で確認。 |
| TC-AUTH-007 | ログイン状態復元<br>`GET /auth/me` | 正常 | `EMP001` でログイン済み | 1. トップ画面 `/` でブラウザをリロードする<br>2. `GET /api/v1/auth/me` のレスポンスを確認する | 1. `200 OK` で最新のユーザー情報（`id`, `employeeId`, `lastName`, `firstName`, `role`）が返却され、ログイン状態が維持される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK で最新ユーザー情報5項目返却を確認。状態復元は `auth-guard.test.tsx` で確認。 |
| TC-AUTH-008 | トークン発行後のロック・削除による強制失効<br>`GET /auth/me` / `proxy.ts` | セキュリティ・異常 | `EMP002` でログイン済み（有効な `token` Cookie 保持） | 1. 別セッションまたはDB操作で `EMP002` を `is_locked = TRUE` に変更し、`GET /auth/me` および `/` へアクセスする<br>2. 別ユーザーでログイン後、DB/管理者操作で該当社員を削除し、同様にアクセスする | 1. ロック時：API は `403`（`ACCOUNT_LOCKED`）、画面遷移は `/login` へリダイレクトされ、`token` Cookie が削除される<br>2. 削除時：API は `401`（`UNAUTHORIZED`）、画面遷移は `/login` へリダイレクトされ、`token` Cookie が削除される | 合格 | 2026-12-14 | AIエージェント | ロック時 API 403 / `/` 307->`/login` / `Max-Age=0`、削除時 API 401 / `/` 307->`/login` / `Max-Age=0` を確認。 |
| TC-AUTH-009 | ログアウトおよび冪等性<br>`POST /auth/logout` | 正常 | `EMP001` でログイン済み | 1. ログアウト操作（`POST /api/v1/auth/logout`）を実行する<br>2. 未認証状態で再度 `POST /api/v1/auth/logout` を実行する | 1. `200 OK`（`{ success: true, message: "ログアウトしました。" }`）が返却され、`Set-Cookie`（`Max-Age=0`）で `token` Cookie が即時削除される<br>2. 未認証・トークン期限切れ状態での再実行でも `200 OK` を返す | 合格 | 2026-12-14 | AIエージェント | 認証済み・未認証とも 200 OK、`Max-Age=0` による Cookie 削除を確認。 |
| TC-AUTH-010 | セッションタイムアウト（30分）およびスライディングセッション | セキュリティ・境界 | `EMP002` でログイン済み | 1. JWT 残り有効期限が15分未満の状態で保護API（例: `GET /employees`）を実行する<br>2. 最後のアクティブ操作から30分以上経過後に画面遷移またはAPIを実行する | 1. 残り15分未満の操作時、有効期限を30分に更新した新しい `token` Cookie が再設定される<br>2. 30分経過後はセッション失効となり、API は `401`、画面遷移は `/login` へリダイレクトされ Cookie が削除される | 合格 | 2026-12-14 | AIエージェント | 残り10分JWTで `GET /employees` 200＋残り30分の新Cookie再発行、期限切れJWTで API 401 / `/` 307->`/login` / Cookie削除を確認。 |
| TC-AUTH-011 | 自身のパスワード変更（正常）<br>`PUT /auth/password` | 正常 | `EMP002` でログイン済み | 1. 自身の社員詳細画面 `/employees/[EMP002のID]` を開く<br>2. 「パスワードを変更」ボタンからモーダルを開き、現在のパスワード `Password123!`、新しいパスワード `NewPass1234`（確認欄含む）を入力し保存<br>3. 一度ログアウトし、旧パスワード・新パスワードそれぞれでログイン試行 | 1. `200 OK`（「パスワードを変更しました。」）が返却される<br>2. 旧パスワードではログイン失敗し、新パスワード `NewPass1234` でログイン成功する<br>3. DB の `password_hash` が bcrypt 形式で更新され、`updated_at` が更新される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK、旧PW 401・新PW 200、DB bcrypt(`$2`)・`updated_at` 更新を確認。モーダルUIは `password-change-ui.test.tsx` で確認。 |
| TC-AUTH-012 | 自身のパスワード変更（現在パスワード不一致・新旧同一）<br>`PUT /auth/password` | 異常 | `EMP002` でログイン済み | 1. `currentPassword` に誤った値を指定して送信<br>2. `newPassword` に `currentPassword` と同じ値を指定して送信 | 1. 現在パスワード不一致時は `400 Bad Request`（`error: "INVALID_CURRENT_PASSWORD"`）となり、ログアウト（`401`扱い）されない<br>2. 新旧同一時は `400 Bad Request` となる | 合格 | 2026-12-14 | AIエージェント | 不一致時 400（`INVALID_CURRENT_PASSWORD`）、新旧同一時 400（`BAD_REQUEST`）を確認。 |
| TC-AUTH-013 | 自身のパスワード変更（文字数境界・空白のみ・未知フィールド）<br>`PUT /auth/password` | 境界・異常 | `EMP002` でログイン済み | 1. `newPassword` を 7文字 / 8文字 / 128文字 / 129文字 / 空白8文字 `"        "` で送信<br>2. 未知のフィールド（例: `role: "ADMIN"`）を含めて API 送信 | 1. 8文字・128文字は `200 OK` となる<br>2. 7文字・129文字・空白のみ・未知フィールド指定時は `400 Bad Request` となる | 合格 | 2026-12-14 | AIエージェント | 8文字/128文字=200、7文字/129文字/空白8文字/未知フィールド=400 を確認。 |
| TC-AUTH-014 | 一般社員による他社員詳細でのパスワード変更UI非表示 | 権限 | `EMP002`（一般社員）でログイン済み | 1. 他社員（例: `EMP001`）の社員詳細画面 `/employees/[EMP001のID]` を開く | 1. 「パスワードを変更」ボタンが表示されない | 合格 | 2026-12-14 | AIエージェント | `EmployeeDetailView`（React Testing Library jsdom検証および `password-change-ui.test.tsx`）で非表示を確認。 |

---

### 3.2 認可・アクセス制御（`TC-PERM`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-PERM-001 | 未認証時の保護画面アクセス<br>`proxy.ts` | 権限・異常 | 未ログイン状態 | 1. `/`, `/employees/[任意のID]`, `/floor-map`, `/admin`, `/employees/new` へ直接URLアクセスする | 1. いずれの画面も `/login` へリダイレクトされる | 合格 | 2026-12-14 | AIエージェント | 全5パスとも `307 -> /login` を確認。 |
| TC-PERM-002 | 未認証時の保護APIアクセス<br>`proxy.ts` | 権限・異常 | 未ログイン状態 | 1. `GET /api/v1/employees`, `GET /api/v1/departments`, `GET /api/v1/seats`, `POST /api/v1/messages` 等を認証情報なしで呼び出す | 1. いずれも `401 Unauthorized` が返却される | 合格 | 2026-12-14 | AIエージェント | 全4エンドポイントとも 401 を確認。 |
| TC-PERM-003 | 公開ルートへの未認証アクセス | 正常 | 未ログイン状態 | 1. `/login` を開く<br>2. `POST /api/v1/auth/login` および `POST /api/v1/auth/logout` を呼び出す | 1. 未認証状態でもミドルウェアで遮断されずアクセスできる | 合格 | 2026-12-14 | AIエージェント | `/login`=200、`POST /auth/login`=200、`POST /auth/logout`=200 を確認。 |
| TC-PERM-004 | 一般社員による管理者専用画面への直接アクセス | 権限・異常 | `EMP002`（`EMPLOYEE`）でログイン済み | 1. `/admin` へ直接URLアクセスする<br>2. `/employees/new` へ直接URLアクセスする | 1. いずれもトップ画面 `/` へリダイレクトされる | 合格 | 2026-12-14 | AIエージェント | `/admin`、`/employees/new` とも `307 -> /` を確認。 |
| TC-PERM-005 | 一般社員による管理者APIの直接呼び出し | 権限・異常 | `EMP002`（`EMPLOYEE`）でログイン済み | 1. `POST /api/v1/admin/employees`<br>2. `GET / PUT / DELETE /api/v1/admin/employees/:id`<br>3. `POST /api/v1/admin/users/:id/unlock`<br>4. `PUT /api/v1/admin/users/:id/password`<br>5. `GET / PUT /api/v1/admin/settings/max-failed-attempts`<br>6. `POST / PUT / DELETE /api/v1/admin/masters/departments` を呼び出す | 1. すべてのエンドポイントで `403 Forbidden`（`error: "FORBIDDEN"`）が返却される | 合格 | 2026-12-14 | AIエージェント | 全11リクエストすべて `403`（`FORBIDDEN`）を確認。 |
| TC-PERM-006 | 一般社員画面での管理者専用UI非表示 | 権限 | `EMP002`（`EMPLOYEE`）でログイン済み | 1. トップ画面 `/` を確認する<br>2. ロック済み社員 `EMP049` の詳細画面を確認する | 1. トップ画面に「新規追加」ボタンが表示されない<br>2. 詳細画面に管理者用の「編集」「削除」「ロック解除」ボタンおよびロック状態警告（`isLocked`, `failedAttempts`, `lockedAt`）が表示されない | 合格 | 2026-12-14 | AIエージェント | `admin-create-employee.test.tsx`, `admin-delete-employee.test.tsx`, `admin-unlock-user-ui.test.tsx` および実API（一般社員向けレスポンスにロック情報なし）で確認。 |
| TC-PERM-007 | JWT 署名改ざん・不正トークンによるアクセス拒否 | セキュリティ・異常 | `token` Cookie または `Authorization: Bearer` に不正文字列を設定 | 1. 改ざんした JWT で保護API（`GET /api/v1/employees`）および保護画面（`/`）へアクセスする | 1. API は `401 Unauthorized`、画面は `/login` リダイレクトとなり、不正な `token` Cookie が削除される | 合格 | 2026-12-14 | AIエージェント | 改ざんJWTで API 401（`Max-Age=0`）、`/` 307->`/login`（`Max-Age=0`）を確認。 |

---

### 3.3 社員検索・詳細・プロフィール編集（`TC-EMP`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-EMP-001 | 社員一覧の初期表示・無条件検索<br>`/`, `GET /employees` | 正常 | `EMP002` でログイン済み（Seed 50名） | 1. トップ画面 `/` を開く | 1. `totalCount: 50`, `page: 1`, `perPage: 20`, `totalPages: 3` として20件が表示される<br>2. 社員ID・氏名・部署・役職・拠点・主なスキル・資格が表示される<br>3. レスポンスにアカウントロック状態（`isLocked`）が含まれない | 合格 | 2026-12-14 | AIエージェント | 実API `totalCount=50, page=1, perPage=20, totalPages=3, results.length=20`, `isLocked` 非含有を確認。 |
| TC-EMP-002 | 単一条件検索（完全一致・部分一致）<br>`GET /employees` | 正常 | `EMP002` でログイン済み | 1. `employeeId`: `EMP001`（完全一致）と `EMP00`（部分文字）で検索<br>2. `lastName`: `村`（部分一致）で検索<br>3. `firstName`: `悠`（部分一致）で検索<br>4. `email`: 一部文字列（部分一致）で検索<br>5. `hobby`: 趣味キーワード（部分一致）で検索 | 1. `employeeId` は `EMP001` のみ一致し、`EMP00` では0件となる<br>2. `lastName` / `firstName` / `email` / `hobby` は該当する社員のみ部分一致で抽出される | 合格 | 2026-12-14 | AIエージェント | `EMP001`=1件、`EMP00`=0件、`lastName=村`=5件、`firstName=悠`=3件、`email`=1件、`hobby=キャンプ`=4件を確認。 |
| TC-EMP-003 | マスタ項目検索（部署・拠点・役職）<br>`GET /employees` | 正常 | `EMP002` でログイン済み | 1. 部署「技術開発部」、拠点「技術センター」、役職「チーフエンジニア」を選択して検索 | 1. 指定した UUIDv7 に完全一致し、すべてのAND条件を満たす社員（`EMP001`, `EMP010` 等）のみが表示される | 合格 | 2026-12-14 | AIエージェント | 3条件AND検索で2件（`EMP010`, `EMP001`）一致を確認。 |
| TC-EMP-004 | 多対多項目の複数AND検索（スキル・資格・業務経験・過去プロジェクト）<br>`GET /employees` | 正常 | `EMP002` でログイン済み | 1. スキルに「React」と「PostgreSQL」の2つを指定して検索<br>2. 資格に「応用情報技術者」と「AWS SAP」を指定して検索<br>3. 業務経験・過去プロジェクトもそれぞれ複数指定して検索 | 1. 指定した複数項目をすべて保有する社員のみがAND条件で抽出される（例: React + PostgreSQL は `EMP001` 等）<br>2. 各社員の `skills` / `credentials` が名称配列（`string[]`）で返却される | 合格 | 2026-12-14 | AIエージェント | スキルAND=1件、資格AND=3件、業務経験AND=13件、過去PJ AND=1件、`string[]` 返却を確認。 |
| TC-EMP-005 | 検索結果0件時の表示<br>`GET /employees` | 正常・境界 | `EMP002` でログイン済み | 1. 該当しない条件（例: `lastName=存在しない姓`）で検索する | 1. `totalCount: 0`, `totalPages: 0`, `results: []` となり、画面に0件である旨が適切に表示される | 合格 | 2026-12-14 | AIエージェント | 実API `totalCount=0, totalPages=0, results=[]` および `SearchResults.tsx` の0件メッセージ表示を確認。 |
| TC-EMP-006 | ページネーション・表示件数切替<br>`GET /employees` | 正常・境界 | `EMP002` でログイン済み（Seed 50名） | 1. ページ2、ページ3へ遷移する<br>2. 表示件数（`perPage`）を変更（例: 10件 / 50件 / 100件）する<br>3. API で範囲外ページ（例: `page=99`）を指定する | 1. 各ページで重複なく該当件数が表示され、`totalPages` が `ceil(totalCount / perPage)` と一致する<br>2. 範囲外ページ指定時は `200 OK` で `results: []` が返却される | 合格 | 2026-12-14 | AIエージェント | page1〜3重複なし全50名、`perPage=10/50/100` の `totalPages=5/1/1`、`page=99` で 200・空配列を確認。 |
| TC-EMP-007 | 検索クエリパラメータ不正時のエラー<br>`GET /employees` | 異常・境界 | `EMP002` でログイン済み | 1. `page=0`, `page=10001`, `perPage=0`, `perPage=101` を指定して API 呼び出し<br>2. `departmentId=invalid-uuid` や `skill=12345` を指定して API 呼び出し | 1. いずれも `400 Bad Request` が返却される | 合格 | 2026-12-14 | AIエージェント | 全6パターンすべて 400 を確認。 |
| TC-EMP-008 | 検索結果行クリックから社員詳細画面への遷移<br>`/employees/[id]` | 正常 | `EMP002` でログイン済み | 1. 検索結果一覧の `EMP001` の行をクリックする | 1. `/employees/[EMP001のUUIDv7]` へ遷移する<br>2. 基本情報、顔写真、スキル・資格タグ、業務経験一覧、過去プロジェクト（参画期間 `startDate`〜`endDate` 付き）、自己PR、趣味情報、座席情報が表示される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK（座席 `A-12`, PJ 2件含む全項目取得）および `SearchResults.tsx` の `/employees/${e.id}` リンク・`EmployeeDetailView.tsx` 描画を確認。 |
| TC-EMP-009 | 社員詳細APIの配列ソート順・ロール別フィールド制御<br>`GET /employees/:id` | 正常・権限 | 1. `EMP002`（一般社員）<br>2. `EMP001`（管理者） | 1. 一般社員と管理者それぞれで `GET /api/v1/employees/[EMP049のID]` を呼び出す | 1. `skills` / `credentials` / `experiences` が名称昇順（`ORDER BY name`）、`projects` が `start_date DESC NULLS LAST, name, id` 順で返却される<br>2. 管理者レスポンスにのみ `isLocked: true`, `failedAttempts: 5`, `lockedAt` が含まれ、一般社員レスポンスには含まれない | 合格 | 2026-12-14 | AIエージェント | DBソート結果と完全一致、管理者のみ `isLocked=true, failedAttempts=5, lockedAt` 付与・一般社員非含有を確認。 |
| TC-EMP-010 | 社員詳細APIの不正ID・存在しないID<br>`GET /employees/:id` | 異常 | `EMP002` でログイン済み | 1. UUIDv7 形式でないID（例: `GET /api/v1/employees/not-a-uuid`）を呼び出す<br>2. 存在しない有効な UUIDv7 を指定して呼び出す | 1. 形式不正時は `400 Bad Request`<br>2. 該当社員なし時は `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 不正UUID=400、存在しないUUIDv7=404 を確認。 |
| TC-EMP-011 | 自身のプロフィール編集（自己PR・趣味の同時更新）<br>`PATCH /employees/me/profile` | 正常 | `EMP002` でログイン済み | 1. 自身の詳細画面 `/employees/[EMP002のID]` を開く<br>2. プロフィール編集ダイアログを開き、自己PRと趣味情報を入力して保存する<br>3. 画面をリロードする | 1. `200 OK`（「プロフィールを更新しました。」）が返却される<br>2. 画面に新しい自己PR・趣味情報が反映され、リロード後も維持される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK および再取得での反映維持を確認。 |
| TC-EMP-012 | 自身のプロフィール部分更新（片方のみ指定）<br>`PATCH /employees/me/profile` | 正常 | `EMP002` でログイン済み（自己PR・趣味とも値あり） | 1. `PATCH /api/v1/employees/me/profile` に `{ "hobbyInfo": "登山" }` のみ送信する | 1. `hobbyInfo` が `"登山"` に更新され、省略した `selfPR` は既存のDB値が維持される | 合格 | 2026-12-14 | AIエージェント | `hobbyInfo="登山"` 更新・`selfPR` 既存値維持を確認。 |
| TC-EMP-013 | 自身のプロフィール前後空白trim・空文字/nullクリア<br>`PATCH /employees/me/profile` | 正常・境界 | `EMP002` でログイン済み | 1. `{ "selfPR": "  テストPR  " }` を送信する<br>2. `{ "selfPR": "", "hobbyInfo": null }` を送信する | 1. 前後空白がトリムされ `"テストPR"` として保存される<br>2. 空文字・`null` 指定時は DB 上 `NULL` にクリアされ、レスポンスおよび詳細画面では空文字 `""` として返却される | 合格 | 2026-12-14 | AIエージェント | trim保存、空文字/`null` の DB `NULL` クリア、詳細APIでの `""` 返却を確認。 |
| TC-EMP-014 | 自身のプロフィール編集の文字数境界チェック<br>`PATCH /employees/me/profile` | 境界・異常 | `EMP002` でログイン済み | 1. `selfPR` に 1000文字 / 1001文字を送信<br>2. `hobbyInfo` に 500文字 / 501文字を送信 | 1. 1000文字・500文字は `200 OK` で保存される<br>2. 1001文字・501文字は `400 Bad Request` となる | 合格 | 2026-12-14 | AIエージェント | `selfPR` 1000=200/1001=400、`hobbyInfo` 500=200/501=400 を確認。 |
| TC-EMP-015 | 自身のプロフィール編集の不正リクエスト<br>`PATCH /employees/me/profile` | 異常 | `EMP002` でログイン済み | 1. 空オブジェクト `{}` を送信<br>2. 未知のフィールド（例: `{ "selfPR": "OK", "role": "ADMIN" }`）を含めて送信<br>3. 型不正（例: `{ "selfPR": 12345 }`）を送信 | 1. いずれも `400 Bad Request`（`error: "BAD_REQUEST"`）が返却され、DB は変更されない | 合格 | 2026-12-14 | AIエージェント | 空オブジェクト・未知フィールド・型不正すべて 400（`BAD_REQUEST`）を確認。 |
| TC-EMP-016 | 一般社員による他社員のプロフィール編集不可 | 権限 | `EMP002`（一般社員）でログイン済み | 1. 他社員（`EMP001`）の詳細画面を開く | 1. プロフィール編集ボタンが表示されない | 合格 | 2026-12-14 | AIエージェント | `EmployeeDetailView`（React Testing Library jsdom検証）で非表示を確認。 |

---

### 3.4 ありがとうメッセージ（`TC-MSG`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-MSG-001 | 最新ありがとうメッセージ5件表示<br>`/`, `GET /messages/latest` | 正常 | `EMP002` でログイン済み（Seed 18件） | 1. トップ画面 `/` を開く<br>2. ありがとうメッセージタイムラインの表示件数・順序を確認する | 1. `GET /api/v1/messages/latest` が `200 OK` で最新5件のみを新しい順（Seed の1〜5番目）に返却する<br>2. 送信者名・受信者名・本文・送信日時がカード形式で表示される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK、5件降順・必須項目返却および `ThankYouMessages.tsx` の5件表示を確認。 |
| TC-MSG-002 | ありがとうメッセージ送信とタイムライン反映<br>`POST /messages` | 正常 | `EMP002` でログイン済み | 1. `EMP001` の社員詳細画面を開く<br>2. 「ありがとうを伝える」フォームにメッセージを入力して送信する<br>3. トップ画面 `/` へ戻る | 1. `201 Created`（`{ success: true, messageId: "<UUIDv7>" }`）が返却される<br>2. 送信者（`sender_id`）がログイン中の `EMP002` として登録される<br>3. トップ画面のタイムライン先頭に送信したメッセージが表示され、総表示件数は5件のまま維持される | 合格 | 2026-12-14 | AIエージェント | 初回テストで BUG-001 を検出後、`scripts/seed.ts` を修正し、`tests/spec/seed-scenario.test.ts` で 201 登録・タイムライン先頭1件目反映・5件維持を再確認。 |
| TC-MSG-003 | 自分自身へのメッセージ送信禁止<br>`POST /messages` | 異常・権限 | `EMP002` でログイン済み | 1. 自身の詳細画面 `/employees/[EMP002のID]` を確認する<br>2. API `POST /api/v1/messages` で `receiverId` に自身のIDを指定して送信する | 1. 自身の詳細画面ではメッセージ送信フォームが利用不可（非表示または送信不可）である<br>2. API 直接送信は `400 Bad Request` で拒否される | 合格 | 2026-12-14 | AIエージェント | 実API 400（`BAD_REQUEST`）および `thank-you-panel.test.tsx` で自分宛送信不可UIを確認。 |
| TC-MSG-004 | メッセージ本文の文字数境界（1〜500文字）<br>`POST /messages` | 境界・異常 | `EMP002` でログイン済み | 1. 空文字 `""` および空白のみ `"   "` を送信<br>2. 1文字および500文字（`trim()` 後）を送信<br>3. 501文字を送信 | 1. 1文字・500文字は `201 Created` で送信成功する<br>2. 空文字・空白のみ・501文字は `400 Bad Request` となる | 合格 | 2026-12-14 | AIエージェント | 1文字/500文字=201、空文字/空白のみ/501文字=400 を確認。 |
| TC-MSG-005 | 宛先ID不正・存在しない社員への送信<br>`POST /messages` | 異常 | `EMP002` でログイン済み | 1. `receiverId` に UUIDv7 以外の文字列を指定して送信<br>2. 存在しない有効な UUIDv7 を指定して送信 | 1. 形式不正時は `400 Bad Request`<br>2. 存在しない社員指定時は `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 不正UUID=400、存在しないUUIDv7=404 を確認。 |
| TC-MSG-006 | メッセージ本文のHTML/スクリプト文字の安全な表示 | セキュリティ | `EMP002` でログイン済み | 1. 本文に `<script>alert(1)</script>` を含むメッセージを送信し、トップ画面のタイムラインを確認する | 1. スクリプトが実行されず、エスケープされた文字列として安全に表示される | 合格 | 2026-12-14 | AIエージェント | 実API 201 登録および `tests/spec/thank-you-messages-ui.test.tsx` で `<script>` 要素化されずエスケープテキスト表示を確認。 |

---

### 3.5 フロアマップ・座席参照（`TC-MAP`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-MAP-001 | 社員詳細からフロアマップへの遷移・対象座席強調<br>`/floor-map?employeeId=...` | 正常 | `EMP002` でログイン済み<br>対象: `EMP001`（技術センター 3F `A-12`） | 1. `EMP001` の社員詳細画面を開く<br>2. 「座席を確認する」ボタンをクリックする | 1. `/floor-map?employeeId=[EMP001のID]` へ遷移する<br>2. 「技術センター」「3F」が自動で選択・展開される<br>3. 座席 `A-12` が青い枠線（ハイライトリング）で強調表示される<br>4. 社員情報エリアに `EMP001`（大村 悠太）の情報が表示される | 合格 | 2026-12-14 | AIエージェント | `FloorMapPage`（React Testing Library jsdom検証）で `employeeId` 指定時の `A-12` 選択（`aria-pressed="true"`, `ring-[#1750a8]`）・大村 悠太表示を確認。 |
| TC-MAP-002 | フロアマップからの社員詳細画面への逆遷移 | 正常 | `TC-MAP-001` の状態 | 1. 選択中の社員情報エリアにある「社員の詳細を見る」ボタンをクリックする | 1. `EMP001` の社員詳細画面 `/employees/[EMP001のID]` へ遷移する | 合格 | 2026-12-14 | AIエージェント | `FloorMapPage`（React Testing Library jsdom検証）で「社員の詳細を見る」リンク先 `/employees/[EMP001のID]` を確認。 |
| TC-MAP-003 | フロアマップへの直接遷移時の初期選択 | 正常 | `EMP002` でログイン済み | 1. クエリパラメータなしで `/floor-map` へ直接アクセスする | 1. 拠点・フロアが表示され、先頭の割り当て済み座席が初期選択状態となり、該当社員の情報が表示される | 合格 | 2026-12-14 | AIエージェント | `FloorMapPage`（React Testing Library jsdom検証）でクエリなし初期表示時に先頭着席済み座席の自動選択・社員表示を確認。 |
| TC-MAP-004 | 拠点・フロア切替操作 | 正常 | `EMP002` でログイン済み | 1. 拠点アコーディオンを開閉し、「本社 1F」「本社 2F」「大阪支社 1F」へ切り替える | 1. 選択した拠点・フロアのマップ画像と座標（`x`, `y`）に応じた14席の座席番号ボタンが表示される | 合格 | 2026-12-14 | AIエージェント | `FloorMapPage`（React Testing Library jsdom検証）で各拠点・フロア切替時の14席ボタン表示およびマップ描画を確認。 |
| TC-MAP-005 | マップ上の着席済み座席・空席クリック切替 | 正常 | 技術センター 3F を表示中 | 1. 着席済み座席 `A-13`（青木 大隼）をクリックする<br>2. 空席 `B-04` をクリックする | 1. `A-13` クリック時：ハイライトが `A-13` に移動し、社員情報エリアが青木 大隼に切り替わる<br>2. 空席 `B-04` クリック時：ハイライトが `B-04` に移動し、社員情報エリアに「社員未選択」と表示される | 合格 | 2026-12-14 | AIエージェント | `FloorMapPage`（React Testing Library jsdom検証）で `A-13`→青木 大隼、`B-04`→「社員未選択」切替を確認。 |
| TC-MAP-006 | 座席未割当社員の詳細画面における座席表示 | 境界 | `EMP002` でログイン済み<br>対象: `EMP046`（座席なし） | 1. `EMP046` の社員詳細画面を開く | 1. 座席未割当であることが分かり、存在しない座席への不正遷移が起きない（ボタン非表示または無効化） | 合格 | 2026-12-14 | AIエージェント | `EmployeeDetailView`（React Testing Library jsdom検証）で座席未割当時は `-` 表示かつ「座席を確認する」リンク非表示を確認。 |
| TC-MAP-007 | 座席一覧APIの絞り込み・パラメータ不正<br>`GET /seats` | 正常・異常 | `EMP002` でログイン済み | 1. `GET /api/v1/seats`（全件）、`?locationId=[本社ID]`（全フロア）、`?locationId=[本社ID]&floor=1F` を呼び出す<br>2. `?locationId=invalid-uuid` を呼び出す | 1. 正常系は `200 OK` で該当座席配列（空席は `employee: null`）が返却される<br>2. `locationId` 不正時は `400 Bad Request` が返却される | 合格 | 2026-12-14 | AIエージェント | 全件70・本社28・本社1F 14件（空席 `employee: null`）、不正UUID=400 を確認。 |

---

### 3.6 管理者機能：社員管理 CRUD（`TC-ADM-EMP`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-ADM-EMP-001 | 新規社員登録（全項目＋顔写真＋座席割当）<br>`/employees/new`, `POST /admin/employees` | 正常 | `EMP001`（管理者）でログイン済み<br>顔写真ファイル（JPEG/PNG/WebP） | 1. トップ画面 `/` の「新規追加」ボタンから `/employees/new` へ遷移<br>2. 社員ID `EMP901`、初期パスワード `TestPass123!`、姓・名、メール、ロール `EMPLOYEE`、部署・拠点「本社」・役職、空席「本社 1F `A-03`」、顔写真、スキル・資格・業務経験、過去プロジェクト（開始日 <= 終了日）、自己PR・趣味を入力して登録 | 1. `201 Created`（`{ success: true, id: "<UUIDv7>", message: "社員を登録しました。" }`）が返却される<br>2. 登録社員の詳細画面で全項目・アップロード済み顔写真・座席が表示される<br>3. 登録した `EMP901` / `TestPass123!` でログインでき、フロアマップの本社 1F `A-03` に反映される | 合格 | 2026-12-14 | AIエージェント | multipart/form-data で 201 Created（UUIDv7）、顔写真保存（`/uploads/employees/...png`）、`EMP901` ログイン 200、本社1F `A-03` 反映を確認。 |
| TC-ADM-EMP-002 | 新規登録フォームの拠点・座席連動ロジック | 正常 | `/employees/new` を表示中 | 1. 拠点「本社」を選択し、座席プルダウンの選択肢を確認<br>2. 拠点を未選択に戻し、座席「大阪支社 1F `A-03`」を選択<br>3. 拠点を「技術センター」へ変更 | 1. 拠点選択時はその拠点の未割当座席のみに絞り込まれる（割当済み座席は選べない）<br>2. 拠点未選択で座席を選ぶと、該当拠点「大阪支社」が自動反映される<br>3. 別拠点「技術センター」へ変更すると、整合しない座席選択がクリアされる | 合格 | 2026-12-14 | AIエージェント | `admin-create-employee.test.tsx`（jsdom）で未割当座席絞込・座席選択による拠点自動反映・別拠点変更時の座席クリアを確認。 |
| TC-ADM-EMP-003 | 新規社員登録（社員ID・メールアドレス・座席の重複）<br>`POST /admin/employees` | 異常 | `EMP001` でログイン済み | 1. 既存の社員ID（`EMP001`）で登録実行<br>2. 既存のメールアドレスで登録実行<br>3. 既に着席済みの座席（技術センター 3F `A-12`）を指定して API 登録実行 | 1. いずれも `409 Conflict` が返却され、登録されない | 合格 | 2026-12-14 | AIエージェント | ID重複・メール重複・着席済み座席重複すべて 409 を確認。 |
| TC-ADM-EMP-004 | 新規社員登録（必須項目不足・パスワード文字数・UUIDv7不正）<br>`POST /admin/employees` | 異常・境界 | `EMP001` でログイン済み | 1. 必須項目（`loginId` / `password` / `lastName` / `firstName` / `email`）を欠落させて送信<br>2. 初期パスワード 7文字 / 129文字 / 空白のみで送信<br>3. `departmentId` に UUIDv7 以外の文字列を指定して送信 | 1. いずれも `400 Bad Request` となる | 合格 | 2026-12-14 | AIエージェント | 全5パターンすべて 400 を確認。 |
| TC-ADM-EMP-005 | 新規社員登録（過去プロジェクト期間逆転・projectId重複）<br>`POST /admin/employees` | 異常・境界 | `EMP001` でログイン済み | 1. `projects` に `startDate: "2026-04-01", endDate: "2026-03-01"`（開始 > 終了）を指定して送信<br>2. 同一の `projectId` を2件指定して送信 | 1. いずれも `400 Bad Request` となり登録されない | 合格 | 2026-12-14 | AIエージェント | 期間逆転=400、projectId重複=400 を確認。 |
| TC-ADM-EMP-006 | 新規社員登録（非対応画像形式のアップロード）<br>`POST /admin/employees` | 異常 | `EMP001` でログイン済み | 1. 顔写真として JPEG / PNG / WebP 以外のファイル（例: `.txt` や `.svg`）を指定して送信 | 1. `400 Bad Request` となり登録されない | 合格 | 2026-12-14 | AIエージェント | `.txt`=400、`.svg`=400 を確認。 |
| TC-ADM-EMP-007 | 社員編集用詳細の初期表示<br>`GET /admin/employees/:id` | 正常 | `EMP001` でログイン済み | 1. `EMP002` の詳細画面で「編集」ボタンをクリックする | 1. `GET /api/v1/admin/employees/[EMP002のID]` が `200 OK` を返し、ロール・各マスタID・現在座席・スキル/資格/業務経験/過去プロジェクト参画履歴がフォームに初期反映される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK で全項目返却および `admin-edit-employee.test.tsx` でフォーム初期反映を確認。 |
| TC-ADM-EMP-008 | 社員情報の更新（基本情報・ロール・マスタ・顔写真差し替え）<br>`PUT /admin/employees/:id` | 正常 | `EMP001` でログイン済み | 1. `EMP002` の編集フォームで氏名・部署・役職・スキル・過去プロジェクト・自己PR・趣味・顔写真を変更して保存 | 1. `200 OK` で更新される<br>2. 詳細画面および検索結果に更新後の内容・新しい顔写真が反映される | 合格 | 2026-12-14 | AIエージェント | multipart/form-data で 200 OK、詳細APIにて氏名・部署・役職・新顔写真URLの反映を確認。 |
| TC-ADM-EMP-009 | 社員情報の座席変更・未割当への解除<br>`PUT /admin/employees/:id` | 正常 | `EMP001` でログイン済み<br>`EMP002`（技術センター 3F `A-13`） | 1. `EMP002` の編集フォームを開き、座席プルダウンに自身の現在座席 `A-13` と未割当座席が表示されることを確認<br>2. 空席「技術センター 3F `B-04`」へ変更して保存<br>3. 再度編集し「未割当」を選択して保存 | 1. 変更後、フロアマップ上で `A-13` が空席になり `B-04` が `EMP002` になる<br>2. 未割当への変更後、`B-04` が空席になり、`EMP002` の詳細で座席なしとなる | 合格 | 2026-12-14 | AIエージェント | `A-13`->`B-04`（`A-13`空席化・`B-04`着席）および `null` 解除（`B-04`空席化・詳細 `seat` なし）を確認。UIプルダウンは `admin-edit-employee.test.tsx` で確認。 |
| TC-ADM-EMP-010 | 社員情報更新（メール重複・他社員着席済み座席指定）<br>`PUT /admin/employees/:id` | 異常 | `EMP001` でログイン済み | 1. `EMP002` のメールアドレスを `EMP001` と同じものに変更して送信<br>2. `EMP002` の `seatId` に `EMP001` が着席中の座席IDを指定して API 送信 | 1. いずれも `409 Conflict` となり更新されない | 合格 | 2026-12-14 | AIエージェント | メール重複=409、他社員座席重複=409 を確認。 |
| TC-ADM-EMP-011 | 社員情報更新（不正ID・存在しないID・バリデーション不正）<br>`PUT /admin/employees/:id` | 異常 | `EMP001` でログイン済み | 1. `:id` に不正UUIDを指定して送信<br>2. 存在しない UUIDv7 を指定して送信<br>3. `selfPR` 1001文字やプロジェクト期間逆転を指定して送信 | 1. 不正UUID・バリデーション違反は `400 Bad Request`<br>2. 存在しないIDは `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 不正UUID=400、存在しないUUIDv7=404、`selfPR` 1001文字=400、期間逆転=400 を確認。 |
| TC-ADM-EMP-012 | 他社員の削除と関連データの連動削除<br>`DELETE /admin/employees/:id` | 正常 | `EMP001` でログイン済み<br>対象: `TC-ADM-EMP-001` で作成した `EMP901`（または `EMP046`） | 1. 対象社員の詳細画面で「削除」ボタンをクリックし、確認ダイアログで削除を確定する<br>2. 検索画面・詳細API・フロアマップを確認する | 1. `204 No Content` で削除成功する<br>2. 該当社員および紐づく中間テーブル・ありがとうメッセージが削除され、割り当てられていた座席は空席に戻る<br>3. 削除社員の詳細取得は `404 Not Found` となる | 合格 | 2026-12-14 | AIエージェント | `EMP901` 削除 204、詳細 404、座席 `A-03` 空席化、中間テーブル・メッセージ連動削除(0件)を確認。 |
| TC-ADM-EMP-013 | 管理者自身のアカウント削除禁止<br>`DELETE /admin/employees/:id` | 異常・権限 | `EMP001`（管理者）でログイン済み | 1. 自身（`EMP001`）の詳細画面を開く<br>2. API `DELETE /api/v1/admin/employees/[EMP001のID]` を直接呼び出す | 1. 自身の詳細画面には「削除」ボタンが表示されない<br>2. API 直接呼び出しは `400 Bad Request` で拒否され、削除されない | 合格 | 2026-12-14 | AIエージェント | 実API 400 拒否・生存確認、および `admin-delete-employee.test.tsx` で自身詳細の削除ボタン非表示を確認。 |
| TC-ADM-EMP-014 | 社員削除（不正ID・存在しないID）<br>`DELETE /admin/employees/:id` | 異常 | `EMP001` でログイン済み | 1. `DELETE /api/v1/admin/employees/invalid-uuid` を呼び出す<br>2. 存在しない有効な UUIDv7 を指定して呼び出す | 1. 形式不正時は `400 Bad Request`<br>2. 存在しないID指定時は `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 不正UUID=400、存在しないUUIDv7=404 を確認。 |
| TC-ADM-EMP-015 | 管理者自身を含む全社員の編集機能利用 | 正常 | `EMP001`（管理者）でログイン済み | 1. 自身（`EMP001`）の詳細画面を開き「編集」ボタンから自己PR等を更新する | 1. 自身の詳細画面でも全項目編集フォーム（`PUT /admin/employees/:id`）が利用でき、`200 OK` で更新される | 合格 | 2026-12-14 | AIエージェント | 管理者自身への `PUT /admin/employees/:id` 200 OK・更新反映を確認。 |

---

### 3.7 管理者機能：アカウント・セキュリティ設定（`TC-ADM-SEC`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-ADM-SEC-001 | ロック中アカウントの警告表示とロック解除<br>`POST /admin/users/:id/unlock` | 正常 | `EMP001`（管理者）でログイン済み<br>対象: `EMP049`（`is_locked = TRUE`, `failed_attempts = 5`） | 1. `EMP049` の社員詳細画面を開く<br>2. ロック警告（失敗回数・ロック日時）と「ロック解除」ボタンの表示を確認<br>3. 「ロック解除」をクリックし、確認ダイアログで実行<br>4. 一度ログアウトし、`EMP049` / `Password123!` でログインを試行 | 1. `200 OK`（「アカウントロックを解除しました。」）が返却される<br>2. DB の `is_locked = FALSE`, `failed_attempts = 0` にリセットされ、画面上の警告表示が消える<br>3. `EMP049` が正常にログインできるようになる | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK、DB `is_locked=false`/`failed_attempts=0`、`EMP049` ログイン 200 を確認。警告表示・解除UIは `admin-unlock-user-ui.test.tsx` で確認。 |
| TC-ADM-SEC-002 | アカウントロック解除（不正ID・存在しないID）<br>`POST /admin/users/:id/unlock` | 異常 | `EMP001` でログイン済み | 1. `:id` に不正UUIDを指定して API 呼び出し<br>2. 存在しない有効な UUIDv7 を指定して API 呼び出し | 1. 形式不正時は `400 Bad Request`<br>2. 存在しないID指定時は `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 不正UUID=400、存在しないUUIDv7=404 を確認。 |
| TC-ADM-SEC-003 | 管理者による他社員のパスワード変更（現在PW不要）<br>`PUT /admin/users/:id/password` | 正常 | `EMP001` でログイン済み<br>対象: `EMP002` | 1. `EMP002` の詳細画面を開き「パスワードを変更」ボタンをクリック<br>2. 現在のパスワード入力欄がないことを確認し、新しいパスワード `AdminReset123`（確認欄含む）を入力して保存<br>3. ログアウト後、`EMP002` / `AdminReset123` でログイン | 1. `200 OK`（「パスワードを変更しました。」）が返却される<br>2. `EMP002` が新しいパスワード `AdminReset123` でログインできる | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK・新PWログイン 200、現在PW欄なしUIは `password-change-ui.test.tsx` で確認。 |
| TC-ADM-SEC-004 | 管理者によるロック中社員のパスワード変更（ロック状態非変更）<br>`PUT /admin/users/:id/password` | 仕様・正常 | `EMP001` でログイン済み<br>対象: `EMP050`（`is_locked = TRUE`, `failed_attempts = 5`） | 1. `EMP050` のパスワードを管理者操作で変更する<br>2. 変更後に `EMP050` の詳細画面およびDB状態を確認する | 1. パスワード変更は `200 OK` で成功する<br>2. `is_locked = TRUE` および `failed_attempts = 5` は変更されず維持される（ロック解除されない） | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK、DB `is_locked=true`/`failed_attempts=5` 維持を確認。 |
| TC-ADM-SEC-005 | 管理者によるパスワード変更（バリデーション・不正ID・存在しないID）<br>`PUT /admin/users/:id/password` | 境界・異常 | `EMP001` でログイン済み | 1. `newPassword` を 7文字 / 129文字 / 空白のみ / 未知フィールド付きで送信<br>2. `:id` に不正UUID・存在しないUUIDv7を指定して送信 | 1. 文字数違反・空白のみ・未知フィールド・不正UUIDは `400 Bad Request`<br>2. 存在しないIDは `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 7文字/129文字/空白/未知フィールド/不正UUID=400、存在しないUUIDv7=404 を確認。 |
| TC-ADM-SEC-006 | ログイン失敗許容回数の現在値取得<br>`/admin`, `GET /admin/settings/max-failed-attempts` | 正常 | `EMP001` でログイン済み（初期設定 `5`） | 1. 管理者画面 `/admin` を開く | 1. `GET /api/v1/admin/settings/max-failed-attempts` が `200 OK`（`{ "maxFailedAttempts": 5 }`）を返し、セキュリティ設定パネルに現在値 `5` が表示される | 合格 | 2026-12-14 | AIエージェント | 実API 200 OK（`maxFailedAttempts: 5`）、画面表示は `admin-security-settings-ui.test.tsx` で確認。 |
| TC-ADM-SEC-007 | ログイン失敗許容回数の変更とロック挙動反映<br>`PUT /admin/settings/max-failed-attempts` | 正常 | `EMP001` でログイン済み<br>対象: `EMP046`（`failed_attempts = 0`） | 1. `/admin` のセキュリティ設定パネルで許容回数を `2` に変更して保存<br>2. ログアウトし、`EMP046` で誤ったパスワードで2回ログイン試行する | 1. `200 OK`（`{ success: true, maxFailedAttempts: 2, message: "ログイン失敗許容回数を変更しました。" }`）が返却される<br>2. `EMP046` が2回目の失敗時点で即座にアカウントロック（`is_locked = TRUE`）される | 合格 | 2026-12-14 | AIエージェント | 許容回数 `2` 変更 200 OK、`EMP046` 2回失敗で即 `is_locked=true` を確認（後で `5` に復元）。 |
| TC-ADM-SEC-008 | ログイン失敗許容回数の不正値バリデーション<br>`PUT /admin/settings/max-failed-attempts` | 境界・異常 | `EMP001` でログイン済み | 1. `maxFailedAttempts` に `0`、`-1`、`1.5`、文字列 `"abc"` を指定して送信 | 1. いずれも `400 Bad Request` となり設定は更新されない（最小値は `1` 以上の整数） | 合格 | 2026-12-14 | AIエージェント | `0`, `-1`, `1.5`, `"abc"` すべて 400 を確認。 |
| TC-ADM-SEC-009 | 管理者による自身のパスワード強制変更<br>`PUT /admin/users/:id/password` | 正常 | `EMP001` でログイン済み | 1. 自身（`EMP001`）の詳細画面で「パスワードを変更」ボタンから新パスワードを設定し、再ログインする | 1. `200 OK` で変更され、新パスワードで再ログインできる（テスト後は `SecurePassword123` へ戻すこと） | 合格 | 2026-12-14 | AIエージェント | 変更 200 OK・新PWログイン 200 を確認後、`SecurePassword123` へ復元。 |

---

### 3.8 管理者機能：マスタ管理・マスタ一覧取得（`TC-ADM-MST`）

| テストID | 機能 / 対象 | 観点 | 前提条件・使用データ | 実施手順 | 期待結果 | 結果 | 実施日 | 実施者 | 備考・エビデンス |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-ADM-MST-001 | 7種マスタ一覧取得API<br>`GET /departments` 他6種 | 正常 | `EMP002` でログイン済み | 1. `GET /departments`, `/locations`, `/positions`, `/skills`, `/credentials`, `/experiences`, `/projects` を順に呼び出す | 1. すべて `200 OK` で `[{ id: "<UUIDv7>", name: "..." }]` 配列が返却される<br>2. 各一覧が `name, id` 昇順で並んでいる | 合格 | 2026-12-14 | AIエージェント | 全7種とも 200 OK・UUIDv7・DB `ORDER BY name, id` と完全一致を確認。 |
| TC-ADM-MST-002 | 管理画面マスタ管理のタブ切替・絞り込み検索<br>`/admin` | 正常 | `EMP001`（管理者）でログイン済み | 1. `/admin` のマスタ管理で全7タブ（部署・拠点・役職・スキル・資格・業務経験・過去プロジェクト）を切り替える<br>2. 検索欄にキーワード（例: `技術`）を入力して絞り込む | 1. 各タブで該当マスタの一覧が表示される<br>2. 入力キーワードに一致する項目のみへ絞り込まれる | 合格 | 2026-12-14 | AIエージェント | `admin-masters-ui.test.tsx`（jsdom）で7タブ切替・一覧表示・キーワード絞り込みを確認。 |
| TC-ADM-MST-003 | マスタ新規登録<br>`POST /admin/masters/:type` | 正常 | `EMP001` でログイン済み | 1. `/admin` の「部署」タブで「テスト新規部署」を追加する（他種別でも1つ以上確認） | 1. `201 Created`（`{ success: true, item: { id: "<UUIDv7>", name: "テスト新規部署" }, message: "..." }`）が返却される<br>2. 一覧およびトップ画面検索フォームのプルダウンに即時反映される | 合格 | 2026-12-14 | AIエージェント | 部署・スキルとも 201 Created（UUIDv7）・一覧反映を確認。 |
| TC-ADM-MST-004 | マスタ名称更新<br>`PUT /admin/masters/:type/:id` | 正常 | `TC-ADM-MST-003` で登録したマスタ | 1. 「テスト新規部署」の名称を「テスト更新部署」へ編集して保存する | 1. `200 OK` で名称が更新され、一覧に「テスト更新部署」と表示される | 合格 | 2026-12-14 | AIエージェント | 200 OK・一覧での名称更新を確認。 |
| TC-ADM-MST-005 | 未使用マスタの削除<br>`DELETE /admin/masters/:type/:id` | 正常 | `TC-ADM-MST-004` で更新した未使用マスタ | 1. 「テスト更新部署」の削除を実行する | 1. `204 No Content` で削除成功し、一覧から消える | 合格 | 2026-12-14 | AIエージェント | 部署・スキルとも 204 No Content・一覧からの消失を確認。 |
| TC-ADM-MST-006 | 参照中マスタの削除拒否（社員・座席参照）<br>`DELETE /admin/masters/:type/:id` | 異常・整合性 | `EMP001` でログイン済み | 1. 社員が所属している部署（例: 「技術開発部」）の削除を試行<br>2. 座席または社員が紐づく拠点（例: 「本社」）の削除を試行 | 1. いずれも `409 Conflict` で削除が拒否され、既存マスタは維持される | 合格 | 2026-12-14 | AIエージェント | 参照中部署=409、参照中拠点=409 を確認。 |
| TC-ADM-MST-007 | マスタ名称重複エラー（登録・更新）<br>`POST / PUT /admin/masters/:type` | 異常 | `EMP001` でログイン済み | 1. 「部署」で既存の名称「技術開発部」を新規登録しようとする<br>2. 別部署の名称を「営業部」へ変更しようとする | 1. いずれも `409 Conflict` が返却され、登録・更新されない | 合格 | 2026-12-14 | AIエージェント | 新規重複=409、更新重複=409 を確認。 |
| TC-ADM-MST-008 | マスタ名称のバリデーション（空白trim・文字数境界1〜255）<br>`POST / PUT /admin/masters/:type` | 境界・異常 | `EMP001` でログイン済み | 1. `name` に空文字 `""`・空白のみ `"   "`・256文字を指定して送信<br>2. `name` に前後空白付き `"  テストA  "` および255文字を指定して送信 | 1. 空文字・空白のみ・256文字は `400 Bad Request`<br>2. 前後空白付きはトリム後 `"テストA"` として登録され、255文字は登録成功する（確認後削除） | 合格 | 2026-12-14 | AIエージェント | 空文字/空白/256文字=400、前後空白trim登録（`"テストA"`）・255文字=201 を確認後削除。 |
| TC-ADM-MST-009 | マスタAPIの不正パスパラメータ（許可外 `:type`・不正 `:id`・未存在 `:id`） | 異常 | `EMP001` でログイン済み | 1. `POST /api/v1/admin/masters/invalid_type` を呼び出す<br>2. `PUT /api/v1/admin/masters/departments/invalid-uuid` を呼び出す<br>3. 存在しない有効な UUIDv7 で `PUT` / `DELETE` を呼び出す | 1. 許可外 `:type` は `404 Not Found`<br>2. `:id` の UUIDv7 形式不正は `400 Bad Request`<br>3. 存在しない `:id` は `404 Not Found` | 合格 | 2026-12-14 | AIエージェント | 許可外 `:type`=404、不正UUID=400、存在しないUUIDv7 `PUT`/`DELETE`=404 を確認。 |
