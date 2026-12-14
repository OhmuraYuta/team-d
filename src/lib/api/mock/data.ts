// フロントエンド開発用のモックデータ。
// 形は AI_SPECIFICATION.md のレスポンス例に準拠。ID は仕様どおり UUIDv7 で生成する。
// （実APIが揃うまでの暫定データ。バックエンドのシードとは独立。）

import type { MasterItem, Role, Seat } from "@/lib/types";

/**
 * モック用の固定ID（UUIDv7 形式）。mockId() だと読み込みのたびに値が変わり、
 * 詳細画面（/employees/:id）をリロードすると社員が見つからなくなるため、定義順の連番で固定する。
 */
let mockIdSeq = 0;
function mockId(): string {
  mockIdSeq += 1;
  return `01900000-0000-7000-8000-${mockIdSeq.toString(16).padStart(12, "0")}`;
}

let mockExtraMasterSeq = 0x1000;
function mockExtraMasterId(): string {
  mockExtraMasterSeq += 1;
  return `01900000-0000-7000-8000-${mockExtraMasterSeq.toString(16).padStart(12, "0")}`;
}

// ---- マスタ ----
export const mockDepartments: MasterItem[] = [
  { id: mockId(), name: "技術開発部" },
  { id: mockId(), name: "営業部" },
  { id: mockId(), name: "人事部" },
  { id: mockId(), name: "製造部" },
];

export const mockLocations: MasterItem[] = [
  { id: mockId(), name: "本社" },
  { id: mockId(), name: "技術センター" },
];

export const mockPositions: MasterItem[] = [
  { id: mockId(), name: "部長" },
  { id: mockId(), name: "チーフエンジニア" },
  { id: mockId(), name: "主任" },
  { id: mockId(), name: "エンジニア" },
  { id: mockId(), name: "一般" },
];

export const mockSkills: MasterItem[] = [
  { id: mockExtraMasterId(), name: "React" },
  { id: mockExtraMasterId(), name: "TypeScript" },
  { id: mockExtraMasterId(), name: "Node.js" },
  { id: mockExtraMasterId(), name: "C++" },
  { id: mockExtraMasterId(), name: "Python" },
  { id: mockExtraMasterId(), name: "組み込み" },
  { id: mockExtraMasterId(), name: "提案営業" },
  { id: mockExtraMasterId(), name: "折衝" },
  { id: mockExtraMasterId(), name: "生産管理" },
  { id: mockExtraMasterId(), name: "品質管理" },
  { id: mockExtraMasterId(), name: "労務" },
  { id: mockExtraMasterId(), name: "採用" },
];

export const mockCredentials: MasterItem[] = [
  { id: mockExtraMasterId(), name: "応用情報技術者" },
  { id: mockExtraMasterId(), name: "AWS SAP" },
  { id: mockExtraMasterId(), name: "基本情報技術者" },
  { id: mockExtraMasterId(), name: "普通自動車免許" },
  { id: mockExtraMasterId(), name: "QC検定2級" },
  { id: mockExtraMasterId(), name: "社会保険労務士" },
];

export const mockExperiences: MasterItem[] = [
  { id: mockExtraMasterId(), name: "システム設計" },
  { id: mockExtraMasterId(), name: "チームリード" },
  { id: mockExtraMasterId(), name: "要件定義" },
  { id: mockExtraMasterId(), name: "組み込み開発" },
  { id: mockExtraMasterId(), name: "法人営業" },
  { id: mockExtraMasterId(), name: "生産ライン改善" },
  { id: mockExtraMasterId(), name: "人事制度設計" },
];

export const mockProjects: MasterItem[] = [
  { id: mockExtraMasterId(), name: "新製品制御システム開発" },
  { id: mockExtraMasterId(), name: "社内ポータル刷新" },
  { id: mockExtraMasterId(), name: "センサー制御ファームウェア開発" },
  { id: mockExtraMasterId(), name: "大手製造業向け導入提案" },
];

// 拠点IDを引きやすいよう別名を用意
const [honsha, techCenter] = mockLocations;

function idByName(list: MasterItem[], name: string): string {
  const item = list.find((entry) => entry.name === name);
  if (!item) throw new Error(`Unknown mock master: ${name}`);
  return item.id;
}

