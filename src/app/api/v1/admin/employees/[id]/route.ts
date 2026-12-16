import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { requireAdmin } from "@/lib/auth";
import { pool, query } from "@/lib/db";
import { logOperation } from "@/lib/operation-log";
import { ErrorResponse, Role } from "@/lib/types/auth";
import { EmployeeProjectInput } from "@/lib/types/employee";
import { EmployeeFormError, parseEmployeeRequest } from "@/lib/api/employee-form";
import {
  commitTempEmployeePhoto,
  discardTempEmployeePhoto,
  removeEmployeePhoto,
  saveTempEmployeePhoto,
  validateEmployeePhoto,
} from "@/lib/api/employee-photo";
import { isUuidV7 } from "@/lib/uuid";

type EmployeeUpdateInput = {
  lastName?: string;
  firstName?: string;
  email?: string;
  role?: "EMPLOYEE" | "ADMIN";
  departmentId?: string | null;
  locationId?: string | null;
  positionId?: string | null;
  seatId?: string | null;
  photoUrl?: string | null;
  selfPR?: string | null;
  hobbyInfo?: string | null;
  skills?: string[];
  credentials?: string[];
  experiences?: string[];
  projects?: EmployeeProjectInput[];
};

type EmployeeColumn =
  | "last_name"
  | "first_name"
  | "email"
  | "role"
  | "department_id"
  | "location_id"
  | "position_id"
  | "seat_id"
  | "photo_url"
  | "self_pr"
  | "hobby_info";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_SELF_PR_LENGTH = 1000;
const MAX_HOBBY_INFO_LENGTH = 500;
const allowedFields = new Set([
  "lastName",
  "firstName",
  "email",
  "role",
  "departmentId",
  "locationId",
  "positionId",
  "seatId",
  "photoUrl",
  "selfPR",
  "hobbyInfo",
  "skills",
  "credentials",
  "experiences",
  "projects",
]);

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

function isDatabaseError(error: unknown): error is { code: string } {
  return typeof error === "object" && error !== null && "code" in error;
}

interface AdminEmployeeDetailRow extends QueryResultRow {
  id: string;
  login_id: string;
  last_name: string;
  first_name: string;
  email: string;
  role: Role;
  department_id: string | null;
  location_id: string | null;
  position_id: string | null;
  seat_id: string | null;
  photo_url: string | null;
  self_pr: string | null;
  hobby_info: string | null;
  skills: string[];
  credentials: string[];
  experiences: string[];
  projects: Array<{ projectId: string; startDate: string | null; endDate: string | null }>;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await params;
  if (!isUuidV7(id)) {
    return badRequest("社員IDは有効なUUIDv7で指定してください。");
  }

