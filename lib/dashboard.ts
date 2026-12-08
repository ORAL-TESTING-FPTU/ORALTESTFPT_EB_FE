import { apiFetch } from "@/lib/api";

export const QUESTION_SKILLS = [
  "READING",
  "LISTENING",
  "INTEGRATED",
  "VOCABULARY",
  "GRAMMAR",
  "WRITING",
  "SPEAKING",
] as const;

export type QuestionSkill = (typeof QUESTION_SKILLS)[number];

export type DashboardSummary = {
  counts: {
    questions: number;
    examForms: number;
    topics: number;
    activeTopics: number;
    units: number;
    unassignedUnits: number;
  };
  questionBySkill: Array<{ skillTag: QuestionSkill; count: number }>;
  recentExamForms: Array<{
    id: number;
    courseCode: string;
    formNo: string;
    title: string;
    updatedAt: string;
  }>;
};

export function getDashboardSummary(subjectId: number | string) {
  const query = new URLSearchParams({ subjectId: String(subjectId) });
  return apiFetch<DashboardSummary>(`/api/v1/dashboard/summary?${query}`);
}

export const skillLabels: Record<QuestionSkill, string> = {
  READING: "Reading",
  LISTENING: "Listening",
  INTEGRATED: "Integrated",
  VOCABULARY: "Vocabulary",
  GRAMMAR: "Grammar",
  WRITING: "Writing",
  SPEAKING: "Speaking",
};
