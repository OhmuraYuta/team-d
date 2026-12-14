// モックAPIの応答ロジック。data.ts のデータから仕様書のレスポンス形を組み立てる。
// 実APIが揃うまでのフロント開発用。副作用（送信・ロック解除等）はメモリ上のみ。

import { uuidv7 } from "uuidv7";
import type {
  AdminChangePasswordInput,
  AdminEmployeeDetail,
  AdminEmployeeRow,
  AdminMasterMutationResponse,
  AuthUser,
  ChangeMyPasswordInput,
  EmployeeDetail,
  EmployeeInput,
  EmployeeSearchParams,
  EmployeeSearchResult,
  EmployeeSummary,
  ErrorResponse,
  FloorMapSeat,
  LoginRequest,
  LoginSuccessResponse,
  MasterItem,
  MasterType,
  MaxFailedAttemptsResponse,
  MyProfileUpdateInput,
  MyProfileUpdateResponse,
  PasswordChangeResponse,
  SendMessageRequest,
  SendMessageResponse,
  ThankYouMessage,
  UnlockUserResponse,
  UpdateMaxFailedAttemptsResponse,
} from "@/lib/types";
import { getMasterConfig, MASTER_NAME_MAX_LENGTH } from "@/lib/masters";
import { THANK_YOU_MESSAGE_MAX_LENGTH } from "@/lib/messages";
import { validateNewPassword } from "@/lib/password";
import { ApiError } from "../client";
import {
  credentialById,
  departmentById,
  experienceById,
  locationById,
  mockCredentials,
  mockDepartments,
  mockEmployees,
  mockExperiences,
  mockLocations,
  mockPositions,
  mockProjects,
  mockSeats,
  mockSkills,
  positionById,
  projectById,
  seatById,
  skillById,
  type MockEmployee,
} from "./data";
import { fullName } from "@/lib/utils";

function resolveSortedNames(ids: string[], map: Map<string, MasterItem>): string[] {
  return ids
    .map((id) => map.get(id)?.name)
    .filter((name): name is string => Boolean(name))
    .sort((a, b) => a.localeCompare(b));
}

