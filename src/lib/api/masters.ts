// マスタ・座席の参照API（AI_SPECIFICATION.md 4.5 / docs/openapi.yaml 準拠）。
import type { FloorMapSeat, MasterItem, MasterType } from "@/lib/types";
import { apiFetch, toQueryString, withMock } from "./client";
import {
  mockGetCredentials,
  mockGetDepartments,
  mockGetExperiences,
  mockGetLocations,
  mockGetPositions,
  mockGetProjects,
  mockGetSeats,
  mockGetSkills,
} from "./mock/handlers";

export async function getDepartments(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetDepartments(),
    () => apiFetch<MasterItem[]>("/departments")
  );
}

export async function getLocations(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetLocations(),
    () => apiFetch<MasterItem[]>("/locations")
  );
}

export async function getPositions(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetPositions(),
    () => apiFetch<MasterItem[]>("/positions")
  );
}

export async function getSkills(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetSkills(),
    () => apiFetch<MasterItem[]>("/skills")
  );
}

export async function getCredentials(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetCredentials(),
    () => apiFetch<MasterItem[]>("/credentials")
  );
}

export async function getExperiences(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetExperiences(),
    () => apiFetch<MasterItem[]>("/experiences")
  );
}

export async function getProjects(): Promise<MasterItem[]> {
  return withMock(
    () => mockGetProjects(),
    () => apiFetch<MasterItem[]>("/projects")
  );
}

/** マスタ種別を指定して一覧を取得する（管理画面のマスタ管理で使用）。 */
export async function getMasterItems(type: MasterType): Promise<MasterItem[]> {
  switch (type) {
    case "departments":
      return getDepartments();
    case "locations":
      return getLocations();
    case "positions":
      return getPositions();
    case "skills":
      return getSkills();
    case "credentials":
      return getCredentials();
    case "experiences":
      return getExperiences();
    case "projects":
      return getProjects();
  }
}

/** 拠点・フロアで座席を絞り込む（フロアマップ・座席管理で使用）。 */
export async function getSeats(locationId?: string, floor?: string): Promise<FloorMapSeat[]> {
  return withMock(
    () => mockGetSeats(locationId, floor),
    () => apiFetch<FloorMapSeat[]>(`/seats${toQueryString({ locationId, floor })}`)
  );
}
