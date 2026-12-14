import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { getAuthUser, resolveActiveAccount } from "@/lib/auth";
import { query } from "@/lib/db";
import type { ErrorResponse } from "@/lib/types/auth";
import { isUuidV7 } from "@/lib/uuid";

interface EmployeeProject {
  name: string;
  startDate: string | null;
  endDate: string | null;
}

interface EmployeeSeat {
  id: string;
  locationId: string;
  seatCode: string;
  floor: string;
  x: number;
  y: number;
}

interface EmployeeDetailRow extends QueryResultRow {
  id: string;
  employee_id: string;
  last_name: string;
  first_name: string;
  email: string;
  department: string;
  location: string;
  position: string;
  photo_url: string;
  skills: string[];
  credentials: string[];
  experiences: string[];
  projects: EmployeeProject[];
  self_pr: string;
  hobby_info: string;
  seat_id: string | null;
  seat_location_id: string | null;
  seat_code: string | null;
  floor: string | null;
  x: number | null;
  y: number | null;
  is_locked: boolean;
  failed_attempts: number;
  locked_at: Date | string | null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuidV7(id)) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "社員IDは有効なUUIDv7で指定してください。",
      },
      { status: 400 }
    );
  }

  try {
    const result = await query<EmployeeDetailRow>(
      `SELECT
        e.id,
        e.login_id AS employee_id,
        e.last_name,
        e.first_name,
        e.email,
        COALESCE(d.name, '') AS department,
        COALESCE(l.name, '') AS location,
        COALESCE(p.name, '') AS position,
        COALESCE(e.photo_url, '') AS photo_url,
        COALESCE((
          SELECT json_agg(s.name ORDER BY s.name)
          FROM employee_skills es
          JOIN skills s ON s.id = es.skill_id
          WHERE es.employee_id = e.id
        ), '[]'::json) AS skills,
        COALESCE((
          SELECT json_agg(c.name ORDER BY c.name)
          FROM employee_credentials ec
          JOIN credentials c ON c.id = ec.credential_id
          WHERE ec.employee_id = e.id
        ), '[]'::json) AS credentials,
        COALESCE((
          SELECT json_agg(ex.name ORDER BY ex.name)
          FROM employee_experiences ee
          JOIN experiences ex ON ex.id = ee.experience_id
          WHERE ee.employee_id = e.id
        ), '[]'::json) AS experiences,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'name', pr.name,
              'startDate', TO_CHAR(ep.start_date, 'YYYY-MM-DD'),
              'endDate', TO_CHAR(ep.end_date, 'YYYY-MM-DD')
            )
            ORDER BY ep.start_date DESC NULLS LAST, pr.name, pr.id
          )
          FROM employee_projects ep
          JOIN projects pr ON pr.id = ep.project_id
          WHERE ep.employee_id = e.id
        ), '[]'::json) AS projects,
        COALESCE(e.self_pr, '') AS self_pr,
        COALESCE(e.hobby_info, '') AS hobby_info,
        seat.id AS seat_id,
        seat.location_id AS seat_location_id,
        seat.seat_code,
        seat.floor,
        seat.x,
        seat.y,
        e.is_locked,
        e.failed_attempts,
        e.locked_at AT TIME ZONE 'UTC' AS locked_at
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN locations l ON l.id = e.location_id
      LEFT JOIN positions p ON p.id = e.position_id
      LEFT JOIN seats seat ON seat.id = e.seat_id
      WHERE e.id = $1`,
      [id]
    );

    const employee = result.rows[0];
    if (!employee) {
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "NOT_FOUND",
          message: "指定された社員が見つかりません。",
        },
        { status: 404 }
      );
    }

    const seat: EmployeeSeat | undefined = employee.seat_id
      ? {
          id: employee.seat_id,
          locationId: employee.seat_location_id!,
          seatCode: employee.seat_code!,
          floor: employee.floor!,
          x: employee.x!,
          y: employee.y!,
        }
      : undefined;

    const authUser = await getAuthUser(request);
    const activeAccount = authUser ? await resolveActiveAccount(authUser) : null;
    const isAdmin = activeAccount?.status === "ok" && activeAccount.user.role === "ADMIN";

    return NextResponse.json({
      id: employee.id,
      employeeId: employee.employee_id,
      lastName: employee.last_name,
      firstName: employee.first_name,
      email: employee.email,
      department: employee.department,
      location: employee.location,
      position: employee.position,
      photoUrl: employee.photo_url,
      skills: employee.skills,
      credentials: employee.credentials,
      experiences: employee.experiences,
      projects: employee.projects,
      selfPR: employee.self_pr,
      hobbyInfo: employee.hobby_info,
      ...(seat ? { seat } : {}),
      ...(isAdmin
        ? {
            isLocked: employee.is_locked,
            failedAttempts: employee.failed_attempts,
            lockedAt: employee.locked_at ? new Date(employee.locked_at).toISOString() : null,
          }
        : {}),
    });
  } catch (error) {
    console.error("Employee detail error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "社員詳細情報の取得に失敗しました。",
      },
      { status: 500 }
    );
  }
}
