import type { QuestionFormatSnapshot } from "@/lib/question-formats";

export type Difficulty = "EASY" | "AVERAGE" | "CHALLENGING" | "VERY_CHALLENGING";
export type CognitiveLevel = "RECOGNIZE" | "UNDERSTAND" | "APPLY" | "ADVANCED_APPLY";
export type ItemType = "BLANK" | "QUESTION" | "WRITING" | "REPRODUCTION" | "ROLE_PLAY" | "FOLLOW_UP";
export type SkillTag = "VOCABULARY" | "GRAMMAR" | "READING" | "LISTENING" | "INTEGRATED" | "WRITING" | "SPEAKING";
export type ResponseMode = "SPEAK_ALOUD" | "WRITE";

export type Question = {
  id: string;
  number: string;
  itemNo: number;
  prompt: string;
  type: ItemType;
  typeLabel: string;
  skill: SkillTag;
  unit: number | null;
  unitId: number | null;
  section: string;
  sectionId: number;
  points: number;
  difficulty: Difficulty | null;
  cognitiveLevel?: CognitiveLevel | null;
  responseMode: ResponseMode;
  answer: string;
  answerKeyId: number | null;
  questionType: string | null;
  questionFormatCode: string | null;
  questionFormatVersion?: number | null;
  questionFormatSnapshot?: QuestionFormatSnapshot | null;
  componentData?: Record<string, string> | null;
  blankPrefix: string | null;
  blankLength: number | null;
  wordTarget: number | null;
  responseTimeSec: number | null;
  target: string | null;
  scoringRuleId: number | null;
  imageUrl: string | null;
  audioUrl: string | null;
};

export type ExamFormSummary = {
  id: number;
  courseCode: string;
  formNo: string;
  title: string;
  templateId?: number | null;
  template?: { id: number; code: string; name: string } | null;
};

export type BankSection = {
  id: number;
  code: string;
  title: string;
  partId: number;
};

export type BankUnit = { id: number; unitNo: number; unitName: string };

export type ExamFormListResponse = {
  data: ExamFormSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type ApiQuestionItem = {
  id: number;
  itemNo: number;
  type: ItemType;
  skillTag: SkillTag;
  questionType: string | null;
  questionFormatCode?: string | null;
  questionFormatVersion?: number | null;
  questionFormatSnapshot?: QuestionFormatSnapshot | null;
  componentData?: Record<string, string> | null;
  responseMode: ResponseMode;
  promptText: string | null;
  blankPrefix: string | null;
  blankLength: number | null;
  wordTarget: number | null;
  responseTimeSec: number | null;
  maxPoints: number | string;
  difficulty: Difficulty | null;
  cognitiveLevel?: CognitiveLevel | null;
  target: string | null;
  scoringRuleId: number | null;
  imageUrl?: string | null;
  audioUrl?: string | null;
  unit: BankUnit | null;
  answerKeys: Array<{
    id: number;
    fullMarkAnswer: string;
    acceptedVariants: string[];
    partialAnswer: string | null;
    partialPoints: number | string | null;
    notes: string | null;
  }>;
};

export type ExamFormDetail = ExamFormSummary & {
  parts: Array<{
    id: number;
    units: Array<{ unit: BankUnit }>;
    sections: Array<BankSection & { items: ApiQuestionItem[] }>;
  }>;
};

const typeLabels: Record<ItemType, string> = {
  BLANK: "Điền từ",
  QUESTION: "Câu hỏi",
  WRITING: "Bài viết",
  REPRODUCTION: "Tái hiện",
  ROLE_PLAY: "Đóng vai",
  FOLLOW_UP: "Phỏng vấn",
};

export function toQuestion(
  item: ApiQuestionItem,
  section: BankSection,
): Question {
  const answerKey = item.answerKeys[0];
  return {
    id: String(item.id),
    number: `Q${String(item.itemNo).padStart(2, "0")}`,
    itemNo: item.itemNo,
    prompt: item.promptText ?? "(Chưa có nội dung câu hỏi)",
    type: item.type,
    typeLabel: typeLabels[item.type],
    skill: item.skillTag,
    unit: item.unit?.unitNo ?? null,
    unitId: item.unit?.id ?? null,
    section: section.code,
    sectionId: section.id,
    points: Number(item.maxPoints),
    difficulty: item.difficulty,
    cognitiveLevel: item.cognitiveLevel ?? null,
    responseMode: item.responseMode,
    answer: answerKey?.fullMarkAnswer ?? "",
    answerKeyId: answerKey?.id ?? null,
    questionType: item.questionType,
    questionFormatCode: item.questionFormatCode ?? null,
    questionFormatVersion: item.questionFormatVersion ?? null,
    questionFormatSnapshot: item.questionFormatSnapshot ?? null,
    componentData: item.componentData ?? null,
    blankPrefix: item.blankPrefix,
    blankLength: item.blankLength,
    wordTarget: item.wordTarget,
    responseTimeSec: item.responseTimeSec,
    target: item.target,
    scoringRuleId: item.scoringRuleId,
    imageUrl: item.imageUrl ?? null,
    audioUrl: item.audioUrl ?? null,
  };
}

export function labelForSkill(skill: SkillTag) {
  const labels: Record<SkillTag, string> = {
    VOCABULARY: "Từ vựng", GRAMMAR: "Ngữ pháp", READING: "Reading", LISTENING: "Listening",
    INTEGRATED: "Integrated", WRITING: "Writing", SPEAKING: "Speaking",
  };
  return labels[skill];
}
