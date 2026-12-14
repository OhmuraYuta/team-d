"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ApiError, deleteEmployee, getAdminEmployee, getEmployee, unlockUser } from "@/lib/api";
import type { AdminEmployeeDetail, EmployeeDetail } from "@/lib/types";
import { LoadingOverlay } from "@/components/ui";
import { lastHomeHref, rememberHomeStatusMessage } from "@/components/employee-search";
import { DeleteEmployeeDialog } from "../_components/DeleteEmployeeDialog";
import { EmployeeDetailView } from "../_components/EmployeeDetailView";
import { EmployeeFormView } from "../_components/EmployeeFormView";
import { UnlockUserDialog } from "../_components/UnlockUserDialog";

type State =
  | { status: "loading" }
  | { status: "ok"; employee: EmployeeDetail }
  | { status: "not-found" }
  | { status: "error" };

type EditState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "editing"; initialEmployee: AdminEmployeeDetail };

/** 社員情報詳細（/employees/[id]）。管理者は詳細画面内で編集・削除が可能。 */
export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [editState, setEditState] = useState<EditState>({ status: "idle" });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isUnlockDialogOpen, setIsUnlockDialogOpen] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // 戻り先はトップ画面の検索条件つきURL。sessionStorage を読むためハイドレーション後に反映する
  const [backHref, setBackHref] = useState("/");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBackHref(lastHomeHref());
  }, []);

  const fetchEmployee = useCallback(async (employeeId: string) => {
    const employee = await getEmployee(employeeId);
    return employee;
  }, []);

  // 社員が切り替わるたびに取得し直す。外部（API）との同期なので effect が適切。
  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "loading" });
    setEditState({ status: "idle" });
    setStatusMessage(null);
    setEditLoadError(null);
    setIsDeleteDialogOpen(false);
    setDeleteError(null);
    setIsUnlockDialogOpen(false);
    setUnlockError(null);
    fetchEmployee(id)
      .then((employee) => {
        if (!active) return;
        setState(employee ? { status: "ok", employee } : { status: "not-found" });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const notFound = err instanceof ApiError && (err.status === 404 || err.status === 400);
        setState({ status: notFound ? "not-found" : "error" });
      });
    return () => {
      active = false;
    };
  }, [id, fetchEmployee]);

  const handleStartAdminEdit = async () => {
    if (editState.status === "loading") return;
    setStatusMessage(null);
    setEditLoadError(null);
    setEditState({ status: "loading" });
    try {
      const adminEmployee = await getAdminEmployee(id);
      setEditState({ status: "editing", initialEmployee: adminEmployee });
    } catch {
      setEditState({ status: "idle" });
      setEditLoadError("編集データの取得に失敗しました。時間をおいて再度お試しください。");
    }
  };

  const handleAdminEditSaved = async ({ photoChanged }: { photoChanged: boolean }) => {
    try {
      const updated = await fetchEmployee(id);
      if (updated) {
        setState({ status: "ok", employee: updated });
      }
      if (photoChanged) {
        setPhotoVersion((v) => v + 1);
      }
      setEditState({ status: "idle" });
      setStatusMessage("社員情報を更新しました。");
    } catch {
      setEditState({ status: "idle" });
      setState({ status: "error" });
    }
  };

  const handleRequestAdminDelete = () => {
    setStatusMessage(null);
    setEditLoadError(null);
    setDeleteError(null);
    setIsDeleteDialogOpen(true);
  };

  const handleCloseDeleteDialog = () => {
    if (isDeleting) return;
    setIsDeleteDialogOpen(false);
    setDeleteError(null);
    setIsUnlockDialogOpen(false);
    setUnlockError(null);
  };

  const handleConfirmDelete = async () => {
    if (isDeleting || state.status !== "ok") return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteEmployee(state.employee.id);
      rememberHomeStatusMessage(
        `社員「${state.employee.lastName} ${state.employee.firstName}（${state.employee.employeeId}）」を削除しました。`
      );
      setIsDeleteDialogOpen(false);
      router.replace(backHref);
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.body &&
        typeof err.body === "object" &&
        "message" in err.body &&
        typeof (err.body as { message?: unknown }).message === "string"
      ) {
        setDeleteError((err.body as { message: string }).message);
      } else {
        setDeleteError("社員の削除に失敗しました。時間をおいて再度お試しください。");
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRequestAdminUnlock = () => {
    setStatusMessage(null);
    setEditLoadError(null);
    setUnlockError(null);
    setIsUnlockDialogOpen(true);
  };

  const handleCloseUnlockDialog = () => {
    if (isUnlocking) return;
    setIsUnlockDialogOpen(false);
    setUnlockError(null);
  };

  const handleConfirmUnlock = async () => {
    if (isUnlocking || state.status !== "ok") return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const res = await unlockUser(state.employee.id);
      setState((prev) =>
        prev.status === "ok"
          ? {
              ...prev,
              employee: {
                ...prev.employee,
                isLocked: false,
                failedAttempts: 0,
                lockedAt: null,
              },
            }
          : prev
      );
      setIsUnlockDialogOpen(false);
      setStatusMessage(res.message || "アカウントロックを解除しました。");
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.body &&
        typeof err.body === "object" &&
        "message" in err.body &&
        typeof (err.body as { message?: unknown }).message === "string"
      ) {
        setUnlockError((err.body as { message: string }).message);
      } else {
        setUnlockError("アカウントロックの解除に失敗しました。時間をおいて再度お試しください。");
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  const isEditing = editState.status === "editing";

  return (
    <div className="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
      {isEditing ? (
        <button
          type="button"
          onClick={() => setEditState({ status: "idle" })}
          className="mb-2.5 inline-flex shrink-0 cursor-pointer items-center gap-3 self-start text-base md:mb-[15px]"
        >
          <img src="/images/icons/back.svg" alt="" width={6} height={11} />
          社員情報編集
        </button>
      ) : (
        <Link
          href={backHref}
          className="mb-2.5 inline-flex shrink-0 items-center gap-3 self-start text-base md:mb-[15px]"
        >
          <img src="/images/icons/back.svg" alt="" width={6} height={11} />
          社員情報詳細
        </Link>
      )}

      {state.status === "loading" && <LoadingOverlay label="読み込み中" />}
      {state.status === "ok" && isEditing && (
        <EmployeeFormView
          mode="edit"
          initialEmployee={editState.initialEmployee}
          onSaved={handleAdminEditSaved}
          onCancel={() => setEditState({ status: "idle" })}
        />
      )}
      {state.status === "ok" && !isEditing && (
        <>
          <EmployeeDetailView
            employee={state.employee}
            onStartAdminEdit={handleStartAdminEdit}
            onRequestAdminDelete={handleRequestAdminDelete}
            onRequestAdminUnlock={handleRequestAdminUnlock}
            isLoadingAdminEdit={editState.status === "loading"}
            externalStatusMessage={statusMessage}
            externalErrorMessage={editLoadError}
            photoVersion={photoVersion}
            onProfileUpdated={({ selfPR, hobbyInfo }) => {
              setState((prev) =>
                prev.status === "ok"
                  ? { ...prev, employee: { ...prev.employee, selfPR, hobbyInfo } }
                  : prev
              );
            }}
          />
          <DeleteEmployeeDialog
            open={isDeleteDialogOpen}
            employeeName={`${state.employee.lastName} ${state.employee.firstName}`}
            employeeCode={state.employee.employeeId}
            deleting={isDeleting}
            error={deleteError}
            onClose={handleCloseDeleteDialog}
            onConfirm={handleConfirmDelete}
          />
          <UnlockUserDialog
            open={isUnlockDialogOpen}
            employeeName={`${state.employee.lastName} ${state.employee.firstName}`}
            employeeCode={state.employee.employeeId}
            unlocking={isUnlocking}
            error={unlockError}
            onClose={handleCloseUnlockDialog}
            onConfirm={handleConfirmUnlock}
          />
        </>
      )}
      {state.status === "not-found" && <Notice>指定された社員が見つかりませんでした。</Notice>}
      {state.status === "error" && (
        <Notice>社員情報を取得できませんでした。時間をおいて再度お試しください。</Notice>
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-input bg-card px-5 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
