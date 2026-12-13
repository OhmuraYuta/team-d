// 社員検索・詳細API（AI_SPECIFICATION.md 4.2）
import type {
  EmployeeDetail,
  EmployeeSearchParams,
  EmployeeSearchResult,
  MyProfileUpdateInput,
  MyProfileUpdateResponse,
} from "@/lib/types";
import { apiFetch, toQueryString, withMock } from "./client";
import { mockGetEmployee, mockSearchEmployees, mockUpdateMyProfile } from "./mock/handlers";

/** GET /employees （AND条件検索） */
export async function searchEmployees(
  params: EmployeeSearchParams = {}
): Promise<EmployeeSearchResult> {
  return withMock(
    () => mockSearchEmployees(params),
    () => apiFetch<EmployeeSearchResult>(`/employees${toQueryString({ ...params })}`)
  );
}

/** GET /employees/:id 。存在しない場合は null。 */
export async function getEmployee(id: string): Promise<EmployeeDetail | null> {
  return withMock(
    () => mockGetEmployee(id),
    () => apiFetch<EmployeeDetail>(`/employees/${id}`)
  );
}

/** PATCH /employees/me/profile （自身の自己PR・趣味情報の部分更新） */
export async function updateMyProfile(
  input: MyProfileUpdateInput,
  mockUserId?: string
): Promise<MyProfileUpdateResponse> {
  return withMock(
    () => mockUpdateMyProfile(mockUserId ?? "", input),
    () =>
      apiFetch<MyProfileUpdateResponse>("/employees/me/profile", {
        method: "PATCH",
        body: JSON.stringify(input),
      })
  );
}