// ---- 座席（拠点・フロアごと） ----
export interface MockSeat extends Seat {
  locationId: string;
}

export const mockSeats: MockSeat[] = [
  { id: mockId(), locationId: techCenter.id, floor: "3F", seatCode: "A-12", x: 25, y: 20 },
  { id: mockId(), locationId: techCenter.id, floor: "3F", seatCode: "A-13", x: 35, y: 20 },
  { id: mockId(), locationId: techCenter.id, floor: "3F", seatCode: "B-01", x: 60, y: 45 },
  { id: mockId(), locationId: honsha.id, floor: "1F", seatCode: "C-05", x: 40, y: 60 },
  { id: mockId(), locationId: honsha.id, floor: "2F", seatCode: "D-08", x: 70, y: 30 },
];

export interface MockEmployeeProject {
  projectId: string;
  startDate: string | null;
  endDate: string | null;
}

// ---- 社員（内部的なリッチレコード。ここから各レスポンス形を組み立てる） ----
export interface MockEmployee {
  id: string;
  employeeId: string;
  password: string; // モック認証用（実DBには平文を持たない）
  lastName: string;
  firstName: string;
  email: string;
  role: Role;
  isLocked: boolean;
  failedAttempts: number;
  lockedAt?: string | null;
  departmentId: string | null;
  locationId: string | null;
  positionId: string | null;
  seatId: string | null;
  photoUrl: string | null;
  selfPR: string | null;
  hobbyInfo: string | null;
  skillIds: string[];
  credentialIds: string[];
  experienceIds: string[];
  projects: MockEmployeeProject[];
}

/** モック用の仮の顔写真（public/images/mock/avatar-1〜6.svg。人のシルエットのイラスト） */
function mockPhoto(n: number): string {
  return `/images/mock/avatar-${n}.svg`;
}