function sortMasters(items: MasterItem[]): MasterItem[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

// ---- レスポンスビルダー ----
function toSummary(e: MockEmployee): EmployeeSummary {
  return {
    id: e.id,
    employeeId: e.employeeId,
    lastName: e.lastName,
    firstName: e.firstName,
    department: e.departmentId ? (departmentById.get(e.departmentId)?.name ?? null) : null,
    location: e.locationId ? (locationById.get(e.locationId)?.name ?? null) : null,
    position: e.positionId ? (positionById.get(e.positionId)?.name ?? null) : null,
    email: e.email,
    photoUrl: e.photoUrl,
    skills: resolveSortedNames(e.skillIds, skillById),
    credentials: resolveSortedNames(e.credentialIds, credentialById),
  };
}

function toDetail(e: MockEmployee): EmployeeDetail {
  const seat = e.seatId ? seatById.get(e.seatId) : undefined;
  const projects = e.projects
    .map((p) => {
      const master = projectById.get(p.projectId);
      if (!master) return null;
      return {
        id: master.id,
        name: master.name,
        startDate: p.startDate,
        endDate: p.endDate,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => {
      if (a.startDate && b.startDate && a.startDate !== b.startDate) {
        return a.startDate < b.startDate ? 1 : -1;
      }
      if (a.startDate && !b.startDate) return -1;
      if (!a.startDate && b.startDate) return 1;
      return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    })
    .map(({ name, startDate, endDate }) => ({ name, startDate, endDate }));

  return {
    ...toSummary(e),
    skills: resolveSortedNames(e.skillIds, skillById),
    credentials: resolveSortedNames(e.credentialIds, credentialById),
    experiences: resolveSortedNames(e.experienceIds, experienceById),
    projects,
    selfPR: e.selfPR,
    hobbyInfo: e.hobbyInfo,
    seat: seat
      ? {
          id: seat.id,
          locationId: seat.locationId,
          seatCode: seat.seatCode,
          floor: seat.floor,
          x: seat.x,
          y: seat.y,
        }
      : null,
    isLocked: e.isLocked,
    failedAttempts: e.failedAttempts,
    lockedAt: e.lockedAt ?? null,
  };
}

function toAdminRow(e: MockEmployee): AdminEmployeeRow {
  return { ...toSummary(e), role: e.role, isLocked: e.isLocked, failedAttempts: e.failedAttempts };
}

function toAuthUser(e: MockEmployee): AuthUser {
  return {
    id: e.id,
    employeeId: e.employeeId,
    lastName: e.lastName,
    firstName: e.firstName,
    role: e.role,
  };
}

// ---- メッセージ（メモリ上に保持。送信で追記される） ----
function seedMessages(): ThankYouMessage[] {
  const [ohmura, aoki, sato, tanaka] = mockEmployees;
  const pairs: Array<[MockEmployee, MockEmployee, string, string]> = [
    [
      aoki,
      ohmura,
      "プロジェクトのサポートありがとうございました！助かりました。",
      "2026-06-29T17:00:00Z",
    ],
    [
      sato,
      aoki,
      // 長いメッセージの例（枠に収まらないときに横に流れる表示の確認用）
      "急な依頼に対応いただき感謝です。週末の展示会に向けたデモ環境の準備まで手伝っていただき、本当に助かりました。次は私がサポートします！",
      "2026-06-29T12:30:00Z",
    ],
    [tanaka, sato, "資料作成ありがとうございました。", "2026-06-28T09:15:00Z"],
    [ohmura, tanaka, "ライン改善の提案、とても参考になりました。", "2026-06-27T18:45:00Z"],
    [aoki, sato, "レビューありがとうございました！", "2026-06-27T10:00:00Z"],
  ];
  return pairs.map(([sender, receiver, content, createdAt]) => ({
    id: uuidv7(),
    senderId: sender.id,
    senderName: fullName(sender.lastName, sender.firstName),
    receiverId: receiver.id,
    receiverName: fullName(receiver.lastName, receiver.firstName),
    content,
    createdAt,
  }));
}

const messages: ThankYouMessage[] = seedMessages();

// ---- 認証 ----
export function mockLogin(req: LoginRequest): LoginSuccessResponse | ErrorResponse {
  const emp = mockEmployees.find((e) => e.employeeId === req.employeeId);
  if (emp?.isLocked) {
    return {
      success: false,
      error: "ACCOUNT_LOCKED",
      message: "アカウントがロックされています。管理者に問い合わせてください。",
    };
  }
  if (!emp || emp.password !== req.password) {
    return {
      success: false,
      error: "INVALID_CREDENTIALS",
      message: "社員IDまたはパスワードが正しくありません。",
    };
  }
  return { success: true, user: toAuthUser(emp) };
}

export function mockChangeMyPassword(
  userId: string,
  input: ChangeMyPasswordInput
): PasswordChangeResponse {
  const emp = mockEmployees.find((e) => e.id === userId);
  if (!emp) {
    throw new ApiError(401, {
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    });
  }
  if (emp.isLocked) {
    throw new ApiError(403, {
      success: false,
      error: "ACCOUNT_LOCKED",
      message: "アカウントがロックされています。管理者に問い合わせてください。",
    });
  }
  if (!input.currentPassword) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: "現在のパスワードを入力してください。",
    });
  }
  const passwordError = validateNewPassword(input.newPassword);
  if (passwordError) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: passwordError,
    });
  }
  if (emp.password !== input.currentPassword) {
    throw new ApiError(400, {
      success: false,
      error: "INVALID_CURRENT_PASSWORD",
      message: "現在のパスワードが正しくありません。",
    });
  }
  if (input.currentPassword === input.newPassword) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: "新しいパスワードは現在のパスワードと異なるものを指定してください。",
    });
  }
  emp.password = input.newPassword;
  return { success: true, message: "パスワードを変更しました。" };
}

