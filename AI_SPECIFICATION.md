# AI-Ready System Specification: Employee Information Portal (フロンティア精機)

本ドキュメントは、AIコード生成エージェントが「フロンティア精機 社員情報活用システム」を実装するための技術仕様書です。本仕様書をコンテキストとして読み込ませることで、DB設計、API実装、UI構築をスムーズに行うことができます。

---

## 1. System Overview & Technology Stack (システム概要・技術スタック)

- **Target System**: 社員情報一元管理、社員検索、座席フロア表示、サンクスメッセージ送信機能を持つWebアプリケーション。
- **Target Scale**: アクティブ社員数 約800名。
- **Tech Stack**:
  - **Frontend**: Next.js (App Router) + TypeScript + TailwindCSS
  - **Backend**: Next.js
  - **Database**: Postgres

---

## 2. Roles & Permissions (ロールと権限)

システムには以下の2つのロール（Role）が存在します。

| ロール名 | ID | 権限範囲 |
| :--- | :--- | :--- |
| **一般社員** | `EMPLOYEE` | 自身のプロフィールの閲覧・一部編集（自己PR・趣味情報）、他社員の検索・詳細閲覧、フロアマップ表示、ありがとうメッセージの送信・閲覧、自身のパスワード変更 |
| **管理者** | `ADMIN` | 一般社員の権限に加え、ユーザーの追加・削除、アカウントロック解除、ログイン試行回数の設定変更、全ユーザーのパスワード変更、全社員情報のCRUD（登録・更新・削除） |

---

## 3. Database Schema (データモデル・DB設計)

以下に、システムが必要とするテーブル構造のSQL定義（DDL）を示します。
IDにはすべて**UUIDv7**を使用します。アプリケーション（Next.js/TypeScript）側で生成します。

```sql
-- 1. 部署テーブル
CREATE TABLE departments (
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

-- 2. 拠点テーブル
CREATE TABLE locations (
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

-- 3. 役職テーブル
CREATE TABLE positions (
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

-- 3.5. 座席テーブル (座席番号単位で管理)
CREATE TABLE seats (
    id UUID PRIMARY KEY, -- UUIDv7
    location_id UUID NOT NULL,
    floor VARCHAR(50) NOT NULL, -- 例: '3F'
    seat_code VARCHAR(50) NOT NULL, -- 座席番号 (例: 'A-01')
    x INTEGER NOT NULL CHECK (x BETWEEN 0 AND 100), -- フロアマップ上のX座標 (割合%, 0〜100)
    y INTEGER NOT NULL CHECK (y BETWEEN 0 AND 100), -- フロアマップ上のY座標 (割合%, 0〜100)
    UNIQUE (location_id, floor, seat_code),
    FOREIGN KEY(location_id) REFERENCES locations(id) ON DELETE CASCADE
);

-- 4. 社員情報・ユーザー認証テーブル
CREATE TABLE employees (
    id UUID PRIMARY KEY, -- UUIDv7
    login_id VARCHAR(255) NOT NULL UNIQUE, -- ログイン用の社員ID（例: EMP001）
    password_hash VARCHAR(255) NOT NULL,
    last_name VARCHAR(255) NOT NULL,
    first_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    role VARCHAR(255) NOT NULL DEFAULT 'EMPLOYEE', -- 'EMPLOYEE' or 'ADMIN'
    
    -- 所属・勤務地・座席
    department_id UUID,
    location_id UUID,
    position_id UUID,
    seat_id UUID UNIQUE, -- 外部キー (1席1人想定。フリーアドレスの場合はUNIQUEを外すことも可)
    
    -- プロフィール情報
    photo_url TEXT, -- 顔写真画像URL
    self_pr TEXT, -- 自己PR
    hobby_info TEXT, -- 趣味情報
    
    -- アカウント状態
    failed_attempts INTEGER DEFAULT 0,
    is_locked BOOLEAN DEFAULT FALSE,
    locked_at TIMESTAMP,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY(department_id) REFERENCES departments(id),
    FOREIGN KEY(location_id) REFERENCES locations(id),
    FOREIGN KEY(position_id) REFERENCES positions(id),
    FOREIGN KEY(seat_id) REFERENCES seats(id) ON DELETE SET NULL
);

-- 5. スキル・資格・業務経験・過去プロジェクトテーブル (多対多のためのマスタ)
CREATE TABLE skills (
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE credentials ( -- 資格
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE experiences ( -- 業務経験
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE projects ( -- 過去プロジェクト
    id UUID PRIMARY KEY, -- UUIDv7
    name VARCHAR(255) NOT NULL UNIQUE
);

-- 6. 社員-スキル中間テーブル
CREATE TABLE employee_skills (
    employee_id UUID,
    skill_id UUID,
    PRIMARY KEY (employee_id, skill_id),
    FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    FOREIGN KEY(skill_id) REFERENCES skills(id) ON DELETE CASCADE
);

-- 7. 社員-資格中間テーブル
CREATE TABLE employee_credentials (
    employee_id UUID,
    credential_id UUID,
    PRIMARY KEY (employee_id, credential_id),
    FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    FOREIGN KEY(credential_id) REFERENCES credentials(id) ON DELETE CASCADE
);

-- 8. 社員-業務経験中間テーブル
CREATE TABLE employee_experiences (
    employee_id UUID,
    experience_id UUID,
    PRIMARY KEY (employee_id, experience_id),
    FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    FOREIGN KEY(experience_id) REFERENCES experiences(id) ON DELETE CASCADE
);

-- 8.5. 社員-過去プロジェクト中間テーブル (従業員ごとの参画期間を保持)
CREATE TABLE employee_projects (
    employee_id UUID,
    project_id UUID,
    start_date DATE,
    end_date DATE,
    PRIMARY KEY (employee_id, project_id),
    FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE,
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 9. ありがとうメッセージテーブル
CREATE TABLE thank_you_messages (
    id UUID PRIMARY KEY, -- UUIDv7
    sender_id UUID NOT NULL,
    receiver_id UUID NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(sender_id) REFERENCES employees(id),
    FOREIGN KEY(receiver_id) REFERENCES employees(id)
);

-- 10. システム設定テーブル (ログイン試行回数など)
CREATE TABLE system_settings (
    key VARCHAR(255) PRIMARY KEY,
    value VARCHAR(255) NOT NULL
);

-- 初期設定登録: 最大ログイン失敗許容回数を5回に設定
INSERT INTO system_settings (key, value) VALUES ('max_failed_attempts', '5');
```