  try {
    const result = await query<AdminEmployeeDetailRow>(
      `SELECT
        e.id,
        e.login_id,
        e.last_name,
        e.first_name,
        e.email,
        e.role,
        e.department_id,
        e.location_id,
        e.position_id,
        e.seat_id,
        e.photo_url,
        e.self_pr,
        e.hobby_info,
        COALESCE((
          SELECT json_agg(es.skill_id ORDER BY s.name, s.id)
          FROM employee_skills es
          JOIN skills s ON s.id = es.skill_id
          WHERE es.employee_id = e.id
        ), '[]'::json) AS skills,
        COALESCE((
          SELECT json_agg(ec.credential_id ORDER BY c.name, c.id)
          FROM employee_credentials ec
          JOIN credentials c ON c.id = ec.credential_id
          WHERE ec.employee_id = e.id
        ), '[]'::json) AS credentials,
        COALESCE((
          SELECT json_agg(ee.experience_id ORDER BY ex.name, ex.id)
          FROM employee_experiences ee
          JOIN experiences ex ON ex.id = ee.experience_id
          WHERE ee.employee_id = e.id
        ), '[]'::json) AS experiences,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'projectId', ep.project_id,
              'startDate', TO_CHAR(ep.start_date, 'YYYY-MM-DD'),
              'endDate', TO_CHAR(ep.end_date, 'YYYY-MM-DD')
            )
            ORDER BY ep.start_date DESC NULLS LAST, pr.name, pr.id
          )
          FROM employee_projects ep
          JOIN projects pr ON pr.id = ep.project_id
          WHERE ep.employee_id = e.id
        ), '[]'::json) AS projects
      FROM employees e
      WHERE e.id = $1`,
      [id]
    );

    const employee = result.rows[0];
    if (!employee) {
      return NextResponse.json<ErrorResponse>(
        { success: false, error: "NOT_FOUND", message: "指定された社員が見つかりません。" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      id: employee.id,
      loginId: employee.login_id,
      lastName: employee.last_name,
      firstName: employee.first_name,
      email: employee.email,
      role: employee.role,
      departmentId: employee.department_id,
      locationId: employee.location_id,
      positionId: employee.position_id,
      seatId: employee.seat_id,
      photoUrl: employee.photo_url,
      selfPR: employee.self_pr,
      hobbyInfo: employee.hobby_info,
      skills: employee.skills,
      credentials: employee.credentials,
      experiences: employee.experiences,
      projects: employee.projects,
    });
  } catch (error) {
    console.error("Admin employee detail error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "社員情報の取得に失敗しました。",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await params;
  if (!isUuidV7(id)) {
    return badRequest("社員IDは有効なUUIDv7で指定してください。");
  }

  let rawBody: unknown;
  let photo: File | undefined;
  try {
    const parsed = await parseEmployeeRequest(request);
    rawBody = parsed.body;
    photo = parsed.photo;
  } catch (error) {
    return badRequest(
      error instanceof EmployeeFormError ? error.message : "リクエストボディが不正です。"
    );
  }

  if (!isRecord(rawBody))
    return badRequest("リクエストボディはJSONオブジェクトで指定してください。");

  const unknownFields = Object.keys(rawBody).filter((field) => !allowedFields.has(field));
  if (unknownFields.length > 0) {
    return badRequest(`更新できない項目が含まれています: ${unknownFields.join(", ")}`);
  }
  if (Object.keys(rawBody).length === 0 && !photo)
    return badRequest("更新する項目を1つ以上指定してください。");

  const body = rawBody as EmployeeUpdateInput;
  const has = (key: keyof EmployeeUpdateInput) => Object.hasOwn(rawBody, key);

  if (photo && has("photoUrl")) {
    return badRequest("photoとphotoUrlは同時に指定できません。");
  }

  if (photo) {
    const photoError = validateEmployeePhoto(photo);
    if (photoError) return badRequest(photoError);
  }

  const updates: { column: EmployeeColumn; value: string | null }[] = [];
  let previousPhotoUrl: string | null = null;

  const requiredTextFields = [
    ["lastName", "last_name", "姓(lastName)"],
    ["firstName", "first_name", "名(firstName)"],
  ] as const;
  for (const [field, column, label] of requiredTextFields) {
    if (!has(field)) continue;
    const value = body[field];
    if (typeof value !== "string" || value.trim() === "") {
      return badRequest(`${label}は空でない文字列で指定してください。`);
    }
    updates.push({ column, value: value.trim() });
  }

  if (has("email")) {
    if (typeof body.email !== "string" || !emailPattern.test(body.email.trim())) {
      return badRequest("有効なメールアドレスを入力してください。");
    }
    updates.push({ column: "email", value: body.email.trim() });
  }

  if (has("role")) {
    if (body.role !== "EMPLOYEE" && body.role !== "ADMIN") {
      return badRequest("ロールは 'EMPLOYEE' または 'ADMIN' である必要があります。");
    }
    updates.push({ column: "role", value: body.role });
  }

  const uuidFields = [
    ["departmentId", "department_id", "部署ID"],
    ["locationId", "location_id", "拠点ID"],
    ["positionId", "position_id", "役職ID"],
    ["seatId", "seat_id", "座席ID"],
  ] as const;
  for (const [field, column, label] of uuidFields) {
    if (!has(field)) continue;
    const value = body[field];
    // FormDataではnull解除を空文字で表現する（欠落=変更なし、空文字=nullへ解除）。
    if (value === "" || value === null) {
      updates.push({ column, value: null });
      continue;
    }
    if (!isUuidV7(value)) {
      return badRequest(`${label}は有効なUUIDv7またはnullで指定してください。`);
    }
    updates.push({ column, value });
  }

  const nullableTextFields = [
    ["photoUrl", "photo_url", null, null],
    ["selfPR", "self_pr", "自己PR", MAX_SELF_PR_LENGTH],
    ["hobbyInfo", "hobby_info", "趣味情報", MAX_HOBBY_INFO_LENGTH],
  ] as const;
  for (const [field, column, label, maxLength] of nullableTextFields) {
    if (!has(field)) continue;
    // photoファイル併用時はphotoUrl側を積まない（二重SET防止。上で400済みのため到達しないが防御）。
    if (field === "photoUrl" && photo) continue;
    const value = body[field];
    if (value !== null && typeof value !== "string") {
      return badRequest(`${field}は文字列またはnullで指定してください。`);
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (maxLength !== null && trimmed.length > maxLength) {
        return badRequest(`${label}は${maxLength}文字以内で入力してください。`);
      }
      updates.push({ column, value: trimmed || null });
    } else {
      updates.push({ column, value: null });
    }
  }

  for (const field of ["skills", "credentials", "experiences"] as const) {
    if (!has(field)) continue;
    const values = body[field];
    if (!Array.isArray(values) || values.some((value) => !isUuidV7(value))) {
      return badRequest(`${field}はUUIDv7文字列の配列で指定してください。`);
    }
  }

  let normalizedProjects:
    { projectId: string; startDate: string | null; endDate: string | null }[] | null = null;
  if (has("projects")) {
    if (!Array.isArray(body.projects)) {
      return badRequest("projectsは配列で指定してください。");
    }
    const seenProjectIds = new Set<string>();
    normalizedProjects = [];
    for (const project of body.projects) {
      if (!isRecord(project)) {
        return badRequest("projectsの形式が不正です。");
      }
      if (!isUuidV7(project.projectId)) {
        return badRequest("projectsのprojectIdには有効なUUIDv7を指定してください。");
      }
      const key = project.projectId.toLowerCase();
      if (seenProjectIds.has(key)) {
        return badRequest("projectsに同じprojectIdを重複して指定することはできません。");
      }
      seenProjectIds.add(key);

      const startDate =
        project.startDate === undefined || project.startDate === null ? null : project.startDate;
      const endDate =
        project.endDate === undefined || project.endDate === null ? null : project.endDate;
      if (
        (startDate !== null && (typeof startDate !== "string" || !isValidDate(startDate))) ||
        (endDate !== null && (typeof endDate !== "string" || !isValidDate(endDate)))
      ) {
        return badRequest("projectsの日付はYYYY-MM-DD形式で指定してください。");
      }
      if (startDate !== null && endDate !== null && startDate > endDate) {
        return badRequest("projectsのstartDateはendDate以前の日付を指定してください。");
      }
      normalizedProjects.push({ projectId: project.projectId, startDate, endDate });
    }
  }

  // 既存写真の破壊を避けるため、ファイルはtmpに書き、COMMIT確定後に本番へrenameする。
  // seatIdの空文字は解除(null)とみなす。
  const seatIdForCheck =
    has("seatId") && body.seatId !== null && body.seatId !== "" ? body.seatId : null;

  const client = await pool.connect();
  let tempPhoto: { tempPath: string; extension: string } | null = null;
  let finalPhotoUrl: string | null = null;
  try {
    if (photo) {
      try {
        tempPhoto = await saveTempEmployeePhoto(photo);
      } catch {
        return NextResponse.json<ErrorResponse>(
          {
            success: false,
            error: "INTERNAL_SERVER_ERROR",
            message: "顔写真の保存に失敗しました。",
          },
          { status: 500 }
        );
      }
      finalPhotoUrl = `/uploads/employees/${id}.${tempPhoto.extension}`;
      updates.push({ column: "photo_url", value: finalPhotoUrl });
    }

    await client.query("BEGIN");

    const employee = await client.query(
      "SELECT id, photo_url FROM employees WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (employee.rowCount === 0) {
      await client.query("ROLLBACK");
      await discardTempEmployeePhoto(tempPhoto?.tempPath);
      return NextResponse.json<ErrorResponse>(
        { success: false, error: "NOT_FOUND", message: "指定された社員が見つかりません。" },
        { status: 404 }
      );
    }
    previousPhotoUrl = employee.rows[0].photo_url;

    if (has("email")) {
      const duplicate = await client.query(
        "SELECT id FROM employees WHERE email = $1 AND id <> $2",
        [body.email!.trim(), id]
      );
      if (duplicate.rowCount && duplicate.rowCount > 0) {
        await client.query("ROLLBACK");
        await discardTempEmployeePhoto(tempPhoto?.tempPath);
        return NextResponse.json<ErrorResponse>(
          {
            success: false,
            error: "CONFLICT",
            message: "指定されたメールアドレスは既に使用されています。",
          },
          { status: 409 }
        );
      }
    }

    if (seatIdForCheck) {
      const duplicate = await client.query(
        "SELECT id FROM employees WHERE seat_id = $1 AND id <> $2",
        [seatIdForCheck, id]
      );
      if (duplicate.rowCount && duplicate.rowCount > 0) {
        await client.query("ROLLBACK");
        await discardTempEmployeePhoto(tempPhoto?.tempPath);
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

    if (updates.length > 0) {
      const setClause = updates.map(({ column }, index) => `${column} = $${index + 1}`).join(", ");
      await client.query(
        `UPDATE employees SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = $${updates.length + 1}`,
        [...updates.map(({ value }) => value), id]
      );
    }

    if (has("skills")) {
      await client.query("DELETE FROM employee_skills WHERE employee_id = $1", [id]);
      for (const skillId of new Set(body.skills!)) {
        await client.query("INSERT INTO employee_skills (employee_id, skill_id) VALUES ($1, $2)", [
          id,
          skillId,
        ]);
      }
    }

    if (has("credentials")) {
      await client.query("DELETE FROM employee_credentials WHERE employee_id = $1", [id]);
      for (const credentialId of new Set(body.credentials!)) {
        await client.query(
          "INSERT INTO employee_credentials (employee_id, credential_id) VALUES ($1, $2)",
          [id, credentialId]
        );
      }
    }

    if (has("experiences")) {
      await client.query("DELETE FROM employee_experiences WHERE employee_id = $1", [id]);
      for (const experienceId of new Set(body.experiences!)) {
        await client.query(
          "INSERT INTO employee_experiences (employee_id, experience_id) VALUES ($1, $2)",
          [id, experienceId]
        );
      }
    }

    if (normalizedProjects !== null) {
      await client.query("DELETE FROM employee_projects WHERE employee_id = $1", [id]);
      for (const project of normalizedProjects) {
        await client.query(
          `INSERT INTO employee_projects (employee_id, project_id, start_date, end_date)
           VALUES ($1, $2, $3, $4)`,
          [id, project.projectId, project.startDate, project.endDate]
        );
      }
    }

    await client.query("COMMIT");

    if (tempPhoto && finalPhotoUrl) {
      try {
        await commitTempEmployeePhoto(tempPhoto.tempPath, id, tempPhoto.extension);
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
      if (previousPhotoUrl && previousPhotoUrl !== finalPhotoUrl) {
        await removeEmployeePhoto(previousPhotoUrl);
      }
    } else if (has("photoUrl")) {
      // photoUrlでのクリア・上書き時は旧アップロードファイルを掃除する。
      const nextPhotoUrl =
        typeof body.photoUrl === "string" ? body.photoUrl.trim() || null : (body.photoUrl ?? null);
      if (previousPhotoUrl && previousPhotoUrl !== nextPhotoUrl) {
        await removeEmployeePhoto(previousPhotoUrl);
      }
    }
    const updatedFields = Object.keys(rawBody);
    if (photo && !updatedFields.includes("photo")) {
      updatedFields.push("photo");
    }
    logOperation(request, {
      action: "ADMIN_EMPLOYEE_UPDATE",
      result: "SUCCESS",
      status: 200,
      actor: {
        id: authResult.user.id,
        loginId: authResult.user.login_id,
        role: authResult.user.role,
      },
      targetType: "employee",
      targetId: id,
      metadata: { updatedFields },
    });

    return NextResponse.json({ success: true, id, message: "社員情報を更新しました。" });
  } catch (error) {
    await client.query("ROLLBACK");
    await discardTempEmployeePhoto(tempPhoto?.tempPath);

    if (isDatabaseError(error)) {
      if (error.code === "23503") {
        return badRequest(
          "指定された部署、拠点、役職、座席、スキル、資格、業務経験、または過去プロジェクトが存在しません。"
        );
      }
      if (error.code === "23505") {
        return NextResponse.json<ErrorResponse>(
          { success: false, error: "CONFLICT", message: "社員情報が他のデータと重複しています。" },
          { status: 409 }
        );
      }
    }

    console.error("Employee update error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "サーバー内部エラーが発生しました。",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await params;
  if (!isUuidV7(id)) {
    return badRequest("社員IDは有効なUUIDv7で指定してください。");
  }
  if (authResult.user.id.toLowerCase() === id.toLowerCase()) {
    return badRequest("ログイン中の自身のアカウントは削除できません。");
  }

  const client = await pool.connect();
  let deletedPhotoUrl: string | null = null;
  try {
    await client.query("BEGIN");

    // 社員行をロックし、削除対象へのメッセージ追加との競合を防ぐ。
    const employee = await client.query<{ id: string; login_id: string; photo_url: string | null }>(
      "SELECT id, login_id, photo_url FROM employees WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (employee.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json<ErrorResponse>(
        { success: false, error: "NOT_FOUND", message: "指定された社員が見つかりません。" },
        { status: 404 }
      );
    }
    const deletedLoginId = employee.rows[0].login_id;
    deletedPhotoUrl = employee.rows[0].photo_url;

    await client.query("DELETE FROM thank_you_messages WHERE sender_id = $1 OR receiver_id = $1", [
      id,
    ]);
    await client.query("DELETE FROM employees WHERE id = $1", [id]);
    await client.query("COMMIT");
    await removeEmployeePhoto(deletedPhotoUrl);

    logOperation(request, {
      action: "ADMIN_EMPLOYEE_DELETE",
      result: "SUCCESS",
      status: 204,
      actor: {
        id: authResult.user.id,
        loginId: authResult.user.login_id,
        role: authResult.user.role,
      },
      targetType: "employee",
      targetId: id,
      metadata: { deletedLoginId },
    });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    await client.query("ROLLBACK");

    if (isDatabaseError(error) && error.code === "23503") {
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "CONFLICT",
          message: "関連するデータがあるため社員を削除できません。",
        },
        { status: 409 }
      );
    }

    console.error("Employee deletion error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "サーバー内部エラーが発生しました。",
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
