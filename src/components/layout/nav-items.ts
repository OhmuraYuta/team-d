// アプリ共通のナビゲーション定義。PCサイドバーとスマホのドロワーで共有する。
// Figmaデザイン（トップ画面のサイドバー / スマホのハンバーガーメニュー）準拠。

export interface NavItem {
  label: string;
  href: string;
  /** public 配下の書き出しアイコン（白） */
  icon: string;
  /** 管理者のみ表示する項目か（AI_SPECIFICATION.md 2. ロールと権限） */
  adminOnly?: boolean;
  /** パス完全一致でのみアクティブ状態にするか */
  exact?: boolean;
}

/**
 * ログイン中ユーザーの ID に応じたナビゲーション項目一覧を組み立てる。
 * Figma（1105:184）の上からの並び順（ホーム / フロアマップ / プロフィール / 管理者メニュー）に準拠。
 */
export function buildNavItems(userId?: string): NavItem[] {
  return [
    { label: "ホーム", href: "/", icon: "/images/icons/nav-home.svg", exact: true },
    { label: "フロアマップ", href: "/floor-map", icon: "/images/icons/nav-floormap.svg" },
    ...(userId
      ? [
          {
            label: "プロフィール",
            href: `/employees/${userId}`,
            icon: "/images/icons/nav-profile.svg",
            exact: true,
          },
        ]
      : []),
    {
      label: "管理者メニュー",
      href: "/admin",
      icon: "/images/icons/nav-admin.svg",
      adminOnly: true,
    },
  ];
}

export const NAV_ITEMS: NavItem[] = buildNavItems();

export const LOGOUT_NAV_ITEM = {
  label: "ログアウト",
  icon: "/images/icons/nav-logout.svg",
} as const;