---

## 4. API Endpoints (API設計)

すべてのAPIのベースURLは `/api/v1` とします。リクエスト/レスポンスは原則 `application/json` 形式です（ただし顔写真アップロードを伴う社員登録・更新API `POST /admin/employees`・`PUT /admin/employees/:id` は `multipart/form-data` および `application/json` に対応します）。

### 4.1 認証系

#### `POST /auth/login`
- **概要**: ユーザー認証。
- **Request Body**:
  ```json
  {
    "employeeId": "EMP001",
    "password": "SecurePassword123"
  }
  ```
- **Response (Success 200)**: クライアントへ **HttpOnly Cookie** としてJWTを設定し、レスポンスを返却。セッションの有効期限は30分。
  ```json
  {
    "success": true,
    "user": {
      "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2",
      "employeeId": "EMP001",
      "lastName": "大村",
      "firstName": "悠太",
      "role": "ADMIN"
    }
  }
  ```
- **Response (Locked 403)**: アカウントロック状態。
  ```json
  {
    "success": false,
    "error": "ACCOUNT_LOCKED",
    "message": "アカウントがロックされています。管理者に問い合わせてください。"
  }
  ```

#### `GET /auth/me`
- **概要**: 現在ログイン中のユーザー情報の取得。画面リロード時や初期表示時のログイン状態復元に使用する。
- **認証**: 必須（`token` Cookie または `Authorization: Bearer <JWT>`）。JWT検証後、`employees` テーブルから最新の社員情報を取得して返却する。
- **Response (Success 200)**:
  ```json
  {
    "success": true,
    "user": {
      "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2",
      "employeeId": "EMP001",
      "lastName": "大村",
      "firstName": "悠太",
      "role": "ADMIN"
    }
  }
  ```
- **Response (Unauthorized 401)**: 未認証・トークン不正/期限切れ、または該当社員がDB上に存在しない場合（削除済み等。`token` Cookie を削除する `Set-Cookie` を返却）。
  ```json
  {
    "success": false,
    "error": "UNAUTHORIZED",
    "message": "認証が必要です。ログインしてください。"
  }
  ```
- **Response (Locked 403)**: トークン発行後にアカウントがロック（`is_locked = TRUE`）されていた場合（`token` Cookie を削除する `Set-Cookie` を返却）。
  ```json
  {
    "success": false,
    "error": "ACCOUNT_LOCKED",
    "message": "アカウントがロックされています。管理者に問い合わせてください。"
  }
  ```

#### `POST /auth/logout`
- **概要**: ログアウト。クライアントの認証セッション（`token` Cookie）を破棄する。
- **認証**: 不要（冪等。トークン未送信・期限切れの状態でも常に `200` を返し、ミドルウェアの認証除外対象とする）。
- **Request Body**: なし
- **Response (Success 200)**: `Set-Cookie` ヘッダーで `token` Cookie を即時失効（`Max-Age=0`、属性は発行時と同じ `HttpOnly`, `Secure` (本番環境のみ), `SameSite=Lax`, `Path=/`）させる。
  ```json
  {
    "success": true,
    "message": "ログアウトしました。"
  }
  ```

#### `PUT /auth/password`
- **概要**: ログイン中のユーザー自身のパスワードを変更する。変更対象は常にJWTペイロードの `id`（ログインユーザー自身）に固定する。
- **認証**: 必須（`token` Cookie または `Authorization: Bearer <JWT>`）。`EMPLOYEE` / `ADMIN` いずれのロールでも利用可能。
- **Request Body**:
  ```json
  {
    "currentPassword": "CurrentPassword123",
    "newPassword": "NewPassword456"
  }
  ```
  - `currentPassword`（必須、文字列）: 現在のパスワード
  - `newPassword`（必須、文字列）: 新しいパスワード（8文字以上128文字以内、空白のみ不可）
  - **バリデーション・更新仕様**:
    - `currentPassword`、`newPassword` 以外の未知のフィールドが含まれる場合は `400 Bad Request` とする。
    - `currentPassword` がDB上のパスワードハッシュと一致しない場合は `400 Bad Request`（`error: "INVALID_CURRENT_PASSWORD"`）を返却する（セッション切れの `401` と区別するため `400` を使用）。
    - `newPassword` が `currentPassword` と同一の場合は `400 Bad Request` とする。
    - パスワードは `bcrypt` でハッシュ化して `employees.password_hash` に保存し、`updated_at = CURRENT_TIMESTAMP` に更新する。
- **Response (Success 200)**:
  ```json
  {
    "success": true,
    "message": "パスワードを変更しました。"
  }
  ```
- **Response (Bad Request 400)**: JSON形式不正、許可外フィールドの指定、必須項目不足、現在のパスワード不一致（`INVALID_CURRENT_PASSWORD`）、新旧パスワード同一、または文字数制限違反（8〜128文字・空白のみ不可）の場合。
- **Response (Unauthorized 401)**: 未認証・トークン不正/期限切れ、または該当社員がDB上に存在しない場合（削除済み等。`token` Cookie を削除する `Set-Cookie` を返却）。
- **Response (Locked 403)**: トークン発行後にアカウントがロック（`is_locked = TRUE`）されていた場合（`error: "ACCOUNT_LOCKED"`、`token` Cookie を削除する `Set-Cookie` を返却）。
- **Response (500)**: サーバー内部エラー（`error: "INTERNAL_SERVER_ERROR"`）。

