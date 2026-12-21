import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { uuidv7 } from "uuidv7";

type DepartmentName =
  "技術開発部" | "営業部" | "人事部" | "製造部" | "品質保証部" | "情報システム部";

type LocationName = "本社" | "技術センター" | "大阪支社";

type PositionName =
  "部長" | "マネージャー" | "チーフエンジニア" | "主任" | "エンジニア" | "一般社員";

type SkillName =
  | "React"
  | "TypeScript"
  | "Node.js"
  | "Python"
  | "C++"
  | "PostgreSQL"
  | "Docker"
  | "AWS"
  | "CAD/CAM"
  | "組み込み制御"
  | "生産管理"
  | "品質管理"
  | "提案営業"
  | "プロジェクト管理"
  | "労務・採用";

type CredentialName =
  | "応用情報技術者"
  | "基本情報技術者"
  | "AWS SAP"
  | "データベーススペシャリスト"
  | "QC検定2級"
  | "機械設計技術者"
  | "プロジェクトマネージャ"
  | "社会保険労務士"
  | "TOEIC 800点以上"
  | "普通自動車免許";

type ExperienceName =
  | "要件定義"
  | "システム設計"
  | "チームリード"
  | "バックエンド開発"
  | "フロントエンド開発"
  | "インフラ構築"
  | "プロジェクトマネジメント"
  | "データ分析・AI開発"
  | "組み込み開発"
  | "機構設計"
  | "品質監査・試験設計"
  | "生産技術・ライン構築"
  | "法人営業・提案"
  | "人事制度設計・採用";

interface SeatTemplate {
  location: LocationName;
  floor: string;
  seatCode: string;
  x: number;
  y: number;
}

interface ProjectSeed {
  projectName: string;
  roleDescription: string;
  startDate: string;
  endDate: string | null;
}

interface EmployeeSeed {
  loginId: string;
  lastName: string;
  firstName: string;
  email: string;
  role: "ADMIN" | "EMPLOYEE";
  passwordType: "admin" | "employee";
  department: DepartmentName;
  location: LocationName;
  position: PositionName;
  seatKey: string | null; // `${location}:${floor}:${seatCode}`
  selfPR: string;
  hobbyInfo: string;
  failedAttempts: number;
  isLocked: boolean;
  lockedHoursAgo?: number;
  skills: SkillName[];
  credentials: CredentialName[];
  experienceNames?: ExperienceName[];
  experiences: ProjectSeed[];
}

interface MessageSeed {
  senderLoginId: string;
  receiverLoginId: string;
  content: string;
  hoursAgo: number;
}

const DEPARTMENTS: DepartmentName[] = [
  "技術開発部",
  "営業部",
  "人事部",
  "製造部",
  "品質保証部",
  "情報システム部",
];

const LOCATIONS: LocationName[] = ["本社", "技術センター", "大阪支社"];

const POSITIONS: PositionName[] = [
  "部長",
  "マネージャー",
  "チーフエンジニア",
  "主任",
  "エンジニア",
  "一般社員",
];

const SKILLS: SkillName[] = [
  "React",
  "TypeScript",
  "Node.js",
  "Python",
  "C++",
  "PostgreSQL",
  "Docker",
  "AWS",
  "CAD/CAM",
  "組み込み制御",
  "生産管理",
  "品質管理",
  "提案営業",
  "プロジェクト管理",
  "労務・採用",
];

const CREDENTIALS: CredentialName[] = [
  "応用情報技術者",
  "基本情報技術者",
  "AWS SAP",
  "データベーススペシャリスト",
  "QC検定2級",
  "機械設計技術者",
  "プロジェクトマネージャ",
  "社会保険労務士",
  "TOEIC 800点以上",
  "普通自動車免許",
];

const EXPERIENCES: ExperienceName[] = [
  "要件定義",
  "システム設計",
  "チームリード",
  "バックエンド開発",
  "フロントエンド開発",
  "インフラ構築",
  "プロジェクトマネジメント",
  "データ分析・AI開発",
  "組み込み開発",
  "機構設計",
  "品質監査・試験設計",
  "生産技術・ライン構築",
  "法人営業・提案",
  "人事制度設計・採用",
];

function deriveExperienceNames(emp: EmployeeSeed): ExperienceName[] {
  if (emp.experienceNames && emp.experienceNames.length > 0) {
    return emp.experienceNames;
  }
  const set = new Set<ExperienceName>();

  if (emp.skills.includes("React")) set.add("フロントエンド開発");
  if (emp.skills.includes("Node.js") || emp.skills.includes("PostgreSQL")) {
    set.add("バックエンド開発");
  }
  if (emp.skills.includes("AWS") || emp.skills.includes("Docker")) set.add("インフラ構築");
  if (emp.skills.includes("Python")) set.add("データ分析・AI開発");
  if (emp.skills.includes("組み込み制御") || emp.skills.includes("C++")) set.add("組み込み開発");
  if (emp.skills.includes("CAD/CAM")) set.add("機構設計");
  if (emp.skills.includes("品質管理")) set.add("品質監査・試験設計");
  if (emp.skills.includes("生産管理")) set.add("生産技術・ライン構築");
  if (emp.skills.includes("提案営業")) set.add("法人営業・提案");
  if (emp.skills.includes("労務・採用")) set.add("人事制度設計・採用");
  if (emp.skills.includes("プロジェクト管理")) set.add("プロジェクトマネジメント");

  if (emp.position === "部長" || emp.position === "マネージャー") {
    set.add("プロジェクトマネジメント");
    set.add("要件定義");
  } else if (emp.position === "チーフエンジニア" || emp.position === "主任") {
    set.add("チームリード");
    set.add("システム設計");
  }

  for (const proj of emp.experiences) {
    const role = proj.roleDescription;
    if (role.includes("リード") || role.includes("リーダー") || role.includes("統括")) {
      set.add("チームリード");
    }
    if (role.includes("アーキテクト") || role.includes("設計")) {
      set.add("システム設計");
    }
    if (role.includes("要件")) {
      set.add("要件定義");
    }
    if (role.includes("マネージャー")) {
      set.add("プロジェクトマネジメント");
    }
  }

  if (set.size === 0) {
    set.add("システム設計");
  }
  return Array.from(set);
}