// ---- 社員検索・詳細 ----
export function mockSearchEmployees(params: EmployeeSearchParams): EmployeeSearchResult {
  const includes = (v: string | null, q?: string) =>
    !q || (v ?? "").toLowerCase().includes(q.toLowerCase());

  const results = mockEmployees
    .filter((e) => {
      if (params.employeeId && e.employeeId !== params.employeeId) return false;
      if (params.departmentId && e.departmentId !== params.departmentId) return false;
      if (params.locationId && e.locationId !== params.locationId) return false;
      if (params.positionId && e.positionId !== params.positionId) return false;
      if (!includes(e.lastName, params.lastName)) return false;
      if (!includes(e.firstName, params.firstName)) return false;
      if (params.skill?.length && !params.skill.every((id) => e.skillIds.includes(id))) {
        return false;
      }
      if (
        params.credential?.length &&
        !params.credential.every((id) => e.credentialIds.includes(id))
      ) {
        return false;
      }
      if (
        params.experience?.length &&
        !params.experience.every((id) => e.experienceIds.includes(id))
      ) {
        return false;
      }
      if (
        params.project?.length &&
        !params.project.every((id) => e.projects.some((p) => p.projectId === id))
      ) {
        return false;
      }
      if (!includes(e.hobbyInfo, params.hobby)) return false;
      if (!includes(e.email, params.email)) return false;
      return true;
    })
    .map(toSummary);

  // ページネーション（AI_SPECIFICATION.md 4.2 の page / perPage）
  const totalCount = results.length;
  const perPage = params.perPage ?? 20;
  const page = Math.max(1, params.page ?? 1);
  const start = (page - 1) * perPage;
  return {
    totalCount,
    page,
    perPage,
    totalPages: Math.ceil(totalCount / perPage),
    results: results.slice(start, start + perPage),
  };
}

export function mockGetEmployee(id: string): EmployeeDetail | null {
  const emp = mockEmployees.find((e) => e.id === id);
  return emp ? toDetail(emp) : null;
}

export function mockUpdateMyProfile(
  userId: string,
  input: MyProfileUpdateInput
): MyProfileUpdateResponse {
  const emp = mockEmployees.find((e) => e.id === userId);
  if (!emp) {
    throw new Error("該当社員が見つかりません。");
  }
  if (input.selfPR !== undefined) {
    const trimmed = typeof input.selfPR === "string" ? input.selfPR.trim() : "";
    emp.selfPR = trimmed === "" ? null : trimmed;
  }
  if (input.hobbyInfo !== undefined) {
    const trimmed = typeof input.hobbyInfo === "string" ? input.hobbyInfo.trim() : "";
    emp.hobbyInfo = trimmed === "" ? null : trimmed;
  }
  return {
    success: true,
    selfPR: emp.selfPR ?? "",
    hobbyInfo: emp.hobbyInfo ?? "",
    message: "プロフィールを更新しました。",
  };
}

// ---- メッセージ ----
export function mockGetLatestMessages(): ThankYouMessage[] {
  return [...messages].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 5);
}

export function mockSendMessage(senderId: string, req: SendMessageRequest): SendMessageResponse {
  if (senderId && req.receiverId.toLowerCase() === senderId.toLowerCase()) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: "自分自身にありがとうメッセージを送信することはできません。",
    });
  }
  const trimmedContent = req.content.trim();
  if (trimmedContent.length === 0) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: "contentは必須です。",
    });
  }
  if (trimmedContent.length > THANK_YOU_MESSAGE_MAX_LENGTH) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: `contentは${THANK_YOU_MESSAGE_MAX_LENGTH}文字以内で入力してください。`,
    });
  }
  const sender = mockEmployees.find((e) => e.id === senderId);
  const receiver = mockEmployees.find((e) => e.id === req.receiverId);
  const message: ThankYouMessage = {
    id: uuidv7(),
    senderId,
    senderName: sender ? fullName(sender.lastName, sender.firstName) : "不明",
    receiverId: req.receiverId,
    receiverName: receiver ? fullName(receiver.lastName, receiver.firstName) : "不明",
    content: trimmedContent,
    createdAt: new Date().toISOString(),
  };
  messages.push(message);
  return { success: true, messageId: message.id };
}

