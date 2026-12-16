import type { ReactNode } from "react";
import DropdownSelect from "@/components/DropdownSelect";
import type { AnswerComponent, AnswerComponentType } from "@/lib/question-formats";

type PreviewRenderer = (component: AnswerComponent) => ReactNode;
const sampleOptions = ["Option A", "Option B", "Option C"];

export const QUESTION_COMPONENT_PREVIEW_REGISTRY: Record<AnswerComponentType, PreviewRenderer> = {
  TEXT_INPUT: (component) => <input disabled placeholder="Nhập câu trả lời" maxLength={component.maxCharacters} />,
  TEXTAREA: (component) => <textarea disabled rows={3} placeholder="Nhập câu trả lời" maxLength={component.maxCharacters} />,
  RICH_TEXT: (component) => <textarea disabled rows={3} placeholder="Trình soạn thảo văn bản" maxLength={component.maxCharacters} />,
  RADIO_GROUP: (component) => <div className="qf-preview-options">{sampleOptions.slice(0, Math.max(2, Math.min(component.maxOptions ?? 3, 3))).map((option) => <label key={option}><input type="radio" name={`preview-${component.id}`} disabled />{option}</label>)}</div>,
  CHECKBOX_GROUP: (component) => <div className="qf-preview-options">{sampleOptions.slice(0, Math.max(2, Math.min(component.maxOptions ?? 3, 3))).map((option) => <label key={option}><input type="checkbox" disabled />{option}</label>)}</div>,
  DROPDOWN: () => <DropdownSelect disabled value="" placeholder="Chọn một đáp án" options={sampleOptions.map((option) => ({ value: option, label: option }))} ariaLabel="Bản xem trước danh sách đáp án" className="dropdown-field" />,
  IMAGE: () => <div className="qf-preview-media-placeholder">Khu vực hình ảnh</div>,
  AUDIO_PLAYER: () => <div className="qf-preview-media-placeholder">Trình phát audio · phát thử</div>,
  DRAG_DROP: () => <div className="qf-preview-sortable">{sampleOptions.slice(0, 2).map((option) => <span key={option}>{option}<span aria-hidden="true">↕</span></span>)}</div>,
  SORTABLE_LIST: () => <ol className="qf-preview-sortable-list">{sampleOptions.map((option) => <li key={option}>{option}<span>Kéo để sắp xếp</span></li>)}</ol>,
  SHORT_ANSWER: (component) => <input disabled placeholder="Nhập câu trả lời" maxLength={component.maxCharacters} />,
  ESSAY_EDITOR: (component) => <textarea disabled rows={5} placeholder="Bài viết của bạn sẽ hiển thị tại đây" maxLength={component.maxCharacters} />,
  RECORDING_RESPONSE: () => <button className="qf-preview-record" type="button" disabled>◉ &nbsp; Bắt đầu ghi âm</button>,
};

export function renderQuestionComponentPreview(component: AnswerComponent) {
  return QUESTION_COMPONENT_PREVIEW_REGISTRY[component.type](component);
}