export const mockEmployees: MockEmployee[] = [
  {
    id: mockId(),
    employeeId: "EMP001",
    password: "SecurePassword123",
    lastName: "大村",
    firstName: "悠太",
    email: "yuta.ohmura@example.com",
    role: "ADMIN",
    isLocked: false,
    failedAttempts: 0,
    departmentId: mockDepartments[0].id,
    locationId: techCenter.id,
    positionId: mockPositions[1].id,
    seatId: mockSeats[0].id,
    photoUrl: mockPhoto(1),
    selfPR: "フルスタックでのシステム開発が得意です。",
    hobbyInfo: "キャンプ、サイクリング",
    skillIds: ["React", "TypeScript", "Node.js"].map((n) => idByName(mockSkills, n)),
    credentialIds: ["応用情報技術者", "AWS SAP"].map((n) => idByName(mockCredentials, n)),
    experienceIds: ["システム設計", "チームリード", "要件定義"].map((n) =>
      idByName(mockExperiences, n)
    ),
    projects: [
      {
        projectId: idByName(mockProjects, "新製品制御システム開発"),
        startDate: "2025-04-01",
        endDate: "2026-03-31",
      },
      {
        projectId: idByName(mockProjects, "社内ポータル刷新"),
        startDate: "2024-04-01",
        endDate: "2025-03-31",
      },
    ],
  },
  {
    id: mockId(),
    employeeId: "EMP002",
    password: "SecurePassword123",
    lastName: "青木",
    firstName: "大隼",
    email: "hayato.aoki@example.com",
    role: "EMPLOYEE",
    isLocked: false,
    failedAttempts: 0,
    departmentId: mockDepartments[0].id,
    locationId: techCenter.id,
    positionId: mockPositions[3].id,
    seatId: mockSeats[1].id,
    photoUrl: mockPhoto(2),
    selfPR: "組み込みからWebまで幅広く対応します。",
    hobbyInfo: "登山、写真",
    skillIds: ["C++", "Python", "組み込み"].map((n) => idByName(mockSkills, n)),
    credentialIds: ["基本情報技術者"].map((n) => idByName(mockCredentials, n)),
    experienceIds: ["組み込み開発", "システム設計"].map((n) => idByName(mockExperiences, n)),
    projects: [
      {
        projectId: idByName(mockProjects, "センサー制御ファームウェア開発"),
        startDate: "2025-01-01",
        endDate: null,
      },
    ],
  },
  {
    id: mockId(),
    employeeId: "EMP003",
    password: "SecurePassword123",
    lastName: "佐藤",
    firstName: "美咲",
    email: "misaki.sato@example.com",
    role: "EMPLOYEE",
    isLocked: false,
    failedAttempts: 0,
    departmentId: mockDepartments[1].id,
    locationId: honsha.id,
    positionId: mockPositions[2].id,
    seatId: mockSeats[3].id,
    photoUrl: mockPhoto(3),
    selfPR: "顧客折衝と提案が得意です。",
    hobbyInfo: "ヨガ、料理",
    skillIds: ["提案営業", "折衝"].map((n) => idByName(mockSkills, n)),
    credentialIds: ["普通自動車免許"].map((n) => idByName(mockCredentials, n)),
    experienceIds: ["法人営業"].map((n) => idByName(mockExperiences, n)),
    projects: [
      {
        projectId: idByName(mockProjects, "大手製造業向け導入提案"),
        startDate: "2024-07-01",
        endDate: "2025-06-30",
      },
    ],
  },
  {
    id: mockId(),
    employeeId: "EMP004",
    password: "SecurePassword123",
    lastName: "田中",
    firstName: "健",
    email: "ken.tanaka@example.com",
    role: "EMPLOYEE",
    isLocked: false,
    failedAttempts: 0,
    departmentId: mockDepartments[3].id,
    locationId: honsha.id,
    positionId: mockPositions[4].id,
    seatId: mockSeats[4].id,
    photoUrl: mockPhoto(4),
    selfPR: "製造ラインの改善に取り組んでいます。",
    hobbyInfo: "釣り",
    skillIds: ["生産管理", "品質管理"].map((n) => idByName(mockSkills, n)),
    credentialIds: ["QC検定2級"].map((n) => idByName(mockCredentials, n)),
    experienceIds: ["生産ライン改善"].map((n) => idByName(mockExperiences, n)),
    projects: [],
  },
  {
    id: mockId(),
    employeeId: "EMP005",
    password: "SecurePassword123",
    lastName: "鈴木",
    firstName: "陽子",
    email: "yoko.suzuki@example.com",
    role: "EMPLOYEE",
    isLocked: true, // ロック済みアカウントの例（管理画面のロック解除UI検証用）
    failedAttempts: 5,
    lockedAt: "2026-06-29T09:00:00.000Z",
    departmentId: mockDepartments[2].id,
    locationId: honsha.id,
    positionId: mockPositions[0].id,
    seatId: null,
    photoUrl: null,
    selfPR: "人事制度の企画を担当しています。",
    hobbyInfo: "読書",
    skillIds: ["労務", "採用"].map((n) => idByName(mockSkills, n)),
    credentialIds: ["社会保険労務士"].map((n) => idByName(mockCredentials, n)),
    experienceIds: ["人事制度設計"].map((n) => idByName(mockExperiences, n)),
    projects: [],
  },
];

