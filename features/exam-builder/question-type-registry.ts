import { QUESTION_TYPES, type BuilderQuestion, type QuestionType } from "./model";

export type QuestionTypeDefinition = {
  type: QuestionType;
  label: string;
  shortLabel: string;
  description: string;
  defaultInstruction: string;
  configurationKind: "choices" | "boolean" | "fill" | "matching" | "short" | "essay" | "media-choices";
  validate: (question: BuilderQuestion) => string[];
};

const hasChoices = (question: BuilderQuestion) => {
  const choices = question.answerConfiguration.choices ?? [];
  return choices.filter((choice) => choice.text.trim()).length >= 2;
};

export const questionTypeRegistry: Record<QuestionType, QuestionTypeDefinition> = {
  MULTIPLE_CHOICE: {
    type: "MULTIPLE_CHOICE", label: "Trắc nghiệm", shortLabel: "Chọn một", description: "Người học chọn một đáp án đúng.", defaultInstruction: "Chọn đáp án đúng nhất.", configurationKind: "choices",
    validate: (question) => [
      ...(!hasChoices(question) ? ["Cần ít nhất hai phương án có nội dung."] : []),
      ...(!question.answerConfiguration.correctChoiceId ? ["Chọn đáp án đúng."] : []),
    ],
  },
  MULTIPLE_SELECT: {
    type: "MULTIPLE_SELECT", label: "Chọn nhiều đáp án", shortLabel: "Chọn nhiều", description: "Có thể có nhiều đáp án đúng.", defaultInstruction: "Chọn tất cả đáp án đúng.", configurationKind: "choices",
    validate: (question) => [
      ...(!hasChoices(question) ? ["Cần ít nhất hai phương án có nội dung."] : []),
      ...(!(question.answerConfiguration.correctChoiceIds?.length) ? ["Chọn ít nhất một đáp án đúng."] : []),
    ],
  },
  TRUE_FALSE: {
    type: "TRUE_FALSE", label: "Đúng / Sai", shortLabel: "Đúng / Sai", description: "Đánh giá một nhận định.", defaultInstruction: "Chọn Đúng hoặc Sai.", configurationKind: "boolean",
    validate: () => [],
  },
  FILL_BLANK: {
    type: "FILL_BLANK", label: "Điền vào chỗ trống", shortLabel: "Điền từ", description: "Người học nhập từ hoặc cụm từ còn thiếu.", defaultInstruction: "Điền từ hoặc cụm từ phù hợp.", configurationKind: "fill",
    validate: (question) => question.answerConfiguration.acceptedAnswer?.trim() ? [] : ["Nhập đáp án được chấp nhận."],
  },
  MATCHING: {
    type: "MATCHING", label: "Nối cặp", shortLabel: "Nối cặp", description: "Ghép các mục ở hai cột.", defaultInstruction: "Nối mỗi mục ở cột trái với đáp án phù hợp.", configurationKind: "matching",
    validate: (question) => {
      const pairs = question.answerConfiguration.matchingPairs ?? [];
      return pairs.length >= 2 && pairs.every((pair) => pair.left.trim() && pair.right.trim()) ? [] : ["Cần ít nhất hai cặp ghép hoàn chỉnh."];
    },
  },
  SHORT_ANSWER: {
    type: "SHORT_ANSWER", label: "Trả lời ngắn", shortLabel: "Trả lời ngắn", description: "Câu trả lời ngắn được chấm theo đáp án.", defaultInstruction: "Trả lời ngắn gọn.", configurationKind: "short",
    validate: (question) => question.answerConfiguration.expectedAnswer?.trim() ? [] : ["Nhập đáp án tham khảo."],
  },
  ESSAY: {
    type: "ESSAY", label: "Tự luận", shortLabel: "Tự luận", description: "Câu trả lời mở, chấm theo tiêu chí.", defaultInstruction: "Viết câu trả lời của bạn vào phần trống.", configurationKind: "essay",
    validate: (question) => question.answerConfiguration.rubric?.trim() ? [] : ["Thêm ít nhất một tiêu chí chấm điểm."],
  },
  LISTENING: {
    type: "LISTENING", label: "Nghe hiểu", shortLabel: "Nghe", description: "Câu hỏi dựa trên nội dung audio.", defaultInstruction: "Nghe nội dung và trả lời câu hỏi.", configurationKind: "media-choices",
    validate: (question) => [
      ...(!question.answerConfiguration.mediaUrl?.trim() ? ["Thêm đường dẫn audio."] : []),
      ...(!hasChoices(question) ? ["Cần ít nhất hai phương án có nội dung."] : []),
      ...(!question.answerConfiguration.correctChoiceId ? ["Chọn đáp án đúng."] : []),
    ],
  },
  READING: {
    type: "READING", label: "Đọc hiểu", shortLabel: "Đọc", description: "Câu hỏi gắn với đoạn đọc trong section.", defaultInstruction: "Đọc đoạn văn và trả lời câu hỏi.", configurationKind: "choices",
    validate: (question) => [
      ...(!hasChoices(question) ? ["Cần ít nhất hai phương án có nội dung."] : []),
      ...(!question.answerConfiguration.correctChoiceId ? ["Chọn đáp án đúng."] : []),
    ],
  },
};

export const questionTypeOptions = QUESTION_TYPES.map((type) => questionTypeRegistry[type]);

export function validateQuestion(question: BuilderQuestion): string[] {
  const errors: string[] = [];
  if (!question.prompt.replace(/<[^>]*>/g, " ").trim()) errors.push("Nhập nội dung câu hỏi.");
  if (!Number.isFinite(question.points) || question.points <= 0) errors.push("Điểm phải lớn hơn 0.");
  errors.push(...questionTypeRegistry[question.type].validate(question));
  return errors;
}