---

### 4.2 社員検索・詳細

#### `GET /employees`
- **概要**: 社員情報の検索（AND条件）。結果はページネーション（オフセット方式）で返却する。
- **Query Parameters**:
  - `employeeId` (完全一致)
  - `lastName` (部分一致)
  - `firstName` (部分一致)
  - `email` (部分一致)
  - `departmentId` (完全一致、UUIDv7値)
  - `locationId` (完全一致、UUIDv7値)
  - `positionId` (完全一致、UUIDv7値)
  - `skill` (UUIDv7値の配列、AND条件。例: `?skill=<uuid1>&skill=<uuid2>`)
  - `credential` (UUIDv7値の配列、AND条件。例: `?credential=<uuid1>&credential=<uuid2>`)
  - `experience` (UUIDv7値の配列、AND条件。例: `?experience=<uuid1>&experience=<uuid2>`)
  - `project` (UUIDv7値の配列、AND条件。例: `?project=<uuid1>&project=<uuid2>`)
  - `hobby` (趣味、部分一致)
  - `page` (ページ番号、1始まり、デフォルト `1`、最小 `1`、最大 `10000`)
  - `perPage` (1ページあたりの件数、デフォルト `20`、最小 `1`、最大 `100`)
- **ページネーション仕様**:
  - `totalCount` は検索条件に合致した全件数、`totalPages` は `ceil(totalCount / perPage)`。
  - 範囲外の `page` を指定した場合は `results` を空配列で返却する。
- **Response (200)**:
  ```json
  {
    "totalCount": 1,
    "page": 1,
    "perPage": 20,
    "totalPages": 1,
    "results": [
      {
        "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2",
        "employeeId": "EMP001",
        "lastName": "大村",
        "firstName": "悠太",
        "department": "技術開発部",
        "location": "技術センター",
        "position": "チーフエンジニア",
        "email": "yuta.ohmura@example.com",
        "photoUrl": "/images/emp001.jpg",
        "skills": ["React", "TypeScript"],
        "credentials": ["応用情報技術者"]
      }
    ]
  }
  ```
- ※ `skills` / `credentials` は `GET /employees/:id` と同形式の名称配列（`string[]`）で返却する。
- **Response (400)**: `page` / `perPage` が数値範囲外、または `departmentId` / `locationId` / `positionId` / `skill` / `credential` / `experience` / `project` に有効な UUIDv7 以外の値が指定された場合。

#### `GET /employees/:id`
- **概要**: 社員詳細情報の取得（`:id` は UUIDv7）。
- **Response (200)**:
  ```json
  {
    "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2",
    "employeeId": "EMP001",
    "lastName": "大村",
    "firstName": "悠太",
    "email": "yuta.ohmura@example.com",
    "department": "技術開発部",
    "location": "技術センター",
    "position": "チーフエンジニア",
    "photoUrl": "/images/emp001.jpg",
    "skills": ["React", "TypeScript", "Node.js"],
    "credentials": ["応用情報技術者", "AWS SAP"],
    "experiences": ["システム設計", "チームリード", "要件定義"],
    "projects": [
      {
        "name": "新製品制御システム開発",
        "startDate": "2025-04-01",
        "endDate": "2026-03-31"
      }
    ],
    "selfPR": "フルスタックでのシステム開発が得意です。",
    "hobbyInfo": "キャンプ、サイクリング",
    "seat": {
      "id": "01907d74-e3ba-7abc-bcde-555555555555",
      "locationId": "01907d72-b7b5-7798-8cd3-222222222222",
      "seatCode": "A-12",
      "floor": "3F",
      "x": 25,
      "y": 12
    }
  }
  ```
- ※ `skills` / `credentials` / `experiences` はそれぞれのマスタ名称配列（`string[]`、`ORDER BY name`）で返却する。
- ※ `projects` は参画プロジェクト一覧（`{ name, startDate, endDate }[]`、`startDate` / `endDate` は `YYYY-MM-DD` または `null`、`ORDER BY start_date DESC NULLS LAST, name, id`）で返却する。
- ※ ログインユーザーが管理者（`ADMIN`）の場合にのみ、アカウント状態として `isLocked`（boolean）、`failedAttempts`（number）、`lockedAt`（ISO 8601 日時文字列または `null`）をあわせて返却する。一般社員（`EMPLOYEE`）には返却しない。
- **Response (400)**: `:id` に有効な UUIDv7 以外の値が指定された場合。
- **Response (404)**: 指定された社員が存在しない場合。

#### `PATCH /employees/me/profile`
- **概要**: ログイン中の社員自身のプロフィール（自己PR・趣味情報）の部分更新。更新対象は常にJWTペイロードの `id`（ログインユーザー自身）に固定する。
- **認証**: 必須（`token` Cookie または `Authorization: Bearer <JWT>`）。`EMPLOYEE` / `ADMIN` いずれのロールでも利用可能。
- **Request Body**:
  ```json
  {
    "selfPR": "フルスタックでのシステム開発が得意です。",
    "hobbyInfo": "キャンプ、サイクリング"
  }
  ```
  - `selfPR`（任意、文字列または `null`、`trim()` 後最大 `1000` 文字）: 自己PR
  - `hobbyInfo`（任意、文字列または `null`、`trim()` 後最大 `500` 文字）: 趣味情報
  - **バリデーション・更新仕様**:
    - `selfPR`、`hobbyInfo` のうち少なくとも1項目以上の指定を必須とする（省略した項目は現在のDB値を維持する）。
    - `selfPR`、`hobbyInfo` 以外の未知のフィールドが含まれる場合は `400 Bad Request` とする。
    - 文字列は前後の空白を `trim()` し、空文字列 `""` または `null` が指定された場合は DB 上 `NULL` に更新（クリア）する。あわせて `updated_at = CURRENT_TIMESTAMP` に更新する。