function buildFloorSeats(
  location: LocationName,
  floor: string,
  topLeftUpperCodes: [string, string, string, string] = ["A-01", "A-02", "A-03", "A-04"],
  topLeftLowerCodes: [string, string, string, string] = ["A-05", "A-06", "A-07", "A-08"]
): SeatTemplate[] {
  return [
    // A島: 上段左（上側4席 + 下側4席 = 8席）
    { location, floor, seatCode: topLeftUpperCodes[0], x: 19, y: 14 },
    { location, floor, seatCode: topLeftUpperCodes[1], x: 27, y: 14 },
    { location, floor, seatCode: topLeftUpperCodes[2], x: 35, y: 14 },
    { location, floor, seatCode: topLeftUpperCodes[3], x: 44, y: 14 },
    { location, floor, seatCode: topLeftLowerCodes[0], x: 19, y: 28 },
    { location, floor, seatCode: topLeftLowerCodes[1], x: 27, y: 28 },
    { location, floor, seatCode: topLeftLowerCodes[2], x: 35, y: 28 },
    { location, floor, seatCode: topLeftLowerCodes[3], x: 44, y: 28 },
    // B島: 上段右（上側4席 + 下側4席 = 8席）
    { location, floor, seatCode: "B-01", x: 62, y: 14 },
    { location, floor, seatCode: "B-02", x: 69, y: 14 },
    { location, floor, seatCode: "B-03", x: 77, y: 14 },
    { location, floor, seatCode: "B-04", x: 84, y: 14 },
    { location, floor, seatCode: "B-05", x: 62, y: 28 },
    { location, floor, seatCode: "B-06", x: 69, y: 28 },
    { location, floor, seatCode: "B-07", x: 77, y: 28 },
    { location, floor, seatCode: "B-08", x: 84, y: 28 },
    // C島: 中段中央（上側3席 + 下側3席 = 6席）
    { location, floor, seatCode: "C-01", x: 44, y: 43 },
    { location, floor, seatCode: "C-02", x: 51, y: 43 },
    { location, floor, seatCode: "C-03", x: 58, y: 43 },
    { location, floor, seatCode: "C-04", x: 44, y: 58 },
    { location, floor, seatCode: "C-05", x: 51, y: 58 },
    { location, floor, seatCode: "C-06", x: 58, y: 58 },
    // D島: 下段左（上側4席 + 下側4席 = 8席）
    { location, floor, seatCode: "D-01", x: 19, y: 73 },
    { location, floor, seatCode: "D-02", x: 27, y: 73 },
    { location, floor, seatCode: "D-03", x: 36, y: 73 },
    { location, floor, seatCode: "D-04", x: 44, y: 73 },
    { location, floor, seatCode: "D-05", x: 19, y: 90 },
    { location, floor, seatCode: "D-06", x: 28, y: 90 },
    { location, floor, seatCode: "D-07", x: 36, y: 90 },
    { location, floor, seatCode: "D-08", x: 44, y: 90 },
    // E島: 下段右（上側4席 + 下側4席 = 8席）
    { location, floor, seatCode: "E-01", x: 62, y: 73 },
    { location, floor, seatCode: "E-02", x: 69, y: 73 },
    { location, floor, seatCode: "E-03", x: 77, y: 73 },
    { location, floor, seatCode: "E-04", x: 85, y: 73 },
    { location, floor, seatCode: "E-05", x: 62, y: 90 },
    { location, floor, seatCode: "E-06", x: 69, y: 90 },
    { location, floor, seatCode: "E-07", x: 77, y: 90 },
    { location, floor, seatCode: "E-08", x: 85, y: 90 },
    // F島: 中段左（上側2席 + 下側2席 = 4席）
    { location, floor, seatCode: "F-01", x: 6, y: 43 },
    { location, floor, seatCode: "F-02", x: 13, y: 43 },
    { location, floor, seatCode: "F-03", x: 6, y: 58 },
    { location, floor, seatCode: "F-04", x: 13, y: 58 },
    // G島: 中段右（上側2席 + 下側2席 = 4席）
    { location, floor, seatCode: "G-01", x: 88, y: 43 },
    { location, floor, seatCode: "G-02", x: 95, y: 43 },
    { location, floor, seatCode: "G-03", x: 88, y: 58 },
    { location, floor, seatCode: "G-04", x: 95, y: 58 },
  ];
}

const SEAT_TEMPLATES: SeatTemplate[] = [
  ...buildFloorSeats("本社", "1F"),
  ...buildFloorSeats("本社", "2F"),
  ...buildFloorSeats(
    "技術センター",
    "3F",
    ["A-12", "A-13", "A-14", "A-15"],
    ["A-16", "A-17", "A-18", "A-19"]
  ),
  ...buildFloorSeats("技術センター", "4F"),
  ...buildFloorSeats("大阪支社", "1F"),
];

