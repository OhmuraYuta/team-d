// API・ドメインの共通型定義。
// リクエスト/レスポンスの形は AI_SPECIFICATION.md「4. API Endpoints」および
// docs/openapi.yaml に準拠する。全画面でこの型を共有する。

/** ロール（AI_SPECIFICATION.md 2. Roles & Permissions） */
export type Role = "EMPLOYEE" | "ADMIN";

/** ログイン成功時などに返る最小のユーザー情報（JWTペイロード相当） */
export interface AuthUser {
  id: string; // UUIDv7
  employeeId: string; // login_id（例: EMP001）
  lastName: string;
  firstName: string;
  role: Role;
}

/** 社員検索結果の1件（GET /employees の results 要素） */
export interface EmployeeSummary {
  id: string;
  employeeId: string;
  lastName: string;
  firstName: string;
  department: string | null;
  location: string | null;
  position: string | null;
  email: string;
  photoUrl: string | null;
  /** 検索結果テーブルの「主なスキル」「資格」列で使用（AI_SPECIFICATION.md 4.2 準拠）。 */
  skills?: string[];
  credentials?: string[];
}

/** 過去プロジェクト参画履歴（GET /employees/:id の projects 要素） */
export interface EmployeeProject {
  name: string;
  startDate: string | null; // ISO date (YYYY-MM-DD)
  endDate: string | null;
}

/** 過去プロジェクト参画履歴入力（POST/PUT /admin/employees の projects 要素） */
export interface EmployeeProjectInput {
  projectId: string;
  startDate?: string | null;
  endDate?: string | null;
}

/** 座席情報 */
export interface Seat {
  id: string;
  locationId: string; // 座席のある拠点
  seatCode: string; // 例: 'A-12'
  floor: string; // 例: '3F'
  x: number; // フロアマップ上のX座標
  y: number; // フロアマップ上のY座標
}

/** フロアマップ一覧の座席（割当社員を含む） */
export interface FloorMapSeat extends Seat {
  locationId: string;
  employee: Pick<EmployeeSummary, "id" | "employeeId" | "lastName" | "firstName"> | null;
}

/** 社員詳細（GET /employees/:id） */
export interface EmployeeDetail {
  id: string;
  employeeId: string;
  lastName: string;
  firstName: string;
  email: string;
  department: string | null;
  location: string | null;
  position: string | null;
  photoUrl: string | null;
  skills: string[];
  credentials: string[];
  experiences: string[];
  projects: EmployeeProject[];
  selfPR: string | null;
  hobbyInfo: string | null;
  seat: Seat | null;
  /** 管理者（ADMIN）閲覧時のみAPIから返却されるアカウントロック状態 */
  isLocked?: boolean;
  failedAttempts?: number;
  lockedAt?: string | null;
}

/** ありがとうメッセージ（GET /messages/latest の要素） */
export interface ThankYouMessage {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  receiverName: string;
  content: string;
  createdAt: string; // ISO datetime
  /**
   * 送信者の顔写真URL（トップのありがとうメッセージで表示）。
   * 注: AI_SPECIFICATION.md 4.3 のレスポンスには未定義。APIが返さない（undefined）間は
   * 画面側で GET /employees/:id から取得する。バックエンドで追加されれば自動でこちらを使う。
   */
  senderPhotoUrl?: string | null;
}

// ---- 検索まわり ----

/** GET /employees のクエリパラメータ（AND条件） */
export interface EmployeeSearchParams {
  employeeId?: string; // 完全一致
  lastName?: string; // 部分一致
  firstName?: string; // 部分一致
  email?: string; // 社内メール（部分一致）
  departmentId?: string; // 完全一致（UUIDv7）
  locationId?: string; // 完全一致（UUIDv7）
  positionId?: string; // 完全一致（UUIDv7）
  skill?: string[]; // スキルID配列（UUIDv7・AND条件）
  credential?: string[]; // 資格ID配列（UUIDv7・AND条件）
  experience?: string[]; // 業務経験ID配列（UUIDv7・AND条件）
  project?: string[]; // 過去プロジェクトID配列（UUIDv7・AND条件）
  hobby?: string; // 部分一致

