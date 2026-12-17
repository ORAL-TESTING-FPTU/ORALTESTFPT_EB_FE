export type AcademicSemester = {
  id: number;
  code: string;
  name: string;
  academicYear: string;
  startsAt: string | null;
  endsAt: string | null;
  displayOrder: number;
  isActive: boolean;
  isCurrent?: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { templates: number; examForms: number };
};

export type SemesterSeason = "SPRING" | "SUMMER" | "FALL";

const seasonMetadata: Record<SemesterSeason, { label: string; code: string; displayOrder: number; rank: number }> = {
  SPRING: { label: "Spring", code: "SP", displayOrder: 3, rank: 1 },
  SUMMER: { label: "Summer", code: "SU", displayOrder: 2, rank: 2 },
  FALL: { label: "Fall", code: "FA", displayOrder: 1, rank: 3 },
};

export function getSemesterSeason(code: string): SemesterSeason {
  const prefix = code.toUpperCase().slice(0, 2);
  if (prefix === "SU") return "SUMMER";
  if (prefix === "FA") return "FALL";
  return "SPRING";
}

export function getSemesterYear(semester: Pick<AcademicSemester, "code" | "academicYear">): number {
  const codeYear = /^(?:SP|SU|FA)(\d{2})$/i.exec(semester.code)?.[1];
  if (codeYear) return 2000 + Number(codeYear);
  const year = /\b(20\d{2})\b/.exec(semester.academicYear)?.[1];
  return year ? Number(year) : new Date().getFullYear();
}

export function sortSemestersNewestFirst<T extends AcademicSemester>(semesters: T[]): T[] {
  return [...semesters].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    const yearDelta = getSemesterYear(b) - getSemesterYear(a);
    if (yearDelta) return yearDelta;
    const seasonDelta = seasonMetadata[getSemesterSeason(b.code)].rank - seasonMetadata[getSemesterSeason(a.code)].rank;
    if (seasonDelta) return seasonDelta;
    return a.displayOrder - b.displayOrder || a.name.localeCompare(b.name);
  });
}
