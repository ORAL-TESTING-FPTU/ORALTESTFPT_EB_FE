"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import { useGlobalSemesterSelection } from "@/lib/global-semester";
import { apiFetch } from "@/lib/api";
import { sortSemestersNewestFirst, type AcademicSemester } from "@/lib/semesters";

export default function GlobalSemesterSelector() {
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSemesterId, setSelectedSemesterId] = useGlobalSemesterSelection();

  useEffect(() => {
    let active = true;
    apiFetch<AcademicSemester[]>("/api/v1/academic-semesters")
      .then((rows) => { if (active) setSemesters(sortSemestersNewestFirst(rows.filter((semester) => semester.isActive))); })
      .catch(() => { if (active) setSemesters([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const currentSemester = semesters.find((semester) => semester.isCurrent) ?? semesters[0] ?? null;
  const options = useMemo(() => [
    { value: "ALL", label: "Tất cả học kỳ" },
    ...semesters.map((semester) => ({
      value: String(semester.id),
      label: `${semester.name} (${semester.code})${semester.id === currentSemester?.id ? " · Hiện tại" : ""}`,
    })),
  ], [semesters, currentSemester?.id]);
  const selectedIsAvailable = options.some((option) => option.value === selectedSemesterId);
  const value = selectedIsAvailable ? selectedSemesterId! : String(currentSemester?.id ?? "ALL");

  if (!loading && semesters.length === 0) return null;

  return <div className="global-semester-wrap">
    <CalendarDays size={15} aria-hidden="true" />
    <DropdownSelect
      className="global-semester-select"
      ariaLabel="Học kỳ áp dụng cho các trang"
      value={value}
      onChange={setSelectedSemesterId}
      options={options}
      disabled={loading}
      placeholder="Chọn học kỳ"
    />
  </div>;
}
