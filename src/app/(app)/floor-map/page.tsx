"use client";
/* eslint-disable @next/next/no-img-element */

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getLocations, getSeats } from "@/lib/api/masters";
import { getEmployee } from "@/lib/api/employees";
import { ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth-context";
import { Spinner } from "@/components/ui/spinner";
import type { EmployeeDetail, FloorMapSeat, MasterItem } from "@/lib/types";

const defaultFloor = "4F";

export default function FloorMapPage() {
  // useSearchParams を使うため Suspense で包む（Next.js の要件）
  return (
    <Suspense>
      <FloorMapContent />
    </Suspense>
  );
}

function FloorMapContent() {
  const router = useRouter();
  const { user, isReady } = useAuth();
  // 社員詳細の「座席を確認する」から来たときは ?employeeId= の社員の席を選んだ状態で開く
  const focusEmployeeId = useSearchParams().get("employeeId");
  /** 最初に座席を読み込んだときに選ぶ席と社員（使ったら空にする） */
  const focusRef = useRef<{ seatCode: string; employee: EmployeeDetail } | null>(null);
  const [locations, setLocations] = useState<MasterItem[]>([]);
  const [locationId, setLocationId] = useState("");
  const [floor, setFloor] = useState(defaultFloor);
  const [floorsByLocation, setFloorsByLocation] = useState<Record<string, string[]>>({});
  const [expandedLocationIds, setExpandedLocationIds] = useState<string[]>([]);
  const [apiSeats, setApiSeats] = useState<FloorMapSeat[]>([]);
  const [selectedCode, setSelectedCode] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeDetail | null>(null);
  const [loadedFloorKey, setLoadedFloorKey] = useState("");
  const [isLoadingEmployee, setIsLoadingEmployee] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!user) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    async function loadFloorData() {
      try {
        const [items, focusEmployee] = await Promise.all([
          getLocations(),
          // 取得できなくても通常どおり先頭の拠点を表示する
          focusEmployeeId ? getEmployee(focusEmployeeId).catch(() => null) : null,
        ]);
        if (cancelled) return;
        const focusSeat =
          focusEmployee?.seat && items.some((item) => item.id === focusEmployee.seat?.locationId)
            ? focusEmployee.seat
            : null;
        focusRef.current = focusEmployee && focusSeat ? { seatCode: focusSeat.seatCode, employee: focusEmployee } : null;
        const initialLocationId = focusSeat?.locationId ?? items[0]?.id;
        setLocations(items);
        if (initialLocationId) setLocationId(initialLocationId);
        const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
        setExpandedLocationIds(isDesktop && initialLocationId ? [initialLocationId] : []);
        const entries = await Promise.all(items.map(async (location) => [location.id, await getSeats(location.id)] as const));
        if (cancelled) return;
        const floors = Object.fromEntries(entries.map(([id, seats]) => [id, [...new Set(seats.map((seat) => seat.floor))]]));
        setFloorsByLocation(floors);
        const initialFloors = (initialLocationId && floors[initialLocationId]) || [];
        if (focusSeat && initialFloors.includes(focusSeat.floor)) setFloor(focusSeat.floor);
        else if (initialFloors[0] && !initialFloors.includes(defaultFloor)) setFloor(initialFloors[0]);
      } catch (error) {
        if (!cancelled && error instanceof ApiError && error.status === 401) router.replace("/login");
      }
    }
    void loadFloorData();
    return () => {
      cancelled = true;
    };
  }, [focusEmployeeId, isReady, router, user]);

  const activeFloors = floorsByLocation[locationId] ?? [];
  const activeFloor = activeFloors.includes(floor) ? floor : activeFloors[0] ?? "";
  const currentFloorKey = locationId && activeFloor ? `${locationId}:${activeFloor}` : "";
  const isLoadingSeats = Boolean(currentFloorKey) && loadedFloorKey !== currentFloorKey;

  useEffect(() => {
    if (!user || !locationId || !activeFloor) return;
    let cancelled = false;
    const targetKey = `${locationId}:${activeFloor}`;
    void getSeats(locationId, activeFloor)
      .then((seats) => {
        if (cancelled) return;
        setApiSeats(seats);
        setLoadedFloorKey(targetKey);
        // 指定された社員の席があればそれを選ぶ（最初の読み込みだけ）
        const focus = focusRef.current;
        focusRef.current = null;
        const focusedSeat = focus && seats.find((seat) => seat.seatCode === focus.seatCode && seat.employee?.id === focus.employee.id);
        if (focus && focusedSeat) {
          setSelectedCode(focusedSeat.seatCode);
          setSelectedEmployee(focus.employee);
          return;
        }
        const firstAssignedSeat = seats.find((seat) => seat.employee);
        if (!firstAssignedSeat?.employee) {
          setSelectedCode("");
          setSelectedEmployee(null);
          return;
        }
        setSelectedCode(firstAssignedSeat.seatCode);
        setIsLoadingEmployee(true);
        void getEmployee(firstAssignedSeat.employee.id)
          .then((detail) => {
            if (!cancelled) setSelectedEmployee(detail);
          })
          .catch((error: unknown) => {
            if (!cancelled && error instanceof ApiError && error.status === 401) router.replace("/login");
          })
          .finally(() => {
            if (!cancelled) setIsLoadingEmployee(false);
          });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadedFloorKey(targetKey);
          if (error instanceof ApiError && error.status === 401) router.replace("/login");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeFloor, locationId, router, user]);

  const locationName = locations.find((location) => location.id === locationId)?.name ?? "東京本社";
  const displayedSeats = apiSeats.map((seat) => [seat.seatCode, seat.x, seat.y] as const);

  const selectSeat = (code: string) => {
    setSelectedCode(code);
    const seat = apiSeats.find((candidate) => candidate.seatCode === code);
    if (seat?.employee) {
      setIsLoadingEmployee(true);
      void getEmployee(seat.employee.id)
        .then(setSelectedEmployee)
        .catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) router.replace("/login");
        })
        .finally(() => {
          setIsLoadingEmployee(false);
        });
    } else {
      setSelectedEmployee(null);
    }
  };

  const toggleLocation = (id: string, locationFloors: string[]) => {
    setLocationId(id);
    if (locationFloors[0]) setFloor(locationFloors[0]);
    setExpandedLocationIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  return (
    <div className="-mx-4 -my-5 min-h-[calc(100dvh-51px)] min-w-0 bg-[#efefef] px-[17px] pb-6 pt-3 text-black lg:-mx-8 lg:-my-6 lg:h-[calc(100dvh-51px)] lg:overflow-hidden lg:p-0">
      <section className="mx-auto w-full max-w-[720px] min-w-0 lg:h-full lg:max-w-none lg:overflow-hidden">
        {/* モバイル・タブレット用 戻るナビゲーション */}
        <div className="mb-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-2 py-1 text-[16px] text-black transition hover:opacity-70"
          >
            <img
              src="/images/floormap/chevron-left.svg"
              alt=""
              width={6}
              height={11}
              className="rotate-180"
            />
            <span>社員情報詳細</span>
          </button>
        </div>

        {/* PC用 ページ見出し */}
        <h1 className="hidden h-[76px] px-6 pt-[55px] text-[16px] font-normal lg:block">フロアマップ</h1>

        <div className="flex flex-col gap-[10px] lg:mx-6 lg:h-[calc(100dvh-127px)] lg:min-h-0 lg:flex-row lg:gap-0 lg:overflow-hidden lg:rounded-[10px] lg:bg-white lg:shadow-sm">
          {/* 拠点・フロア選択 */}
          <nav
            aria-label="拠点選択"
            className="overflow-hidden rounded-[10px] border border-black/25 bg-white pb-2 lg:w-[175px] lg:shrink-0 lg:overflow-y-auto lg:rounded-none lg:pb-0"
          >
            <p className="px-4 pt-[9px] text-left text-[16px] lg:px-0 lg:text-center">拠点選択</p>
            <div className="mt-[10px] lg:mt-[30px]">
              {locations.map((location) => {
                const isSelected = location.id === locationId;
                const isExpanded = expandedLocationIds.includes(location.id);
                const locationFloors = floorsByLocation[location.id] ?? [];
                return (
                  <details key={location.id} open={isExpanded}>
                    <summary
                      onClick={(event) => {
                        event.preventDefault();
                        toggleLocation(location.id, locationFloors);
                      }}
                      className="flex w-full cursor-pointer list-none items-center justify-between px-[40px] py-[10px] text-left text-[14px] hover:bg-black/5 lg:px-[30px] lg:text-[16px] [&::-webkit-details-marker]:hidden"
                    >
                      <span>{location.name}</span>
                      <img
                        src="/images/floormap/chevron-left.svg"
                        alt=""
                        width={6}
                        height={11}
                        className={`shrink-0 transition-transform motion-reduce:transition-none ${isExpanded ? "-rotate-90" : "rotate-90"}`}
                      />
                    </summary>
                    <div>
                      {locationFloors.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => {
                            setLocationId(location.id);
                            setFloor(item);
                          }}
                          className={`block h-[39px] w-full px-[40px] py-[10px] text-center text-[14px] transition hover:bg-black/5 lg:px-[30px] lg:text-[16px] ${isSelected && floor === item ? "bg-[#d9d9d9]" : "bg-white"}`}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </details>
                );
              })}
            </div>
          </nav>

          {/* フロアマップ & 選択中社員情報 */}
          <div className="flex flex-col overflow-hidden rounded-[10px] border border-black/25 bg-white lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-row lg:gap-[36px] lg:rounded-none lg:border-b lg:border-l-0 lg:border-r lg:border-t lg:p-[30px]">
            <div className="p-[10px] pb-0 lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:p-0">
              <div className="@container relative aspect-[340/291] w-full overflow-hidden rounded-[5px] bg-[#d7bc94] shadow-sm lg:aspect-auto lg:h-full lg:min-w-0 lg:flex-1">
                <img
                  src="/images/floormap/floor-map.png"
                  alt={`${locationName} ${floor} フロア図`}
                  className="absolute left-[-13.83%] top-0 h-full w-[128.55%] max-w-none"
                />
                {isLoadingSeats && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/50">
                    <Spinner label="座席情報を読み込み中" />
                  </div>
                )}
                <div className="absolute inset-0">
                  {displayedSeats.map(([code, x, y]) => (
                    <button
                      key={code}
                      type="button"
                      aria-label={`座席 ${code}`}
                      aria-pressed={selectedCode === code}
                      onClick={() => selectSeat(code)}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-[4px] bg-white/75 px-[0.25cqi] py-[0.2cqi] text-[clamp(8px,2.2cqi,15px)] leading-[1.2] tracking-tight transition hover:bg-white/95 lg:rounded-[5px] ${selectedCode === code ? "z-10 ring-1 ring-[#1750a8] ring-offset-0 lg:ring-2 lg:ring-offset-1" : ""}`}
                      style={{ left: `${x}%`, top: `${y}%` }}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <EmployeeCard
              employee={selectedEmployee}
              seatCode={selectedCode}
              isLoading={isLoadingEmployee}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

function EmployeeCard({
  employee,
  seatCode,
  isLoading,
}: {
  employee: EmployeeDetail | null;
  seatCode: string;
  isLoading: boolean;
}) {
  const displayName = employee ? `${employee.lastName} ${employee.firstName}` : "社員未選択";

  return (
    <>
      {/* モバイル・タブレット用 社員情報エリア（マップカードと統合） */}
      <aside className="flex flex-col px-[25px] pb-[14px] pt-[12px] lg:hidden">
        <div className="grid grid-cols-[70px_1fr] items-start gap-x-5">
          <div className="flex size-[70px] items-center justify-center overflow-hidden rounded-[10px] border border-black/25 text-[16px]">
            {employee?.photoUrl ? (
              <img src={employee.photoUrl} alt={displayName} className="h-full w-full object-cover" />
            ) : (
              "顔写真"
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-[16px] leading-snug">{displayName}</p>
              {isLoading && <Spinner className="size-4" label="社員情報を読み込み中" />}
            </div>
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-[14px] leading-snug">
              <dt>社員ID</dt>
              <dd className="truncate">{employee?.employeeId ?? "—"}</dd>
              <dt>座席番号</dt>
              <dd>{seatCode || "—"}</dd>
            </dl>
          </div>
        </div>

        <div className="-mx-[25px] mt-[12px] border-t border-black/25" />

        <dl className="mt-[12px] grid grid-cols-[90px_1fr] gap-y-[10px] text-[14px]">
          <dt>部署</dt>
          <dd className="min-w-0 break-words">{employee?.department ?? "—"}</dd>
          <dt>拠点</dt>
          <dd className="min-w-0 break-words">{employee?.location ?? "—"}</dd>
          <dt>趣味</dt>
          <dd className="min-w-0 break-words">{employee?.hobbyInfo || "—"}</dd>
          <dt>社内メール</dt>
          <dd className="min-w-0 break-all">{employee?.email ?? "—"}</dd>
        </dl>

        <Link
          href={employee ? `/employees/${employee.id}` : "#"}
          aria-disabled={!employee}
          className={`mt-[14px] flex h-[34px] w-full items-center justify-center rounded-[5px] border border-black bg-[#1750a8] text-[14px] font-bold text-white transition hover:opacity-90 ${employee ? "" : "pointer-events-none opacity-50"}`}
        >
          社員の詳細を見る
        </Link>
      </aside>

      {/* PC用 社員情報カード */}
      <aside className="hidden h-full w-[431px] shrink-0 flex-col overflow-hidden rounded-[10px] border border-black/25 bg-white px-[25px] pb-[14px] shadow-[0_4px_4px_rgba(0,0,0,0.25)] lg:flex">
        <div className="flex items-center justify-between pt-[10px]">
          <h2 className="text-[16px] font-normal">選択中の社員情報</h2>
          {isLoading && <Spinner className="size-4" label="社員情報を読み込み中" />}
        </div>
        <div className="mt-[38px] grid grid-cols-[150px_1fr] gap-[70px]">
          <div className="flex h-[150px] w-[150px] items-center justify-center overflow-hidden rounded-[10px] border border-black text-[24px]">
            {employee?.photoUrl ? (
              <img src={employee.photoUrl} alt={displayName} className="h-full w-full object-cover" />
            ) : (
              "顔写真"
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[16px]">座席番号</p>
            <p className="text-[24px]">{seatCode || "—"}</p>
            <p className="mt-[8px] whitespace-nowrap text-[20px]">{displayName}</p>
            <p className="mt-[12px] text-left text-[16px]">
              社員ID
              <br />
              <span className="text-[12px]">{employee?.employeeId ?? "—"}</span>
            </p>
          </div>
        </div>
        <div className="mt-[20px] border-t border-black/25 pt-[20px]" />
        <div className="grid grid-cols-[130px_1fr] gap-y-[20px] text-[16px]">
          <span>部署</span>
          <span>{employee?.department ?? "—"}</span>
          <span>社内メール</span>
          <span className="whitespace-nowrap text-[14px]">{employee?.email ?? "—"}</span>
        </div>
        <div className="mt-[20px] text-[16px]">
          <p>資格</p>
          <p className="mt-1 text-[12px] leading-normal">
            {employee?.credentials.length
              ? employee.credentials.map((credential) => (
                  <span key={credential} className="block">
                    ・{credential}
                  </span>
                ))
              : "—"}
          </p>
        </div>
        <div className="mt-[20px]">
          <p className="text-[16px]">スキル</p>
          <div className="mt-[12px] grid grid-cols-4 gap-x-[30px] gap-y-[20px]">
            {employee?.skills.length ? (
              employee.skills.map((skill) => (
                <span
                  key={skill}
                  className="flex h-[33px] items-center justify-center rounded-[5px] bg-[#eef3fd] px-[10px] text-center text-[12px] font-bold text-[#1e5fc2]"
                >
                  {skill}
                </span>
              ))
            ) : (
              <span>—</span>
            )}
          </div>
        </div>
        <Link
          href={employee ? `/employees/${employee.id}` : "#"}
          aria-disabled={!employee}
          className={`relative mt-auto flex h-[40px] w-full items-center justify-center rounded-[5px] bg-[#1750a8] text-[16px] font-bold text-white ${employee ? "" : "pointer-events-none opacity-50"}`}
        >
          <span>社員の詳細を見る</span>
          <span
            aria-hidden="true"
            className="absolute right-[17px] top-1/2 h-[9px] w-[9px] -translate-y-1/2 rotate-45 rounded-[1px] border-r-2 border-t-2 border-white"
          />
        </Link>
      </aside>
    </>
  );
}
