"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import type { EmployeeDetail, EmployeeProject } from "@/lib/types";
import { Badge, Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { DetailSection } from "./DetailSection";
import { ProfileEditDialog } from "./ProfileEditDialog";
import { ThankYouPanel } from "./ThankYouPanel";

/** 値が無ければ「-」（実APIは未設定を空文字で返すことがある） */
function orDash(value: string | null | undefined): string {
  return value && value.trim() !== "" ? value : "-";
}

/** "2024-01-01" → "2024年1月" */
function formatYearMonth(date: string): string {
  const [y, m] = date.split("-");
  return `${y}年${Number(m)}月`;
}

function formatPeriod({ startDate, endDate }: EmployeeProject): string {
  if (!startDate && !endDate) return "";
  if (startDate && endDate) return `${formatYearMonth(startDate)}～${formatYearMonth(endDate)}`;
  if (startDate) return `${formatYearMonth(startDate)}～現在`;
  return `～${formatYearMonth(endDate!)}`;
}

function formatLockedAt(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * 社員情報詳細の本体（Figma「06-01 社員情報詳細」右側 / スマホ版）。
 * 置かれる幅で配置が変わるため、ビューポートではなくコンテナクエリ（@container）で
 * レイアウトを切り替える。スマホ版の開閉はビューポート（md）基準。
 * PC（xl以上）は画面の高さに収め、下段のカードが残りの高さを分け合う（中身が多いカードは中でスクロール）。
 * 高さの低いPC（xl-short: 1366×768 等）は写真・文字・余白を詰めて一画面に収める。
 * それでも足りない極端に低い画面ではカードを潰さず（最低120px）、詳細全体をスクロールさせる。
 */
export function EmployeeDetailView({
  employee,
  onProfileUpdated,
  onStartAdminEdit,
  onRequestAdminDelete,
  onRequestAdminUnlock,
  isLoadingAdminEdit = false,
  externalStatusMessage = null,
  externalErrorMessage = null,
  photoVersion = 0,
}: {
  employee: EmployeeDetail;
  onProfileUpdated?: (updated: { selfPR: string; hobbyInfo: string }) => void;
  onStartAdminEdit?: () => void;
  onRequestAdminDelete?: () => void;
  onRequestAdminUnlock?: () => void;
  isLoadingAdminEdit?: boolean;
  externalStatusMessage?: string | null;
  externalErrorMessage?: string | null;
  photoVersion?: number;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const isSelf = user?.id === employee.id;
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const name = `${employee.lastName} ${employee.firstName}`;
  const seat = employee.seat ?? null;
  const photoSrc =
    employee.photoUrl && photoVersion > 0 && employee.photoUrl.startsWith("/uploads/")
      ? `${employee.photoUrl}?v=${photoVersion}`
      : employee.photoUrl;
  const activeStatusMessage = statusMessage ?? externalStatusMessage;
  const showAdminEdit = isAdmin && Boolean(onStartAdminEdit);
  const showAdminDelete = isAdmin && !isSelf && Boolean(onRequestAdminDelete);
  const showAdminUnlock = isAdmin && employee.isLocked === true && Boolean(onRequestAdminUnlock);
  const formattedLockedAt = formatLockedAt(employee.lockedAt);
  const showSelfProfileEdit = !showAdminEdit && isSelf;
  const showPasswordChange = isAdmin || isSelf;
  const passwordChangeMode: "self" | "admin" = isAdmin ? "admin" : "self";

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "部署", value: orDash(employee.department) },
    { label: "役職", value: orDash(employee.position) },
    { label: "拠点", value: orDash(employee.location) },
    { label: "趣味", value: orDash(employee.hobbyInfo) },
    {
      label: "座席",
      value: seat ? (
        <span className="inline-flex flex-col items-end @4xl:relative xl-short:flex-row xl-short:items-center xl-short:gap-4">
          <span className="self-start">
            {employee.location ? `${employee.location} ` : ""}
            {seat.floor} / {seat.seatCode}
          </span>
          <Link
            href={`/floor-map?employeeId=${employee.id}`}
            className="flex items-center gap-[5px] border-b border-black text-sm leading-tight @4xl:absolute @4xl:top-full @4xl:right-0 @4xl:text-base @4xl:whitespace-nowrap xl-short:static xl-short:text-sm"
          >
            座席を確認する
            <img
              src="/images/icons/external-link.svg"
              alt=""
              width={16}
              height={16}
              className="size-3.5 @4xl:size-4"
            />
          </Link>
        </span>
      ) : (
        "-"
      ),
    },
    { label: "社内メール", value: <span className="break-all">{orDash(employee.email)}</span> },
  ];

  return (
    <div className="@container xl:-mx-1 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:overflow-y-auto xl:px-1 xl:pb-1.5">
      {activeStatusMessage && (
        <p
          role="status"
          className="mb-2.5 shrink-0 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success md:mb-4 xl-short:mb-2"
        >
          {activeStatusMessage}
        </p>
      )}
      {externalErrorMessage && (
        <p
          role="alert"
          className="mb-2.5 shrink-0 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive md:mb-4 xl-short:mb-2"
        >
          {externalErrorMessage}
        </p>
      )}
      {showAdminUnlock && (
        <div
          role="region"
          aria-label="アカウントロック状態"
          className="mb-2.5 flex shrink-0 flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:mb-4 xl-short:mb-2"
        >
          <div className="min-w-0 text-sm text-destructive">
            <p className="font-semibold">このアカウントはロックされています。</p>
            <p className="mt-0.5 text-xs text-destructive/90">
              {typeof employee.failedAttempts === "number" && (
                <span>ログイン失敗回数: {employee.failedAttempts}回</span>
              )}
              {typeof employee.failedAttempts === "number" && formattedLockedAt && (
                <span aria-hidden="true"> / </span>
              )}
              {formattedLockedAt && <span>ロック日時: {formattedLockedAt}</span>}
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isLoadingAdminEdit}
            onClick={() => {
              setStatusMessage(null);
              onRequestAdminUnlock?.();
            }}
            className="shrink-0 font-bold"
          >
            ロック解除
          </Button>
        </div>
      )}
      {/* プロフィール + ありがとうメッセージ。広い幅では1枚のカードにまとめる */}
      <div className="grid shrink-0 gap-2.5 md:gap-[22px] @3xl:grid-cols-[minmax(0,1fr)_280px] @3xl:gap-5 @5xl:rounded-lg @5xl:border @5xl:border-input @5xl:bg-card @5xl:p-2.5 @5xl:shadow-card">
        <div className="rounded-lg border border-input bg-card md:shadow-card @5xl:rounded-none @5xl:border-0 @5xl:shadow-none">
          {/* スマホ */}
          <div className="md:hidden">
            <div className="flex items-start gap-[26px] px-[17px] pt-[9px] pb-[21px]">
              <Photo src={photoSrc} name={name} className="size-20" />
              <div className="min-w-0 flex-1 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-2xl">{name}</p>
                    {showAdminUnlock && <Badge variant="destructive">ロック中</Badge>}
                  </div>
                  {(showAdminEdit ||
                    showAdminDelete ||
                    showSelfProfileEdit ||
                    showPasswordChange) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {showAdminEdit && (
                        <AdminEditButton
                          isLoading={isLoadingAdminEdit}
                          onClick={() => {
                            setStatusMessage(null);
                            onStartAdminEdit?.();
                          }}
                        />
                      )}
                      {showSelfProfileEdit && (
                        <EditProfileButton
                          onClick={() => {
                            setStatusMessage(null);
                            setIsEditOpen(true);
                          }}
                        />
                      )}
                      {showPasswordChange && (
                        <ChangePasswordButton
                          disabled={isLoadingAdminEdit}
                          onClick={() => {
                            setStatusMessage(null);
                            setIsPasswordDialogOpen(true);
                          }}
                        />
                      )}
                      {showAdminDelete && (
                        <AdminDeleteButton
                          disabled={isLoadingAdminEdit}
                          onClick={() => {
                            setStatusMessage(null);
                            onRequestAdminDelete?.();
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
                <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-[72px]">
                  <dt>社員ID</dt>
                  <dd>{employee.employeeId}</dd>
                </dl>
              </div>
            </div>
            <dl className="grid grid-cols-[136px_minmax(0,1fr)] gap-y-4 border-t border-input px-6 pt-[22px] pb-[18px]">
              {rows.map((r) => (
                <InfoRow key={r.label} label={r.label} value={r.value} />
              ))}
            </dl>
          </div>

          {/* PC・タブレット */}
          <div className="hidden gap-6 p-4 md:flex @4xl:gap-10 @5xl:px-1 @5xl:py-[19px] xl-short:@5xl:py-3">
            <Photo
              src={photoSrc}
              name={name}
              className="h-[180px] w-[150px] text-xl @4xl:h-[280px] @4xl:w-[230px] @4xl:text-2xl xl-short:h-[220px] xl-short:w-[180px] xl-short:text-xl"
            />
            <dl className="grid min-w-0 flex-1 grid-cols-[110px_minmax(0,1fr)] content-start gap-y-3 text-base @4xl:-mt-1.5 @4xl:grid-cols-[193px_minmax(0,1fr)] @4xl:gap-y-5 @4xl:text-xl @4xl:leading-[1.2] xl-short:mt-0 xl-short:grid-cols-[140px_minmax(0,1fr)] xl-short:gap-y-2 xl-short:text-base">
              <dd className="col-span-2 flex flex-wrap items-center justify-between gap-2 text-xl @4xl:text-2xl xl-short:text-xl">
                <span className="flex flex-wrap items-center gap-2">
                  <span>{name}</span>
                  {showAdminUnlock && <Badge variant="destructive">ロック中</Badge>}
                </span>
                {(showAdminEdit ||
                  showAdminDelete ||
                  showSelfProfileEdit ||
                  showPasswordChange) && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {showAdminEdit && (
                      <AdminEditButton
                        isLoading={isLoadingAdminEdit}
                        onClick={() => {
                          setStatusMessage(null);
                          onStartAdminEdit?.();
                        }}
                      />
                    )}
                    {showSelfProfileEdit && (
                      <EditProfileButton
                        onClick={() => {
                          setStatusMessage(null);
                          setIsEditOpen(true);
                        }}
                        className="shrink-0"
                      />
                    )}
                    {showPasswordChange && (
                      <ChangePasswordButton
                        disabled={isLoadingAdminEdit}
                        onClick={() => {
                          setStatusMessage(null);
                          setIsPasswordDialogOpen(true);
                        }}
                        className="shrink-0"
                      />
                    )}
                    {showAdminDelete && (
                      <AdminDeleteButton
                        disabled={isLoadingAdminEdit}
                        onClick={() => {
                          setStatusMessage(null);
                          onRequestAdminDelete?.();
                        }}
                      />
                    )}
                  </div>
                )}
              </dd>
              <InfoRow label="社員ID" value={employee.employeeId} />
              {rows.map((r) => (
                <InfoRow key={r.label} label={r.label} value={r.value} />
              ))}
            </dl>
          </div>
        </div>

        <ThankYouPanel
          receiverId={employee.id}
          className="md:shadow-card @5xl:h-[320px] @5xl:shadow-none xl-short:@5xl:h-[244px]"
        />
      </div>

      {/* スキル・資格・業務経験 / 過去プロジェクト・自己PR（スマホは業務経験を資格より先に並べる） */}
      <div className="mt-2.5 flex flex-col gap-2.5 md:mt-[22px] md:grid md:gap-x-8 md:gap-y-[22px] xl:flex-1 xl:auto-rows-[minmax(120px,1fr)] @2xl:grid-cols-2 @3xl:grid-cols-6 xl-short:mt-3 xl-short:gap-y-3">
        <DetailSection
          title="スキル"
          summary={`${employee.skills.length}件のスキル`}
          className="@3xl:col-span-2"
        >
          {employee.skills.length === 0 ? (
            "-"
          ) : (
            <ul className="grid grid-cols-3 gap-x-4 gap-y-2.5 md:grid-cols-[repeat(auto-fill,minmax(96px,1fr))] md:gap-x-[30px] md:gap-y-5">
              {employee.skills.map((s) => (
                <li
                  key={s}
                  title={s}
                  className="truncate rounded-[5px] bg-skill-bg px-1 py-1.5 text-center text-xs font-bold text-skill-text md:text-base"
                >
                  {s}
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
        <DetailSection
          title="資格"
          summary={`${employee.credentials.length}件の資格`}
          className="order-3 md:order-none @3xl:col-span-2"
        >
          <BulletList items={employee.credentials} />
        </DetailSection>
        <DetailSection
          title="業務経験"
          summary={`${employee.experiences.length}件の業務経験`}
          className="order-2 md:order-none @3xl:col-span-2"
        >
          <BulletList items={employee.experiences} />
        </DetailSection>
        <DetailSection
          title="過去プロジェクト"
          summary={`${employee.projects.length}件のプロジェクト`}
          className="order-4 md:order-none @3xl:col-span-3"
        >
          {employee.projects.length === 0 ? (
            "-"
          ) : (
            <ul className="flex flex-col gap-3">
              {employee.projects.map((project, i) => {
                const period = formatPeriod(project);
                return (
                  <li key={`${project.name}-${i}`}>
                    <p>・{project.name}</p>
                    {period && <p className="pl-[1em] text-[10px] md:text-xs">{period}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </DetailSection>
        <DetailSection title="自己PR" className="order-5 md:order-none @3xl:col-span-3">
          <p className="whitespace-pre-wrap">{orDash(employee.selfPR)}</p>
        </DetailSection>
      </div>

      {showSelfProfileEdit && (
        <ProfileEditDialog
          open={isEditOpen}
          initialSelfPR={employee.selfPR ?? ""}
          initialHobbyInfo={employee.hobbyInfo ?? ""}
          onClose={() => setIsEditOpen(false)}
          onSaved={({ selfPR, hobbyInfo, message }) => {
            onProfileUpdated?.({ selfPR, hobbyInfo });
            setStatusMessage(message);
            setIsEditOpen(false);
          }}
        />
      )}

      {showPasswordChange && (
        <ChangePasswordDialog
          open={isPasswordDialogOpen}
          mode={passwordChangeMode}
          targetEmployee={{
            id: employee.id,
            employeeId: employee.employeeId,
            name,
          }}
          onClose={() => setIsPasswordDialogOpen(false)}
          onSaved={(message) => {
            setStatusMessage(message);
            setIsPasswordDialogOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AdminEditButton({
  onClick,
  isLoading,
  className,
}: {
  onClick: () => void;
  isLoading: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="primary"
      size="sm"
      isLoading={isLoading}
      onClick={onClick}
      className={cn("font-bold", className)}
    >
      社員情報を編集
    </Button>
  );
}

function AdminDeleteButton({
  onClick,
  disabled,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "border-destructive/40 font-bold text-destructive hover:bg-destructive/10",
        className
      )}
    >
      社員を削除
    </Button>
  );
}

function EditProfileButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} className={className}>
      プロフィールを編集
    </Button>
  );
}

function ChangePasswordButton({
  onClick,
  disabled,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      className={className}
    >
      パスワードを変更
    </Button>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="min-w-0">{value}</dd>
    </>
  );
}

function BulletList({ items }: { items: string[] }) {
  if (items.length === 0) return <>-</>;
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>・{item}</li>
      ))}
    </ul>
  );
}

/** 顔写真。未登録のときは枠だけ表示する（Figmaの「顔写真」枠） */
function Photo({ src, name, className }: { src: string | null; name: string; className?: string }) {
  if (src) {
    return (
      <img
        src={src}
        alt={`${name}の顔写真`}
        className={cn("shrink-0 rounded-lg border border-input object-cover", className)}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg border border-input text-muted-foreground",
        className
      )}
    >
      写真なし
    </div>
  );
}