- **Response (Success 200)**: 更新後の `selfPR`・`hobbyInfo` を返却する（`GET /employees/:id` と同様、DB 上 `NULL` の項目は空文字列 `""` として返却）。
  ```json
  {
    "success": true,
    "selfPR": "フルスタックでのシステム開発が得意です。",
    "hobbyInfo": "キャンプ、サイクリング",
    "message": "プロフィールを更新しました。"
  }
  ```
- **Response (Bad Request 400)**: JSON形式不正、更新項目が未指定、許可外フィールドの指定、型不正、または文字数上限超過の場合。
  ```json
  {
    "success": false,
    "error": "BAD_REQUEST",
    "message": "更新する項目を1つ以上指定してください。"
  }
  ```
- **Response (Unauthorized 401)**: 未認証・トークン不正/期限切れ、または該当社員がDB上に存在しない場合（削除済み等。`token` Cookie を削除する `Set-Cookie` を返却）。
- **Response (Locked 403)**: トークン発行後にアカウントがロック（`is_locked = TRUE`）されていた場合（`error: "ACCOUNT_LOCKED"`、`token` Cookie を削除する `Set-Cookie` を返却）。
- **Response (500)**: サーバー内部エラー（`error: "INTERNAL_SERVER_ERROR"`）。

---

### 4.3 ありがとうメッセージ

#### `POST /messages`
- **概要**: メッセージ送信。送信者（`sender_id`）はログイン中のユーザー（JWTの `id`）に固定する。
- **Request Body**:
  ```json
  {
    "receiverId": "01907d72-f12a-7abc-bcde-1234567890ab",
    "content": "プロジェクトのサポートありがとうございました！助かりました。"
  }
  ```
  - `receiverId`（必須、UUIDv7）: 送信先社員の ID。ログインユーザー自身（`receiverId === senderId`）への送信は禁止とする。
  - `content`（必須、文字列、`trim()` 後 1〜500 文字）: メッセージ本文。
- **Response (201)**:
  ```json
  { "success": true, "messageId": "01907d73-12ab-7cde-8901-abcdef012345" }
  ```
- **Response (400)**: JSON 形式不正、`receiverId` が有効な UUIDv7 でない、自分自身への送信、`content` が空文字・型不正・500 文字超過の場合。
- **Response (401)**: 未認証・トークン不正/期限切れ・削除済みアカウントの場合。
- **Response (403)**: トークン発行後にアカウントがロックされていた場合（`error: "ACCOUNT_LOCKED"`）。
- **Response (404)**: 指定された送信先の社員が存在しない場合。

#### `GET /messages/latest`
- **概要**: トップページ用の最新メッセージ5件の取得。
- **Response (200)**:
  ```json
  [
    {
      "id": "01907d73-12ab-7cde-8901-abcdef012345",
      "senderId": "01907d72-b7b5-7798-8cd3-4927b233a0c2",
      "senderName": "大村 悠太",
      "receiverId": "01907d72-f12a-7abc-bcde-1234567890ab",
      "receiverName": "青木 大隼",
      "content": "プロジェクトのサポートありがとうございました！",
      "createdAt": "2026-06-29T17:00:00Z"
    }
  ]
  ```

---

### 4.4 管理者機能

#### `POST /admin/employees` (新規登録) / `PUT /admin/employees/:id` (更新) / `DELETE /admin/employees/:id` (削除)
- **概要**: 人事部（管理者）による社員情報の制御（リクエスト・レスポンスの詳細は `docs/openapi.yaml` に準拠）。
  - パスパラメータ `:id` および各マスタ ID（`departmentId` / `locationId` / `positionId` / `seatId`）は UUIDv7 形式とする（`null` / 省略可の項目を除き、UUIDv7 形式不正は `400 Bad Request`）。
  - `skills` / `credentials` / `experiences` は各マスタの `id`（UUIDv7）配列（`string[]`）で指定する。
  - `projects` は `{ projectId, startDate?, endDate? }[]`（`projectId` は `projects.id` の UUIDv7、`startDate` / `endDate` は `YYYY-MM-DD` または `null` / 省略可。両方指定時は `startDate <= endDate`、同一社員に対する `projectId` の重複指定は不可）で指定する。

#### `POST /admin/users/:id/unlock`
- **概要**: 指定した社員のアカウントロックを解除する。失敗回数を0にリセット。`:id` は UUIDv7 形式とし、形式不正は `400 Bad Request`、該当社員なしは `404 Not Found` を返却する。

#### `PUT /admin/users/:id/password`
- **概要**: 管理者による指定社員（管理者自身を含む全ユーザー）のパスワード変更・再設定。
- **認証・認可**: 必須（`ADMIN` ロールのみ。未認証は `401`、一般社員は `403 Forbidden`）。
- **パスパラメータ**:
  - `:id`: 対象社員ID（UUIDv7。形式不正は `400`、該当社員なしは `404`）。
- **Request Body**:
  ```json
  {
    "newPassword": "NewPassword456"
  }
  ```
  - `newPassword`（必須、文字列）: 新しいパスワード（8文字以上128文字以内、空白のみ不可）。管理者による強制変更・再設定のため現在のパスワードは不要。
  - `newPassword` 以外の未知のフィールドが含まれる場合は `400 Bad Request` とする。
  - パスワードは `bcrypt` でハッシュ化して `employees.password_hash` に保存し、`updated_at = CURRENT_TIMESTAMP` に更新する。アカウントロック状態・ログイン失敗回数は変更しない（ロック解除は `POST /admin/users/:id/unlock` の責務）。
