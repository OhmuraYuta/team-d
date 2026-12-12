"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { buildNavItems, LOGOUT_NAV_ITEM, type NavItem } from "./nav-items";

interface NavListProps {
  /** 項目クリック時に呼ぶ（スマホのドロワーを閉じる用途） */
  onNavigate?: () => void;
  items?: NavItem[];
}

/**
 * ナビゲーション項目のリスト。PCサイドバーとスマホのドロワーで共通利用する。
 * 1行50px・アイコン16px枠・ラベル14px medium、選択中は背景 --sidebar-active（Figma準拠）。
 */
export function NavList({ onNavigate, items }: NavListProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const visibleItems = (items ?? buildNavItems(user?.id)).filter(
    (item) => !item.adminOnly || user?.role === "ADMIN"
  );

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    onNavigate?.();
    try {
      await signOut();
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <nav className="flex flex-col">
      {visibleItems.map((item) => {
        const isActive =
          item.exact || item.href === "/"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex h-[50px] items-center gap-3 px-5 text-sm font-medium text-white transition",
              isActive ? "bg-sidebar-active" : "hover:bg-sidebar-active/60"
            )}
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              <img src={item.icon} alt="" className="block shrink-0" />
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        disabled={signingOut}
        onClick={handleLogout}
        className="flex h-[50px] w-full cursor-pointer items-center gap-3 px-5 text-left text-sm font-medium text-white transition hover:bg-sidebar-active/60 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="flex size-4 shrink-0 items-center justify-center">
          <img src={LOGOUT_NAV_ITEM.icon} alt="" className="block shrink-0" />
        </span>
        <span>{LOGOUT_NAV_ITEM.label}</span>
      </button>
    </nav>
  );
}
