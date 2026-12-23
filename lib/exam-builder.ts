import type { QuestionTypeDefinitionConfig } from "./question-engine";
import type { AudioPlaybackPolicy } from "./templates";

/** Final grading scale shared with the backend (src/lib/limits.ts FINAL_SCORE_SCALE). */
export const FINAL_SCORE_SCALE = 10;
export const WEIGHT_PCT_MAX = 100;
/** Part weight percentage converted to points on the final scale (20% = 2 points). */
export const weightToPoints = (weightPct: number | string): number => Math.round(((Number(weightPct) || 0) / WEIGHT_PCT_MAX) * FINAL_SCORE_SCALE * 100) / 100;
export const totalWeightPct = (parts: Array<{ weightPct: number | string }>): number => Math.round(parts.reduce((sum, part) => sum + (Number(part.weightPct) || 0), 0) * 100) / 100;

export type BuilderStimulus = {
  id: number;
  orderNo: number;
  type: "TEXT" | "NOTICE" | "AUDIO" | "IMAGE" | "VIDEO" | "ROLE_CARD" | "WRITING_PROMPT";
  originType?: string | null;
  title: string | null;
  content: string | null;
  imageUrl?: string | null;
  wordCount: number | null;
  readTimeSec: number | null;
  audioUrl: string | null;
  audioScript: string | null;
  audioDurationSec: number | null;
  playCount: number | null;
  voices: string | null;
  videoUrl?: string | null;
};

export type BuilderAnswerKey = {
  id: number;
  fullMarkAnswer: string;
  acceptedVariants: string[];
  partialAnswer: string | null;
  partialPoints: number | string | null;
  notes: string | null;
};

export type BuilderItem = {
  id: number;
  isFromExam?: boolean;
  createdById?: number | null;
  questionSubmittedById?: number | null;
  sourceId?: number | null;
  originType?: "LEGACY" | "FORM" | "QUESTION_BANK";
  sourceExamFormId?: number | null;
  sourceQuestionBankId?: number | null;
  saveAsNewQuestion?: boolean;
  questionWorkflowStatus?: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | null;
  sectionId: number;
  hostStimulusId: number | null;
  unitId: number | null;
  itemNo: number;
  type: "BLANK" | "QUESTION" | "WRITING" | "REPRODUCTION" | "ROLE_PLAY" | "FOLLOW_UP";
  skillTag: "VOCABULARY" | "GRAMMAR" | "READING" | "LISTENING" | "INTEGRATED" | "WRITING" | "SPEAKING";
  questionType: string | null;
  questionTypeCode?: string | null;
  questionTypeVersionId?: string | null;
  questionFormatCode?: string | null;
  questionFormatVersion?: number | null;
  questionFormatSnapshot?: {
    engineDefinition?: { definition?: QuestionTypeDefinitionConfig };
    questionType?: { definition?: QuestionTypeDefinitionConfig };
    definition?: { fields?: Array<{ key: string; enabled: boolean; required?: boolean }> };
  } | null;
  authoringData?: Record<string, unknown> | null;
  responseMode: "SPEAK_ALOUD" | "WRITE";
  promptText: string | null;
  blankPrefix: string | null;
  blankLength: number | null;
  wordTarget: number | null;
  responseTimeSec: number | null;
  maxPoints: number | string;
  difficulty: "EASY" | "AVERAGE" | "CHALLENGING" | "VERY_CHALLENGING" | null;
  cognitiveLevel?: "RECOGNIZE" | "UNDERSTAND" | "APPLY" | "ADVANCED_APPLY" | null;
  target: string | null;
  scoringRuleId: number | null;
  imageUrl: string | null;
  audioUrl: string | null;
  unit: { id: number; unitNo: number; unitName: string } | null;
  answerKeys: BuilderAnswerKey[];
  stimuli: Array<{ stimulusId: number; stimulus: BuilderStimulus }>;
};

export type BuilderSection = AudioPlaybackPolicy & {
  id: number;
  templateSectionId?: number | null;
  code: string;
  orderNo: number;
  title: string;
  instructions: string;
  prepTimeSec: number | null;
  timeLimitSec: number;
  timeLimitMode?: "HARD_LIMIT" | "ESTIMATED";
  executionMode?: "SEQUENTIAL" | "PARALLEL" | "FREE_ORDER";
  allowBackNavigation?: boolean;
  selectionMode?: "FIXED" | "CANDIDATE_CHOICE" | "RANDOM_N";
  selectionCount?: number | null;
  maxPoints: number | string;
  dependsOnSectionId: number | null;
  dependencyType?: "COMPLETE_BEFORE" | "ANSWER_BEFORE" | "UNLOCK_CONDITION" | "USE_PREVIOUS_RESPONSE" | null;
  questionCount?: number;
  allowedQuestionFormats?: string[];
  allowedQuestionTypeCodes?: string[];
  isPartQuestionSection?: boolean;
  stimuli: BuilderStimulus[];
  items: BuilderItem[];
  prompts: Array<{ id: number }>;
};

export type BuilderPart = AudioPlaybackPolicy & {
  id: number;
  partNo: number;
  title: string;
  skill: string;
  description: string | null;
  prepTimeSec: number | null;
  timeLimitSec: number;
  timeLimitMode?: "HARD_LIMIT" | "ESTIMATED";
  executionMode?: "SEQUENTIAL" | "PARALLEL" | "FREE_ORDER";
  allowBackNavigation?: boolean;
  weightPct: number | string;
  rawPoints: number | string;
  questionCount?: number;
  allowedQuestionTypeCodes?: string[];
  units: Array<{ unit: { id: number; unitNo: number; unitName: string } }>;
  sections: BuilderSection[];
};

export type ExamBuilderTemplate = {
  id: number;
  semesterId?: number | null;
  semester?: { id: number; code: string; name: string; academicYear?: string | null } | null;
  templateId?: number | null;
  template?: { id: number; code: string; name: string; description?: string | null } | null;
  courseCode: string;
  formNo: string;
  title: string;
  totalMinutes: number;
  testingMinutes: number;
  totalPoints: number | string;
  status?: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "INACTIVE";
  approvedRevisionNo?: number | null;
  rules: Array<{ id: number; orderNo: number; ruleText: string }>;
  parts: BuilderPart[];
};

export type ExamBuilderList = {
  data: Array<{ id: number; courseCode: string; formNo: string; title: string }>;
  pagination: { page: number; limit: number; total: number; totalPages: number };
};