  // --- ページネーション（AI_SPECIFICATION.md 4.2） ---
  page?: number; // 1始まり（既定 1）
  perPage?: number; // 1ページあたりの件数（既定 20、1〜100）
}

/** GET /employees のレスポンス */
export interface EmployeeSearchResult {
  totalCount: number; // 条件に合う全件数
  page: number;
  perPage: number;
  totalPages: number; // ceil(totalCount / perPage)
  results: EmployeeSummary[];
}

// ---- 認証まわり ----

export interface LoginRequest {
  employeeId: string;
  password: string;
}

/** POST /auth/login 成功レスポンス */
export interface LoginSuccessResponse {
  success: true;
  user: AuthUser;
}

/** エラーレスポンス（ロック等） */
export interface ErrorResponse {
  success: false;
  error: string; // 例: 'ACCOUNT_LOCKED'
  message: string;
}

// ---- メッセージ送信 ----

export interface SendMessageRequest {
  receiverId: string;
  content: string;
}

export interface SendMessageResponse {
  success: true;
  messageId: string;
}

// ---- マスタ（検索フォームのドロップダウン等で使用） ----
// 部署・役職など、OpenAPIで未定義のマスタ取得形状はフロント都合の暫定型。

import type { MasterType } from "./masters";
export type { MasterType };

export interface MasterItem {
  id: string;
  name: string;
}

export interface AdminMasterMutationResponse {
  success: true;
  item: MasterItem;
  message: string;
}

// ---- 管理者機能（座席管理・社員管理で使用） ----

export interface SeatInput {
  locationId: string;
  floor: string;
  seatCode: string;
  x: number;
  y: number;
}

export interface EmployeeInput {
  loginId: string;
  password?: string;
  lastName: string;
  firstName: string;
  email: string;
  role: Role;
  departmentId?: string | null;
  locationId?: string | null;
  positionId?: string | null;
  seatId?: string | null;
  photo?: File;
  photoUrl?: string | null;
  selfPR?: string | null;
  hobbyInfo?: string | null;
  skills?: string[];
  credentials?: string[];
  experiences?: string[];
  projects?: EmployeeProjectInput[];
}

/** 管理画面の社員一覧行（ロック状態を含む） */
export interface AdminEmployeeRow extends EmployeeSummary {
  role: Role;
  isLocked: boolean;
  failedAttempts: number;
}

/** 管理者用の社員編集詳細（GET /admin/employees/:id） */
export interface AdminEmployeeDetail {
  id: string;
  loginId: string;
  lastName: string;
  firstName: string;
  email: string;
  role: Role;
  departmentId: string | null;
  locationId: string | null;
  positionId: string | null;
  seatId: string | null;
  photoUrl: string | null;
  selfPR: string | null;
  hobbyInfo: string | null;
  skills: string[];
  credentials: string[];
  experiences: string[];
  projects: Array<{
    projectId: string;
    startDate: string | null;
    endDate: string | null;
  }>;
}

// ---- ログイン中社員自身のプロフィール更新 ----

export interface MyProfileUpdateInput {
  selfPR?: string | null;
  hobbyInfo?: string | null;
}

export interface MyProfileUpdateResponse {
  success: true;
  selfPR: string;
  hobbyInfo: string;
  message: string;
}

// ---- パスワード変更 ----

export interface ChangeMyPasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface AdminChangePasswordInput {
  newPassword: string;
}

export interface PasswordChangeResponse {
  success: true;
  message: string;
}

// ---- アカウントロック解除・ログイン失敗許容回数設定 ----

export interface UnlockUserResponse {
  success: true;
  message: string;
}

export interface MaxFailedAttemptsResponse {
  maxFailedAttempts: number;
}

export interface UpdateMaxFailedAttemptsResponse {
  success: true;
  maxFailedAttempts: number;
  message: string;
}
