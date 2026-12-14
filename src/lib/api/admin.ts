// 管理者機能API（AI_SPECIFICATION.md 4.4）。
// 一覧・ロック解除はモックを完全実装。CRUD/設定変更は実APIのパスに沿った薄いラッパで、
// モック時は成功レスポンスを返す（詳細な永続化は座席管理・社員管理の画面ブランチで拡充）。
import { uuidv7 } from "uuidv7";
import type {
  AdminChangePasswordInput,
  AdminEmployeeDetail,
  AdminEmployeeRow,
  AdminMasterMutationResponse,
  EmployeeInput,
  MasterType,
  MaxFailedAttemptsResponse,
  PasswordChangeResponse,
  SeatInput,
  UnlockUserResponse,
  UpdateMaxFailedAttemptsResponse,
} from "@/lib/types";
import { apiFetch, withMock } from "./client";
import {
  mockAdminChangePassword,
  mockCreateEmployee,
  mockCreateMasterItem,
  mockDeleteEmployee,
  mockDeleteMasterItem,
  mockGetAdminEmployee,
  mockGetAdminEmployees,
  mockGetMaxFailedAttempts,
  mockUnlockUser,
  mockUpdateEmployee,
  mockUpdateMasterItem,
  mockUpdateMaxFailedAttempts,
} from "./mock/handlers";

const NULLABLE_ARRAY_FIELDS = new Set(["skills", "credentials", "experiences", "projects"]);

function employeeFormData(input: Partial<EmployeeInput>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    // undefined=変更なしのため送信しない。null=解除のため空文字/空配列で送信する。
    if (value === undefined) continue;
    if (key === "photo") {
      if (typeof File !== "undefined" && value instanceof File) {
        if (value.size === 0) continue;
        form.append(key, value);
      }
      continue;
    }
    if (value === null) {
      form.append(key, NULLABLE_ARRAY_FIELDS.has(key) ? "[]" : "");
      continue;
    }
    if (typeof File !== "undefined" && value instanceof File) {
      form.append(key, value);
    } else if (Array.isArray(value)) {
      form.append(key, JSON.stringify(value));
    } else {
      form.append(key, String(value));
    }
  }
  return form;
}

/** 管理画面の全社員一覧（ロック状態を含む）。 */
export async function getAdminEmployees(): Promise<AdminEmployeeRow[]> {
  return withMock(
    () => mockGetAdminEmployees(),
    () => apiFetch<AdminEmployeeRow[]>("/admin/employees")
  );
}

/** POST /admin/users/:id/unlock アカウントロック解除（失敗回数リセット）。 */
export async function unlockUser(id: string): Promise<UnlockUserResponse> {
  return withMock(
    () => mockUnlockUser(id),
    () => apiFetch<UnlockUserResponse>(`/admin/users/${id}/unlock`, { method: "POST" })
  );
}

