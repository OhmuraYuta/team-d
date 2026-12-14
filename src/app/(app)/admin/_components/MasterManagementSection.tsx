"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  ApiError,
  createMasterItem,
  deleteMasterItem,
  getMasterItems,
  updateMasterItem,
} from "@/lib/api";
import {
  MASTER_CONFIG_LIST,
  MASTER_NAME_MAX_LENGTH,
  type MasterConfig,
  type MasterType,
} from "@/lib/masters";
import type { MasterItem } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Spinner,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { DeleteMasterDialog } from "./DeleteMasterDialog";

type MasterItemsByType = Record<MasterType, MasterItem[]>;

function createEmptyMasterMap(): MasterItemsByType {
  return {
    departments: [],
    locations: [],
    positions: [],
    skills: [],
    credentials: [],
    experiences: [],
    projects: [],
  };
}

function sortMasterItems(items: MasterItem[]): MasterItem[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (
    err instanceof ApiError &&
    err.body &&
    typeof err.body === "object" &&
    "message" in err.body &&
    typeof (err.body as { message?: unknown }).message === "string"
  ) {
    return (err.body as { message: string }).message;
  }
  return fallback;
}

/**
 * 管理者向けマスタ管理セクション（AI_SPECIFICATION.md 5.5）。
 * 部署・拠点・役職・スキル・資格・業務経験・過去プロジェクトの一覧閲覧・新規追加・名称変更・削除を行う。
 */
