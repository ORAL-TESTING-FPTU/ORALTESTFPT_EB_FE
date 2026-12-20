export type QuestionStructure = "SINGLE_PROMPT" | "MULTIPLE_PROMPTS" | "SHARED_STIMULUS" | "COMPOSITE" | "SEQUENTIAL";
export type InteractionPattern = "AUDIO_RESPONSE" | "READ_ALOUD" | "LISTEN_AND_REPEAT" | "MULTI_PROMPT_RESPONSE";
export type SpeakingPrompt = { orderNo: number; promptText: string; instructions?: string | null };
export type SpeakingQuestionConfiguration = {
  engineSchemaVersion: 1;
  typeId: string;
  typeVersion: number;
  structure: QuestionStructure;
  interaction: InteractionPattern;
  preparationTimeSec: number;
  responseTimeSec: number;
  recordingAttempts: number;
  responseMode: "SPEAK_ALOUD";
};

export type QuestionTypeDefinition = {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  version: number;
  status?: "DRAFT" | "ACTIVE" | "DISABLED";
  implementationKey?: string;
  usageCount?: number;
  structures: QuestionStructure[];
  interactions: InteractionPattern[];
  stimuli: Array<"TEXT" | "IMAGE" | "AUDIO" | "VIDEO">;
  responseSchema: string;
  configSchemaVersion: number;
  gradingStrategy?: "MANUAL_RUBRIC";
  definition?: QuestionTypeDefinitionConfig;
  authoringFields?: QuestionAuthoringField[];
  response?: { modes: QuestionResponseMode[]; responsePerPrompt: boolean; segments: "SINGLE" | "PER_PROMPT" | "ORDERED" };
  behavior?: Record<string, boolean>;
  validation?: { minPromptCount: number; maxPromptCount: number; requiredStimulus: string[] };
  configurationSchema?: { version: number; fields: Array<{ key: string; type: "integer"; minimum: number; maximum: number; default: number }> };
};

export type QuestionResponseMode = "AUDIO_RESPONSE" | "READ_ALOUD" | "LISTEN_AND_REPEAT" | "MULTIPLE_RESPONSE_SEGMENTS" | "SEQUENTIAL_RESPONSE" | "TEXT_RESPONSE" | "OBJECTIVE_RESPONSE";
export type QuestionAuthoringFieldType = "TEXT" | "TEXTAREA" | "RICH_TEXT" | "NUMBER" | "IMAGE" | "AUDIO" | "VIDEO" | "SELECT" | "BOOLEAN" | "REPEATABLE_GROUP" | "GROUP";
export type QuestionAuthoringField = {
  key: string; label: string; description?: string; type: QuestionAuthoringFieldType; required: boolean; defaultValue?: unknown;
  validation?: Record<string, unknown>; displayOrder: number; displayConditions?: Array<{ field: string; equals?: unknown; notEquals?: unknown }>;
  options?: Array<{ label: string; value: string }>; children?: QuestionAuthoringField[];
};
export type QuestionTypeDefinitionConfig = {
  schemaVersion: 1;
  rubricPolicy?: "REQUIRED" | "NOT_REQUIRED";
  structures: QuestionStructure[];
  stimuli: Array<"TEXT" | "IMAGE" | "AUDIO" | "VIDEO">;
  fields: QuestionAuthoringField[];
  response: { modes: QuestionResponseMode[]; responsePerPrompt: boolean; segments: "SINGLE" | "PER_PROMPT" | "ORDERED" };
  behavior: Record<string, boolean>;
  validation: { minPromptCount: number; maxPromptCount: number; requiredStimulus: string[] };
  grading: { strategy: string; rubricReference?: string };
};

export function createSpeakingConfiguration(definition: QuestionTypeDefinition): SpeakingQuestionConfiguration {
  const defaults = Object.fromEntries((definition.configurationSchema?.fields ?? []).map((field) => [field.key, field.default]));
  return {
    engineSchemaVersion: 1,
    typeId: definition.id,
    typeVersion: definition.version,
    structure: definition.structures[0] ?? "SINGLE_PROMPT",
    interaction: definition.interactions[0] ?? "AUDIO_RESPONSE",
    preparationTimeSec: defaults.preparationTimeSec ?? 10,
    responseTimeSec: defaults.responseTimeSec ?? 45,
    recordingAttempts: defaults.recordingAttempts ?? 1,
    responseMode: "SPEAK_ALOUD",
  };
}