- **Response (Success 200)**:
  ```json
  {
    "success": true,
    "message": "パスワードを変更しました。"
  }
  ```
- **Response (Bad Request 400)**: UUIDv7形式不正、JSON形式不正、許可外フィールドの指定、必須項目不足、または文字数制限違反の場合。
- **Response (Unauthorized 401)**: 未認証。
- **Response (Forbidden 403)**: 権限不足（管理者以外）。
- **Response (Not Found 404)**: 指定された社員が存在しない場合。
- **Response (500)**: サーバー内部エラー（`error: "INTERNAL_SERVER_ERROR"`）。

#### `GET /admin/settings/max-failed-attempts` / `PUT /admin/settings/max-failed-attempts`
- **概要**: ログイン失敗許容回数の取得・変更設定（管理者のみ）。`GET` は現在の設定値 `{ "maxFailedAttempts": 5 }`（未設定時はデフォルト `5`）を返却し、`PUT` はリクエストボディ `{ "maxFailedAttempts": <1以上の整数> }` を受け取って更新する（詳細は `docs/openapi.yaml` に準拠）。

#### `POST /admin/masters/:type` (新規登録) / `PUT /admin/masters/:type/:id` (名称更新) / `DELETE /admin/masters/:type/:id` (削除)
- **概要**: 管理者によるマスタデータ（部署・拠点・役職・スキル・資格・業務経験・過去プロジェクト）の登録・名称変更・削除を行う。
- **認証・認可**: 必須（`ADMIN` ロールのみ。未認証は `401`、一般社員は `403`）。
- **パスパラメータ**:
  - `:type`: `departments` | `locations` | `positions` | `skills` | `credentials` | `experiences` | `projects`（許可リスト外は `404`）。
  - `:id`: マスタID（UUIDv7。形式不正は `400`、該当データなしは `404`）。
- **`POST /admin/masters/:type` Request Body**:
  ```json
  { "name": "大阪支社" }
  ```
  - `name` は必須文字列（`trim()` 後 1〜255文字）。空文字・型不正・文字数超過は `400 Bad Request`。
  - 同一マスタ内に同名が存在する場合は `409 Conflict`。
  - アプリケーション側で UUIDv7 を生成して登録し、`201 Created` で `{ "success": true, "item": { "id": "<UUIDv7>", "name": "大阪支社" }, "message": "拠点を登録しました。" }` を返却する。
- **`PUT /admin/masters/:type/:id` Request Body**:
  ```json
  { "name": "関西支社" }
  ```
  - `POST` と同様のバリデーション・重複チェック（自身以外の同名重複で `409 Conflict`）を行い、`200 OK` で `{ "success": true, "item": { "id": "<UUIDv7>", "name": "関西支社" }, "message": "拠点を更新しました。" }` を返却する。
- **`DELETE /admin/masters/:type/:id`**:
  - 社員または座席（拠点の場合）から参照されているマスタは削除を拒否し、`409 Conflict` を返却する。
  - 削除成功時は `204 No Content` を返却する。

---

### 4.5 マスタ系（部署・拠点・役職・スキル・資格・業務経験・過去プロジェクト）

検索フォームや管理画面の選択肢として使用するマスタ一覧取得API。いずれも認証必須、`[{ id, name }]` を `name, id` 順で返却する。

#### `GET /departments`
- **概要**: 部署一覧の取得。社員検索フォームの部署プルダウン、管理画面の部署選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "技術開発部" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "営業部" }
  ]
  ```
  - `id` は UUIDv7、`name` は部署名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

#### `GET /locations`
- **概要**: 拠点一覧の取得。フロアマップの拠点選択肢、社員検索フォームの拠点プルダウン、管理画面の拠点選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "技術センター" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "本社" }
  ]
  ```
  - `id` は UUIDv7、`name` は拠点名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

#### `GET /positions`
- **概要**: 役職一覧の取得。社員検索フォームの役職プルダウン、管理画面の役職選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "チーフエンジニア" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "マネージャー" }
  ]
  ```
  - `id` は UUIDv7、`name` は役職名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

#### `GET /skills`
- **概要**: スキル一覧の取得。社員検索フォームのスキル選択、管理画面のスキル選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "React" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "TypeScript" }
  ]
  ```
  - `id` は UUIDv7、`name` はスキル名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

#### `GET /credentials`
- **概要**: 資格一覧の取得。社員検索フォームの資格選択、管理画面の資格選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "AWS SAP" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "応用情報技術者" }
  ]
  ```
  - `id` は UUIDv7、`name` は資格名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

#### `GET /experiences`
- **概要**: 業務経験一覧の取得。社員検索フォームの業務経験選択、管理画面の業務経験選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "システム設計" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "要件定義" }
  ]
  ```
  - `id` は UUIDv7、`name` は業務経験名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

#### `GET /projects`
- **概要**: 過去プロジェクト一覧の取得。社員検索フォームの過去担当プロジェクト選択、管理画面の過去プロジェクト選択肢として使用する。
- **認証**: 必須（`proxy.ts` でJWT検証、未認証は `401 Unauthorized`）。
- **Response (200)**:
  ```json
  [
    { "id": "01907d72-b7b5-7798-8cd3-4927b233a0c2", "name": "社内ポータル刷新" },
    { "id": "01907d72-f12a-7abc-bcde-1234567890ab", "name": "新製品制御システム開発" }
  ]
  ```
  - `id` は UUIDv7、`name` はプロジェクト名。一覧は `ORDER BY name, id` で返却する。
- **Response (401)**: 未認証。
- **Response (500)**: 取得失敗（例: `INTERNAL_SERVER_ERROR`）。

- ※ 座席一覧 `GET /seats` の詳細は `docs/openapi.yaml` の定義に準拠する。座席マスタは事前登録済みとし、APIによる座席自体の追加・編集・削除は行わない。


---