// ---- 検索結果の表示確認用ダミー社員（EMP006〜EMP050） ----
// 表示件数・ページ送り・スクロールの確認用に人数を増やす。乱数は使わず、
// 一覧を順に組み合わせるので毎回同じデータになる（詳細画面のリロードでも同じ社員になる）。
const DUMMY_COUNT = 45;
const dummyLastNames = [
  "高橋",
  "伊藤",
  "渡辺",
  "山本",
  "中村",
  "小林",
  "加藤",
  "吉田",
  "山田",
  "松本",
  "井上",
  "木村",
  "林",
  "斎藤",
  "清水",
];
const dummyFirstNames = [
  { kanji: "翔", roma: "sho" },
  { kanji: "結衣", roma: "yui" },
  { kanji: "大輔", roma: "daisuke" },
  { kanji: "彩", roma: "aya" },
  { kanji: "拓也", roma: "takuya" },
  { kanji: "真由", roma: "mayu" },
  { kanji: "健太", roma: "kenta" },
  { kanji: "千尋", roma: "chihiro" },
  { kanji: "直樹", roma: "naoki" },
  { kanji: "沙織", roma: "saori" },
  { kanji: "亮", roma: "ryo" },
];
const dummyLastRoma: Record<string, string> = {
  高橋: "takahashi",
  伊藤: "ito",
  渡辺: "watanabe",
  山本: "yamamoto",
  中村: "nakamura",
  小林: "kobayashi",
  加藤: "kato",
  吉田: "yoshida",
  山田: "yamada",
  松本: "matsumoto",
  井上: "inoue",
  木村: "kimura",
  林: "hayashi",
  斎藤: "saito",
  清水: "shimizu",
};
// スキル・資格・業務経験・プロジェクトは上のマスタにある名前だけを使う（IDで持つため）
const dummySkillSets = [
  ["Python", "C++"],
  ["React", "TypeScript"],
  ["組み込み"],
  ["提案営業", "折衝"],
  ["生産管理", "品質管理"],
  ["Node.js", "TypeScript", "React"],
  [],
];
const dummyCredentialSets = [
  ["基本情報技術者"],
  ["応用情報技術者", "AWS SAP"],
  [],
  ["QC検定2級"],
  ["普通自動車免許"],
];
const dummyExperienceSets = [
  ["要件定義"],
  ["システム設計", "チームリード"],
  [],
  ["生産ライン改善"],
];
const dummyHobbies = ["ランニング", "旅行", "読書", "料理", "映画鑑賞", null];

/**
 * ダミー社員の写真。3人に1人は写真なし（グレー枠の確認用）、
 * 1人だけ存在しないURL（読み込み失敗時にグレー枠へ戻る確認用。EMP013）。
 */
function dummyPhotoUrl(i: number): string | null {
  if (i === 7) return "/images/mock/not-found.svg";
  if (i % 3 === 2) return null;
  return mockPhoto((i % 6) + 1);
}

for (let i = 0; i < DUMMY_COUNT; i++) {
  const lastName = dummyLastNames[i % dummyLastNames.length];
  const first = dummyFirstNames[i % dummyFirstNames.length];
  const no = String(i + 6).padStart(3, "0");
  mockEmployees.push({
    id: mockId(),
    employeeId: `EMP${no}`,
    password: "SecurePassword123",
    lastName,
    firstName: first.kanji,
    email: `${first.roma}.${dummyLastRoma[lastName]}${no}@example.com`,
    role: "EMPLOYEE",
    isLocked: false,
    failedAttempts: 0,
    departmentId: mockDepartments[i % mockDepartments.length].id,
    locationId: mockLocations[i % mockLocations.length].id,
    positionId: mockPositions[(i % 3) + 2].id, // 主任・エンジニア・一般
    seatId: null,
    photoUrl: dummyPhotoUrl(i),
    selfPR: null,
    hobbyInfo: dummyHobbies[i % dummyHobbies.length],
    skillIds: dummySkillSets[i % dummySkillSets.length].map((n) => idByName(mockSkills, n)),
    credentialIds: dummyCredentialSets[i % dummyCredentialSets.length].map((n) =>
      idByName(mockCredentials, n)
    ),
    experienceIds: dummyExperienceSets[i % dummyExperienceSets.length].map((n) =>
      idByName(mockExperiences, n)
    ),
    projects:
      i % 3 === 0
        ? []
        : [
            {
              projectId: mockProjects[i % mockProjects.length].id,
              startDate: "2024-04-01",
              endDate: i % 2 === 0 ? "2025-03-31" : null,
            },
          ],
  });
}

// ---- ルックアップ用マップ ----
export const departmentById = new Map(mockDepartments.map((d) => [d.id, d]));
export const locationById = new Map(mockLocations.map((l) => [l.id, l]));
export const positionById = new Map(mockPositions.map((p) => [p.id, p]));
export const skillById = new Map(mockSkills.map((s) => [s.id, s]));
export const credentialById = new Map(mockCredentials.map((c) => [c.id, c]));
export const experienceById = new Map(mockExperiences.map((x) => [x.id, x]));
export const projectById = new Map(mockProjects.map((p) => [p.id, p]));
export const seatById = new Map<string, MockSeat>(mockSeats.map((s) => [s.id, s]));