// ---- マスタ ----
export function mockGetDepartments(): MasterItem[] {
  return sortMasters(mockDepartments);
}
export function mockGetLocations(): MasterItem[] {
  return sortMasters(mockLocations);
}
export function mockGetPositions(): MasterItem[] {
  return sortMasters(mockPositions);
}
export function mockGetSkills(): MasterItem[] {
  return sortMasters(mockSkills);
}
export function mockGetCredentials(): MasterItem[] {
  return sortMasters(mockCredentials);
}
export function mockGetExperiences(): MasterItem[] {
  return sortMasters(mockExperiences);
}
export function mockGetProjects(): MasterItem[] {
  return sortMasters(mockProjects);
}

// ---- 座席 ----
export function mockGetSeats(locationId?: string, floor?: string): FloorMapSeat[] {
  return mockSeats
    .filter((s) => (!locationId || s.locationId === locationId) && (!floor || s.floor === floor))
    .map((seat) => {
      const employee = mockEmployees.find((candidate) => candidate.seatId === seat.id);
      return {
        ...seat,
        employee: employee
          ? {
              id: employee.id,
              employeeId: employee.employeeId,
              lastName: employee.lastName,
              firstName: employee.firstName,
            }
          : null,
      };
    });
}

// ---- 管理者機能 ----
export function mockGetAdminEmployees(): AdminEmployeeRow[] {
  return mockEmployees.map(toAdminRow);
}

let mockMaxFailedAttempts = 5;

export function mockUnlockUser(id: string): UnlockUserResponse {
  const emp = mockEmployees.find((e) => e.id === id);
  if (!emp) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: "指定された社員が見つかりません。",
    });
  }
  emp.isLocked = false;
  emp.failedAttempts = 0;
  emp.lockedAt = null;
  return { success: true, message: "アカウントロックを解除しました。" };
}

export function mockGetMaxFailedAttempts(): MaxFailedAttemptsResponse {
  return { maxFailedAttempts: mockMaxFailedAttempts };
}

export function mockUpdateMaxFailedAttempts(
  maxFailedAttempts: number
): UpdateMaxFailedAttemptsResponse {
  if (
    typeof maxFailedAttempts !== "number" ||
    !Number.isSafeInteger(maxFailedAttempts) ||
    maxFailedAttempts < 1
  ) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: "maxFailedAttemptsには1以上の整数を指定してください。",
    });
  }
  mockMaxFailedAttempts = maxFailedAttempts;
  return {
    success: true,
    maxFailedAttempts,
    message: "ログイン失敗許容回数を変更しました。",
  };
}

export function mockAdminChangePassword(
  id: string,
  input: AdminChangePasswordInput
): PasswordChangeResponse {
  const passwordError = validateNewPassword(input.newPassword);
  if (passwordError) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: passwordError,
    });
  }
  const emp = mockEmployees.find((e) => e.id === id);
  if (!emp) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: "指定された社員が見つかりません。",
    });
  }
  emp.password = input.newPassword;
  return { success: true, message: "パスワードを変更しました。" };
}

function getMockMasterStore(type: MasterType): {
  list: MasterItem[];
  map: Map<string, MasterItem>;
} {
  switch (type) {
    case "departments":
      return { list: mockDepartments, map: departmentById };
    case "locations":
      return { list: mockLocations, map: locationById };
    case "positions":
      return { list: mockPositions, map: positionById };
    case "skills":
      return { list: mockSkills, map: skillById };
    case "credentials":
      return { list: mockCredentials, map: credentialById };
    case "experiences":
      return { list: mockExperiences, map: experienceById };
    case "projects":
      return { list: mockProjects, map: projectById };
  }
}

function isMockMasterReferenced(type: MasterType, id: string): string[] {
  const usedBy: string[] = [];
  switch (type) {
    case "departments":
      if (mockEmployees.some((e) => e.departmentId === id)) usedBy.push("社員");
      break;
    case "locations":
      if (mockEmployees.some((e) => e.locationId === id)) usedBy.push("社員");
      if (mockSeats.some((s) => s.locationId === id)) usedBy.push("座席");
      break;
    case "positions":
      if (mockEmployees.some((e) => e.positionId === id)) usedBy.push("社員");
      break;
    case "skills":
      if (mockEmployees.some((e) => e.skillIds.includes(id))) usedBy.push("社員");
      break;
    case "credentials":
      if (mockEmployees.some((e) => e.credentialIds.includes(id))) usedBy.push("社員");
      break;
    case "experiences":
      if (mockEmployees.some((e) => e.experienceIds.includes(id))) usedBy.push("社員");
      break;
    case "projects":
      if (mockEmployees.some((e) => e.projects.some((p) => p.projectId === id)))
        usedBy.push("社員");
      break;
  }
  return usedBy;
}