## 5. Screen & UI Specifications (画面仕様)

すべての画面はレスポンシブWebデザイン（PC、タブレット、スマートフォン）に対応すること。

### 5.1 ログイン画面
- **要素**: 社員ID入力欄、パスワード入力欄、ログインボタン、エラー表示エリア。
- **仕様**:
  - 連続して設定回数（デフォルト5回）ログインに失敗した場合、画面に「アカウントがロックされています。管理者に問い合わせてください。」と表示し、アカウントを `is_locked = TRUE` に設定。

### 5.2 トップ画面 (`/`)
- **要素**:
  1. **ありがとうメッセージタイムライン**: 最新のメッセージ5件をカード形式でフェードイン等のマイクロアニメーションを伴って自然に表示。
  2. **社員簡易検索フォーム**: 社員ID、姓、名、メールアドレス、部署、拠点、役職、スキル、資格、業務経験、過去担当プロジェクト、趣味などによる複合検索。
  3. **検索結果一覧テーブル**: 検索条件に合致した社員の一覧（社員ID・氏名・部署・役職・拠点・主なスキル・資格）をページネーション・表示件数切替付きで表示し、行クリックで社員詳細画面（`/employees/[id]`）へ遷移できる。
     - 管理者（`ADMIN`）には、検索結果ヘッダーに「新規追加」ボタンを表示し、社員新規登録画面（`/employees/new`）へ遷移できる。
     - 一覧検索API（`GET /employees`）にはアカウントロック状態（`isLocked`）を含めないため、ロック状態の確認および解除操作は社員詳細画面（`/employees/[id]`）を開いて行う導線とする。
- **デザイン要件**:
  - フロンティア精機の「機械・テクノロジー」をイメージした、洗練されたダークモードまたはクリーンなHSLブルーを基調としたモダンなUI。

### 5.3 社員詳細画面 (`/employees/[id]`)
- **要素**:
  - 社員の基本情報、顔写真、スキル/資格タグ、業務経験一覧、過去プロジェクト（参画期間付き）の表示、自己PR、趣味情報。
  - **プロフィール・社員情報編集**:
    - 一般社員が自身の詳細画面を表示している場合は、自己PRおよび趣味情報を編集・保存できるプロフィール編集ダイアログ（`PATCH /employees/me/profile`）を提供。
    - 管理者（`ADMIN`）は自身を含む全社員の詳細画面で「編集」ボタンから全項目編集フォーム（顔写真アップロード、マスタ項目選択、座席の割当・変更・解除を含む、`GET /admin/employees/:id`・`PUT /admin/employees/:id`）を利用できる（なお、API `PATCH /employees/me/profile` 自体は `ADMIN` ロールでも利用可能）。
    - **座席変更（管理者のみ）**: 座席マスタ自体の追加・編集・削除は行わず、編集フォーム上で事前登録された座席のうち未割当の座席および対象社員自身の現在座席から選択して割り当て・変更・解除（「未割当」）できる（拠点選択時はその拠点の座席に絞り込み、拠点未選択で座席を選んだ場合は該当拠点を自動反映し、別拠点へ変更した場合は整合しない座席選択をクリアする）。
  - **社員削除（管理者のみ）**: 管理者が他社員（自分自身を除く）の詳細画面を表示している場合、「削除」ボタンから確認ダイアログ経由で社員を削除（`DELETE /admin/employees/:id`）できる。
  - **パスワード変更**:
    - 一般社員が自身の詳細画面を表示している場合、「パスワードを変更」ボタンからモーダルダイアログを開き、現在のパスワード・新しいパスワード・新しいパスワード（確認）を入力して自身のパスワードを変更（`PUT /auth/password`）できる。他社員の詳細画面では表示しない。
    - 管理者が社員詳細画面（自身を含む全社員）を表示している場合、「パスワードを変更」ボタンからモーダルダイアログを開き、現在のパスワードの入力なしで新しいパスワード・新しいパスワード（確認）を設定して対象社員のパスワードを変更（`PUT /admin/users/:id/password`）できる。
  - **アカウントロック解除（管理者のみ）**: 管理者がロック中（`isLocked = true`）の社員詳細画面を表示している場合、アカウントロック中である旨の警告表示（失敗回数・ロック日時）と「ロック解除」ボタンを表示し、確認ダイアログ経由でロック解除および失敗回数のリセット（`POST /admin/users/:id/unlock`）を実行できる。一般社員には表示しない。
  - **「ありがとうを伝える」送信フォーム**: この画面から直接その社員に対してメッセージを送信できるテキストエリアを設置（自分自身には送信不可、最大500文字）。
  - **「座席を確認する」ボタン**: クリックすると、その社員の座席が強調されたフロアマップ画面へ遷移。

### 5.4 フロアマップ画面
- **要素**:
  - **拠点・フロア選択ナビゲーション**: PCでは左サイド、モバイル・タブレットでは上部に配置。拠点ごとのアコーディオン（`<details>`）とフロアボタン一覧で拠点・フロアを切り替え可能。
  - **フロアマップ表示**: フロアマップ画像上に、選択中の拠点・フロアの座席を座標（`x`, `y`）に応じて座席番号ボタンとして配置（読み込み中はローディング表示）。
  - **座席選択・強調と社員情報表示**:
    - 社員詳細画面の「座席を確認する」リンク（`/floor-map?employeeId=<UUIDv7>`）から遷移した場合、該当社員がアサインされている拠点・フロアを自動で開き、対象座席を選択状態にする（直接遷移時は先頭の割り当て済み座席を選択）。マップ上の座席番号ボタンのクリックでも任意の座席を選択可能。
    - 選択中の座席ボタンは青い枠線（ハイライトリング）で強調表示する。
    - 選択中の座席に紐づく社員情報は、PCでは右ペインの「選択中の社員情報」カード、モバイル・タブレットではマップ下部の社員情報エリアに表示し、「社員の詳細を見る」ボタンから該当社員の詳細画面へ遷移できる（未割り当て座席は「社員未選択」と表示）。

