export const QUESTION_SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING"] as const;
export type QuestionSkill = (typeof QUESTION_SKILLS)[number];
export type ApplicableQuestionSkill = QuestionSkill | "GRAMMAR_VOCABULARY";

export const QUESTION_CODE_PATTERN = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

export function normalizeQuestionCode(value: string): string {
  return value.trim().toUpperCase().replace(/Đ/g, "D").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export const ANSWER_COMPONENT_TYPES = [
  "TEXT_INPUT", "TEXTAREA", "RICH_TEXT", "RADIO_GROUP", "CHECKBOX_GROUP", "DROPDOWN",
  "IMAGE", "AUDIO_PLAYER", "DRAG_DROP", "SORTABLE_LIST", "SHORT_ANSWER", "ESSAY_EDITOR", "RECORDING_RESPONSE",
] as const;
export type AnswerComponentType = (typeof ANSWER_COMPONENT_TYPES)[number];

export type AnswerComponent = {
  id: string;
  type: AnswerComponentType;
  label: string;
  required: boolean;
  instructions: string;
  minOptions?: number;
  maxOptions?: number;
  minCharacters?: number;
  maxCharacters?: number;
  minWords?: number;
  maxWords?: number;
};

export type MediaConfiguration = {
  image: { enabled: boolean; required: boolean };
  audio: { enabled: boolean; required: boolean; replayLimit: number | null; timeLimitSeconds: number | null };
  recordingRequired: boolean;
};

export type GradingConfiguration = {
  mode: "AUTO" | "MANUAL" | "HYBRID";
  automaticMethod: "EXACT_MATCH" | "MULTIPLE_CORRECT" | "KEYWORD_MATCHING" | null;
  caseSensitive: boolean;
  partialCredit: boolean;
  rubric: Array<{ criterion: string; points: number }>;
};

export type ValidationSchema = {
  version: 1;
  requiredComponentIds: string[];
  components: Array<Pick<AnswerComponent, "id" | "type" | "required" | "minOptions" | "maxOptions" | "minCharacters" | "maxCharacters" | "minWords" | "maxWords">>;
};

export type QuestionFormatSnapshot = {
  code: string;
  label: string;
  description: string | null;
  groupCode: string;
  responseMode: "SPEAK_ALOUD" | "WRITE";
  requiresImage: boolean;
  requiresAudio: boolean;
  applicableSkills: ApplicableQuestionSkill[];
  primarySkill?: QuestionSkill;
  componentSchema: AnswerComponent[];
  mediaConfig: MediaConfiguration;
  gradingConfig: GradingConfiguration;
  validationSchema: ValidationSchema;
  version: number;
};

export type QuestionFormat = {
  id: number;
  subjectId: number;
  groupId: number;
  code: string;
  label: string;
  description: string | null;
  responseMode: "SPEAK_ALOUD" | "WRITE";
  requiresImage: boolean;
  requiresAudio: boolean;
  applicableSkills: ApplicableQuestionSkill[];
  primarySkill: QuestionSkill;
  componentSchema: AnswerComponent[];
  mediaConfig: MediaConfiguration;
  gradingConfig: GradingConfiguration;
  validationSchema: ValidationSchema;
  version: number;
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  usageCount: number;
};

export type QuestionFormatGroup = {
  id: number;
  subjectId: number;
  code: string;
  label: string;
  orderNo: number;
  isActive: boolean;
  totalCount: number;
  activeCount: number;
  formats: QuestionFormat[];
};

export type QuestionFormatManagementResponse = {
  groups: QuestionFormatGroup[];
  items: Array<QuestionFormat & { group: Pick<QuestionFormatGroup, "id" | "code" | "label"> }>;
  pagination: { page: number; limit: number; total: number; totalPages: number };
  stats: { groupCount: number; typeCount: number; activeCount: number; usedCount: number };
};

export const SKILL_LABELS: Record<ApplicableQuestionSkill, string> = {
  GRAMMAR_VOCABULARY: "Ngữ pháp & Từ vựng",
  READING: "Đọc",
  LISTENING: "Nghe",
  WRITING: "Viết",
  SPEAKING: "Nói",
};

export const COMPONENT_LABELS: Record<AnswerComponentType, string> = {
  TEXT_INPUT: "Ô nhập văn bản",
  TEXTAREA: "Vùng nhập văn bản",
  RICH_TEXT: "Trình soạn thảo văn bản",
  RADIO_GROUP: "Chọn một đáp án",
  CHECKBOX_GROUP: "Chọn nhiều đáp án",
  DROPDOWN: "Danh sách thả xuống",
  IMAGE: "Hình ảnh",
  AUDIO_PLAYER: "Trình phát audio",
  DRAG_DROP: "Kéo và thả",
  SORTABLE_LIST: "Sắp xếp danh sách",
  SHORT_ANSWER: "Trả lời ngắn",
  ESSAY_EDITOR: "Trình soạn thảo bài luận",
  RECORDING_RESPONSE: "Ghi âm câu trả lời",
};

export const DEFAULT_MEDIA_CONFIGURATION: MediaConfiguration = {
  image: { enabled: false, required: false },
  audio: { enabled: false, required: false, replayLimit: null, timeLimitSeconds: null },
  recordingRequired: false,
};

export const DEFAULT_GRADING_CONFIGURATION: GradingConfiguration = {
  mode: "MANUAL",
  automaticMethod: null,
  caseSensitive: false,
  partialCredit: false,
  rubric: [],
};

export function buildValidationSchema(components: AnswerComponent[]): ValidationSchema {
  return {
    version: 1,
    requiredComponentIds: components.filter((component) => component.required).map((component) => component.id),
    components: components.map(({ id, type, required, minOptions, maxOptions, minCharacters, maxCharacters, minWords, maxWords }) => ({
      id, type, required, minOptions, maxOptions, minCharacters, maxCharacters, minWords, maxWords,
    })),
  };
}
