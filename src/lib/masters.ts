// マスタデータ（部署・拠点・役職・スキル・資格・業務経験・過去プロジェクト）の共通定義。
// API の許可リスト（Allowlist）および管理者画面UIのタブ定義の双方で共有する。

export const MASTER_TYPES = [
  "departments",
  "locations",
  "positions",
  "skills",
  "credentials",
  "experiences",
  "projects",
] as const;

export type MasterType = (typeof MASTER_TYPES)[number];

export const MASTER_NAME_MAX_LENGTH = 255;

export interface MasterReferenceRule {
  table:
    | "employees"
    | "seats"
    | "employee_skills"
    | "employee_credentials"
    | "employee_experiences"
    | "employee_projects";
  column:
    | "department_id"
    | "location_id"
    | "position_id"
    | "skill_id"
    | "credential_id"
    | "experience_id"
    | "project_id";
  label: string;
}

export interface MasterConfig {
  type: MasterType;
  table: MasterType;
  label: string;
  placeholder: string;
  references: readonly MasterReferenceRule[];
}

export const MASTER_CONFIG_LIST: readonly MasterConfig[] = [
  {
    type: "departments",
    table: "departments",
    label: "部署",
    placeholder: "例: 技術開発部",
    references: [{ table: "employees", column: "department_id", label: "社員" }],
  },
  {
    type: "locations",
    table: "locations",
    label: "拠点",
    placeholder: "例: 大阪支社",
    references: [
      { table: "employees", column: "location_id", label: "社員" },
      { table: "seats", column: "location_id", label: "座席" },
    ],
  },
  {
    type: "positions",
    table: "positions",
    label: "役職",
    placeholder: "例: チーフエンジニア",
    references: [{ table: "employees", column: "position_id", label: "社員" }],
  },
  {
    type: "skills",
    table: "skills",
    label: "スキル",
    placeholder: "例: TypeScript",
    references: [{ table: "employee_skills", column: "skill_id", label: "社員" }],
  },
  {
    type: "credentials",
    table: "credentials",
    label: "資格",
    placeholder: "例: 応用情報技術者",
    references: [{ table: "employee_credentials", column: "credential_id", label: "社員" }],
  },
  {
    type: "experiences",
    table: "experiences",
    label: "業務経験",
    placeholder: "例: 要件定義",
    references: [{ table: "employee_experiences", column: "experience_id", label: "社員" }],
  },
  {
    type: "projects",
    table: "projects",
    label: "過去プロジェクト",
    placeholder: "例: 新製品制御システム開発",
    references: [{ table: "employee_projects", column: "project_id", label: "社員" }],
  },
] as const;

const MASTER_CONFIG_MAP = new Map<string, MasterConfig>(
  MASTER_CONFIG_LIST.map((config) => [config.type, config])
);

export function isMasterType(value: string): value is MasterType {
  return MASTER_CONFIG_MAP.has(value);
}

export function getMasterConfig(type: string): MasterConfig | null {
  return MASTER_CONFIG_MAP.get(type) ?? null;
}