export function MasterManagementSection() {
  const tabIdPrefix = useId();
  const addHeadingId = useId();
  const addInputId = useId();
  const addErrorId = useId();
  const filterInputId = useId();
  const editErrorId = useId();

  const tabButtonRefs = useRef<Partial<Record<MasterType, HTMLButtonElement | null>>>({});
  const addInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const [activeType, setActiveType] = useState<MasterType>("locations");
  const [itemsByType, setItemsByType] = useState<MasterItemsByType>(createEmptyMasterMap);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  // 追加フォームの状態
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // 絞り込み検索・操作フィードバック
  const [filterText, setFilterText] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // インライン編集の状態
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [updating, setUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // 削除確認ダイアログの状態
  const [deleteTarget, setDeleteTarget] = useState<MasterItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activeConfig: MasterConfig = useMemo(
    () => MASTER_CONFIG_LIST.find((c) => c.type === activeType) ?? MASTER_CONFIG_LIST[0],
    [activeType]
  );

  useEffect(() => {
    let active = true;
    void Promise.all(
      MASTER_CONFIG_LIST.map(async (config) => {
        const items = await getMasterItems(config.type);
        return [config.type, items] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        const next = createEmptyMasterMap();
        for (const [type, items] of entries) {
          next[type] = items;
        }
        setItemsByType(next);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          extractApiErrorMessage(
            err,
            "マスタ一覧の取得に失敗しました。時間をおいて再度お試しください。"
          )
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadCount]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadCount((count) => count + 1);
  };

  const selectTab = (nextType: MasterType, moveFocus = false) => {
    setActiveType(nextType);
    setNewName("");
    setAddError(null);
    setFilterText("");
    setEditingId(null);
    setEditingName("");
    setEditError(null);
    setStatusMessage(null);
    setDeleteTarget(null);
    setDeleteError(null);

    const button = tabButtonRefs.current[nextType];
    if (button) {
      if (typeof button.scrollIntoView === "function") {
        button.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      if (moveFocus) {
        button.focus();
      }
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = MASTER_CONFIG_LIST.length;
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % count;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + count) % count;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = count - 1;
    }
    if (nextIndex !== null) {
      e.preventDefault();
      selectTab(MASTER_CONFIG_LIST[nextIndex].type, true);
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (adding) return;

    const trimmed = newName.trim();
    if (!trimmed) {
      setAddError(`${activeConfig.label}名を入力してください。`);
      addInputRef.current?.focus();
      return;
    }
    if (trimmed.length > MASTER_NAME_MAX_LENGTH) {
      setAddError(`${activeConfig.label}名は${MASTER_NAME_MAX_LENGTH}文字以内で入力してください。`);
      addInputRef.current?.focus();
      return;
    }

    setAdding(true);
    setAddError(null);
    setStatusMessage(null);
    const targetType = activeType;

    try {
      const res = await createMasterItem(targetType, trimmed);
      setItemsByType((prev) => ({
        ...prev,
        [targetType]: sortMasterItems([...prev[targetType], res.item]),
      }));
      setNewName("");
      setStatusMessage(res.message);
      addInputRef.current?.focus();
    } catch (err: unknown) {
      setAddError(extractApiErrorMessage(err, `${activeConfig.label}の登録に失敗しました。`));
      addInputRef.current?.focus();
    } finally {
      setAdding(false);
    }
  };

  const startEditing = (item: MasterItem) => {
    setEditingId(item.id);
    setEditingName(item.name);
    setEditError(null);
    setStatusMessage(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingName("");
    setEditError(null);
  };

  const handleEditSubmit = async (e: FormEvent, item: MasterItem) => {
    e.preventDefault();
    if (updating) return;

    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditError(`${activeConfig.label}名を入力してください。`);
      editInputRef.current?.focus();
      return;
    }
    if (trimmed.length > MASTER_NAME_MAX_LENGTH) {
      setEditError(
        `${activeConfig.label}名は${MASTER_NAME_MAX_LENGTH}文字以内で入力してください。`
      );
      editInputRef.current?.focus();
      return;
    }
    if (trimmed === item.name) {
      cancelEditing();
      return;
    }

    setUpdating(true);
    setEditError(null);
    setStatusMessage(null);
    const targetType = activeType;

    try {
      const res = await updateMasterItem(targetType, item.id, trimmed);
      setItemsByType((prev) => ({
        ...prev,
        [targetType]: sortMasterItems(
          prev[targetType].map((entry) => (entry.id === item.id ? res.item : entry))
        ),
      }));
      cancelEditing();
      setStatusMessage(res.message);
    } catch (err: unknown) {
      setEditError(extractApiErrorMessage(err, `${activeConfig.label}の更新に失敗しました。`));
      editInputRef.current?.focus();
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmDelete = async (item: MasterItem) => {
    if (deleting) return;

    setDeleting(true);
    setDeleteError(null);
    setStatusMessage(null);
    const targetType = activeType;

    try {
      await deleteMasterItem(targetType, item.id);
      setItemsByType((prev) => ({
        ...prev,
        [targetType]: prev[targetType].filter((entry) => entry.id !== item.id),
      }));
      if (editingId === item.id) {
        cancelEditing();
      }
      setDeleteTarget(null);
      setStatusMessage(`「${item.name}」を削除しました。`);
    } catch (err: unknown) {
      setDeleteError(extractApiErrorMessage(err, `${activeConfig.label}の削除に失敗しました。`));
    } finally {
      setDeleting(false);
    }
  };

  const activeItems = itemsByType[activeType];
  const normalizedFilter = filterText.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    if (!normalizedFilter) return activeItems;
    return activeItems.filter((item) => item.name.toLowerCase().includes(normalizedFilter));
  }, [activeItems, normalizedFilter]);

  const activeTabId = `${tabIdPrefix}-tab-${activeType}`;

  return (
    <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <CardHeader className="shrink-0 border-b border-border pb-0">
        <div className="pb-2">
          <CardTitle>マスタ管理</CardTitle>
        </div>

        {/* 単一行の横スクロール対応タブリスト（選択状態は色と下線ボーダーの両方で表現） */}
        <div
          role="tablist"
          aria-label="マスタ種別"
          className="-mx-5 flex flex-nowrap overflow-x-auto px-5"
        >
          {MASTER_CONFIG_LIST.map((config, index) => {
            const isSelected = config.type === activeType;
            const tabId = `${tabIdPrefix}-tab-${config.type}`;
            return (
              <button
                key={config.type}
                ref={(el) => {
                  tabButtonRefs.current[config.type] = el;
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectTab(config.type)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={cn(
                  "relative flex flex-none cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                  isSelected
                    ? "text-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-primary after:content-['']"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{config.label}</span>
                <Badge variant={isSelected ? "primary" : "default"} className="tabular-nums">
                  {itemsByType[config.type].length}
                </Badge>
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col">
        <div
          role="tabpanel"
          aria-labelledby={activeTabId}
          className="flex min-h-0 flex-1 flex-col gap-5"
        >
          {/* 操作完了メッセージ */}
          {statusMessage && (
            <p
              role="status"
              aria-live="polite"
              className="shrink-0 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success"
            >
              {statusMessage}
            </p>
          )}

          {/* 新規追加フォーム */}
          <form
            onSubmit={handleAddSubmit}
            aria-labelledby={addHeadingId}
            className="shrink-0 rounded-lg border border-border bg-muted/40 p-4"
            noValidate
          >
            <h4 id={addHeadingId} className="mb-3 text-sm font-semibold text-foreground">
              新しい{activeConfig.label}を追加
            </h4>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex flex-1 flex-col gap-1.5">
                <label htmlFor={addInputId} className="text-sm font-medium text-foreground">
                  {activeConfig.label}名{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <Input
                  ref={addInputRef}
                  id={addInputId}
                  name="name"
                  type="text"
                  value={newName}
                  maxLength={MASTER_NAME_MAX_LENGTH}
                  required
                  enterKeyHint="done"
                  placeholder={activeConfig.placeholder}
                  disabled={adding}
                  aria-invalid={addError ? "true" : undefined}
                  aria-describedby={addError ? addErrorId : undefined}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (addError) setAddError(null);
                  }}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                isLoading={adding}
                disabled={adding}
                className="w-full shrink-0 sm:w-auto sm:min-w-[110px]"
              >
                追加
              </Button>
            </div>
            {addError && (
              <p id={addErrorId} role="alert" className="mt-2 text-sm text-destructive">
                {addError}
              </p>
            )}
          </form>

          {/* 絞り込み検索・件数表示 */}
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <search className="w-full sm:max-w-xs">
              <label htmlFor={filterInputId} className="sr-only">
                登録済みの{activeConfig.label}を絞り込み
              </label>
              <Input
                id={filterInputId}
                name="filter"
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={`${activeConfig.label}名で絞り込み...`}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </search>
            <p className="text-sm text-muted-foreground tabular-nums">
              {normalizedFilter
                ? `${filteredItems.length} / ${activeItems.length} 件を表示`
                : `全 ${activeItems.length} 件`}
            </p>
          </div>

          {/* 登録済み一覧 */}
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
              <Spinner label="マスタ一覧を読み込み中" />
              <span className="text-sm">マスタ一覧を読み込み中...</span>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-center"
            >
              <p className="text-sm text-destructive">{loadError}</p>
              <Button type="button" variant="outline" size="sm" onClick={handleRetryLoad}>
                再読み込み
              </Button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
              {normalizedFilter
                ? `「${filterText.trim()}」に一致する${activeConfig.label}は見つかりませんでした。`
                : `登録されている${activeConfig.label}はありません。上のフォームから追加してください。`}
            </div>
          ) : (
            <div className="min-h-0 flex-1">
              <ul className="max-h-full divide-y divide-border overflow-y-auto overscroll-contain rounded-lg border border-border bg-card">
                {filteredItems.map((item) => {
                  const isEditing = editingId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => void handleEditSubmit(e, item)}
                          className="flex w-full flex-col gap-2"
                          noValidate
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <label htmlFor={`edit-${item.id}`} className="sr-only">
                              {activeConfig.label}名を編集
                            </label>
                            <Input
                              ref={editInputRef}
                              id={`edit-${item.id}`}
                              name="editName"
                              type="text"
                              value={editingName}
                              maxLength={MASTER_NAME_MAX_LENGTH}
                              autoFocus
                              disabled={updating}
                              aria-invalid={editError ? "true" : undefined}
                              aria-describedby={editError ? editErrorId : undefined}
                              onChange={(e) => {
                                setEditingName(e.target.value);
                                if (editError) setEditError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Escape" && !e.nativeEvent.isComposing && !updating) {
                                  e.preventDefault();
                                  cancelEditing();
                                }
                              }}
                              className="flex-1"
                            />
                            <div className="flex shrink-0 gap-2">
                              <Button
                                type="submit"
                                variant="primary"
                                size="sm"
                                isLoading={updating}
                                disabled={updating}
                              >
                                保存
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={updating}
                                onClick={cancelEditing}
                              >
                                キャンセル
                              </Button>
                            </div>
                          </div>
                          {editError && (
                            <p id={editErrorId} role="alert" className="text-sm text-destructive">
                              {editError}
                            </p>
                          )}
                        </form>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 text-sm font-medium break-all text-foreground">
                            {item.name}
                          </span>
                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => startEditing(item)}
                            >
                              編集
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-destructive/40 text-destructive hover:bg-destructive/10"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(item);
                              }}
                            >
                              削除
                            </Button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </CardContent>

      <DeleteMasterDialog
        open={Boolean(deleteTarget)}
        masterLabel={activeConfig.label}
        item={deleteTarget}
        deleting={deleting}
        error={deleteError}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={(item) => void handleConfirmDelete(item)}
      />
    </Card>
  );
}
