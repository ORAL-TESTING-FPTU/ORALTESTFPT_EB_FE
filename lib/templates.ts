import type { SubjectSummary } from "@/lib/subjects";
import type { ApiQuestionItem, ExamFormSummary } from "@/lib/questions";

export type PartSkill =
  | "READING"
  | "LISTENING"
  | "INTEGRATED"
  | "VOCABULARY"
  | "GRAMMAR"
  | "WRITING"
  | "SPEAKING";
export const partSkillLabels: Record<PartSkill, string> = {
  READING: "Đọc",
  LISTENING: "Nghe",
  INTEGRATED: "Tích hợp",
  VOCABULARY: "Từ vựng",
  GRAMMAR: "Ngữ pháp",
  WRITING: "Viết",
  SPEAKING: "Nói",
};
export type QuestionFormat = { code: string; label: string; groupCode: string; responseMode?: "SPEAK_ALOUD" | "WRITE"; requiresImage: boolean; requiresAudio: boolean; isActive?: boolean };
export type QuestionFormatGroup = { code: string; label: string; formats: QuestionFormat[] };
export type TemplateSection = {
  id: number;
  templatePartId: number;
  code: string;
  orderNo: number;
  title: string;
  instructions: string;
  prepTimeSec: number | null;
  timeLimitSec: number;
  maxPoints: number;
  allowedQuestionFormats?: string[];
};
export type TemplatePart = {
  id: number;
  templateId: number;
  partNo: number;
  title: string;
  skill: PartSkill;
  description?: string | null;
  timeLimitSec: number;
  weightPct: number;
  rawPoints: number;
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
  code: string;
  name: string;
  description: string | null;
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
