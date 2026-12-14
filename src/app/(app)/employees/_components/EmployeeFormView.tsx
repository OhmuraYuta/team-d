"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, createEmployee, getSeats, updateEmployee } from "@/lib/api";
import type { AdminEmployeeDetail, FloorMapSeat, MasterItem, Role } from "@/lib/types";
import { Button } from "@/components/ui";
import { SearchMultiSelect, useSearchMasters } from "@/components/employee-search";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password";
import { cn } from "@/lib/utils";
import { DetailSection } from "./DetailSection";

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_SELF_PR_LENGTH = 1000;
const MAX_HOBBY_LENGTH = 500;

type FieldKey = "lastName" | "firstName" | "loginId" | "email" | "password";

interface ProjectRow {
  projectId: string;
  startDate: string;
  endDate: string;
}

export type EmployeeFormViewProps =
  | {
      mode: "create";
      backHref: string;
    }
  | {
      mode: "edit";
      initialEmployee: AdminEmployeeDetail;
      onSaved: (options: { photoChanged: boolean }) => void;
      onCancel: () => void;
    };

function validatePhotoFile(file: File): string | null {
  if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
    return "顔写真はJPEG、PNG、またはWebP形式で指定してください。";
  }
  if (file.size > MAX_PHOTO_SIZE) {
    return "顔写真のサイズは5MB以下にしてください。";
  }
  return null;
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

function resolveNameMap(items: MasterItem[]): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.name]));
}

const inputBase =
  "w-full rounded-[5px] border bg-card px-2.5 py-2 text-base text-foreground placeholder:text-black/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

const selectBase = cn(inputBase, "appearance-none pr-7");

/**
 * 管理者用の社員登録・編集共通フォーム（社員情報詳細画面 EmployeeDetailView のレイアウトを再利用）。
 * - mode="create": POST /admin/employees で新規登録し、登録先詳細画面へ遷移
 * - mode="edit": PUT /admin/employees/:id で更新（loginId は読み取り専用、password は非表示）
 */
