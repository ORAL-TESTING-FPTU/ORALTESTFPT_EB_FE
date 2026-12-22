import type { TemplateDetail, TemplatePart, TemplateSection } from "@/lib/templates";

export const QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "MULTIPLE_SELECT",
  "TRUE_FALSE",
  "FILL_BLANK",
  "MATCHING",
  "SHORT_ANSWER",
  "ESSAY",
  "LISTENING",
  "READING",
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];
export type QuestionDifficulty = "EASY" | "AVERAGE" | "CHALLENGING";
export type QuestionChoice = { id: string; text: string };
export type MatchingPair = { id: string; left: string; right: string };
export type QuestionAnswerConfiguration = {
  choices?: QuestionChoice[];
  correctChoiceId?: string;
  correctChoiceIds?: string[];
  correctBoolean?: boolean;
  acceptedAnswer?: string;
  matchingPairs?: MatchingPair[];
  expectedAnswer?: string;
  rubric?: string;
  mediaUrl?: string;
};

export type BuilderQuestion = {
  id: string;
  type: QuestionType;
  points: number;
  prompt: string;
  explanation: string;
  difficulty: QuestionDifficulty;
  answerConfiguration: QuestionAnswerConfiguration;
};

export type SelectedBuilderEntity =
  | { kind: "template" }
  | { kind: "part"; partId: number }
  | { kind: "section"; partId: number; sectionId: number }
  | { kind: "question"; partId: number; sectionId: number; questionId: string };

export type BuilderDraft = {
  version: 1;
  questionsBySection: Record<string, BuilderQuestion[]>;
  contentBySection: Record<string, string>;
};

export type BuilderQuestionMap = Record<string, BuilderQuestion[]>;
export type SectionContentMap = Record<string, string>;

export type TemplateSnapshot = Pick<TemplateDetail, "id" | "code" | "name" | "description" | "totalMinutes" | "testingMinutes" | "prepTimeCountsTowardTestingMinutes"> & {
  subject: { code: string; name: string };
  parts: Array<Pick<TemplatePart, "id" | "partNo" | "title" | "skill" | "description" | "prepTimeSec" | "timeLimitSec" | "timeLimitMode" | "executionMode" | "allowBackNavigation" | "weightPct" | "rawPoints" | "questionCount" | "allowedQuestionTypeCodes" | "questionTimeLimitsSec"> & {
    sections: Array<Pick<TemplateSection, "id" | "code" | "orderNo" | "title" | "instructions" | "prepTimeSec" | "timeLimitSec" | "timeLimitMode" | "executionMode" | "allowBackNavigation" | "selectionMode" | "selectionCount" | "dependsOnTemplateSectionId" | "dependencyType" | "maxPoints" | "questionCount" | "allowedQuestionTypeCodes" | "questionTimeLimitsSec"> & {
      content: string;
      questions: BuilderQuestion[];
    }>;
  }>;
};

export function sectionDraftKey(sectionId: number): string {
  return String(sectionId);
}

export function createQuestion(type: QuestionType = "MULTIPLE_CHOICE"): BuilderQuestion {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const choices = ["A", "B", "C", "D"].map((label) => ({ id: `choice-${label}`, text: `Phương án ${label}` }));
  const base: BuilderQuestion = {
    id,
    type,
    points: 1,
    prompt: "<p>Nhập nội dung câu hỏi...</p>",
    explanation: "",
    difficulty: "AVERAGE",
    answerConfiguration: { choices, correctChoiceId: choices[0].id },
  };

  switch (type) {
    case "MULTIPLE_SELECT":
      return { ...base, answerConfiguration: { choices, correctChoiceIds: [choices[0].id] } };
    case "TRUE_FALSE":
      return { ...base, answerConfiguration: { correctBoolean: true } };
    case "FILL_BLANK":
      return { ...base, answerConfiguration: { acceptedAnswer: "" } };
    case "MATCHING":
      return { ...base, answerConfiguration: { matchingPairs: [{ id: "pair-1", left: "Vế trái", right: "Vế phải" }] } };
    case "SHORT_ANSWER":
      return { ...base, answerConfiguration: { expectedAnswer: "" } };
    case "ESSAY":
      return { ...base, answerConfiguration: { rubric: "" } };
    case "LISTENING":
    case "READING":
      return { ...base, answerConfiguration: { choices, correctChoiceId: choices[0].id } };
    default:
      return base;
  }
}

export function createBuilderDraft(): BuilderDraft {
  return { version: 1, questionsBySection: {}, contentBySection: {} };
}

export function buildTemplateSnapshot(
  template: TemplateDetail,
  contentBySection: SectionContentMap,
): TemplateSnapshot {
  return {
    id: template.id,
    code: template.code,
    name: template.name,
    description: template.description,
    totalMinutes: template.totalMinutes,
    testingMinutes: template.testingMinutes,
    subject: { code: template.subject.code, name: template.subject.name },
    parts: template.parts.map((part) => ({
      id: part.id,
      partNo: part.partNo,
      title: part.title,
      skill: part.skill,
      description: part.description,
      prepTimeSec: part.prepTimeSec,
      // Preserve the configured Part duration. The view derives the fallback from Sections when this is 0.
      timeLimitSec: Math.max(0, Number(part.timeLimitSec) || 0),
      timeLimitMode: part.timeLimitMode ?? "HARD_LIMIT",
      executionMode: part.executionMode ?? "FREE_ORDER",
      allowBackNavigation: part.allowBackNavigation ?? true,
      weightPct: part.weightPct,
      rawPoints: part.rawPoints,
      questionCount: part.questionCount ?? 0,
      allowedQuestionTypeCodes: part.allowedQuestionTypeCodes,
      questionTimeLimitsSec: part.questionTimeLimitsSec ?? [],
      sections: part.sections.map((section) => ({
        id: section.id,
        code: section.code,
        orderNo: section.orderNo,
        title: section.title,
        instructions: section.instructions,
        prepTimeSec: section.prepTimeSec,
        timeLimitSec: section.timeLimitSec,
        timeLimitMode: section.timeLimitMode ?? "HARD_LIMIT",
        executionMode: section.executionMode ?? "FREE_ORDER",
        allowBackNavigation: section.allowBackNavigation ?? true,
        selectionMode: section.selectionMode ?? "FIXED",
        selectionCount: section.selectionCount ?? null,
        dependsOnTemplateSectionId: section.dependsOnTemplateSectionId,
        dependencyType: section.dependencyType,
        maxPoints: section.maxPoints,
        questionCount: section.questionCount,
        allowedQuestionTypeCodes: section.allowedQuestionTypeCodes,
        questionTimeLimitsSec: section.questionTimeLimitsSec ?? [],
        content: contentBySection[sectionDraftKey(section.id)] ?? "",
        questions: [],
      })),
    })),
  };
}