export function mockCreateMasterItem(
  type: MasterType,
  rawName: string
): AdminMasterMutationResponse {
  const config = getMasterConfig(type)!;
  const name = rawName.trim();
  if (!name) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: `${config.label}名を入力してください。`,
    });
  }
  if (name.length > MASTER_NAME_MAX_LENGTH) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: `${config.label}名は${MASTER_NAME_MAX_LENGTH}文字以内で入力してください。`,
    });
  }
  const { list, map } = getMockMasterStore(type);
  if (list.some((item) => item.name === name)) {
    throw new ApiError(409, {
      success: false,
      error: "CONFLICT",
      message: `同じ名称の${config.label}が既に登録されています。`,
    });
  }
  const item: MasterItem = { id: uuidv7(), name };
  list.push(item);
  map.set(item.id, item);
  return { success: true, item, message: `${config.label}を登録しました。` };
}

export function mockUpdateMasterItem(
  type: MasterType,
  id: string,
  rawName: string
): AdminMasterMutationResponse {
  const config = getMasterConfig(type)!;
  const name = rawName.trim();
  if (!name) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: `${config.label}名を入力してください。`,
    });
  }
  if (name.length > MASTER_NAME_MAX_LENGTH) {
    throw new ApiError(400, {
      success: false,
      error: "BAD_REQUEST",
      message: `${config.label}名は${MASTER_NAME_MAX_LENGTH}文字以内で入力してください。`,
    });
  }
  const { list, map } = getMockMasterStore(type);
  const target = map.get(id);
  if (!target) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: `指定された${config.label}が見つかりません。`,
    });
  }
  if (list.some((item) => item.id !== id && item.name === name)) {
    throw new ApiError(409, {
      success: false,
      error: "CONFLICT",
      message: `同じ名称の${config.label}が既に登録されています。`,
    });
  }
  target.name = name;
  return { success: true, item: { ...target }, message: `${config.label}を更新しました。` };
}

export function mockDeleteMasterItem(type: MasterType, id: string): void {
  const config = getMasterConfig(type)!;
  const { list, map } = getMockMasterStore(type);
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: `指定された${config.label}が見つかりません。`,
    });
  }
  const usedBy = isMockMasterReferenced(type, id);
  if (usedBy.length > 0) {
    throw new ApiError(409, {
      success: false,
      error: "CONFLICT",
      message: `この${config.label}は${usedBy.join("・")}に使用されているため削除できません。`,
    });
  }
  list.splice(index, 1);
  map.delete(id);
}

export function mockCreateEmployee(input: EmployeeInput): { id: string } {
  const loginId = input.loginId.trim();
  const email = input.email.trim();
  if (mockEmployees.some((e) => e.employeeId === loginId)) {
    throw new ApiError(409, {
      success: false,
      error: "CONFLICT",
      message: "指定された社員ID(loginId)は既に使用されています。",
    });
  }
  if (mockEmployees.some((e) => e.email === email)) {
    throw new ApiError(409, {
      success: false,
      error: "CONFLICT",
      message: "指定されたメールアドレスは既に使用されています。",
    });
  }
  if (input.seatId && mockEmployees.some((e) => e.seatId === input.seatId)) {
    throw new ApiError(409, {
      success: false,
      error: "CONFLICT",
      message: "指定された座席は既に他の社員に割り当てられています。",
    });
  }

  const id = uuidv7();
  const photoUrl =
    input.photo && typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(input.photo)
      : (input.photoUrl ?? null);

  mockEmployees.push({
    id,
    employeeId: loginId,
    password: input.password ?? "",
    lastName: input.lastName.trim(),
    firstName: input.firstName.trim(),
    email,
    role: input.role,
    isLocked: false,
    failedAttempts: 0,
    departmentId: input.departmentId || null,
    locationId: input.locationId || null,
    positionId: input.positionId || null,
    seatId: input.seatId || null,
    photoUrl,
    selfPR: input.selfPR?.trim() || null,
    hobbyInfo: input.hobbyInfo?.trim() || null,
    skillIds: [...new Set(input.skills ?? [])],
    credentialIds: [...new Set(input.credentials ?? [])],
    experienceIds: [...new Set(input.experiences ?? [])],
    projects: (input.projects ?? []).map((p) => ({
      projectId: p.projectId,
      startDate: p.startDate ?? null,
      endDate: p.endDate ?? null,
    })),
  });
  return { id };
}