export function validateSpeakingConfiguration(definition: QuestionTypeDefinition, config: SpeakingQuestionConfiguration, prompts: SpeakingPrompt[] = []): string | null {
  if (config.engineSchemaVersion !== 1 || config.typeId !== definition.id || config.typeVersion !== definition.version) return "Cấu hình không khớp với phiên bản dạng câu hỏi này.";
  if (!definition.structures.includes(config.structure) || !definition.interactions.includes(config.interaction)) return "Cấu trúc hoặc cách trả lời đã chọn chưa được dạng câu hỏi này hỗ trợ.";
  if (!Number.isInteger(config.preparationTimeSec) || config.preparationTimeSec < 0 || config.preparationTimeSec > 3600) return "Thời gian chuẩn bị phải từ 0 đến 3.600 giây.";
  if (!Number.isInteger(config.responseTimeSec) || config.responseTimeSec < 1 || config.responseTimeSec > 3600) return "Thời gian trả lời phải từ 1 đến 3.600 giây.";
  if (config.recordingAttempts !== 1) return "Hiện mỗi câu hỏi chỉ hỗ trợ nộp một bản ghi âm.";
  if (["MULTIPLE_PROMPTS", "COMPOSITE", "SEQUENTIAL"].includes(config.structure) && prompts.filter((prompt) => prompt.promptText.trim()).length < 2) return "Cấu trúc này cần ít nhất hai câu dẫn.";
  return null;
}

export function validateQuestionAuthoringFields(fields: QuestionAuthoringField[], values: Record<string, unknown>): string | null {
  const isVisible = (field: QuestionAuthoringField, data: Record<string, unknown>) =>
    (field.displayConditions ?? []).every((condition) => condition.notEquals !== undefined ? data[condition.field] !== condition.notEquals : condition.equals === undefined || data[condition.field] === condition.equals);

  const inspect = (definitions: QuestionAuthoringField[], data: Record<string, unknown>, path = ""): string | null => {
    for (const field of [...definitions].sort((a, b) => a.displayOrder - b.displayOrder)) {
      if (!isVisible(field, data)) continue;
      const label = path ? `${path} · ${field.label}` : field.label;
      const current = data[field.key];

      if (field.type === "GROUP") {
        const nested = current && typeof current === "object" && !Array.isArray(current) ? current as Record<string, unknown> : {};
        const error = inspect(field.children ?? [], nested, label);
        if (error) return error;
        continue;
      }

      if (field.type === "REPEATABLE_GROUP") {
        const rows = Array.isArray(current) ? current as Array<Record<string, unknown>> : [];
        const minimum = Math.max(Number(field.validation?.minItems ?? 0), field.required ? 1 : 0);
        const maximum = Number(field.validation?.maxItems ?? 50);
        if (rows.length < minimum) return `${label}: cần ít nhất ${minimum} mục.`;
        if (rows.length > maximum) return `${label}: tối đa ${maximum} mục.`;
        for (const [index, row] of rows.entries()) {
          const error = inspect(field.children ?? [], row, `${label} ${index + 1}`);
          if (error) return error;
        }
        continue;
      }

      const empty = current === undefined || current === null || (typeof current === "string" && current.trim() === "");
      if (field.required && (empty || (field.type === "BOOLEAN" && current !== true))) return `${label}: trường này là bắt buộc.`;
      if (empty) continue;

      const rules = field.validation ?? {};
      if (field.type === "SELECT" && !(field.options ?? []).some((option) => option.value === current)) return `${label}: hãy chọn một giá trị hợp lệ.`;
      if (field.type === "NUMBER" && typeof current === "number") {
        if (typeof rules.min === "number" && current < rules.min) return `${label}: giá trị tối thiểu là ${rules.min}.`;
        if (typeof rules.max === "number" && current > rules.max) return `${label}: giá trị tối đa là ${rules.max}.`;
      }
      if (["TEXT", "TEXTAREA", "RICH_TEXT"].includes(field.type) && typeof current === "string") {
        if (typeof rules.minLength === "number" && current.length < rules.minLength) return `${label}: cần nhập ít nhất ${rules.minLength} ký tự.`;
        if (typeof rules.maxLength === "number" && current.length > rules.maxLength) return `${label}: tối đa ${rules.maxLength} ký tự.`;
      }
    }
    return null;
  };

  return inspect(fields, values);
}
