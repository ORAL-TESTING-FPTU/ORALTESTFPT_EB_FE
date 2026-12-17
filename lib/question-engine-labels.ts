import type { InteractionPattern, QuestionStructure, QuestionTypeDefinition } from "./question-engine";

export const QUESTION_STRUCTURE_LABELS: Record<QuestionStructure, string> = {
  SINGLE_PROMPT: "Một câu dẫn",
  MULTIPLE_PROMPTS: "Nhiều câu dẫn",
  SHARED_STIMULUS: "Dùng chung học liệu",
  COMPOSITE: "Câu hỏi nhiều phần",
  SEQUENTIAL: "Theo trình tự",
};

export const QUESTION_INTERACTION_LABELS: Record<InteractionPattern, string> = {
  AUDIO_RESPONSE: "Trả lời bằng ghi âm",
  READ_ALOUD: "Đọc thành tiếng",
  LISTEN_AND_REPEAT: "Nghe và nhắc lại",
  MULTI_PROMPT_RESPONSE: "Trả lời nhiều câu dẫn",
};

export const QUESTION_STIMULUS_LABELS = { TEXT: "Văn bản", IMAGE: "Hình ảnh", AUDIO: "Âm thanh", VIDEO: "Video" } as const;

export function questionTypeName(definition: Pick<QuestionTypeDefinition, "code" | "name">) {
  return definition.name;
}

export function questionTypeDescription(definition: Pick<QuestionTypeDefinition, "code" | "description">) {
  return definition.description;
}

export function questionResponseLabel(responseSchema: string) {
  if (responseSchema === "AUDIO_RECORDING") return "Bản ghi âm";
  return responseSchema.replaceAll("_", " ");
}

export function gradingStrategyLabel(strategy?: string) {
  if (strategy === "MANUAL_RUBRIC") return "Chấm theo thang tiêu chí";
  if (strategy === "AUTOMATIC") return "Chấm tự động";
  if (strategy === "MANUAL") return "Chấm thủ công";
  return strategy ? strategy.replaceAll("_", " ") : "Chưa khai báo";
}

export function configurationFieldLabel(key: string) {
  const labels: Record<string, string> = {
    preparationTimeSec: "Thời gian chuẩn bị (giây)",
    responseTimeSec: "Thời gian trả lời (giây)",
    recordingAttempts: "Số lần gửi bài ghi âm",
  };
  return labels[key] ?? key.replaceAll(/([a-z])([A-Z])/g, "$1 $2");
}
