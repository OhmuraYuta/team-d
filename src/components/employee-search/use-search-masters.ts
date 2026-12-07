"use client";

import { useEffect, useState } from "react";
import { getDepartments, getLocations, getPositions } from "@/lib/api";
import type { MasterItem } from "@/lib/types";

/** 検索フォームの部署・拠点・役職の選択肢をマスタAPIから取得する。 */
export function useSearchMasters() {
  const [departments, setDepartments] = useState<MasterItem[]>([]);
  const [locations, setLocations] = useState<MasterItem[]>([]);
  const [positions, setPositions] = useState<MasterItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([getDepartments(), getLocations(), getPositions()])
      .then(([d, l, p]) => {
        if (!active) return;
        setDepartments(d);
        setLocations(l);
        setPositions(p);
      })
      .catch(() => {
        /* 選択肢が取れなくてもフォーム自体は使えるようにする */
      });
    return () => {
      active = false;
    };
  }, []);

  return { departments, locations, positions };
}
