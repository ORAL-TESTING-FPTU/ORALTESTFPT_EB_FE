import type { SubjectSummary } from "@/lib/subjects";
import type { ApiQuestionItem, ExamFormSummary } from "@/lib/questions";

export type PartSkill =
  | "VOCAB_GRAMMAR"
  | "READ_LISTEN"
  | "WRITE"
  | "SPEAK";
export const partSkillLabels: Record<PartSkill, string> = {
  VOCAB_GRAMMAR: "Từ vựng & ngữ pháp",
  READ_LISTEN: "Đọc & nghe",
  WRITE: "Viết",
  SPEAK: "Nói",
};
export type TemplateQuestionType = { code: string; name: string; status?: "DRAFT" | "ACTIVE" | "DISABLED"; version?: number; rubricPolicy?: "REQUIRED" | "NOT_REQUIRED" };
export type ChildExecutionMode = "SEQUENTIAL" | "PARALLEL" | "FREE_ORDER";
export type AudioPlaybackPolicy = {
  audioPlaybackMode?: "MANUAL" | "ON_START";
  audioPlayLimit?: number | null;
};
export type TemplateSection = AudioPlaybackPolicy & {
  id: number;
  templatePartId: number;
  code: string;
  orderNo: number;
  title: string;
  instructions: string;
  prepTimeSec: number | null;
  timeLimitSec: number;
  timeLimitMode?: "HARD_LIMIT" | "ESTIMATED";
  executionMode?: ChildExecutionMode;
  allowBackNavigation?: boolean;
  selectionMode?: "FIXED" | "CANDIDATE_CHOICE" | "RANDOM_N";
  selectionCount?: number | null;
  maxPoints: number;
  questionCount: number;
  allowedQuestionTypeCodes?: string[];
  questionTimeLimitsSec?: number[];
  orderPolicy?: "FIXED";
  navigationPolicy?: "FREE" | "LINEAR_REVISIT" | "NEXT_ONLY";
  dependsOnTemplateSectionId?: number | null;
  dependencyType?: "COMPLETE_BEFORE" | "ANSWER_BEFORE" | "UNLOCK_CONDITION" | "USE_PREVIOUS_RESPONSE" | null;
};
export type TemplatePart = AudioPlaybackPolicy & {
  id: number;
  templateId: number;
  partNo: number;
  title: string;
  skill: PartSkill;
  description?: string | null;
  prepTimeSec: number | null;
  timeLimitSec: number;
  timeLimitMode?: "HARD_LIMIT" | "ESTIMATED";
  executionMode?: ChildExecutionMode;
  allowBackNavigation?: boolean;
  orderPolicy?: "FIXED";
  navigationPolicy?: "FREE" | "LINEAR_REVISIT" | "NEXT_ONLY";
  weightPct: number;
  rawPoints: number;
  questionCount?: number;
  allowedQuestionTypeCodes?: string[];
  questionTimeLimitsSec?: number[];
  sections: TemplateSection[];
};
export type TemplatePartSaveResponse = TemplatePart & {
  affectedExamForms?: number;
};
export type TemplateSectionSaveResponse = TemplateSection & {
  affectedExamForms?: number;
};
export type ExamTemplate = {
  id: number;
  subjectId: number;
  subject: SubjectSummary;
  semesterId: number | null;
  semester: { id: number; code: string; name: string; academicYear: string; isActive: boolean } | null;
  code: string;
  name: string;
  description: string | null;
  totalMinutes: number;
  testingMinutes: number;
  prepTimeCountsTowardTestingMinutes?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count: { parts: number; sections: number; examForms: number };
};
export type TemplateDetail = ExamTemplate & { parts: TemplatePart[] };
export type TemplateQuestions = {
  template: ExamTemplate;
  examForms: Array<{ id: number; formNo: string; title: string }>;
  parts: Array<
    Omit<TemplatePart, "sections"> & {
      sections: Array<
        TemplateSection & {
          examSections: Array<{
            id: number;
            examFormId: number;
            formNo: string;
          }>;
          items: Array<
            ApiQuestionItem & {
              sectionId: number;
              examForm: { id: number; formNo: string };
            }
          >;
        }
      >;
    }
  >;
  unlinkedItems: Array<
    ApiQuestionItem & {
      sectionId: number;
      sectionCode: string;
      examForm: { id: number; formNo: string };
    }
  >;
};
export type TemplateQuestion = ApiQuestionItem & {
  sectionId: number;
  sectionCode: string;
  examForm: { id: number; formNo: string };
};
export type TemplateExamForm = ExamFormSummary;
