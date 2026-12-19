import type { SubjectSummary } from "@/lib/subjects";
import type { ApiQuestionItem, ExamFormSummary } from "@/lib/questions";
import type { AnswerComponent, GradingConfiguration, MediaConfiguration, QuestionSkill, ValidationSchema } from "@/lib/question-formats";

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
export type QuestionFormat = { code: string; label: string; groupCode: string; primarySkill?: QuestionSkill; responseMode?: "SPEAK_ALOUD" | "WRITE"; requiresImage: boolean; requiresAudio: boolean; isActive?: boolean; description?: string | null; applicableSkills?: QuestionSkill[]; componentSchema?: AnswerComponent[]; mediaConfig?: MediaConfiguration; gradingConfig?: GradingConfiguration; validationSchema?: ValidationSchema; version?: number; status?: "DRAFT" | "ACTIVE" | "INACTIVE" };
export type QuestionFormatGroup = { code: string; label: string; isActive?: boolean; formats: QuestionFormat[] };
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
  questionCount: number;
  allowedQuestionFormats?: string[];
  questionTimeLimitsSec?: number[];
};
export type TemplatePart = {
  id: number;
  templateId: number;
  partNo: number;
  title: string;
  skill: PartSkill;
  description?: string | null;
  prepTimeSec: number | null;
  timeLimitSec: number;
  weightPct: number;
  rawPoints: number;
  questionCount?: number;
  allowedQuestionFormats?: string[];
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