### 5.5 管理者画面 (`/admin`、管理者のみ)
- **要素**:
  - **セキュリティ設定パネル**: ログイン試行可能回数（失敗許容回数）の現在値表示・変更（`GET /admin/settings/max-failed-attempts`・`PUT /admin/settings/max-failed-attempts`）。
  - **マスタ管理**: 部署・拠点・役職・スキル・資格・業務経験・過去プロジェクトの各マスタをタブ切替で一覧閲覧・絞り込み検索・新規追加・名称編集・削除できるインターフェース（`POST /admin/masters/:type`・`PUT /admin/masters/:type/:id`・`DELETE /admin/masters/:type/:id`）。
- ※ 社員の一覧・検索および新規追加への導線はトップ画面（`/`）、新規社員登録は社員新規登録画面（`/employees/new`）、個別社員の編集・座席変更・削除・アカウントロック解除・パスワード変更は社員詳細画面（`/employees/[id]`）に配置する。

### 5.6 社員新規登録画面 (`/employees/new`、管理者のみ)
- **要素**:
  - トップ画面の「新規追加」ボタンから遷移する新規社員登録フォーム（顔写真アップロード機能、ロール・部署・拠点・役職・スキル・資格・業務経験・過去プロジェクト選択を含む、`POST /admin/employees`）。
  - **座席割当**: 事前登録された座席のうち未割当の座席を選択して割り当て可能（拠点選択時はその拠点の座席に絞り込み、拠点未選択で座席を選んだ場合は該当拠点を自動反映し、別拠点へ変更した場合は整合しない座席選択をクリアする）。

---

## 6. Logic & Non-Functional Requirements (ロジック・非機能要件)

### 6.1 セッション管理とセキュリティ
- **認証方式**: 認証トークンには **JWT (JSON Web Token)** を使用します。
  - ログイン成功時、サーバー側でJWT署名を作成し、クライアントへ **HttpOnly, Secure (本番環境のみ), SameSite=Lax** なクッキー（例: `token`）として返却・保持させます。
  - JWTのペイロードには、ユーザー識別用の `id` (UUIDv7)、`login_id`、および権限管理用の `role` を含めます。パスワードなどの機密情報は含めないでください。
  - すべての保護されたAPIリクエストおよび画面遷移時に、Next.js のミドルウェア（Next.js 16 仕様では `proxy.ts`）でこの Cookie の JWT を検証するとともに、DB（`employees` テーブル）上のアカウント状態（レコード存在・`is_locked`・最新 `role`）を照合し、認証・認可を一元管理します。
    - 未認証・トークン不正/期限切れ・トークン発行後の社員削除時は、API には `401 Unauthorized`、画面遷移には `/login` へのリダイレクトを返し、`token` Cookie を削除します。
    - トークン発行後にアカウントがロック（`is_locked = TRUE`）されていた場合は、API には `403 Forbidden`（`error: "ACCOUNT_LOCKED"`）、画面遷移には `/login` へのリダイレクトを返し、`token` Cookie を削除します。
    - 管理者機能（`/api/v1/admin/*` および `/admin`・`/employees/new` 等の管理者専用画面）に `ADMIN` 以外のロールでアクセスした場合は、API には `403 Forbidden`（`error: "FORBIDDEN"`）、画面遷移にはトップ画面（`/`）へのリダイレクトを行います。
    - なお、公開エンドポイント（`POST /api/v1/auth/login`、`POST /api/v1/auth/logout`）およびログイン画面（`/login`）は未認証でもアクセス可能とします。
- **セッション持続時間 (タイムアウト30分)**:
  - JWTの有効期限は発行から30分とします。最後のアクティブ操作から30分経過した場合は自動的にログアウト（Cookieを削除・失効）させます。
  - アクティブ操作（APIリクエスト等）が行われた際、JWTの残り有効期限が一定未満（例: 残り15分未満）であれば、有効期限を30分に更新した新しいJWTをCookieに再設定するスライディングセッションの仕組みを取り入れること。
  - 明示的なログアウト時（`POST /api/v1/auth/logout`）は、サーバー側から `Max-Age=0` の `Set-Cookie` を返して `token` Cookie を即時削除します。
- **ロックロジック**:
  - ログイン試行時, 該当ユーザーがすでに `is_locked = TRUE` の場合は即座にエラー。
  - パスワード不一致の場合、`failed_attempts` をインクリメント。
  - `failed_attempts >= max_failed_attempts` に達した瞬間、`is_locked` を `TRUE` にし、`locked_at` を現在時刻に設定する。

### 6.2 検索パフォーマンス
- 社員検索時のインデックス設計（`last_name`, `first_name`, `department_id`, `location_id` へのインデックス付与）。
- 検索実行時は3秒以内に結果を表示すること（フロントエンドでのローディングアニメーションの表示を必須とする）。

### 6.3 操作ログ（監査ログ）およびログ収集基盤
セキュリティ監査・不正アクセス検知・障害調査を目的として、操作ログ（監査ログ）を構造化ログとして出力し、本番環境ではセルフホストのログ基盤で回収・保管する。

#### 出力方式と環境構成
- **出力方式**: アプリケーション（Next.js）は環境を問わず、**標準出力（`stdout`）へ 1イベント = 1行の JSON 構造化ログ**を出力する。データベース（PostgreSQL）上に操作ログ専用テーブルは設けない。
- **開発環境**: 現行どおり PostgreSQL のみ Docker で起動し、Next.js はホスト側（`npm run dev`）で実行する。操作ログは標準出力（ターミナル）に表示する。
- **本番環境**: Next.js も Docker コンテナ化し、`docker-compose.prod.yml` 等を用いて以下のセルフホストログ基盤とあわせて稼働させる。
  - **Grafana Alloy（収集・転送）**: Docker コンテナの `stdout` を監視し、ラベル（`app`, `env` 等）を付与して Loki へ転送する。
  - **Grafana Loki（保管・検索エンジン）**: Alloy から受信したログを圧縮保存し、LogQL による検索および保持期間に基づく自動削除を担う。
  - **Grafana（閲覧・可視化・アラート）**: Loki をデータソースとして接続し、ログ検索（Explore）・ダッシュボード可視化・異常検知アラート（短時間のログイン失敗急増等）を提供する。