const EMPLOYEES: EmployeeSeed[] = [
  // ---- 既存互換の検証アカウント（EMP001, EMP002） ----
  {
    loginId: "EMP001",
    lastName: "大村",
    firstName: "悠太",
    email: "yuta.ohmura@example.com",
    role: "ADMIN",
    passwordType: "admin",
    department: "技術開発部",
    location: "技術センター",
    position: "チーフエンジニア",
    seatKey: "技術センター:3F:A-12",
    selfPR:
      "フルスタックでのシステム開発が得意です。新製品制御基盤と社内ポータルの設計・推進を担当しています。",
    hobbyInfo: "キャンプ、サイクリング",
    failedAttempts: 0,
    isLocked: false,
    skills: ["React", "TypeScript", "Node.js", "PostgreSQL"],
    credentials: ["応用情報技術者", "AWS SAP"],
    experienceNames: ["システム設計", "チームリード", "要件定義"],
    experiences: [
      {
        projectName: "新製品制御システム開発",
        roleDescription: "リード開発者",
        startDate: "2025-04-01",
        endDate: "2026-03-31",
      },
      {
        projectName: "社内ポータル刷新",
        roleDescription: "アーキテクト",
        startDate: "2024-04-01",
        endDate: "2025-03-31",
      },
    ],
  },
  {
    loginId: "EMP002",
    lastName: "青木",
    firstName: "大隼",
    email: "hiroto.aoki@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "一般社員",
    seatKey: "技術センター:3F:A-13",
    selfPR:
      "Webフロントエンドからバックエンドまで幅広く実装できます。保守性の高いコードを書くことを心がけています。",
    hobbyInfo: "登山、写真",
    failedAttempts: 0,
    isLocked: false,
    skills: ["TypeScript", "Node.js", "React"],
    credentials: ["応用情報技術者"],
    experiences: [
      {
        projectName: "新製品制御システム開発",
        roleDescription: "バックエンド開発担当",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },

  // ---- 追加管理者アカウント（EMP003, EMP004） ----
  {
    loginId: "EMP003",
    lastName: "高橋",
    firstName: "美咲",
    email: "misaki.takahashi@example.com",
    role: "ADMIN",
    passwordType: "employee",
    department: "人事部",
    location: "本社",
    position: "部長",
    seatKey: "本社:1F:A-01",
    selfPR:
      "全社の採用戦略・人事制度設計を担当しています。社員一人ひとりが力を発揮できる組織づくりを目指しています。",
    hobbyInfo: "ヨガ、美術館巡り",
    failedAttempts: 0,
    isLocked: false,
    skills: ["労務・採用", "プロジェクト管理"],
    credentials: ["社会保険労務士", "TOEIC 800点以上"],
    experiences: [
      {
        projectName: "新人事評価制度導入プロジェクト",
        roleDescription: "プロジェクトオーナー",
        startDate: "2024-10-01",
        endDate: "2025-09-30",
      },
      {
        projectName: "社員情報活用システム導入",
        roleDescription: "業務要件リード",
        startDate: "2025-10-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP004",
    lastName: "佐藤",
    firstName: "健一",
    email: "kenichi.sato@example.com",
    role: "ADMIN",
    passwordType: "employee",
    department: "情報システム部",
    location: "本社",
    position: "マネージャー",
    seatKey: "本社:1F:A-02",
    selfPR: "社内インフラのクラウド移行とセキュリティガバナンス強化を推進しています。",
    hobbyInfo: "ランニング、コーヒー焙煎",
    failedAttempts: 0,
    isLocked: false,
    skills: ["AWS", "Docker", "PostgreSQL", "プロジェクト管理"],
    credentials: ["AWS SAP", "データベーススペシャリスト"],
    experiences: [
      {
        projectName: "全社ゼロトラスト認証基盤構築",
        roleDescription: "プロジェクトマネージャー",
        startDate: "2025-01-01",
        endDate: "2025-12-31",
      },
      {
        projectName: "基幹DBクラウド移行",
        roleDescription: "インフラリード",
        startDate: "2026-01-01",
        endDate: null,
      },
    ],
  },

  // ---- 技術開発部（技術センター 3F / 4F） ----
  {
    loginId: "EMP005",
    lastName: "渡辺",
    firstName: "直樹",
    email: "naoki.watanabe@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "部長",
    seatKey: "技術センター:3F:A-14",
    selfPR: "次世代精密加工機の制御アーキテクチャ統括を担当。産学連携の共同研究も推進しています。",
    hobbyInfo: "ゴルフ、将棋",
    failedAttempts: 0,
    isLocked: false,
    skills: ["組み込み制御", "C++", "プロジェクト管理"],
    credentials: ["プロジェクトマネージャ", "機械設計技術者"],
    experiences: [
      {
        projectName: "次世代CNCコントローラ開発",
        roleDescription: "開発統括",
        startDate: "2023-04-01",
        endDate: "2025-03-31",
      },
      {
        projectName: "スマートファクトリー連携基盤",
        roleDescription: "責任者",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP006",
    lastName: "伊藤",
    firstName: "彩花",
    email: "ayaka.ito@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:3F:A-15",
    selfPR: "センサーデータの解析と予知保全アルゴリズムの開発を行っています。",
    hobbyInfo: "ピアノ、カフェ巡り",
    failedAttempts: 0,
    isLocked: false,
    skills: ["Python", "PostgreSQL", "Docker"],
    credentials: ["応用情報技術者", "TOEIC 800点以上"],
    experiences: [
      {
        projectName: "設備異常検知AIモデル開発",
        roleDescription: "データサイエンティスト",
        startDate: "2025-02-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP007",
    lastName: "山本",
    firstName: "翔太",
    email: "shota.yamamoto@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "主任",
    seatKey: "技術センター:3F:B-01",
    selfPR: "高精度モーターのリアルタイム制御ファームウェア開発が専門です。",
    hobbyInfo: "ロードバイク、電子工作",
    failedAttempts: 0,
    isLocked: false,
    skills: ["C++", "組み込み制御", "CAD/CAM"],
    credentials: ["基本情報技術者", "機械設計技術者"],
    experiences: [
      {
        projectName: "センサー制御ファームウェア開発",
        roleDescription: "テックリード",
        startDate: "2024-06-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP008",
    lastName: "小林",
    firstName: "優衣",
    email: "yui.kobayashi@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:3F:B-02",
    selfPR: "UI/UX設計とReactを使った操作パネルのフロントエンド開発を担当しています。",
    hobbyInfo: "イラスト制作、映画鑑賞",
    failedAttempts: 0,
    isLocked: false,
    skills: ["React", "TypeScript"],
    credentials: ["基本情報技術者"],
    experiences: [
      {
        projectName: "加工機タッチパネルUI刷新",
        roleDescription: "フロントエンド担当",
        startDate: "2025-01-01",
        endDate: "2026-01-31",
      },
      {
        projectName: "遠隔監視ダッシュボード開発",
        roleDescription: "UI実装担当",
        startDate: "2026-02-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP009",
    lastName: "加藤",
    firstName: "陸",
    email: "riku.kato@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:3F:B-03",
    selfPR: "3D CADを用いた精密機構設計と構造解析を担当しています。",
    hobbyInfo: "プラモデル制作、ドライブ",
    failedAttempts: 0,
    isLocked: false,
    skills: ["CAD/CAM", "品質管理"],
    credentials: ["機械設計技術者", "普通自動車免許"],
    experiences: [
      {
        projectName: "超精密スピンドル機構設計",
        roleDescription: "機構設計担当",
        startDate: "2024-04-01",
        endDate: "2025-09-30",
      },
    ],
  },
  {
    loginId: "EMP010",
    lastName: "吉田",
    firstName: "真由",
    email: "mayu.yoshida@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "チーフエンジニア",
    seatKey: "技術センター:3F:C-01",
    selfPR: "クラウド連携IoTプラットフォームの設計・運用をリードしています。",
    hobbyInfo: "ボルダリング、ボードゲーム",
    failedAttempts: 0,
    isLocked: false,
    skills: ["AWS", "Node.js", "TypeScript", "Docker"],
    credentials: ["AWS SAP", "応用情報技術者"],
    experiences: [
      {
        projectName: "工場IoTデータ収集基盤構築",
        roleDescription: "クラウドアーキテクト",
        startDate: "2024-01-01",
        endDate: "2025-06-30",
      },
      {
        projectName: "グローバル遠隔保守サービス開発",
        roleDescription: "リードエンジニア",
        startDate: "2025-07-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP011",
    lastName: "山田",
    firstName: "蓮",
    email: "ren.yamada@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "一般社員",
    seatKey: "技術センター:3F:D-01",
    selfPR: "Pythonでのテスト自動化とシミュレーションツール開発に取り組んでいます。",
    hobbyInfo: "サッカー観戦、サウナ",
    failedAttempts: 0,
    isLocked: false,
    skills: ["Python", "Docker", "C++"],
    credentials: ["基本情報技術者"],
    experiences: [
      {
        projectName: "制御ソフト自動検証基盤構築",
        roleDescription: "開発メンバー",
        startDate: "2025-05-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP012",
    lastName: "佐々木",
    firstName: "結衣",
    email: "yui.sasaki@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "マネージャー",
    seatKey: "技術センター:4F:A-01",
    selfPR: "ソフトウェア開発チームのピープルマネジメントとアジャイル開発推進を担当しています。",
    hobbyInfo: "料理、海外ドラマ鑑賞",
    failedAttempts: 0,
    isLocked: false,
    skills: ["プロジェクト管理", "TypeScript", "React"],
    credentials: ["プロジェクトマネージャ", "TOEIC 800点以上"],
    experiences: [
      {
        projectName: "開発プロセス標準化プロジェクト",
        roleDescription: "プロジェクトマネージャー",
        startDate: "2024-04-01",
        endDate: "2025-03-31",
      },
      {
        projectName: "顧客向け稼働分析ポータル開発",
        roleDescription: "開発マネージャー",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP013",
    lastName: "山口",
    firstName: "大輔",
    email: "daisuke.yamaguchi@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:4F:A-02",
    selfPR: "高速画像処理による外観検査アルゴリズムの研究開発を行っています。",
    hobbyInfo: "カメラ、天体観測",
    failedAttempts: 0,
    isLocked: false,
    skills: ["Python", "C++", "組み込み制御"],
    credentials: ["応用情報技術者"],
    experiences: [
      {
        projectName: "AI外観検査ユニット開発",
        roleDescription: "アルゴリズム開発",
        startDate: "2024-09-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP014",
    lastName: "松本",
    firstName: "陽菜",
    email: "hina.matsumoto@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:4F:A-03",
    selfPR: "PostgreSQLのパフォーマンスチューニングとAPI設計を得意としています。",
    hobbyInfo: "パン作り、読書",
    failedAttempts: 0,
    isLocked: false,
    skills: ["PostgreSQL", "Node.js", "TypeScript"],
    credentials: ["データベーススペシャリスト", "応用情報技術者"],
    experiences: [
      {
        projectName: "製造トレーサビリティDB刷新",
        roleDescription: "DB設計・API開発",
        startDate: "2025-03-01",
        endDate: null,
      },
    ],
  },

  // ---- 品質保証部（技術センター 4F） ----
  {
    loginId: "EMP015",
    lastName: "井上",
    firstName: "誠",
    email: "makoto.inoue@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "品質保証部",
    location: "技術センター",
    position: "部長",
    seatKey: "技術センター:4F:B-01",
    selfPR: "ISO9001品質マネジメントシステムの運用統括と品質改善活動を推進しています。",
    hobbyInfo: "園芸、歴史小説",
    failedAttempts: 0,
    isLocked: false,
    skills: ["品質管理", "生産管理", "プロジェクト管理"],
    credentials: ["QC検定2級", "普通自動車免許"],
    experiences: [
      {
        projectName: "全社品質保証プロセス国際認証更新",
        roleDescription: "監査責任者",
        startDate: "2024-04-01",
        endDate: "2025-03-31",
      },
    ],
  },
  {
    loginId: "EMP016",
    lastName: "木村",
    firstName: "さくら",
    email: "sakura.kimura@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "品質保証部",
    location: "技術センター",
    position: "主任",
    seatKey: "技術センター:4F:B-02",
    selfPR: "精密部品の三次元測定と統計的品質管理（SPC）による不良率低減を担当しています。",
    hobbyInfo: "テニス、スイーツ巡り",
    failedAttempts: 0,
    isLocked: false,
    skills: ["品質管理", "Python"],
    credentials: ["QC検定2級"],
    experiences: [
      {
        projectName: "検査データ自動集計ツール導入",
        roleDescription: "推進リーダー",
        startDate: "2025-04-01",
        endDate: "2025-11-30",
      },
    ],
  },
  {
    loginId: "EMP017",
    lastName: "林",
    firstName: "亮太",
    email: "ryota.hayashi@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "品質保証部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:4F:B-03",
    selfPR: "出荷前総合試験の自動化と環境耐久試験の設計を行っています。",
    hobbyInfo: "フットサル、音楽フェス",
    failedAttempts: 0,
    isLocked: false,
    skills: ["品質管理", "組み込み制御", "Python"],
    credentials: ["QC検定2級", "基本情報技術者"],
    experiences: [
      {
        projectName: "自動耐久試験ベンチ構築",
        roleDescription: "試験設計・実装",
        startDate: "2025-01-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP018",
    lastName: "斎藤",
    firstName: "美穂",
    email: "miho.saito@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "品質保証部",
    location: "技術センター",
    position: "一般社員",
    seatKey: "技術センター:4F:C-01",
    selfPR: "サプライヤー品質監査と受入検査基準の整備を担当しています。",
    hobbyInfo: "旅行、温泉巡り",
    failedAttempts: 0,
    isLocked: false,
    skills: ["品質管理"],
    credentials: ["QC検定2級", "普通自動車免許"],
    experiences: [
      {
        projectName: "協力工場品質基準ガイドライン改定",
        roleDescription: "事務局担当",
        startDate: "2025-06-01",
        endDate: "2026-02-28",
      },
    ],
  },

  // ---- 製造部（技術センター 4F / 大阪支社 1F） ----
  {
    loginId: "EMP019",
    lastName: "清水",
    firstName: "浩二",
    email: "koji.shimizu@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "技術センター",
    position: "部長",
    seatKey: "技術センター:4F:D-01",
    selfPR: "精密加工ラインの自動化と省人化を推進し、高効率なモノづくりを実現しています。",
    hobbyInfo: "釣り、DIY",
    failedAttempts: 0,
    isLocked: false,
    skills: ["生産管理", "品質管理", "CAD/CAM"],
    credentials: ["機械設計技術者", "QC検定2級"],
    experiences: [
      {
        projectName: "第2工場自動化ライン刷新",
        roleDescription: "総責任者",
        startDate: "2024-04-01",
        endDate: "2025-12-31",
      },
    ],
  },
  {
    loginId: "EMP020",
    lastName: "山崎",
    firstName: "健太",
    email: "kenta.yamazaki@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "技術センター",
    position: "主任",
    seatKey: "技術センター:4F:D-02",
    selfPR: "5軸マシニングセンタの加工条件最適化と治具設計を担当しています。",
    hobbyInfo: "バイクツーリング、ラーメン食べ歩き",
    failedAttempts: 0,
    isLocked: false,
    skills: ["CAD/CAM", "生産管理"],
    credentials: ["機械設計技術者", "普通自動車免許"],
    experiences: [
      {
        projectName: "難削材高速加工プロセス確立",
        roleDescription: "加工技術リーダー",
        startDate: "2024-10-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP021",
    lastName: "森",
    firstName: "愛美",
    email: "manami.mori@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "本社",
    position: "一般社員",
    seatKey: "本社:2F:A-01",
    selfPR: "生産計画の立案と部品調達リードタイムの短縮に取り組んでいます。",
    hobbyInfo: "バドミントン、映画鑑賞",
    failedAttempts: 0,
    isLocked: false,
    skills: ["生産管理", "プロジェクト管理"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "需要予測連動型生産計画導入",
        roleDescription: "業務推進担当",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP022",
    lastName: "池田",
    firstName: "徹",
    email: "toru.ikeda@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "本社",
    position: "マネージャー",
    seatKey: "本社:2F:A-02",
    selfPR: "国内外工場の生産性指標（OEE）改善とスマート工場化を推進しています。",
    hobbyInfo: "マラソン、登山",
    failedAttempts: 0,
    isLocked: false,
    skills: ["生産管理", "品質管理", "プロジェクト管理"],
    credentials: ["QC検定2級", "TOEIC 800点以上"],
    experiences: [
      {
        projectName: "生産現場IoT稼働可視化プロジェクト",
        roleDescription: "プロジェクトマネージャー",
        startDate: "2024-07-01",
        endDate: "2025-08-31",
      },
    ],
  },
  {
    loginId: "EMP023",
    lastName: "橋本",
    firstName: "裕太",
    email: "yuta.hashimoto@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "本社",
    position: "一般社員",
    seatKey: "本社:2F:A-03",
    selfPR: "製造現場の安全衛生管理と作業標準書のデジタル化を担当しています。",
    hobbyInfo: "キャンプ、ギター",
    failedAttempts: 0,
    isLocked: false,
    skills: ["生産管理", "品質管理"],
    credentials: ["QC検定2級", "普通自動車免許"],
    experiences: [
      {
        projectName: "作業手順書タブレット化プロジェクト",
        roleDescription: "現場導入担当",
        startDate: "2025-05-01",
        endDate: "2026-01-31",
      },
    ],
  },
  {
    loginId: "EMP024",
    lastName: "阿部",
    firstName: "奈々",
    email: "nana.abe@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "大阪支社",
    position: "主任",
    seatKey: "大阪支社:1F:A-01",
    selfPR: "関西エリアの協力工場との生産調整および技術指導を担当しています。",
    hobbyInfo: "ダンス、食べ歩き",
    failedAttempts: 0,
    isLocked: false,
    skills: ["生産管理", "CAD/CAM"],
    credentials: ["機械設計技術者"],
    experiences: [
      {
        projectName: "関西サプライチェーン最適化",
        roleDescription: "調整リーダー",
        startDate: "2024-11-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP025",
    lastName: "石川",
    firstName: "和也",
    email: "kazuya.ishikawa@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "大阪支社",
    position: "一般社員",
    seatKey: "大阪支社:1F:A-02",
    selfPR: "試作品組立と製造ラインの立ち上げ支援を行っています。",
    hobbyInfo: "野球観戦、筋トレ",
    failedAttempts: 0,
    isLocked: false,
    skills: ["生産管理", "組み込み制御"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "新型ロボットアーム量産立ち上げ",
        roleDescription: "組立ライン担当",
        startDate: "2025-02-01",
        endDate: "2025-12-31",
      },
    ],
  },

  // ---- 営業部（本社 1F / 2F, 大阪支社 1F） ----
  {
    loginId: "EMP026",
    lastName: "前田",
    firstName: "剛",
    email: "tsuyoshi.maeda@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "本社",
    position: "部長",
    seatKey: "本社:1F:B-01",
    selfPR:
      "国内外の大手製造業向けアカウント戦略を統括しています。技術と顧客をつなぐ提案を重視しています。",
    hobbyInfo: "ゴルフ、ワイン",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "プロジェクト管理"],
    credentials: ["TOEIC 800点以上", "普通自動車免許"],
    experiences: [
      {
        projectName: "自動車メーカー向け大型ライン受注",
        roleDescription: "営業責任者",
        startDate: "2024-01-01",
        endDate: "2025-03-31",
      },
    ],
  },
  {
    loginId: "EMP027",
    lastName: "藤田",
    firstName: "里奈",
    email: "rina.fujita@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "本社",
    position: "主任",
    seatKey: "本社:1F:B-02",
    selfPR: "半導体製造装置メーカー向けのソリューション提案営業を担当しています。",
    hobbyInfo: "ヨガ、英会話",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "プロジェクト管理"],
    credentials: ["TOEIC 800点以上", "普通自動車免許"],
    experiences: [
      {
        projectName: "大手半導体メーカー向け導入提案",
        roleDescription: "主担当営業",
        startDate: "2024-08-01",
        endDate: "2025-07-31",
      },
      {
        projectName: "海外展示会プロモーション企画",
        roleDescription: "企画リーダー",
        startDate: "2025-09-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP028",
    lastName: "小川",
    firstName: "拓也",
    email: "takuya.ogawa@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "本社",
    position: "一般社員",
    seatKey: "本社:1F:B-03",
    selfPR:
      "新規顧客開拓とデモンストレーション企画を担当しています。フットワークの軽さが強みです。",
    hobbyInfo: "バスケットボール、スノーボード",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "中堅製造業向けDX導入キャンペーン",
        roleDescription: "営業担当",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP029",
    lastName: "後藤",
    firstName: "千尋",
    email: "chihiro.goto@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "本社",
    position: "マネージャー",
    seatKey: "本社:1F:C-01",
    selfPR: "インサイドセールスとCRM活用による営業プロセス高度化を推進しています。",
    hobbyInfo: "読書、クラシック音楽",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "プロジェクト管理", "PostgreSQL"],
    credentials: ["基本情報技術者", "TOEIC 800点以上"],
    experiences: [
      {
        projectName: "営業支援CRM全社導入",
        roleDescription: "業務リード",
        startDate: "2024-05-01",
        endDate: "2025-04-30",
      },
    ],
  },
  {
    loginId: "EMP030",
    lastName: "岡田",
    firstName: "直人",
    email: "naoto.okada@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "本社",
    position: "一般社員",
    seatKey: "本社:1F:D-01",
    selfPR: "既存顧客向けの保守契約更新とアップセル提案を行っています。",
    hobbyInfo: "サウナ、野球",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "品質管理"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "遠隔保守サービス契約拡大施策",
        roleDescription: "営業担当",
        startDate: "2025-07-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP031",
    lastName: "長谷川",
    firstName: "舞",
    email: "mai.hasegawa@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "大阪支社",
    position: "マネージャー",
    seatKey: "大阪支社:1F:B-01",
    selfPR:
      "西日本エリアの法人営業チームを統括しています。顧客の現場課題に寄り添った提案を心がけています。",
    hobbyInfo: "グルメ巡り、旅行",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "プロジェクト管理"],
    credentials: ["TOEIC 800点以上", "普通自動車免許"],
    experiences: [
      {
        projectName: "西日本エリア重点顧客開拓",
        roleDescription: "エリアマネージャー",
        startDate: "2024-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP032",
    lastName: "村上",
    firstName: "駿",
    email: "shun.murakami@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "大阪支社",
    position: "主任",
    seatKey: "大阪支社:1F:B-02",
    selfPR: "技術知識を活かしたプリセールス・技術営業を担当しています。",
    hobbyInfo: "サイクリング、コーヒー",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "CAD/CAM", "組み込み制御"],
    credentials: ["機械設計技術者", "普通自動車免許"],
    experiences: [
      {
        projectName: "精密機器メーカー向けカスタム機提案",
        roleDescription: "技術営業担当",
        startDate: "2025-01-01",
        endDate: "2025-12-31",
      },
    ],
  },
  {
    loginId: "EMP033",
    lastName: "近藤",
    firstName: "萌",
    email: "moe.kondo@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "大阪支社",
    position: "一般社員",
    seatKey: "大阪支社:1F:B-03",
    selfPR: "展示会運営やウェビナー企画を通じたリード獲得を担当しています。",
    hobbyInfo: "写真、カフェ巡り",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業"],
    credentials: ["TOEIC 800点以上"],
    experiences: [
      {
        projectName: "関西ものづくりワールド出展企画",
        roleDescription: "運営担当",
        startDate: "2025-06-01",
        endDate: "2025-10-31",
      },
    ],
  },
  {
    loginId: "EMP034",
    lastName: "石井",
    firstName: "悠真",
    email: "yuma.ishii@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "大阪支社",
    position: "一般社員",
    seatKey: "大阪支社:1F:C-01",
    selfPR: "中部・関西エリアの代理店パートナーとの協業営業を担当しています。",
    hobbyInfo: "サッカー、ゲーム",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "生産管理"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "代理店パートナー制度刷新",
        roleDescription: "パートナー担当",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },

  // ---- 人事部（本社 1F / 2F, 大阪支社 1F） ----
  {
    loginId: "EMP035",
    lastName: "斉藤",
    firstName: "恵子",
    email: "keiko.saito@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "人事部",
    location: "本社",
    position: "マネージャー",
    seatKey: "本社:1F:C-02",
    selfPR: "労務管理と働き方改革の推進を担当しています。安心感のある相談窓口を目指しています。",
    hobbyInfo: "茶道、読書",
    failedAttempts: 0,
    isLocked: false,
    skills: ["労務・採用", "プロジェクト管理"],
    credentials: ["社会保険労務士"],
    experiences: [
      {
        projectName: "フレックスタイム制度拡充プロジェクト",
        roleDescription: "プロジェクトリーダー",
        startDate: "2024-06-01",
        endDate: "2025-03-31",
      },
    ],
  },
  {
    loginId: "EMP036",
    lastName: "坂本",
    firstName: "翼",
    email: "tsubasa.sakamoto@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "人事部",
    location: "本社",
    position: "主任",
    seatKey: "本社:1F:D-02",
    selfPR: "新卒・中途エンジニア採用の企画とリクルーティングを担当しています。",
    hobbyInfo: "ランニング、映画鑑賞",
    failedAttempts: 0,
    isLocked: false,
    skills: ["労務・採用", "提案営業"],
    credentials: ["TOEIC 800点以上"],
    experiences: [
      {
        projectName: "エンジニア採用ブランディング刷新",
        roleDescription: "採用リード",
        startDate: "2025-01-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP037",
    lastName: "遠藤",
    firstName: "詩織",
    email: "shiori.endo@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "人事部",
    location: "本社",
    position: "一般社員",
    seatKey: "本社:2F:B-01",
    selfPR: "社内研修プログラムの企画運営と資格取得支援制度を担当しています。",
    hobbyInfo: "お菓子作り、ヨガ",
    failedAttempts: 0,
    isLocked: false,
    skills: ["労務・採用"],
    credentials: ["基本情報技術者"],
    experiences: [
      {
        projectName: "全社DXリスキリング研修企画",
        roleDescription: "運営担当",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP038",
    lastName: "青木",
    firstName: "美月",
    email: "mizuki.aoki@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "人事部",
    location: "大阪支社",
    position: "一般社員",
    seatKey: "大阪支社:1F:C-02",
    selfPR: "大阪支社の総務・労務手続きおよびオンボーディング支援を担当しています。",
    hobbyInfo: "ライブ鑑賞、旅行",
    failedAttempts: 0,
    isLocked: false,
    skills: ["労務・採用"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "新入社員オンボーディング改善",
        roleDescription: "支社担当",
        startDate: "2025-03-01",
        endDate: "2025-10-31",
      },
    ],
  },

  // ---- 情報システム部（本社 2F, 技術センター 3F, 大阪支社 1F） ----
  {
    loginId: "EMP039",
    lastName: "藤井",
    firstName: "智也",
    email: "tomoya.fujii@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "情報システム部",
    location: "本社",
    position: "チーフエンジニア",
    seatKey: "本社:2F:B-02",
    selfPR: "社内Webアプリのアーキテクチャ設計とDevOps環境整備を担当しています。",
    hobbyInfo: "自作PC、キャンプ",
    failedAttempts: 0,
    isLocked: false,
    skills: ["TypeScript", "React", "Node.js", "Docker"],
    credentials: ["応用情報技術者", "AWS SAP"],
    experiences: [
      {
        projectName: "社内認証基盤モダナイズ",
        roleDescription: "リードエンジニア",
        startDate: "2025-01-01",
        endDate: "2025-10-31",
      },
      {
        projectName: "社員情報活用システム開発",
        roleDescription: "技術アドバイザー",
        startDate: "2025-11-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP040",
    lastName: "西村",
    firstName: "花音",
    email: "kanon.nishimura@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "情報システム部",
    location: "本社",
    position: "エンジニア",
    seatKey: "本社:2F:B-03",
    selfPR: "AWSインフラのコード化（IaC）と監視運用自動化を担当しています。",
    hobbyInfo: "猫カフェ巡り、読書",
    failedAttempts: 0,
    isLocked: false,
    skills: ["AWS", "Docker", "Python"],
    credentials: ["AWS SAP", "基本情報技術者"],
    experiences: [
      {
        projectName: "社内システムコンテナ化移行",
        roleDescription: "SRE担当",
        startDate: "2025-02-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP041",
    lastName: "福田",
    firstName: "亮",
    email: "ryo.fukuda@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "情報システム部",
    location: "本社",
    position: "主任",
    seatKey: "本社:2F:C-01",
    selfPR: "データウェアハウス構築とBIツールによる経営データ可視化を推進しています。",
    hobbyInfo: "将棋、料理",
    failedAttempts: 0,
    isLocked: false,
    skills: ["PostgreSQL", "Python", "AWS"],
    credentials: ["データベーススペシャリスト"],
    experiences: [
      {
        projectName: "全社データ分析基盤構築",
        roleDescription: "データエンジニア",
        startDate: "2024-09-01",
        endDate: "2025-09-30",
      },
    ],
  },
  {
    loginId: "EMP042",
    lastName: "太田",
    firstName: "栞",
    email: "shiori.ota@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "情報システム部",
    location: "本社",
    position: "一般社員",
    seatKey: "本社:2F:D-01",
    selfPR: "社内ヘルプデスクの自動化とSaaSアカウント管理効率化に取り組んでいます。",
    hobbyInfo: "ゲーム、アニメ鑑賞",
    failedAttempts: 0,
    isLocked: false,
    skills: ["TypeScript", "Node.js"],
    credentials: ["基本情報技術者"],
    experiences: [
      {
        projectName: "情シス問い合わせチャットボット導入",
        roleDescription: "開発・運用担当",
        startDate: "2025-06-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP043",
    lastName: "三浦",
    firstName: "大地",
    email: "daichi.miura@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "情報システム部",
    location: "技術センター",
    position: "エンジニア",
    seatKey: "技術センター:3F:C-02",
    selfPR: "技術センター内の高速研究ネットワークと開発用検証クラスタを管理しています。",
    hobbyInfo: "自転車、DIY",
    failedAttempts: 0,
    isLocked: false,
    skills: ["Docker", "AWS", "PostgreSQL"],
    credentials: ["応用情報技術者"],
    experiences: [
      {
        projectName: "技術センター開発ネットワーク刷新",
        roleDescription: "インフラ担当",
        startDate: "2025-01-01",
        endDate: "2025-08-31",
      },
    ],
  },
  {
    loginId: "EMP044",
    lastName: "岡本",
    firstName: "莉子",
    email: "riko.okamoto@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "品質保証部",
    location: "大阪支社",
    position: "エンジニア",
    seatKey: "大阪支社:1F:D-01",
    selfPR: "顧客先での品質トラブル解析と再発防止策の水平展開を担当しています。",
    hobbyInfo: "水泳、映画鑑賞",
    failedAttempts: 0,
    isLocked: false,
    skills: ["品質管理", "CAD/CAM"],
    credentials: ["QC検定2級", "機械設計技術者"],
    experiences: [
      {
        projectName: "フィールド品質フィードバック基盤構築",
        roleDescription: "品質分析担当",
        startDate: "2025-03-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP045",
    lastName: "松田",
    firstName: "航",
    email: "wataru.matsuda@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "技術開発部",
    location: "大阪支社",
    position: "エンジニア",
    seatKey: "大阪支社:1F:D-02",
    selfPR: "関西顧客向けのカスタム制御ソフト開発と現地立ち上げ支援を担当しています。",
    hobbyInfo: "サーフィン、ギター",
    failedAttempts: 0,
    isLocked: false,
    skills: ["C++", "Python", "組み込み制御"],
    credentials: ["基本情報技術者", "普通自動車免許"],
    experiences: [
      {
        projectName: "関西顧客向けカスタム制御導入",
        roleDescription: "開発・現地調整担当",
        startDate: "2025-04-01",
        endDate: null,
      },
    ],
  },

  // ---- 座席未割り当て / 失敗回数あり / ロック済みバリエーション（EMP046〜EMP050） ----
  {
    loginId: "EMP046",
    lastName: "中川",
    firstName: "真司",
    email: "shinji.nakagawa@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "本社",
    position: "主任",
    seatKey: null,
    selfPR:
      "全国出張対応のフィールドセールスを担当しています（フリーアドレス運用のため固定席なし）。",
    hobbyInfo: "ご当地グルメ、温泉",
    failedAttempts: 0,
    isLocked: false,
    skills: ["提案営業", "生産管理"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "全国主要工場巡回サポート",
        roleDescription: "フィールド営業",
        startDate: "2024-04-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP047",
    lastName: "中野",
    firstName: "琴音",
    email: "kotone.nakano@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "情報システム部",
    location: "本社",
    position: "エンジニア",
    seatKey: null,
    selfPR: "フルリモート中心で社内フロントエンド共通コンポーネントの整備を担当しています。",
    hobbyInfo: "手芸、音楽鑑賞",
    failedAttempts: 2,
    isLocked: false,
    skills: ["React", "TypeScript"],
    credentials: ["基本情報技術者"],
    experiences: [
      {
        projectName: "社内デザインシステム構築",
        roleDescription: "UIエンジニア",
        startDate: "2025-05-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP048",
    lastName: "原田",
    firstName: "悠人",
    email: "yuto.harada@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "製造部",
    location: "技術センター",
    position: "一般社員",
    seatKey: null,
    selfPR: "現場保全チームとして各ラインを巡回し、設備予防保全を担当しています。",
    hobbyInfo: "釣り、キャンプ",
    failedAttempts: 3,
    isLocked: false,
    skills: ["生産管理", "組み込み制御"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "予防保全点検チェックリスト電子化",
        roleDescription: "保全担当",
        startDate: "2025-02-01",
        endDate: null,
      },
    ],
  },
  {
    loginId: "EMP049",
    lastName: "鈴木",
    firstName: "陽子",
    email: "yoko.suzuki@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "人事部",
    location: "本社",
    position: "主任",
    seatKey: null,
    selfPR: "人事制度の企画と福利厚生プログラムの運営を担当しています。",
    hobbyInfo: "読書、観劇",
    failedAttempts: 5,
    isLocked: true,
    lockedHoursAgo: 4,
    skills: ["労務・採用"],
    credentials: ["社会保険労務士"],
    experiences: [
      {
        projectName: "福利厚生制度見直しプロジェクト",
        roleDescription: "企画担当",
        startDate: "2024-10-01",
        endDate: "2025-06-30",
      },
    ],
  },
  {
    loginId: "EMP050",
    lastName: "中村",
    firstName: "拓海",
    email: "takumi.nakamura@example.com",
    role: "EMPLOYEE",
    passwordType: "employee",
    department: "営業部",
    location: "大阪支社",
    position: "一般社員",
    seatKey: null,
    selfPR: "新規開拓営業と顧客向け製品デモの調整を担当しています。",
    hobbyInfo: "フットサル、ドライブ",
    failedAttempts: 5,
    isLocked: true,
    lockedHoursAgo: 18,
    skills: ["提案営業"],
    credentials: ["普通自動車免許"],
    experiences: [
      {
        projectName: "関西エリア新規開拓キャンペーン",
        roleDescription: "営業担当",
        startDate: "2025-04-01",
        endDate: "2026-01-31",
      },
    ],
  },
];

const THANK_YOU_MESSAGES: MessageSeed[] = [
  {
    senderLoginId: "EMP001",
    receiverLoginId: "EMP002",
    content:
      "新製品制御システムのAPI検証サポートありがとうございました！おかげで予定通りリリースできました。",
    hoursAgo: 1,
  },
  {
    senderLoginId: "EMP027",
    receiverLoginId: "EMP007",
    content:
      "お客様向けの技術説明資料を迅速に作成いただき助かりました！次回提案もよろしくお願いします。",
    hoursAgo: 3,
  },
  {
    senderLoginId: "EMP003",
    receiverLoginId: "EMP039",
    content:
      "社員情報活用システムの認証仕様レビューありがとうございました。とても分かりやすかったです！",
    hoursAgo: 6,
  },
  {
    senderLoginId: "EMP016",
    receiverLoginId: "EMP006",
    content:
      "検査データのPython集計スクリプトを共有してくださりありがとうございます！作業時間が半分になりました。",
    hoursAgo: 10,
  },
  {
    senderLoginId: "EMP020",
    receiverLoginId: "EMP009",
    content:
      "治具のCAD図面を即日修正していただき本当に助かりました。加工ラインも順調に稼働しています！",
    hoursAgo: 15,
  },
  {
    senderLoginId: "EMP008",
    receiverLoginId: "EMP001",
    content:
      "フロントエンドの設計相談に乗っていただきありがとうございました。実装方針がクリアになりました。",
    hoursAgo: 24,
  },
  {
    senderLoginId: "EMP031",
    receiverLoginId: "EMP032",
    content:
      "大阪のお客様先でのデモ対応ありがとうございました！先方からも高い評価をいただきました。",
    hoursAgo: 30,
  },
  {
    senderLoginId: "EMP004",
    receiverLoginId: "EMP040",
    content: "深夜のクラウド移行メンテナンスお疲れさまでした！ノートラブルで完了できて感謝です。",
    hoursAgo: 42,
  },
  {
    senderLoginId: "EMP036",
    receiverLoginId: "EMP012",
    content: "エンジニア採用面接へのご協力ありがとうございます。候補者の方から大変好評でした！",
    hoursAgo: 50,
  },
  {
    senderLoginId: "EMP022",
    receiverLoginId: "EMP010",
    content:
      "工場IoTダッシュボードの改修ありがとうございました。現場の稼働状況が一目で把握できます。",
    hoursAgo: 64,
  },
  {
    senderLoginId: "EMP014",
    receiverLoginId: "EMP041",
    content: "SQLのインデックス設計について的確なアドバイスをいただきありがとうございました！",
    hoursAgo: 76,
  },
  {
    senderLoginId: "EMP035",
    receiverLoginId: "EMP037",
    content: "全社DX研修のアンケートの取りまとめお疲れさまでした。次回企画に活かします！",
    hoursAgo: 90,
  },
  {
    senderLoginId: "EMP024",
    receiverLoginId: "EMP044",
    content:
      "協力工場の品質チェックに同行いただきありがとうございました。課題整理がスムーズに進みました。",
    hoursAgo: 105,
  },
  {
    senderLoginId: "EMP005",
    receiverLoginId: "EMP013",
    content: "AI外観検査ユニットの精度改善素晴らしいです！展示会での発表が楽しみです。",
    hoursAgo: 120,
  },
  {
    senderLoginId: "EMP029",
    receiverLoginId: "EMP042",
    content: "CRM連携の問い合わせ対応を素早く解決していただきありがとうございました！",
    hoursAgo: 140,
  },
  {
    senderLoginId: "EMP015",
    receiverLoginId: "EMP017",
    content: "自動耐久試験ベンチの構築お疲れさまでした。検査の再現性が格段に向上しました！",
    hoursAgo: 168,
  },
  {
    senderLoginId: "EMP026",
    receiverLoginId: "EMP028",
    content:
      "新規顧客向けデモの準備と当日の進行、とても丁寧で良かったです。引き続き頑張りましょう！",
    hoursAgo: 192,
  },
  {
    senderLoginId: "EMP002",
    receiverLoginId: "EMP043",
    content: "検証環境のネットワーク設定変更をすぐに対応していただきありがとうございました！",
    hoursAgo: 216,
  },
];

async function insertMasters<T extends string>(
  client: import("pg").PoolClient,
  table:
    | "departments"
    | "locations"
    | "positions"
    | "skills"
    | "credentials"
    | "experiences"
    | "projects",
  names: T[]
): Promise<Map<T, string>> {
  const map = new Map<T, string>();
  const params: string[] = [];
  const placeholders = names.map((name, index) => {
    const id = uuidv7();
    map.set(name, id);
    params.push(id, name);
    const offset = index * 2;
    return `($${offset + 1}, $${offset + 2})`;
  });
  await client.query(`INSERT INTO ${table} (id, name) VALUES ${placeholders.join(", ")}`, params);
  return map;
}

async function seed() {
  const pool = new Pool({
    connectionString:
      process.env.DATABASE_URL || "postgresql://teamd:teamd@localhost:5432/teamd_dev",
  });

  try {
    console.log("Connecting to database...");
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      console.log("Clearing existing data...");
      await client.query(
        "TRUNCATE TABLE thank_you_messages, employee_projects, employee_experiences, employee_credentials, employee_skills, employees, projects, experiences, credentials, skills, seats, positions, locations, departments, system_settings CASCADE"
      );

      console.log("Inserting system settings...");
      await client.query(
        "INSERT INTO system_settings (key, value) VALUES ('max_failed_attempts', '5') ON CONFLICT (key) DO UPDATE SET value = '5'"
      );

      console.log("Inserting master data...");
      const projectNames = Array.from(
        new Set(EMPLOYEES.flatMap((emp) => emp.experiences.map((proj) => proj.projectName)))
      );
      const deptIdByName = await insertMasters(client, "departments", DEPARTMENTS);
      const locIdByName = await insertMasters(client, "locations", LOCATIONS);
      const posIdByName = await insertMasters(client, "positions", POSITIONS);
      const skillIdByName = await insertMasters(client, "skills", SKILLS);
      const credentialIdByName = await insertMasters(client, "credentials", CREDENTIALS);
      const experienceIdByName = await insertMasters(client, "experiences", EXPERIENCES);
      const projectIdByName = await insertMasters(client, "projects", projectNames);

      console.log("Inserting floor map seats...");
      const seatIdByKey = new Map<string, string>();
      const seatParams: (string | number)[] = [];
      const seatValues = SEAT_TEMPLATES.map((seat, index) => {
        const id = uuidv7();
        const locationId = locIdByName.get(seat.location)!;
        seatIdByKey.set(`${seat.location}:${seat.floor}:${seat.seatCode}`, id);
        seatParams.push(id, locationId, seat.floor, seat.seatCode, seat.x, seat.y);
        const offset = index * 6;
        return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6})`;
      });
      await client.query(
        `INSERT INTO seats (id, location_id, floor, seat_code, x, y) VALUES ${seatValues.join(", ")}`,
        seatParams
      );

      console.log("Inserting employees...");
      const passAdmin = await bcrypt.hash("SecurePassword123", 10);
      const passEmp = await bcrypt.hash("Password123!", 10);

      const empIdByLoginId = new Map<string, string>();
      const empParams: (string | number | boolean | null)[] = [];
      const empValues = EMPLOYEES.map((emp, index) => {
        const id = uuidv7();
        empIdByLoginId.set(emp.loginId, id);
        const seatId = emp.seatKey ? (seatIdByKey.get(emp.seatKey) ?? null) : null;
        if (emp.seatKey && !seatId) {
          throw new Error(`Unknown seatKey: ${emp.seatKey} for ${emp.loginId}`);
        }
        const lockedHoursAgo =
          emp.isLocked && emp.lockedHoursAgo !== undefined ? emp.lockedHoursAgo : null;
        empParams.push(
          id,
          emp.loginId,
          emp.passwordType === "admin" ? passAdmin : passEmp,
          emp.lastName,
          emp.firstName,
          emp.email,
          emp.role,
          deptIdByName.get(emp.department)!,
          locIdByName.get(emp.location)!,
          posIdByName.get(emp.position)!,
          seatId,
          emp.selfPR,
          emp.hobbyInfo,
          emp.failedAttempts,
          emp.isLocked,
          lockedHoursAgo
        );
        const offset = index * 16;
        return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9}, $${offset + 10}, $${offset + 11}, $${offset + 12}, $${offset + 13}, $${offset + 14}, $${offset + 15}, CASE WHEN $${offset + 16}::double precision IS NOT NULL THEN CURRENT_TIMESTAMP - ($${offset + 16}::double precision * INTERVAL '1 hour') ELSE NULL END)`;
      });

      await client.query(
        `INSERT INTO employees (
          id, login_id, password_hash, last_name, first_name, email, role,
          department_id, location_id, position_id, seat_id,
          self_pr, hobby_info, failed_attempts, is_locked, locked_at
        ) VALUES ${empValues.join(", ")}`,
        empParams
      );

      console.log("Assigning employee skills, credentials, experiences, and projects...");
      const empSkillParams: string[] = [];
      const empSkillValues: string[] = [];
      const empCredParams: string[] = [];
      const empCredValues: string[] = [];
      const empExpParams: string[] = [];
      const empExpValues: string[] = [];
      const empProjParams: (string | null)[] = [];
      const empProjValues: string[] = [];

      for (const emp of EMPLOYEES) {
        const employeeId = empIdByLoginId.get(emp.loginId)!;

        for (const skill of emp.skills) {
          const offset = empSkillParams.length;
          empSkillParams.push(employeeId, skillIdByName.get(skill)!);
          empSkillValues.push(`($${offset + 1}, $${offset + 2})`);
        }

        for (const cred of emp.credentials) {
          const offset = empCredParams.length;
          empCredParams.push(employeeId, credentialIdByName.get(cred)!);
          empCredValues.push(`($${offset + 1}, $${offset + 2})`);
        }

        for (const expName of deriveExperienceNames(emp)) {
          const offset = empExpParams.length;
          empExpParams.push(employeeId, experienceIdByName.get(expName)!);
          empExpValues.push(`($${offset + 1}, $${offset + 2})`);
        }

        const seenProjects = new Set<string>();
        for (const proj of emp.experiences) {
          if (seenProjects.has(proj.projectName)) continue;
          seenProjects.add(proj.projectName);
          const offset = empProjParams.length;
          empProjParams.push(
            employeeId,
            projectIdByName.get(proj.projectName)!,
            proj.startDate,
            proj.endDate
          );
          empProjValues.push(`($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`);
        }
      }

      if (empSkillValues.length > 0) {
        await client.query(
          `INSERT INTO employee_skills (employee_id, skill_id) VALUES ${empSkillValues.join(", ")}`,
          empSkillParams
        );
      }
      if (empCredValues.length > 0) {
        await client.query(
          `INSERT INTO employee_credentials (employee_id, credential_id) VALUES ${empCredValues.join(", ")}`,
          empCredParams
        );
      }
      if (empExpValues.length > 0) {
        await client.query(
          `INSERT INTO employee_experiences (employee_id, experience_id) VALUES ${empExpValues.join(", ")}`,
          empExpParams
        );
      }
      if (empProjValues.length > 0) {
        await client.query(
          `INSERT INTO employee_projects (employee_id, project_id, start_date, end_date) VALUES ${empProjValues.join(", ")}`,
          empProjParams
        );
      }

      console.log("Inserting thank-you messages...");
      const msgParams: (string | number)[] = [];
      const msgValues = THANK_YOU_MESSAGES.map((msg, index) => {
        const senderId = empIdByLoginId.get(msg.senderLoginId);
        const receiverId = empIdByLoginId.get(msg.receiverLoginId);
        if (!senderId || !receiverId) {
          throw new Error(
            `Invalid message sender/receiver: ${msg.senderLoginId} -> ${msg.receiverLoginId}`
          );
        }
        msgParams.push(uuidv7(), senderId, receiverId, msg.content, msg.hoursAgo);
        const offset = index * 5;
        return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, CURRENT_TIMESTAMP - ($${offset + 5}::double precision * INTERVAL '1 hour'))`;
      });
      await client.query(
        `INSERT INTO thank_you_messages (id, sender_id, receiver_id, content, created_at) VALUES ${msgValues.join(", ")}`,
        msgParams
      );

      await client.query("COMMIT");

      console.log("Seed completed successfully!");
      console.log(
        `Summary: departments=${DEPARTMENTS.length}, locations=${LOCATIONS.length}, positions=${POSITIONS.length}, skills=${SKILLS.length}, credentials=${CREDENTIALS.length}, experiences=${EXPERIENCES.length}, projects=${projectNames.length}, seats=${SEAT_TEMPLATES.length}, employees=${EMPLOYEES.length}, empExperiences=${empExpValues.length}, empProjects=${empProjValues.length}, messages=${THANK_YOU_MESSAGES.length}`
      );
      console.log("Admin user: login_id=EMP001, password=SecurePassword123, role=ADMIN");
      console.log("Other admins: login_id=EMP003 / EMP004, password=Password123!, role=ADMIN");
      console.log(
        "Employee users: login_id=EMP002, EMP005..EMP050, password=Password123!, role=EMPLOYEE"
      );
      console.log("Locked users: login_id=EMP049, EMP050 (is_locked=TRUE)");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Seeding error:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

seed();
