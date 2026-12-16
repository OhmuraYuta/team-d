import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { uuidv7 } from "uuidv7";
import { pool, query } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { logOperation } from "@/lib/operation-log";
import { ErrorResponse } from "@/lib/types/auth";
import {
  EmployeeCreateInput,
  EmployeeCreateResponse,
  EmployeeProjectInput,
} from "@/lib/types/employee";
import { EmployeeFormError, parseEmployeeRequest } from "@/lib/api/employee-form";
import {
  commitTempEmployeePhoto,
  discardTempEmployeePhoto,
  saveTempEmployeePhoto,
  validateEmployeePhoto,
} from "@/lib/api/employee-photo";
import { validatePassword } from "@/lib/password";
import { isUuidV7 } from "@/lib/uuid";

const MAX_SELF_PR_LENGTH = 1000;
const MAX_HOBBY_INFO_LENGTH = 500;

function badRequest(message: string) {
  return NextResponse.json<ErrorResponse>(
    { success: false, error: "BAD_REQUEST", message },
    { status: 400 }
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateProjects(projects: unknown): {
  error: string | null;
  normalized: { projectId: string; startDate: string | null; endDate: string | null }[];
} {
  if (!Array.isArray(projects)) {
    return { error: "projectsは配列で指定してください。", normalized: [] };
  }
  const seen = new Set<string>();
  const normalized: { projectId: string; startDate: string | null; endDate: string | null }[] = [];
  for (const item of projects as EmployeeProjectInput[]) {
    if (!isRecord(item)) {
      return { error: "projectsの形式が不正です。", normalized: [] };
    }
    if (!isUuidV7(item.projectId)) {
      return {
        error: "projectsのprojectIdには有効なUUIDv7を指定してください。",
        normalized: [],
      };
    }
    const key = item.projectId.toLowerCase();
    if (seen.has(key)) {
      return {
        error: "projectsに同じprojectIdを重複して指定することはできません。",
        normalized: [],
      };
    }
    seen.add(key);

    const startDate =
      item.startDate === undefined || item.startDate === null ? null : item.startDate;
    const endDate = item.endDate === undefined || item.endDate === null ? null : item.endDate;
    if (
      (startDate !== null && (typeof startDate !== "string" || !isValidDate(startDate))) ||
      (endDate !== null && (typeof endDate !== "string" || !isValidDate(endDate)))
    ) {
      return {
        error: "projectsの日付はYYYY-MM-DD形式で指定してください。",
        normalized: [],
      };
    }
    if (startDate !== null && endDate !== null && startDate > endDate) {
      return {
        error: "projectsのstartDateはendDate以前の日付を指定してください。",
        normalized: [],
      };
    }
    normalized.push({ projectId: item.projectId, startDate, endDate });
  }
  return { error: null, normalized };
}

export async function POST(request: NextRequest) {
  // 1. 管理者認可チェック
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) {
    return authResult.errorResponse;
  }

  // 2. リクエストボディのパース
  let body: EmployeeCreateInput;
  let photo: File | undefined;
  try {
    const parsed = await parseEmployeeRequest(request);
    body = parsed.body as unknown as EmployeeCreateInput;
    photo = parsed.photo;
  } catch (error) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message:
          error instanceof EmployeeFormError ? error.message : "リクエストボディが不正です。",
      },
      { status: 400 }
    );
  }

  const {
    loginId,
    password,
    lastName,
    firstName,
    email,
    role = "EMPLOYEE",
    departmentId = null,
    locationId = null,
    positionId = null,
    seatId = null,
    photoUrl = null,
    selfPR = null,
    hobbyInfo = null,
    skills = [],
    credentials = [],
    experiences = [],
    projects = [],
  } = body;

  // 3. 必須フィールドの検証
  if (!loginId || typeof loginId !== "string" || loginId.trim() === "") {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "社員ID(loginId)は必須です。",
      },
      { status: 400 }
    );
  }

  const passwordError = validatePassword(password, "パスワード");
  if (passwordError) {
    return badRequest(passwordError);
  }

  if (!lastName || typeof lastName !== "string" || lastName.trim() === "") {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "姓(lastName)は必須です。",
      },
      { status: 400 }
    );
  }

  if (!firstName || typeof firstName !== "string" || firstName.trim() === "") {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "名(firstName)は必須です。",
      },
      { status: 400 }
    );
  }

  if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "有効なメールアドレスを入力してください。",
      },
      { status: 400 }
    );
  }

  if (role !== "EMPLOYEE" && role !== "ADMIN") {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "ロールは 'EMPLOYEE' または 'ADMIN' である必要があります。",
      },
      { status: 400 }
    );
  }

  if (photo && "photoUrl" in body) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "photoとphotoUrlは同時に指定できません。",
      },
      { status: 400 }
    );
  }

  if (photo) {
    const photoError = validateEmployeePhoto(photo);
    if (photoError) {
      return NextResponse.json<ErrorResponse>(
        { success: false, error: "BAD_REQUEST", message: photoError },
        { status: 400 }
      );
    }
  }

  const normalizedMasterIds: Record<
    "departmentId" | "locationId" | "positionId" | "seatId",
    string | null
  > = {
    departmentId: null,
    locationId: null,
    positionId: null,
    seatId: null,
  };
  for (const [field, rawValue, label] of [
    ["departmentId", departmentId, "部署ID"],
    ["locationId", locationId, "拠点ID"],
    ["positionId", positionId, "役職ID"],
    ["seatId", seatId, "座席ID"],
  ] as const) {
    if (rawValue === null || rawValue === undefined || rawValue === "") {
      normalizedMasterIds[field] = null;
      continue;
    }
    if (!isUuidV7(rawValue)) {
      return badRequest(`${label}は有効なUUIDv7またはnullで指定してください。`);
    }
    normalizedMasterIds[field] = rawValue;
  }

  for (const [field, values] of [
    ["skills", skills],
    ["credentials", credentials],
    ["experiences", experiences],
  ] as const) {
    if (!Array.isArray(values) || values.some((value) => !isUuidV7(value))) {
      return badRequest(`${field}はUUIDv7文字列の配列で指定してください。`);
    }
  }

  let normalizedSelfPR: string | null = null;
  if (selfPR !== null && selfPR !== undefined) {
    if (typeof selfPR !== "string") {
      return badRequest("selfPRは文字列またはnullで指定してください。");
    }
    const trimmed = selfPR.trim();
    if (trimmed.length > MAX_SELF_PR_LENGTH) {
      return badRequest(`自己PRは${MAX_SELF_PR_LENGTH}文字以内で入力してください。`);
    }
    normalizedSelfPR = trimmed === "" ? null : trimmed;
  }

  let normalizedHobbyInfo: string | null = null;
  if (hobbyInfo !== null && hobbyInfo !== undefined) {
    if (typeof hobbyInfo !== "string") {
      return badRequest("hobbyInfoは文字列またはnullで指定してください。");
    }
    const trimmed = hobbyInfo.trim();
    if (trimmed.length > MAX_HOBBY_INFO_LENGTH) {
      return badRequest(`趣味情報は${MAX_HOBBY_INFO_LENGTH}文字以内で入力してください。`);
    }
    normalizedHobbyInfo = trimmed === "" ? null : trimmed;
  }

  const projectValidation = validateProjects(projects);
  if (projectValidation.error) {
    return badRequest(projectValidation.error);
  }

  try {
    // 4. 重複チェック (login_id, email)
    const duplicateCheck = await query<{ login_id: string; email: string }>(
      `SELECT login_id, email FROM employees WHERE login_id = $1 OR email = $2`,
      [loginId.trim(), email.trim()]
    );

    if (duplicateCheck.rows.length > 0) {
      const existing = duplicateCheck.rows[0];
      if (existing.login_id === loginId.trim()) {
        return NextResponse.json<ErrorResponse>(
          {
            success: false,
            error: "CONFLICT",
            message: "指定された社員ID(loginId)は既に使用されています。",
          },
          { status: 409 }
        );
      }
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "CONFLICT",
          message: "指定されたメールアドレスは既に使用されています。",
        },
        { status: 409 }
      );
    }

    // 座席の重複チェック
    if (normalizedMasterIds.seatId) {
      const seatCheck = await query(`SELECT id FROM employees WHERE seat_id = $1`, [
        normalizedMasterIds.seatId,
      ]);
      if (seatCheck.rows.length > 0) {
        return NextResponse.json<ErrorResponse>(
          {
            success: false,
            error: "CONFLICT",
            message: "指定された座席は既に他の社員に割り当てられています。",
          },
          { status: 409 }
        );
      }
    }

    // 5. DB トランザクション処理
    const newEmployeeId = uuidv7();
    const passwordHash = await bcrypt.hash(password, 10);
    // COMMIT確定まではtmpに書き出し、失敗時はtmpのみ破棄する（新規IDのため上書き破壊はない）。
    const tempPhoto = photo ? await saveTempEmployeePhoto(photo) : null;
    const finalPhotoUrl = tempPhoto
      ? `/uploads/employees/${newEmployeeId}.${tempPhoto.extension}`
      : null;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // 社員基本情報の登録
      await client.query(
        `INSERT INTO employees (
          id, login_id, password_hash, last_name, first_name, email, role,
          department_id, location_id, position_id, seat_id,
          photo_url, self_pr, hobby_info
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11,
          $12, $13, $14
        )`,
        [
          newEmployeeId,
          loginId.trim(),
          passwordHash,
          lastName.trim(),
          firstName.trim(),
          email.trim(),
          role,
          normalizedMasterIds.departmentId,
          normalizedMasterIds.locationId,
          normalizedMasterIds.positionId,
          normalizedMasterIds.seatId,
          finalPhotoUrl || photoUrl || null,
          normalizedSelfPR,
          normalizedHobbyInfo,
        ]
      );

      // スキル情報の登録
      for (const skillId of new Set(skills)) {
        await client.query(
          `INSERT INTO employee_skills (employee_id, skill_id)
           VALUES ($1, $2)
           ON CONFLICT (employee_id, skill_id) DO NOTHING`,
          [newEmployeeId, skillId]
        );
      }

      // 資格情報の登録
      for (const credentialId of new Set(credentials)) {
        await client.query(
          `INSERT INTO employee_credentials (employee_id, credential_id)
           VALUES ($1, $2)
           ON CONFLICT (employee_id, credential_id) DO NOTHING`,
          [newEmployeeId, credentialId]
        );
      }

      // 業務経験の登録
      for (const experienceId of new Set(experiences)) {
        await client.query(
          `INSERT INTO employee_experiences (employee_id, experience_id)
           VALUES ($1, $2)
           ON CONFLICT (employee_id, experience_id) DO NOTHING`,
          [newEmployeeId, experienceId]
        );
      }

      // 過去プロジェクト参画履歴の登録
      for (const project of projectValidation.normalized) {
        await client.query(
          `INSERT INTO employee_projects (employee_id, project_id, start_date, end_date)
           VALUES ($1, $2, $3, $4)`,
          [newEmployeeId, project.projectId, project.startDate, project.endDate]
        );
      }

      await client.query("COMMIT");
    } catch (dbError: unknown) {
      await client.query("ROLLBACK");
      await discardTempEmployeePhoto(tempPhoto?.tempPath);

      // 外部キー制約違反 (23503)
      if (
        typeof dbError === "object" &&
        dbError !== null &&
        "code" in dbError &&
        (dbError as { code: string }).code === "23503"
      ) {
        return NextResponse.json<ErrorResponse>(
          {
            success: false,
            error: "BAD_REQUEST",
            message:
              "指定された部署、拠点、役職、座席、スキル、資格、業務経験、または過去プロジェクトが存在しません。",
          },
          { status: 400 }
        );
      }

      throw dbError;
    } finally {
      client.release();
    }

    if (tempPhoto) {
      try {
        await commitTempEmployeePhoto(tempPhoto.tempPath, newEmployeeId, tempPhoto.extension);
      } catch (commitError) {
        console.error("Employee photo commit error:", commitError);
        return NextResponse.json<ErrorResponse>(
          {
            success: false,
            error: "INTERNAL_SERVER_ERROR",
            message: "顔写真の保存に失敗しました。",
          },
          { status: 500 }
        );
      }
    }

    logOperation(request, {
      action: "ADMIN_EMPLOYEE_CREATE",
      result: "SUCCESS",
      status: 201,
      actor: {
        id: authResult.user.id,
        loginId: authResult.user.login_id,
        role: authResult.user.role,
      },
      targetType: "employee",
      targetId: newEmployeeId,
      metadata: {
        employeeLoginId: loginId.trim(),
        role,
      },
    });

    return NextResponse.json<EmployeeCreateResponse>(
      {
        success: true,
        id: newEmployeeId,
        message: "社員を登録しました。",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Employee registration error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "サーバー内部エラーが発生しました。",
      },
      { status: 500 }
    );
  }
}