export function EmployeeFormView(props: EmployeeFormViewProps) {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const initial = isEdit ? props.initialEmployee : null;

  const { departments, locations, positions, skills, credentials, experiences, projects } =
    useSearchMasters();
  const [seats, setSeats] = useState<FloorMapSeat[]>([]);

  useEffect(() => {
    let active = true;
    getSeats()
      .then((list) => {
        if (active) setSeats(list);
      })
      .catch(() => {
        if (active) setSeats([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // フォーム入力値
  const [lastName, setLastName] = useState(initial?.lastName ?? "");
  const [firstName, setFirstName] = useState(initial?.firstName ?? "");
  const [loginId, setLoginId] = useState(initial?.loginId ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<Role>(initial?.role ?? "EMPLOYEE");
  const [departmentId, setDepartmentId] = useState(initial?.departmentId ?? "");
  const [positionId, setPositionId] = useState(initial?.positionId ?? "");
  const [locationId, setLocationId] = useState(initial?.locationId ?? "");
  const [seatId, setSeatId] = useState(initial?.seatId ?? "");
  const [hobbyInfo, setHobbyInfo] = useState(initial?.hobbyInfo ?? "");
  const [selfPR, setSelfPR] = useState(initial?.selfPR ?? "");
  const [skillIds, setSkillIds] = useState<string[]>(initial?.skills ?? []);
  const [credentialIds, setCredentialIds] = useState<string[]>(initial?.credentials ?? []);
  const [experienceIds, setExperienceIds] = useState<string[]>(initial?.experiences ?? []);
  const [projectRows, setProjectRows] = useState<ProjectRow[]>(
    () =>
      initial?.projects.map((p) => ({
        projectId: p.projectId,
        startDate: p.startDate ?? "",
        endDate: p.endDate ?? "",
      })) ?? []
  );
  const [pendingProjectId, setPendingProjectId] = useState("");

  // 顔写真
  const existingPhotoUrl = initial?.photoUrl?.trim() ? initial.photoUrl : null;
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (
        photoPreviewUrl &&
        typeof URL !== "undefined" &&
        typeof URL.revokeObjectURL === "function"
      ) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const displayedPhotoUrl = photoPreviewUrl ?? (!removeExistingPhoto ? existingPhotoUrl : null);

  // バリデーション・送信状態
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // フォーム要素 ID & ref（初回エラー時のフォーカス移動に使用）
  const idPrefix = useId();
  const ids = {
    lastName: `${idPrefix}-last-name`,
    firstName: `${idPrefix}-first-name`,
    loginId: `${idPrefix}-login-id`,
    department: `${idPrefix}-department`,
    position: `${idPrefix}-position`,
    location: `${idPrefix}-location`,
    hobby: `${idPrefix}-hobby`,
    seat: `${idPrefix}-seat`,
    email: `${idPrefix}-email`,
    password: `${idPrefix}-password`,
    photo: `${idPrefix}-photo`,
    projectSelect: `${idPrefix}-project-select`,
    selfPR: `${idPrefix}-self-pr`,
  };
  const lastNameRef = useRef<HTMLInputElement>(null);
  const firstNameRef = useRef<HTMLInputElement>(null);
  const loginIdRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const locationNameById = useMemo(() => resolveNameMap(locations), [locations]);
  const skillNameById = useMemo(() => resolveNameMap(skills), [skills]);
  const credentialNameById = useMemo(() => resolveNameMap(credentials), [credentials]);
  const experienceNameById = useMemo(() => resolveNameMap(experiences), [experiences]);
  const projectNameById = useMemo(() => resolveNameMap(projects), [projects]);

  /** 未割当座席（編集時は編集対象社員の現在座席も含む）を選択肢にし、拠点選択時は絞り込む */
  const availableSeats = useMemo(
    () =>
      seats.filter(
        (seat) =>
          (seat.employee === null || (initial !== null && seat.employee.id === initial.id)) &&
          (!locationId || seat.locationId === locationId)
      ),
    [seats, locationId, initial]
  );

  /** 未追加のプロジェクトのみドロップダウンに出す（同一プロジェクト重複防止） */
  const availableProjects = useMemo(() => {
    const selected = new Set(projectRows.map((row) => row.projectId));
    return projects.filter((p) => !selected.has(p.id));
  }, [projects, projectRows]);

  // 項目ごとの検証
  const fieldErrors: Record<FieldKey, string | null> = {
    lastName: lastName.trim() === "" ? "姓を入力してください。" : null,
    firstName: firstName.trim() === "" ? "名を入力してください。" : null,
    loginId: !isEdit && loginId.trim() === "" ? "社員IDを入力してください。" : null,
    email:
      email.trim() === ""
        ? "社内メールを入力してください。"
        : !EMAIL_PATTERN.test(email.trim())
          ? "有効なメールアドレス形式で入力してください。"
          : null,
    password: !isEdit ? validatePassword(password, "初期パスワード") : null,
  };

  const hobbyTooLong = hobbyInfo.trim().length > MAX_HOBBY_LENGTH;
  const selfPRTooLong = selfPR.trim().length > MAX_SELF_PR_LENGTH;
  const projectDateErrors = projectRows.map((row) =>
    row.startDate && row.endDate && row.startDate > row.endDate
      ? "開始日は終了日以前の日付を指定してください。"
      : null
  );

  const showFieldError = (key: FieldKey): string | null =>
    submitted || touched[key] ? fieldErrors[key] : null;

  const markTouched = (key: FieldKey) => setTouched((prev) => ({ ...prev, [key]: true }));

  const handleLocationChange = (nextLocationId: string) => {
    setLocationId(nextLocationId);
    if (nextLocationId && seatId) {
      const currentSeat = seats.find((s) => s.id === seatId);
      if (currentSeat && currentSeat.locationId !== nextLocationId) {
        setSeatId("");
      }
    }
  };

  const handleSeatChange = (nextSeatId: string) => {
    setSeatId(nextSeatId);
    if (nextSeatId && !locationId) {
      const picked = seats.find((s) => s.id === nextSeatId);
      if (picked) setLocationId(picked.locationId);
    }
  };

  const handlePhotoChange = (file: File | null) => {
    if (!file) return;
    const error = validatePhotoFile(file);
    if (error) {
      setPhotoError(error);
      return;
    }
    setPhotoError(null);
    setPhotoFile(file);
    setRemoveExistingPhoto(false);
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      setPhotoPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleClearNewPhoto = () => {
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoError(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const handleRemoveExistingPhoto = () => {
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setRemoveExistingPhoto(true);
    setPhotoError(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const handleAddProject = () => {
    if (!pendingProjectId) return;
    if (projectRows.some((row) => row.projectId === pendingProjectId)) return;
    setProjectRows((prev) => [
      ...prev,
      { projectId: pendingProjectId, startDate: "", endDate: "" },
    ]);
    setPendingProjectId("");
  };

  const handleUpdateProjectDate = (
    projectId: string,
    field: "startDate" | "endDate",
    value: string
  ) => {
    setProjectRows((prev) =>
      prev.map((row) => (row.projectId === projectId ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveProject = (projectId: string) => {
    setProjectRows((prev) => prev.filter((row) => row.projectId !== projectId));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitted(true);
    setSubmitError(null);

    const firstInvalid: Array<readonly [FieldKey, React.RefObject<HTMLInputElement | null>]> = [
      ["lastName", lastNameRef],
      ["firstName", firstNameRef],
      ...(!isEdit ? ([["loginId", loginIdRef]] as const) : []),
      ["email", emailRef],
      ...(!isEdit ? ([["password", passwordRef]] as const) : []),
    ];
    for (const [key, ref] of firstInvalid) {
      if (fieldErrors[key]) {
        ref.current?.focus();
        return;
      }
    }

    if (photoError || hobbyTooLong || selfPRTooLong || projectDateErrors.some(Boolean)) {
      return;
    }

    const normalizedProjects = projectRows.map((row) => ({
      projectId: row.projectId,
      startDate: row.startDate || null,
      endDate: row.endDate || null,
    }));

    setSubmitting(true);
    try {
      if (props.mode === "create") {
        const res = await createEmployee({
          loginId: loginId.trim(),
          password,
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          email: email.trim(),
          role,
          departmentId: departmentId || undefined,
          locationId: locationId || undefined,
          positionId: positionId || undefined,
          seatId: seatId || undefined,
          ...(photoFile ? { photo: photoFile } : {}),
          selfPR: selfPR.trim() || undefined,
          hobbyInfo: hobbyInfo.trim() || undefined,
          skills: skillIds,
          credentials: credentialIds,
          experiences: experienceIds,
          projects: normalizedProjects,
        });
        router.push(`/employees/${res.id}`);
      } else {
        const photoPayload = photoFile
          ? { photo: photoFile }
          : removeExistingPhoto && existingPhotoUrl
            ? { photoUrl: null }
            : {};

        await updateEmployee(props.initialEmployee.id, {
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          email: email.trim(),
          role,
          departmentId: departmentId || null,
          locationId: locationId || null,
          positionId: positionId || null,
          seatId: seatId || null,
          ...photoPayload,
          selfPR: selfPR.trim() || null,
          hobbyInfo: hobbyInfo.trim() || null,
          skills: skillIds,
          credentials: credentialIds,
          experiences: experienceIds,
          projects: normalizedProjects,
        });
        props.onSaved({ photoChanged: Boolean(photoFile || removeExistingPhoto) });
      }
    } catch (err: unknown) {
      setSubmitError(
        extractApiErrorMessage(
          err,
          isEdit
            ? "社員情報の更新に失敗しました。時間をおいて再度お試しください。"
            : "社員の登録に失敗しました。時間をおいて再度お試しください。"
        )
      );
      setSubmitting(false);
    }
  };

  const selectedSkillNames = skillIds
    .map((id) => ({ id, name: skillNameById.get(id) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selectedCredentialNames = credentialIds
    .map((id) => ({ id, name: credentialNameById.get(id) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selectedExperienceNames = experienceIds
    .map((id) => ({ id, name: experienceNameById.get(id) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={isEdit ? "社員情報編集フォーム" : "社員新規登録フォーム"}
      className="@container xl:-mx-1 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:overflow-y-auto xl:px-1 xl:pb-2"
    >
      {/* 上段: プロフィール基本情報カード + アカウント設定・操作パネル（社員詳細と同じ2カラム枠） */}
      <div className="grid shrink-0 gap-2.5 md:gap-[22px] @3xl:grid-cols-[minmax(0,1fr)_300px] @3xl:gap-5 @5xl:rounded-lg @5xl:border @5xl:border-input @5xl:bg-card @5xl:p-2.5 @5xl:shadow-card">
        <div className="rounded-lg border border-input bg-card md:shadow-card @5xl:rounded-none @5xl:border-0 @5xl:shadow-none">
          <div className="flex flex-col gap-5 p-4 md:flex-row md:gap-6 @4xl:gap-8 @5xl:px-2 @5xl:py-4 xl-short:@5xl:py-3">
            {/* 顔写真アップロード枠（EmployeeDetailView の Photo と同系統のサイズ・枠） */}
            <div className="flex shrink-0 flex-row items-center gap-4 md:flex-col md:items-start">
              <input
                ref={photoInputRef}
                id={ids.photo}
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={submitting}
                onChange={(e) => handlePhotoChange(e.target.files?.[0] ?? null)}
                className="peer sr-only"
              />
              <label
                htmlFor={ids.photo}
                className={cn(
                  "group relative flex shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-input bg-muted/40 text-center text-xs text-muted-foreground transition peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:border-primary hover:bg-skill-bg/40",
                  "size-24 md:h-[180px] md:w-[150px] @4xl:h-[260px] @4xl:w-[215px] xl-short:h-[210px] xl-short:w-[175px]"
                )}
              >
                {displayedPhotoUrl ? (
                  <img
                    src={displayedPhotoUrl}
                    alt="顔写真のプレビュー"
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="px-2 leading-relaxed">
                    <span className="block font-medium text-foreground">写真を選択</span>
                    <span className="mt-1 hidden text-[11px] md:block">
                      JPEG / PNG / WebP
                      <br />
                      5MB以下
                    </span>
                  </span>
                )}
              </label>
              <div className="flex flex-col gap-1.5 text-xs md:w-full">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => photoInputRef.current?.click()}
                  >
                    {displayedPhotoUrl ? "写真を変更" : "ファイルを選択"}
                  </Button>
                  {photoFile && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={handleClearNewPhoto}
                    >
                      クリア
                    </Button>
                  )}
                  {!photoFile && existingPhotoUrl && !removeExistingPhoto && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={submitting}
                      onClick={handleRemoveExistingPhoto}
                    >
                      写真を削除
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground md:hidden">
                  JPEG / PNG / WebP（5MB以下）
                </p>
                {photoError && (
                  <p role="alert" className="text-xs text-destructive">
                    {photoError}
                  </p>
                )}
              </div>
            </div>

            {/* 氏名 + 基本情報グリッド */}
            <div className="min-w-0 flex-1 space-y-3">
              {/* 氏名（姓・名） */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldBlock
                  id={ids.lastName}
                  label="姓"
                  required
                  error={showFieldError("lastName")}
                >
                  <input
                    ref={lastNameRef}
                    id={ids.lastName}
                    name="lastName"
                    type="text"
                    required
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    onBlur={() => markTouched("lastName")}
                    disabled={submitting}
                    placeholder="例) 山田"
                    aria-invalid={Boolean(showFieldError("lastName"))}
                    aria-describedby={
                      showFieldError("lastName") ? `${ids.lastName}-err` : undefined
                    }
                    className={cn(
                      inputBase,
                      showFieldError("lastName") ? "border-destructive" : "border-input"
                    )}
                  />
                </FieldBlock>
                <FieldBlock
                  id={ids.firstName}
                  label="名"
                  required
                  error={showFieldError("firstName")}
                >
                  <input
                    ref={firstNameRef}
                    id={ids.firstName}
                    name="firstName"
                    type="text"
                    required
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    onBlur={() => markTouched("firstName")}
                    disabled={submitting}
                    placeholder="例) 太郎"
                    aria-invalid={Boolean(showFieldError("firstName"))}
                    aria-describedby={
                      showFieldError("firstName") ? `${ids.firstName}-err` : undefined
                    }
                    className={cn(
                      inputBase,
                      showFieldError("firstName") ? "border-destructive" : "border-input"
                    )}
                  />
                </FieldBlock>
              </div>

              {/* 詳細画面の項目順（社員ID / 部署 / 役職 / 拠点 / 趣味 / 座席 / 社内メール）に揃えた2列グリッド */}
              <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-[110px_minmax(0,1fr)] sm:items-start @4xl:grid-cols-[132px_minmax(0,1fr)]">
                {isEdit ? (
                  <>
                    <span className="text-sm font-normal text-foreground sm:pt-2">社員ID</span>
                    <div className="min-w-0 sm:pt-2">
                      <p className="text-sm text-foreground">{loginId}</p>
                    </div>
                  </>
                ) : (
                  <FormRow
                    id={ids.loginId}
                    label="社員ID"
                    required
                    error={showFieldError("loginId")}
                  >
                    <input
                      ref={loginIdRef}
                      id={ids.loginId}
                      name="loginId"
                      type="text"
                      required
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      onBlur={() => markTouched("loginId")}
                      disabled={submitting}
                      placeholder="例) EMP100"
                      aria-invalid={Boolean(showFieldError("loginId"))}
                      aria-describedby={
                        showFieldError("loginId") ? `${ids.loginId}-err` : undefined
                      }
                      className={cn(
                        inputBase,
                        showFieldError("loginId") ? "border-destructive" : "border-input"
                      )}
                    />
                  </FormRow>
                )}

                <FormRow id={ids.department} label="部署">
                  <SelectControl
                    id={ids.department}
                    name="departmentId"
                    value={departmentId}
                    onChange={setDepartmentId}
                    disabled={submitting}
                    options={departments}
                    emptyLabel="未設定"
                  />
                </FormRow>

                <FormRow id={ids.position} label="役職">
                  <SelectControl
                    id={ids.position}
                    name="positionId"
                    value={positionId}
                    onChange={setPositionId}
                    disabled={submitting}
                    options={positions}
                    emptyLabel="未設定"
                  />
                </FormRow>

                <FormRow id={ids.location} label="拠点">
                  <SelectControl
                    id={ids.location}
                    name="locationId"
                    value={locationId}
                    onChange={handleLocationChange}
                    disabled={submitting}
                    options={locations}
                    emptyLabel="未設定"
                  />
                </FormRow>

                <FormRow
                  id={ids.hobby}
                  label="趣味"
                  error={
                    hobbyTooLong
                      ? `趣味情報は${MAX_HOBBY_LENGTH}文字以内で入力してください。`
                      : null
                  }
                >
                  <input
                    id={ids.hobby}
                    name="hobbyInfo"
                    type="text"
                    value={hobbyInfo}
                    onChange={(e) => setHobbyInfo(e.target.value)}
                    disabled={submitting}
                    placeholder="例) キャンプ、サイクリング"
                    aria-invalid={hobbyTooLong}
                    aria-describedby={hobbyTooLong ? `${ids.hobby}-err` : undefined}
                    className={cn(inputBase, hobbyTooLong ? "border-destructive" : "border-input")}
                  />
                </FormRow>

                <FormRow id={ids.seat} label="座席">
                  <span className="relative block">
                    <select
                      id={ids.seat}
                      name="seatId"
                      value={seatId}
                      onChange={(e) => handleSeatChange(e.target.value)}
                      disabled={submitting}
                      className={cn(selectBase, "border-input")}
                    >
                      <option value="">未割当</option>
                      {availableSeats.map((seat) => {
                        const locName = locationNameById.get(seat.locationId);
                        const label =
                          !locationId && locName
                            ? `${locName} ${seat.floor} / ${seat.seatCode}`
                            : `${seat.floor} / ${seat.seatCode}`;
                        return (
                          <option key={seat.id} value={seat.id}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                    <CaretIcon />
                  </span>
                </FormRow>

                <FormRow id={ids.email} label="社内メール" required error={showFieldError("email")}>
                  <input
                    ref={emailRef}
                    id={ids.email}
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => markTouched("email")}
                    disabled={submitting}
                    placeholder="例) taro.yamada@example.com"
                    aria-invalid={Boolean(showFieldError("email"))}
                    aria-describedby={showFieldError("email") ? `${ids.email}-err` : undefined}
                    className={cn(
                      inputBase,
                      showFieldError("email") ? "border-destructive" : "border-input"
                    )}
                  />
                </FormRow>
              </div>
            </div>
          </div>
        </div>

        {/* 右パネル（詳細画面の ThankYouPanel 枠を再利用してアカウント設定と保存・登録操作を配置） */}
        <section className="flex flex-col gap-4 rounded-lg border border-input bg-card p-4 md:shadow-card @5xl:shadow-none">
          <h2 className="text-base font-medium md:text-lg">アカウント設定</h2>

          {!isEdit && (
            <FieldBlock
              id={ids.password}
              label="初期パスワード"
              required
              error={showFieldError("password")}
            >
              <div className="flex items-stretch gap-1.5">
                <input
                  ref={passwordRef}
                  id={ids.password}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => markTouched("password")}
                  disabled={submitting}
                  placeholder={`${PASSWORD_MIN_LENGTH}文字以上で入力`}
                  aria-invalid={Boolean(showFieldError("password"))}
                  aria-describedby={showFieldError("password") ? `${ids.password}-err` : undefined}
                  className={cn(
                    inputBase,
                    "min-w-0 flex-1",
                    showFieldError("password") ? "border-destructive" : "border-input"
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "パスワードを隠す" : "パスワードを表示"}
                  disabled={submitting}
                  className="shrink-0 rounded-[5px] border border-input px-2.5 text-xs text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                >
                  {showPassword ? "隠す" : "表示"}
                </button>
              </div>
            </FieldBlock>
          )}

          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-medium text-foreground">権限（ロール）</legend>
            <div className="flex gap-4 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="role"
                  value="EMPLOYEE"
                  checked={role === "EMPLOYEE"}
                  onChange={() => setRole("EMPLOYEE")}
                  disabled={submitting}
                  className="size-4 accent-primary"
                />
                一般社員
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="role"
                  value="ADMIN"
                  checked={role === "ADMIN"}
                  onChange={() => setRole("ADMIN")}
                  disabled={submitting}
                  className="size-4 accent-primary"
                />
                管理者
              </label>
            </div>
          </fieldset>

          {submitError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {submitError}
            </p>
          )}

          <div className="mt-auto flex flex-col gap-2 pt-2">
            <Button
              type="submit"
              variant="primary"
              isLoading={submitting}
              className="w-full font-bold"
            >
              {isEdit ? "保存する" : "登録する"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => {
                if (props.mode === "edit") {
                  props.onCancel();
                } else {
                  router.push(props.backHref);
                }
              }}
              className="w-full"
            >
              キャンセル
            </Button>
          </div>
        </section>
      </div>

      {/* 下段: スキル・資格・業務経験 / 過去プロジェクト・自己PR（DetailSection を再利用） */}
      <div className="mt-2.5 flex flex-col gap-2.5 md:mt-[22px] md:grid md:gap-x-8 md:gap-y-[22px] @2xl:grid-cols-2 @3xl:grid-cols-6 xl-short:mt-3 xl-short:gap-y-3">
        <DetailSection
          title="スキル"
          summary={`${skillIds.length}件選択中`}
          className="@3xl:col-span-2"
        >
          <div className="flex flex-col gap-3">
            <SearchMultiSelect
              label="スキルを選択"
              values={skillIds}
              onChange={setSkillIds}
              options={skills}
              searchPlaceholder="スキルを検索..."
              selectionSummarySuffix=""
              controlClassName="text-xs"
            />
            {selectedSkillNames.length === 0 ? (
              <p className="text-xs text-muted-foreground">未選択</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {selectedSkillNames.map((item) => (
                  <li
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-[5px] bg-skill-bg px-2.5 py-1 text-xs font-bold text-skill-text"
                  >
                    <span>{item.name}</span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setSkillIds((prev) => prev.filter((id) => id !== item.id))}
                      aria-label={`${item.name}を削除`}
                      className="leading-none text-skill-text/70 hover:text-skill-text"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DetailSection>

        <DetailSection
          title="資格"
          summary={`${credentialIds.length}件選択中`}
          className="order-3 md:order-none @3xl:col-span-2"
        >
          <div className="flex flex-col gap-3">
            <SearchMultiSelect
              label="資格を選択"
              values={credentialIds}
              onChange={setCredentialIds}
              options={credentials}
              searchPlaceholder="資格を検索..."
              selectionSummarySuffix=""
              controlClassName="text-xs"
            />
            <SelectedBulletList
              items={selectedCredentialNames}
              disabled={submitting}
              onRemove={(id) => setCredentialIds((prev) => prev.filter((v) => v !== id))}
            />
          </div>
        </DetailSection>

        <DetailSection
          title="業務経験"
          summary={`${experienceIds.length}件選択中`}
          className="order-2 md:order-none @3xl:col-span-2"
        >
          <div className="flex flex-col gap-3">
            <SearchMultiSelect
              label="業務経験を選択"
              values={experienceIds}
              onChange={setExperienceIds}
              options={experiences}
              searchPlaceholder="業務経験を検索..."
              selectionSummarySuffix=""
              controlClassName="text-xs"
            />
            <SelectedBulletList
              items={selectedExperienceNames}
              disabled={submitting}
              onRemove={(id) => setExperienceIds((prev) => prev.filter((v) => v !== id))}
            />
          </div>
        </DetailSection>

        <DetailSection
          title="過去プロジェクト"
          summary={`${projectRows.length}件選択中`}
          className="order-4 md:order-none @3xl:col-span-3"
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label htmlFor={ids.projectSelect} className="mb-1 block text-xs">
                  プロジェクトを追加
                </label>
                <span className="relative block">
                  <select
                    id={ids.projectSelect}
                    value={pendingProjectId}
                    onChange={(e) => setPendingProjectId(e.target.value)}
                    disabled={submitting || availableProjects.length === 0}
                    className={cn(selectBase, "border-input text-xs")}
                  >
                    <option value="">
                      {availableProjects.length === 0
                        ? "追加できるプロジェクトがありません"
                        : "選択してください"}
                    </option>
                    {availableProjects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <CaretIcon />
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting || !pendingProjectId}
                onClick={handleAddProject}
                className="shrink-0"
              >
                追加
              </Button>
            </div>

            {projectRows.length === 0 ? (
              <p className="text-xs text-muted-foreground">未選択</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {projectRows.map((row, index) => {
                  const projectName = projectNameById.get(row.projectId) ?? row.projectId;
                  const dateError = projectDateErrors[index];
                  return (
                    <li
                      key={row.projectId}
                      className="rounded-[5px] border border-border bg-muted/30 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">・{projectName}</span>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleRemoveProject(row.projectId)}
                          aria-label={`${projectName}を削除`}
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          削除
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                          開始日
                          <input
                            type="date"
                            value={row.startDate}
                            onChange={(e) =>
                              handleUpdateProjectDate(row.projectId, "startDate", e.target.value)
                            }
                            disabled={submitting}
                            aria-invalid={Boolean(dateError)}
                            className={cn(
                              inputBase,
                              "py-1.5 text-xs",
                              dateError ? "border-destructive" : "border-input"
                            )}
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                          終了日
                          <input
                            type="date"
                            value={row.endDate}
                            onChange={(e) =>
                              handleUpdateProjectDate(row.projectId, "endDate", e.target.value)
                            }
                            disabled={submitting}
                            aria-invalid={Boolean(dateError)}
                            className={cn(
                              inputBase,
                              "py-1.5 text-xs",
                              dateError ? "border-destructive" : "border-input"
                            )}
                          />
                        </label>
                      </div>
                      {dateError && (
                        <p role="alert" className="mt-1 text-xs text-destructive">
                          {dateError}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DetailSection>

        <DetailSection title="自己PR" className="order-5 md:order-none @3xl:col-span-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={ids.selfPR} className="text-xs text-muted-foreground">
                自由記入（任意）
              </label>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  selfPRTooLong ? "font-medium text-destructive" : "text-muted-foreground"
                )}
              >
                {selfPR.trim().length} / {MAX_SELF_PR_LENGTH}
              </span>
            </div>
            <textarea
              id={ids.selfPR}
              name="selfPR"
              rows={5}
              value={selfPR}
              onChange={(e) => setSelfPR(e.target.value)}
              disabled={submitting}
              placeholder="例) フルスタックでのシステム開発が得意です。"
              aria-invalid={selfPRTooLong}
              aria-describedby={selfPRTooLong ? `${ids.selfPR}-err` : undefined}
              className={cn(inputBase, selfPRTooLong ? "border-destructive" : "border-input")}
            />
            {selfPRTooLong && (
              <p id={`${ids.selfPR}-err`} role="alert" className="text-xs text-destructive">
                自己PRは{MAX_SELF_PR_LENGTH}文字以内で入力してください。
              </p>
            )}
          </div>
        </DetailSection>
      </div>
    </form>
  );
}

function FieldBlock({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-foreground">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-destructive">
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p id={`${id}-err`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function FormRow({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <>
      <label htmlFor={id} className="text-sm font-normal text-foreground sm:pt-2">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-destructive">
            *
          </span>
        )}
      </label>
      <div className="min-w-0">
        {children}
        {error && (
          <p id={`${id}-err`} className="mt-1 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </>
  );
}

function SelectControl({
  id,
  name,
  value,
  onChange,
  disabled,
  options,
  emptyLabel,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  options: MasterItem[];
  emptyLabel: string;
}) {
  return (
    <span className="relative block">
      <select
        id={id}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={cn(selectBase, "border-input")}
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
      <CaretIcon />
    </span>
  );
}

function CaretIcon() {
  return (
    <img
      src="/images/icons/caret-down.svg"
      alt=""
      width={10}
      height={10}
      className="pointer-events-none absolute top-1/2 right-2.5 size-2.5 -translate-y-1/2"
    />
  );
}

function SelectedBulletList({
  items,
  disabled,
  onRemove,
}: {
  items: Array<{ id: string; name: string }>;
  disabled: boolean;
  onRemove: (id: string) => void;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-muted-foreground">未選択</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-2">
          <span>・{item.name}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(item.id)}
            aria-label={`${item.name}を削除`}
            className="shrink-0 text-xs text-muted-foreground hover:text-destructive"
          >
            削除
          </button>
        </li>
      ))}
    </ul>
  );
}