- **本番コンテナ運用時の要件**:
  - Next.js は `output: "standalone"` でのビルドを前提とし、顔写真アップロード先（`public/uploads/employees`）は Docker ボリューム等で永続化する。
  - Docker コンテナの `stdout` ログファイルがホストディスクを圧迫しないよう、Docker ログドライバにローテーション設定（例: `max-size: "10m"`, `max-file: "3"`）を付与する。

#### 記録対象イベント
業務・セキュリティ上重要なイベントを対象とし、読み取り・閲覧系 API（社員検索 `GET /employees`、社員詳細 `GET /employees/:id`、フロアマップ・マスタ一覧取得等）は記録対象外とする。

| カテゴリ | 記録箇所 | 対象イベント（`action` 例） |
| :--- | :--- | :--- |
| **認証・セキュリティ** | Route Handler / `proxy.ts` | ログイン成功（`AUTH_LOGIN_SUCCESS`）、ログイン失敗（`AUTH_LOGIN_FAILURE`）、アカウントロック発生（`AUTH_ACCOUNT_LOCKED`）、ログアウト（`AUTH_LOGOUT`）、自身のパスワード変更（`AUTH_PASSWORD_CHANGE`）、未認証アクセス（`AUTH_UNAUTHORIZED` / `401`）、権限違反（`AUTH_FORBIDDEN` / `403`）、ロック済みアカウントアクセス（`AUTH_LOCKED_ACCESS` / `403`） |
| **管理者操作** | Route Handler | 社員新規登録（`ADMIN_EMPLOYEE_CREATE`）、社員更新（`ADMIN_EMPLOYEE_UPDATE`）、社員削除（`ADMIN_EMPLOYEE_DELETE`）、他社員のパスワード変更（`ADMIN_USER_PASSWORD_CHANGE`）、アカウントロック解除（`ADMIN_USER_UNLOCK`）、ログイン失敗許容回数の変更（`ADMIN_SETTING_MAX_FAILED_ATTEMPTS_UPDATE`）、マスタ登録・更新・削除（`ADMIN_MASTER_CREATE` / `ADMIN_MASTER_UPDATE` / `ADMIN_MASTER_DELETE`） |
| **一般社員の更新系** | Route Handler | 自身のプロフィール更新（`EMPLOYEE_PROFILE_UPDATE`）、ありがとうメッセージ送信（`MESSAGE_SEND`） |

#### JSON ログスキーマ
各操作ログは以下の項目を含む 1行 JSON 形式で出力する。

```json
{
  "timestamp": "2026-12-16T09:52:28.123Z",
  "level": "info",
  "logType": "operation",
  "action": "ADMIN_USER_UNLOCK",
  "result": "SUCCESS",
  "actorId": "01907d72-b7b5-7798-8cd3-4927b233a0c2",
  "actorLoginId": "EMP001",
  "actorRole": "ADMIN",
  "targetType": "employee",
  "targetId": "01907d72-f12a-7abc-bcde-1234567890ab",
  "method": "POST",
  "path": "/api/v1/admin/users/01907d72-f12a-7abc-bcde-1234567890ab/unlock",
  "status": 200,
  "ip": "192.168.1.10",
  "userAgent": "Mozilla/5.0 ...",
  "metadata": {}
}
```

- `timestamp`: ISO 8601 形式（UTC）の記録日時。
- `level`: `info`（正常操作）または `warn`（認証失敗・認可拒否・ロック発生等）。
- `logType`: 操作ログ識別用の固定値 `"operation"`。
- `action`: 操作種別コード（上表参照）。
- `result`: `"SUCCESS"` | `"FAILURE"` | `"DENIED"`。
- `actorId` / `actorLoginId` / `actorRole`: 操作者の UUIDv7・社員ID・ロール（未認証リクエスト時は `null`、ログイン失敗時は入力された `employeeId` を `actorLoginId` に記録可）。
- `targetType` / `targetId`: 操作対象のリソース種別（`employee`, `message`, `system_setting`, `master_departments` 等）および対象 UUIDv7（該当なしの場合は `null`）。
- `method` / `path` / `status`: HTTP メソッド、リクエストパス、HTTP ステータスコード。
- `ip` / `userAgent`: クライアント IP アドレス（プロキシ経由時は `X-Forwarded-For` を考慮）および User-Agent。
- `metadata`: 失敗理由コード、更新対象フィールド名一覧、設定変更前後の値など補足情報（任意）。

#### セキュリティ・プライバシーおよび可用性要件
- **機密情報の出力禁止**: パスワード（平文・ハッシュ）、JWT トークン、`Cookie` ヘッダー、`Authorization` ヘッダーは一切ログへ出力しない（ロガー側でマスキング・除外を強制する）。
- **業務処理への非影響（Fail-Open）**: ログ出力処理で例外が発生した場合でも本来の API レスポンスを失敗させず、また検索3秒以内のパフォーマンス要件に影響を与えない軽量・非同期な出力とする。
- **閲覧権限・改ざん防止**: Grafana へのアクセスはシステム管理者のみに制限し、ログは追記専用で保管する。

#### 保持期間（ライフサイクル）
- Grafana Loki のログ保持期間（`retention_period`）は **1年（365日）** とし、保持期間を経過したログは自動削除する。
