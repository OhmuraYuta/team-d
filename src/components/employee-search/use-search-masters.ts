"use client";

import { useEffect, useState } from "react";
import {
  getCredentials,
  getDepartments,
  getExperiences,
  getLocations,
  getPositions,
  getProjects,
  getSkills,
} from "@/lib/api";
import type { MasterItem } from "@/lib/types";

/** 検索フォームの各マスタ選択肢をマスタAPIから取得する。 */
export function useSearchMasters() {
  const [departments, setDepartments] = useState<MasterItem[]>([]);
  const [locations, setLocations] = useState<MasterItem[]>([]);
  const [positions, setPositions] = useState<MasterItem[]>([]);
  const [skills, setSkills] = useState<MasterItem[]>([]);
  const [credentials, setCredentials] = useState<MasterItem[]>([]);
  const [experiences, setExperiences] = useState<MasterItem[]>([]);
  const [projects, setProjects] = useState<MasterItem[]>([]);

  useEffect(() => {
    let active = true;
    /* 個別失敗時も他マスタおよびフォーム自体は使えるように空配列フォールバックする */
    const safe = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
    Promise.all([
      safe(getDepartments()),
      safe(getLocations()),
      safe(getPositions()),
      safe(getSkills()),
      safe(getCredentials()),
      safe(getExperiences()),
      safe(getProjects()),
    ]).then(([d, l, p, s, c, ex, pr]) => {
      if (!active) return;
      setDepartments(d);
      setLocations(l);
      setPositions(p);
      setSkills(s);
      setCredentials(c);
      setExperiences(ex);
      setProjects(pr);
    });
    return () => {
      active = false;
    };
  }, []);

  return { departments, locations, positions, skills, credentials, experiences, projects };
}