/** PUT /admin/users/:id/password 管理者による指定ユーザーのパスワード変更。 */
export async function changeUserPassword(
  id: string,
  input: AdminChangePasswordInput
): Promise<PasswordChangeResponse> {
  return withMock(
    () => mockAdminChangePassword(id, input),
    () =>
      apiFetch<PasswordChangeResponse>(`/admin/users/${id}/password`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
  );
}

/** POST /admin/employees 新規社員登録。 */
export async function createEmployee(input: EmployeeInput): Promise<{ id: string }> {
  return withMock(
    () => mockCreateEmployee(input),
    () =>
      apiFetch<{ id: string }>("/admin/employees", {
        method: "POST",
        body: employeeFormData(input),
      })
  );
}

/** GET /admin/employees/:id 管理者用の社員編集詳細（ロール・各種マスタIDを含む）。 */
export async function getAdminEmployee(id: string): Promise<AdminEmployeeDetail> {
  return withMock(
    () => mockGetAdminEmployee(id),
    () => apiFetch<AdminEmployeeDetail>(`/admin/employees/${id}`)
  );
}

/** PUT /admin/employees/:id 社員情報更新。 */
export async function updateEmployee(
  id: string,
  input: Partial<EmployeeInput>
): Promise<{ success: boolean }> {
  return withMock(
    () => mockUpdateEmployee(id, input),
    () =>
      apiFetch<{ success: boolean }>(`/admin/employees/${id}`, {
        method: "PUT",
        body: employeeFormData(input),
      })
  );
}

/** DELETE /admin/employees/:id 社員削除。 */
export async function deleteEmployee(id: string): Promise<void> {
  return withMock(
    () => mockDeleteEmployee(id),
    async () => {
      await apiFetch<null>(`/admin/employees/${id}`, { method: "DELETE" });
    }
  );
}

/** GET /admin/settings/max-failed-attempts ログイン失敗許容回数の取得。 */
export async function getMaxFailedAttempts(): Promise<MaxFailedAttemptsResponse> {
  return withMock(
    () => mockGetMaxFailedAttempts(),
    () => apiFetch<MaxFailedAttemptsResponse>("/admin/settings/max-failed-attempts")
  );
}

/** PUT /admin/settings/max-failed-attempts ログイン失敗許容回数の変更。 */
export async function updateMaxFailedAttempts(
  maxFailedAttempts: number
): Promise<UpdateMaxFailedAttemptsResponse> {
  return withMock(
    () => mockUpdateMaxFailedAttempts(maxFailedAttempts),
    () =>
      apiFetch<UpdateMaxFailedAttemptsResponse>("/admin/settings/max-failed-attempts", {
        method: "PUT",
        body: JSON.stringify({ maxFailedAttempts }),
      })
  );
}

// ---- 座席マスタ管理（座席管理画面 5.5）。実APIパスは暫定、バックと要調整。 ----

export async function createSeat(input: SeatInput): Promise<{ id: string }> {
  return withMock(
    () => ({ id: uuidv7() }),
    () => apiFetch<{ id: string }>("/admin/seats", { method: "POST", body: JSON.stringify(input) })
  );
}

export async function updateSeat(
  id: string,
  input: Partial<SeatInput>
): Promise<{ success: boolean }> {
  return withMock(
    () => ({ success: true }),
    () =>
      apiFetch<{ success: boolean }>(`/admin/seats/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
  );
}

export async function deleteSeat(id: string): Promise<{ success: boolean }> {
  return withMock(
    () => ({ success: true }),
    () => apiFetch<{ success: boolean }>(`/admin/seats/${id}`, { method: "DELETE" })
  );
}

// ---- マスタ管理（部署・拠点・役職・スキル・資格・業務経験・過去プロジェクト） ----

/** POST /admin/masters/:type マスタ新規登録。 */
export async function createMasterItem(
  type: MasterType,
  name: string
): Promise<AdminMasterMutationResponse> {
  return withMock(
    () => mockCreateMasterItem(type, name),
    () =>
      apiFetch<AdminMasterMutationResponse>(`/admin/masters/${type}`, {
        method: "POST",
        body: JSON.stringify({ name }),
      })
  );
}

/** PUT /admin/masters/:type/:id マスタ名称更新。 */
export async function updateMasterItem(
  type: MasterType,
  id: string,
  name: string
): Promise<AdminMasterMutationResponse> {
  return withMock(
    () => mockUpdateMasterItem(type, id, name),
    () =>
      apiFetch<AdminMasterMutationResponse>(`/admin/masters/${type}/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name }),
      })
  );
}

/** DELETE /admin/masters/:type/:id マスタ削除。 */
export async function deleteMasterItem(type: MasterType, id: string): Promise<void> {
  return withMock(
    () => mockDeleteMasterItem(type, id),
    async () => {
      await apiFetch<null>(`/admin/masters/${type}/${id}`, { method: "DELETE" });
    }
  );
}