export function mockGetAdminEmployee(id: string): AdminEmployeeDetail {
  const emp = mockEmployees.find((e) => e.id === id);
  if (!emp) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: "指定された社員が見つかりません。",
    });
  }
  return {
    id: emp.id,
    loginId: emp.employeeId,
    lastName: emp.lastName,
    firstName: emp.firstName,
    email: emp.email,
    role: emp.role,
    departmentId: emp.departmentId,
    locationId: emp.locationId,
    positionId: emp.positionId,
    seatId: emp.seatId,
    photoUrl: emp.photoUrl,
    selfPR: emp.selfPR,
    hobbyInfo: emp.hobbyInfo,
    skills: [...emp.skillIds],
    credentials: [...emp.credentialIds],
    experiences: [...emp.experienceIds],
    projects: emp.projects.map((p) => ({
      projectId: p.projectId,
      startDate: p.startDate,
      endDate: p.endDate,
    })),
  };
}

export function mockUpdateEmployee(
  id: string,
  input: Partial<EmployeeInput>
): { success: boolean } {
  const emp = mockEmployees.find((e) => e.id === id);
  if (!emp) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: "指定された社員が見つかりません。",
    });
  }
  if (input.email !== undefined) {
    const email = input.email.trim();
    if (mockEmployees.some((e) => e.id !== id && e.email === email)) {
      throw new ApiError(409, {
        success: false,
        error: "CONFLICT",
        message: "指定されたメールアドレスは既に使用されています。",
      });
    }
    emp.email = email;
  }
  if (input.seatId !== undefined) {
    const seatId = input.seatId || null;
    if (seatId && mockEmployees.some((e) => e.id !== id && e.seatId === seatId)) {
      throw new ApiError(409, {
        success: false,
        error: "CONFLICT",
        message: "指定された座席は既に他の社員に割り当てられています。",
      });
    }
    emp.seatId = seatId;
  }
  if (input.lastName !== undefined) emp.lastName = input.lastName.trim();
  if (input.firstName !== undefined) emp.firstName = input.firstName.trim();
  if (input.role !== undefined) emp.role = input.role;
  if (input.departmentId !== undefined) emp.departmentId = input.departmentId || null;
  if (input.locationId !== undefined) emp.locationId = input.locationId || null;
  if (input.positionId !== undefined) emp.positionId = input.positionId || null;
  if (input.selfPR !== undefined) emp.selfPR = input.selfPR?.trim() || null;
  if (input.hobbyInfo !== undefined) emp.hobbyInfo = input.hobbyInfo?.trim() || null;
  if (input.photo && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    emp.photoUrl = URL.createObjectURL(input.photo);
  } else if (input.photoUrl !== undefined) {
    emp.photoUrl = input.photoUrl?.trim() || null;
  }
  if (input.skills !== undefined) emp.skillIds = [...new Set(input.skills)];
  if (input.credentials !== undefined) emp.credentialIds = [...new Set(input.credentials)];
  if (input.experiences !== undefined) emp.experienceIds = [...new Set(input.experiences)];
  if (input.projects !== undefined) {
    emp.projects = input.projects.map((p) => ({
      projectId: p.projectId,
      startDate: p.startDate ?? null,
      endDate: p.endDate ?? null,
    }));
  }
  return { success: true };
}

export function mockDeleteEmployee(id: string): void {
  const index = mockEmployees.findIndex((e) => e.id === id);
  if (index === -1) {
    throw new ApiError(404, {
      success: false,
      error: "NOT_FOUND",
      message: "指定された社員が見つかりません。",
    });
  }
  mockEmployees.splice(index, 1);
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].senderId === id || messages[i].receiverId === id) {
      messages.splice(i, 1);
    }
  }
}
