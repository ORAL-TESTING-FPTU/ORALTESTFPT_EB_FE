"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertCircle, ArrowDown, ArrowLeft, BookOpen, Check, CheckCircle2,
  ChevronDown, ChevronRight, Circle, FileQuestion,
  Info, Plus, FileDown, Save, Settings2, Trash2,
  X, Eye, PanelRightClose, PanelRightOpen, LayoutDashboard,
} from "@/lib/icons";
import { ApiError, apiFetch } from "@/lib/api";
import { FINAL_SCORE_SCALE, WEIGHT_PCT_MAX, totalWeightPct, weightToPoints } from "@/lib/exam-builder";
import { getSessionAccount } from "@/lib/session";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import NumberInput from "@/components/NumberInput";
import { ExamDocumentPanel, ExamOutlinePanel } from "@/features/exam-builder/ExamAuthoringPanels";
import DropdownSelect from "@/components/DropdownSelect";
import {
  partSkillLabels,
  type AudioPlaybackPolicy,
  type PartSkill,
  type TemplateDetail,
  type TemplatePart,
  type TemplatePartSaveResponse,
  type TemplateSection,
  type TemplateSectionSaveResponse,
} from "@/lib/templates";
import {
  createBuilderDraft,
  createQuestion,
  buildTemplateSnapshot,
  sectionDraftKey,
  type BuilderDraft,
  type BuilderQuestion,
  type BuilderQuestionMap,
  type QuestionAnswerConfiguration,
  type QuestionType,
  type SectionContentMap,
  type SelectedBuilderEntity,
  type TemplateSnapshot,
} from "./model";
import { builderQuestionSchema } from "./question.schema";
import { questionTypeOptions, questionTypeRegistry, validateQuestion } from "./question-type-registry";
import RichTextEditor from "./RichTextEditor";
import InlineEditPopover from "./InlineEditPopover";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import styles from "./ExamTemplateBuilder.module.css";

type SaveState = "loading" | "saved" | "saving" | "error";
type DragItem = { kind: "part"; id: number } | { kind: "section"; id: number; partId: number } | { kind: "question"; id: string; sectionId: number };
type PendingStructureDelete = { kind: "part"; part: TemplatePart } | { kind: "section"; part: TemplatePart; section: TemplateSection };
type SampleSectionPreset = { code: string; title: string; instructions?: string; prepTimeSec?: number | null; timeLimitSec: number; maxPoints: number; questionCount?: number };
type SamplePartPreset = { partNo: number; title: string; skill: PartSkill; description?: string; prepTimeSec?: number | null; timeLimitSec: number; weightPct: number; rawPoints: number; sections: SampleSectionPreset[] };

const skills = Object.keys(partSkillLabels) as PartSkill[];
const legacyAutoInstruction = "Complete the task as directed in this section.";
const pen401SampleStructure: SamplePartPreset[] = [
  { partNo: 1, title: "Vocabulary and Grammar", skill: "VOCAB_GRAMMAR", description: "Complete ten vocabulary and grammar blanks, then read both passages aloud.", timeLimitSec: 0, weightPct: 0, rawPoints: 0, sections: [{ code: "1", title: "Vocabulary and grammar blanks", instructions: "Complete each blank using its first-letter cue. Read both completed passages aloud.", prepTimeSec: 0, timeLimitSec: 0, maxPoints: 0, questionCount: 10 }] },
  { partNo: 2, title: "Read, Listen and Answer", skill: "READ_LISTEN", description: "Read a passage and a visitor notice, listen to a dialogue, and answer questions.", timeLimitSec: 0, weightPct: 0, rawPoints: 0, sections: [{ code: "2.1", title: "Reading: Plitvice Lakes", instructions: "Read the passage, then answer questions 1–3 aloud. Keep your answers brief; short phrases are acceptable.", prepTimeSec: 0, timeLimitSec: 0, maxPoints: 0, questionCount: 3 }, { code: "2.2", title: "Reading and listening: weather update", instructions: "Read the notice, listen to the dialogue twice, and answer questions 4–8. You may take notes.", prepTimeSec: 0, timeLimitSec: 0, maxPoints: 0, questionCount: 5 }] },
  { partNo: 3, title: "Writing", skill: "WRITE", timeLimitSec: 0, weightPct: 0, rawPoints: 0, sections: [{ code: "3", title: "Writing: responsible tourism", timeLimitSec: 0, maxPoints: 0, questionCount: 1 }] },
  { partNo: 4, title: "Speaking", skill: "SPEAK", timeLimitSec: 0, weightPct: 0, rawPoints: 0, sections: [{ code: "4A", title: "Speaking: reproduction", timeLimitSec: 0, maxPoints: 0, questionCount: 1 }, { code: "4B", title: "Speaking: laptop repair role-play", timeLimitSec: 0, maxPoints: 0, questionCount: 1 }, { code: "4C", title: "Speaking: follow-up questions", timeLimitSec: 0, maxPoints: 0, questionCount: 1 }] },
];
const localDraftKey = (templateId: number) => `oralbank:template-builder:${templateId}`;
const errorMessage = (error: unknown) => error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Không kết nối được với API.";
const secondsLabel = (seconds: number | null) => seconds === null ? "—" : `${seconds} giây`;
const safeQuestionCount = (value: unknown) => {
  const count = Number(value);
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
};
const questionTimeLimitsForCount = (values: number[] | undefined, count: number) => Array.from({ length: Math.min(100, safeQuestionCount(count)) }, (_, index) => {
  const value = Number(values?.[index] ?? 0);
  return Number.isInteger(value) && value >= 1 && value <= 3600 ? value : 0;
});
const partQuestionCount = (part: { sections: Array<{ questionCount: number }>; questionCount?: number }) => part.sections.length
  ? part.sections.reduce((sum, section) => sum + safeQuestionCount(section.questionCount), 0)
  : safeQuestionCount(part.questionCount);
const configuredPartTimeSec = (part: { timeLimitSec: number }) => Math.max(0, Number(part.timeLimitSec) || 0);
const hasPartTimeOverride = (part: { timeLimitSec: number }) => configuredPartTimeSec(part) > 0;
const partTimeLimitSec = (part: { timeLimitSec: number; sections: Array<{ timeLimitSec: number }> }) => {
  const configured = configuredPartTimeSec(part);
  if (configured > 0 || !part.sections.length) return configured;
  return part.sections.reduce((sum, section) => sum + Math.max(0, Number(section.timeLimitSec) || 0), 0);
};
const sectionTimeTotalSec = (part: { sections: Array<{ timeLimitSec: number }> }) => part.sections.reduce((sum, section) => sum + Math.max(0, Number(section.timeLimitSec) || 0), 0);
const sectionPointsTotal = (part: { sections: Array<{ maxPoints: number }> }) => part.sections.reduce((sum, section) => sum + Math.max(0, Number(section.maxPoints) || 0), 0);
function partAllocationWarnings(part: TemplatePart) {
  const warnings: string[] = [];
  if (!part.sections.length) return warnings;
  const sectionTime = sectionTimeTotalSec(part);
  const partTime = configuredPartTimeSec(part);
  const everySectionHasOwnTime = part.sections.every((section) => Math.max(0, Number(section.timeLimitSec) || 0) > 0);
  if (partTime > 0 && sectionTime > partTime) {
    warnings.push(`Tổng thời gian Section vượt Part ${partTime - sectionTime} giây.`);
  } else if (partTime > 0 && everySectionHasOwnTime && sectionTime < partTime) {
    warnings.push(`Các Section còn thiếu tổng ${partTime - sectionTime} giây so với Part.`);
  }
  const sectionPoints = sectionPointsTotal(part);
  const partPoints = Math.max(0, Number(part.rawPoints) || 0);
  if (sectionPoints !== partPoints) {
    const difference = Number(Math.abs(partPoints - sectionPoints).toFixed(2));
    warnings.push(sectionPoints < partPoints
      ? `Các Section còn thiếu ${difference} điểm so với Part.`
      : `Tổng điểm Section vượt Part ${difference} điểm.`);
  }
  return warnings;
}
function examTimeWarning(template: TemplateDetail) {
  const slotTime = Math.max(0, Number(template.totalMinutes) || 0) * 60;
  const { sessionSeconds } = prepAnswerTimeSummary(template);
  if (!slotTime || sessionSeconds === slotTime) return "";
  if (sessionSeconds < slotTime) {
    return `Đã phân bổ ${secondsLabel(sessionSeconds)} trong khung giờ toàn bài ${secondsLabel(slotTime)}. Còn thiếu ${secondsLabel(slotTime - sessionSeconds)}.`;
  }
  return `Thời lượng toàn bài ${secondsLabel(sessionSeconds)} vượt khung giờ ${secondsLabel(slotTime)}.`;
}
function templateWeightWarning(template: TemplateDetail) {
  const total = totalWeightPct(template.parts);
  if (Math.round(Math.abs(total - WEIGHT_PCT_MAX) * 100) / 100 <= 0.01) return "";
  return `Tổng trọng số các Part là ${total}%, cần đúng ${WEIGHT_PCT_MAX}% (thang ${FINAL_SCORE_SCALE} điểm) để nộp duyệt.`;
}
const aggregateTimeSec = (values: number[], mode?: string) => {
  const nonNegative = values.map((value) => Math.max(0, value));
  return mode === "PARALLEL" ? Math.max(0, ...nonNegative) : nonNegative.reduce((sum, value) => sum + value, 0);
};
function prepAnswerTimeSummary(template: TemplateDetail) {
  let workSeconds = 0;
  let answerSeconds = 0;
  let sessionSeconds = 0;
  let unansweredTimeCount = 0;
  for (const part of template.parts) {
    const partLimit = part.timeLimitMode === "ESTIMATED" ? 0 : configuredPartTimeSec(part);
    const partPrep = Math.max(0, Number(part.prepTimeSec) || 0);
    const sections = part.sections.map((section) => {
      const limit = section.timeLimitMode === "ESTIMATED" ? 0 : Math.max(0, Number(section.timeLimitSec) || 0);
      const prep = Math.max(0, Number(section.prepTimeSec) || 0);
      const limits = questionTimeLimitsForCount(section.questionTimeLimitsSec, safeQuestionCount(section.questionCount));
      if (!partLimit && !limit) unansweredTimeCount += limits.filter((seconds) => seconds <= 0).length;
      const answer = aggregateTimeSec(limits, section.executionMode) || Math.max(0, limit - prep);
      return { answer, work: answer + prep, session: Math.max(limit, answer + prep) };
    });
    const partItemLimits = sections.length ? [] : questionTimeLimitsForCount(part.questionTimeLimitsSec, safeQuestionCount(part.questionCount));
    if (!partLimit) unansweredTimeCount += partItemLimits.filter((seconds) => seconds <= 0).length;

    const childAnswer = aggregateTimeSec(sections.map(({ answer }) => answer), part.executionMode);
    const childWork = aggregateTimeSec(sections.map(({ work }) => work), part.executionMode);
    const childSession = aggregateTimeSec(sections.map(({ session }) => session), part.executionMode);
    const directAnswer = aggregateTimeSec(partItemLimits);
    const fallbackAnswer = childAnswer || directAnswer ? 0 : Math.max(0, partLimit - partPrep - childWork);
    answerSeconds += childAnswer + directAnswer + fallbackAnswer;
    workSeconds += partPrep + childWork + directAnswer + fallbackAnswer;
    sessionSeconds += Math.max(partLimit, partPrep + childSession + directAnswer);
  }
  return { answerSeconds, workSeconds, sessionSeconds, unansweredTimeCount };
}

function testingTimeBudget(template: TemplateDetail, { answerSeconds, workSeconds } = prepAnswerTimeSummary(template)) {
  return {
    limit: Math.max(0, Number(template.testingMinutes) || 0) * 60,
    used: template.prepTimeCountsTowardTestingMinutes ? workSeconds : answerSeconds,
  };
}

function testingTimeOverage(template: TemplateDetail, budget = testingTimeBudget(template)) {
  const { limit, used } = budget;
  if (!limit || used <= limit) return "";

  const breakdown = template.prepTimeCountsTowardTestingMinutes
    ? `${secondsLabel(used)} (chuẩn bị và trả lời)`
    : `${secondsLabel(used)} trả lời`;
  return `Đã cấu hình ${breakdown}. Giới hạn làm bài là ${secondsLabel(limit)}, phần vượt là ${secondsLabel(used - limit)}.`;
}

function prepAnswerTimeWarning(template: TemplateDetail) {
  const summary = prepAnswerTimeSummary(template);
  const { unansweredTimeCount } = summary;
  const messages: string[] = [];
  if (unansweredTimeCount) messages.push(`Còn ${unansweredTimeCount} câu chưa cấu hình thời gian trả lời.`);
  const budget = testingTimeBudget(template, summary);
  const overage = testingTimeOverage(template, budget);
  if (overage) messages.push(overage);
  if (budget.limit > budget.used) {
    const label = template.prepTimeCountsTowardTestingMinutes ? "Thời gian chuẩn bị và trả lời" : "Thời gian trả lời";
    messages.push(`${label} đã cấu hình ${secondsLabel(budget.used)} trên ${secondsLabel(budget.limit)}. Còn thiếu ${secondsLabel(budget.limit - budget.used)}.`);
  }
  return messages.join(" ");
}
const plainText = (value: string) => value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").trim();
const hasVisibleRichContent = (value: string) => Boolean(plainText(value)) || /<(?:img|table|audio|video|iframe|svg|hr)\b/i.test(value);
function htmlToEditorText(value: string) {
  if (typeof DOMParser === "undefined") return value.replace(/<[^>]*>/g, " ").trim();
  const parsed = new DOMParser().parseFromString(`<div>${value}</div>`, "text/html");
  return (parsed.body.firstElementChild as HTMLElement | null)?.innerText ?? parsed.body.textContent ?? "";
}
function editorTextToHtml(value: string) {
  return value.split(/\r?\n/u).map((line) => `<p>${line ? escapeHtml(line) : "<br>"}</p>`).join("");
}
function sortSections<T extends { orderNo: number; code: string }>(sections: T[]): T[] {
  return [...sections].sort((a, b) => a.orderNo - b.orderNo || a.code.localeCompare(b.code, "vi", { numeric: true }));
}
function renumberSectionsAfterDelete(sections: TemplateSection[], partNo: number) {
  const ordered = sortSections(sections);
  const numericCodes = ordered.every((section) => section.code === String(partNo) || new RegExp(`^${partNo}\\.\\d+$`).test(section.code));
  const partOnlyFirstCode = numericCodes && ordered[0]?.code === String(partNo);
  return ordered.map((section, index) => ({
    ...section,
    orderNo: index + 1,
    code: !numericCodes ? section.code : partOnlyFirstCode
      ? index === 0 ? String(partNo) : `${partNo}.${index + 1}`
      : `${partNo}.${index + 1}`,
  }));
}
function sectionTitleSuffix(code: string, title: string) {
  const withoutLabel = title.trim().replace(/^section\s+/i, "");
  const normalizedCode = code.trim().toLocaleLowerCase();
  const normalizedTitle = withoutLabel.toLocaleLowerCase();
  if (normalizedTitle === normalizedCode) return "";
  if (normalizedTitle && normalizedCode.startsWith(normalizedTitle) && /^[\s–—:·-]/u.test(code.trim().slice(withoutLabel.length))) return "";
  const escapedCode = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return withoutLabel.replace(new RegExp(`^${escapedCode}(?:\\s*[-–—:·]\\s*|\\s+)?`, "i"), "").trim() || withoutLabel;
}
const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
function documentEntity(type: string, id: string | number, content: string, options: { fieldKind?: string; subId?: string; locked?: boolean; editField?: string; editGroup?: string } = {}) {
  const attrs = [`data-exam-entity="true"`, `data-entity-type="${escapeHtml(type)}"`, `data-entity-id="${escapeHtml(String(id))}"`];
  if (options.fieldKind) attrs.push(`data-field-kind="${escapeHtml(options.fieldKind)}"`);
  if (options.subId) attrs.push(`data-sub-id="${escapeHtml(options.subId)}"`);
  if (options.locked) attrs.push('contenteditable="false"');
  if (options.editField) attrs.push(`data-edit-field="${escapeHtml(options.editField)}"`);
  if (options.editGroup) attrs.push(`data-edit-group="${escapeHtml(options.editGroup)}"`);
  return `<div ${attrs.join(" ")}>${content || "<p></p>"}</div>`;
}
type AllowedQuestionType = { code: string; label: string };
type QuestionTypeCatalogRow = { code: string; name: string; status: string; implementationKey?: string | null };
function allowedFormatsLabel(codes: string[] | undefined, formats: AllowedQuestionType[]) {
  if (!codes?.length) return "Tất cả dạng";
  const labels = new Map(formats.map((format) => [format.code, format.label] as const));
  return codes.map((code) => labels.get(code) ?? code).join(", ");
}



type AssessmentMode = "editor" | "preview";
type AssessmentSection = Pick<TemplateSection, "id" | "code" | "title" | "instructions" | "maxPoints" | "questionCount" | "allowedQuestionTypeCodes" | "prepTimeSec" | "questionTimeLimitsSec" | "timeLimitSec" | "timeLimitMode" | "executionMode" | "allowBackNavigation" | "selectionMode" | "selectionCount" | "dependsOnTemplateSectionId" | "dependencyType">;
type AssessmentPart = Pick<TemplatePart, "id" | "partNo" | "title" | "description" | "skill" | "timeLimitSec" | "timeLimitMode" | "rawPoints" | "weightPct" | "questionCount" | "allowedQuestionTypeCodes" | "prepTimeSec" | "questionTimeLimitsSec" | "executionMode" | "allowBackNavigation"> & { sections: AssessmentSection[] };
type Assessment = Pick<TemplateSnapshot, "id" | "name" | "code" | "description" | "testingMinutes" | "subject">;

function assessmentStat(label: string, value: number | string, unit = "", edit?: { entityId: number; field: string; group?: string }) {
  return documentEntity("paper-stat", edit ? edit.entityId : label,
    `<p>${escapeHtml(label)}</p><p><strong>${escapeHtml(String(value))}</strong>${unit ? ` <span>${escapeHtml(unit)}</span>` : ""}</p>`,
    edit ? { editField: edit.field, editGroup: edit.group } : {});
}

function assessmentOverview(id: number, stats: string[], mode: AssessmentMode) {
  return documentEntity("paper-overview", id, stats.join(""), { locked: mode === "editor" });
}

function assessmentMasthead(exam: Assessment, parts: AssessmentPart[], mode: AssessmentMode) {
  const title = documentEntity("paper-identity", exam.id,
    documentEntity("field", exam.id, `<h1>${escapeHtml(exam.name)}</h1>`, { fieldKind: "template-name" }) +
    documentEntity("paper-identity-code", exam.id, `<p>${escapeHtml(exam.subject.code)} · ${escapeHtml(exam.code)}</p>`, { locked: true }));
  const overview = assessmentOverview(exam.id, [
    assessmentStat("Thời gian làm bài", exam.testingMinutes * 60, "giây", { entityId: exam.id, field: "template.testingMinutes", group: "template.time" }),
    assessmentStat("Tổng điểm", weightToPoints(totalWeightPct(parts)), "điểm"),
    assessmentStat("Số phần", parts.length),
    assessmentStat("Số câu hỏi", parts.reduce((total, part) => total + partQuestionCount(part), 0)),
  ], mode);
  const description = documentEntity("field", exam.id,
    exam.description?.trim() ? `<p>${escapeHtml(exam.description).replace(/\n/g, "</p><p>")}</p>` : "<p></p>",
    { fieldKind: "template-description" });
  return documentEntity("document-title", exam.id, title + overview + description);
}

function preparationAndResponse(entity: { prepTimeSec: number | null; questionTimeLimitsSec?: number[] }) {
  const prep = Math.max(0, Number(entity.prepTimeSec) || 0);
  const response = (entity.questionTimeLimitsSec ?? []).reduce((total, seconds) => total + Math.max(0, seconds), 0);
  return prep + response > 0 ? `Chuẩn bị + trả lời: ${secondsLabel(prep + response)}` : "";
}

function assessmentInstructions(id: number, kind: "part" | "section", content: string, mode: AssessmentMode) {
  const visible = hasVisibleRichContent(content);
  if (!visible && mode === "preview") return "";
  const fieldKind = kind === "part" ? "part-description" : "section-instructions";
  const label = documentEntity("paper-instructions-label", id, "<p>Instructions</p>", { locked: mode === "editor" });
  const field = documentEntity("field", id, sanitizeHtml(content || "<p></p>"), { fieldKind });
  return documentEntity("paper-instructions", id, label + field);
}

const executionModeLabels = { SEQUENTIAL: "Tuần tự", PARALLEL: "Song song", FREE_ORDER: "Tự do" } as const;

function editChipRow(id: number, chips: Array<{ field: string; group?: string; label: string; value: string }>, mode: AssessmentMode) {
  if (mode !== "editor") return "";
  return documentEntity("paper-chip-row", id, chips.map((chip) => documentEntity("paper-chip", id,
    `<p><b>${escapeHtml(chip.label)}</b> ${escapeHtml(chip.value)}</p>`,
    { locked: true, editField: chip.field, editGroup: chip.group })).join(""), { locked: true });
}

function assessmentPartLead(part: AssessmentPart, formats: AllowedQuestionType[], mode: AssessmentMode) {
  const number = documentEntity("paper-part-number", part.id, `<p>Part</p><p><strong>${String(part.partNo).padStart(2, "0")}</strong></p>`,
    { locked: mode === "editor" });
  const title = documentEntity("field", part.id, `<h2>${escapeHtml(part.title)}</h2>`, { fieldKind: "part-title" });
  const overview = assessmentOverview(part.id, [
    assessmentStat("Thời lượng", partTimeLimitSec(part), part.timeLimitMode === "ESTIMATED" ? "giây · ước tính" : "giây", { entityId: part.id, field: "part.timeLimitSec", group: "part.time" }),
    assessmentStat("Tổng điểm", weightToPoints(part.weightPct), "điểm"),
    assessmentStat("Điểm thô", Number(part.rawPoints), "điểm", { entityId: part.id, field: "part.rawPoints" }),
    assessmentStat("Trọng số", `${Number(part.weightPct)}%`, "", { entityId: part.id, field: "part.weightPct" }),
    ...(part.sections.length ? [assessmentStat("Số Section", part.sections.length)] : []),
    assessmentStat("Số câu", partQuestionCount(part), "", part.sections.length ? undefined : { entityId: part.id, field: "part.questionCount" }),
  ], mode);
  const details = [
    !part.sections.length ? allowedFormatsLabel(part.allowedQuestionTypeCodes, formats) : "",
    preparationAndResponse(part),
  ].filter(Boolean);
  const supporting = details.length
    ? documentEntity("paper-support", part.id, `<p>${escapeHtml(details.join(" · "))}</p>`, { locked: mode === "editor", editField: "part.support", editGroup: "part.support" })
    : "";
  const chips = editChipRow(part.id, [
    { field: "part.executionMode", label: "Thứ tự", value: executionModeLabels[part.executionMode ?? "FREE_ORDER"] },
    { field: "part.allowBackNavigation", label: "Quay lại", value: (part.allowBackNavigation ?? true) ? "Cho phép" : "Không" },
    { field: "part.skill", label: "Kỹ năng", value: partSkillLabels[part.skill] },
  ], mode);
  const instructions = assessmentInstructions(part.id, "part", part.description || "", mode);
  return documentEntity("paper-part-lead", part.id, number + title + chips + overview + supporting + instructions);
}

function assessmentSectionLead(part: AssessmentPart, section: AssessmentSection, formats: AllowedQuestionType[], mode: AssessmentMode) {
  const title = documentEntity("field", section.id, `<h3>${escapeHtml(sectionTitleSuffix(section.code, section.title))}</h3>`, { fieldKind: "section-title" });
  const code = documentEntity("paper-section-code", section.id, `<p>${escapeHtml(section.code)}</p>`, { locked: mode === "editor", editField: "section.code" });
  const metrics = [
    `<strong>${section.maxPoints}</strong> điểm`,
    `<strong>${safeQuestionCount(section.questionCount)}</strong> câu`,
    escapeHtml(allowedFormatsLabel(section.allowedQuestionTypeCodes, formats)),
    !hasPartTimeOverride(part) ? secondsLabel(section.timeLimitSec) : "",
    preparationAndResponse(section),
  ].filter(Boolean);
  const summary = documentEntity("paper-summary", section.id, `<p>${metrics.join(" · ")}</p>`, { locked: mode === "editor", editField: "section.summary", editGroup: "section.summary" });
  const selectionMode = section.selectionMode ?? "FIXED";
  const chips = editChipRow(section.id, [
    { field: "section.executionMode", label: "Thứ tự", value: executionModeLabels[section.executionMode ?? "FREE_ORDER"] },
    { field: "section.allowBackNavigation", label: "Quay lại", value: (section.allowBackNavigation ?? true) ? "Cho phép" : "Không" },
    { field: "section.selectionMode", group: "section.selection", label: "Chọn câu", value: selectionMode === "FIXED" ? "Dùng tất cả" : `${selectionMode === "CANDIDATE_CHOICE" ? "Thí sinh chọn" : "Ngẫu nhiên"} ${section.selectionCount ?? 1}` },
    { field: "section.dependsOnTemplateSectionId", group: "section.dependency", label: "Phụ thuộc", value: section.dependsOnTemplateSectionId != null ? "Có" : "Không" },
  ], mode);
  return documentEntity("paper-section-lead", section.id,
    code + title + chips + summary + assessmentInstructions(section.id, "section", section.instructions, mode));
}

function buildExamDocumentHtml(template: TemplateDetail, contentBySection: SectionContentMap, formats: AllowedQuestionType[]) {
  const orderedParts = [...template.parts].sort((a, b) => a.partNo - b.partNo);
  const parts = orderedParts.map((part) => {
    const sections = sortSections(part.sections).map((section) => documentEntity("section", section.id,
      assessmentSectionLead(part, section, formats, "editor") + documentEntity("field", section.id,
        contentBySection[sectionDraftKey(section.id)] || "<p></p>", { fieldKind: "section-content" })));
    return documentEntity("part", part.id, assessmentPartLead(part, formats, "editor") + sections.join(""));
  });
  return assessmentMasthead(template, orderedParts, "editor") + parts.join("");
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className={styles.field}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

function QuestionTimeLimitsEditor({ count, values, onChange }: { count: number; values: number[] | undefined; onChange: (next: number[]) => void }) {
  const slotCount = safeQuestionCount(count);
  const limits = questionTimeLimitsForCount(values, slotCount);
  if (!slotCount) return <p className={styles.questionTimeHint}>Nhập số câu hỏi để cấu hình thời gian cho từng câu.</p>;
  return <div className={styles.questionTimeEditor}>
    <p className={styles.questionTimeHint}>Nhập giây cho từng câu. Để trống nếu câu đó dùng thời gian mặc định theo dạng câu hỏi.</p>
    <div className={styles.questionTimeGrid}>{limits.map((seconds, index) => <Field key={index} label={`Câu ${index + 1} (giây)`}>
      <Input className="h-9 rounded-md px-2.5 text-xs" type="number" min="1" max="3600" step="1" value={seconds || ""} placeholder="Mặc định" aria-label={`Thời gian câu ${index + 1} tính bằng giây`} onChange={(event) => {
        const next = [...limits];
        next[index] = event.target.value === "" ? 0 : Number(event.target.value);
        onChange(next);
      }} />
    </Field>)}</div>
    {slotCount > 100 && <p className={styles.questionTimeHint}>Chỉ cấu hình tối đa 100 câu trong một Part hoặc Section.</p>}
  </div>;
}

type InlineEditTarget = { field: string; group: string; entityType: string; entityId: string };

const executionModeOptions = (["SEQUENTIAL", "PARALLEL", "FREE_ORDER"] as const).map((value) => ({ value, label: executionModeLabels[value] }));
const timeModeOptions = [{ value: "HARD_LIMIT", label: "Giới hạn bắt buộc" }, { value: "ESTIMATED", label: "Thời gian ước tính" }];

function AudioPlaybackFields({ policy, onChange }: { policy: AudioPlaybackPolicy; onChange: (patch: AudioPlaybackPolicy) => void }) {
  return <InspectorGroup title="Audio">
    <Field label="Cách phát">
      <DropdownSelect
        className="dropdown-field"
        matchTriggerWidth
        ariaLabel="Cách phát audio"
        value={policy.audioPlaybackMode ?? "MANUAL"}
        options={[{ value: "MANUAL", label: "Sinh viên tự bấm phát" }, { value: "ON_START", label: "Tự phát khi bắt đầu phần" }]}
        onChange={(value) => onChange({ audioPlaybackMode: value === "ON_START" ? "ON_START" : "MANUAL" })}
      />
    </Field>
    <Field label="Số lượt nghe mỗi audio" hint="Audio dùng chung tính lượt nghe chung cho các câu.">
      <NumberInput
        min={1}
        max={2147483647}
        step={1}
        value={policy.audioPlayLimit ?? ""}
        placeholder="Không giới hạn"
        emptyValueOnBlur={null}
        onValueChange={(value) => {
          const limit = value === "" ? null : Number(value);
          if (limit !== null && (!Number.isInteger(limit) || limit < 1 || limit > 2147483647)) return false;
          onChange({ audioPlayLimit: limit });
        }}
      />
    </Field>
  </InspectorGroup>;
}

const inlineTitles: Record<string, string> = {
  "template.time": "Thời gian template", "template.name": "Tên template", "template.description": "Mô tả template",
  "part.time": "Thời lượng Part", "part.rawPoints": "Điểm thô Part", "part.weightPct": "Trọng số Part", "part.questionCount": "Số câu Part", "part.support": "Chuẩn bị & dạng câu hỏi", "part.executionMode": "Thứ tự thực hiện Part", "part.allowBackNavigation": "Quay lại Part", "part.skill": "Kỹ năng Part",
  "section.code": "Mã Section", "section.summary": "Cấu hình Section", "section.executionMode": "Thứ tự thực hiện Section", "section.allowBackNavigation": "Quay lại Section", "section.selection": "Chọn câu hỏi", "section.dependency": "Phụ thuộc Section",
};

const inlineNumber = (label: string, value: number | string | null | undefined, onValueChange: (value: string) => void | boolean, extra?: { min?: string; max?: string; step?: string; emptyValueOnBlur?: number | null; placeholder?: string }) => (
  <Field label={label}><NumberInput {...extra} value={value} onValueChange={onValueChange} /></Field>
);
const inlineSelect = (label: string, value: string, options: Array<{ value: string; label: string }>, onChange: (value: string) => void) => (
  <Field label={label}><DropdownSelect className="dropdown-field" matchTriggerWidth ariaLabel={label} value={value} options={options} onChange={onChange} /></Field>
);
const inlineBool = (label: string, value: boolean, onChange: (value: boolean) => void) => (
  <Field label={label}><div className={styles.navigationChoice} role="group" aria-label={label}><button type="button" aria-pressed={value} onClick={() => onChange(true)}>Cho phép</button><button type="button" aria-pressed={!value} onClick={() => onChange(false)}>Không cho phép</button></div></Field>
);
const inlineFormats = (formats: AllowedQuestionType[], codes: string[] | undefined, onChange: (next: string[]) => void) => (
  <div className={styles.allowedFormatField}><span>Dạng câu hỏi được phép</span><small>Không chọn dạng nào thì cho phép tất cả.</small>
    <div className={styles.allowedFormatGroups}><fieldset><legend>Dạng đang hoạt động</legend>{formats.map((type) => (
      <label key={type.code}><Checkbox checked={(codes ?? []).includes(type.code)} onCheckedChange={(checked) => onChange(checked ? [...(codes ?? []), type.code] : (codes ?? []).filter((code) => code !== type.code))} /><span>{type.label}</span></label>
    ))}</fieldset></div>
  </div>
);

function InlineEditFields({ edit, template, part, section, sectionPart, formats, onUpdateTemplate, onUpdatePart, onUpdateSection }: {
  edit: InlineEditTarget;
  template: TemplateDetail;
  part?: TemplatePart;
  section?: TemplateSection;
  sectionPart?: TemplatePart;
  formats: AllowedQuestionType[];
  onUpdateTemplate: (patch: Partial<TemplateDetail>) => boolean;
  onUpdatePart: (partId: number, patch: Partial<TemplatePart>) => boolean;
  onUpdateSection: (sectionId: number, patch: Partial<TemplateSection>) => boolean;
}) {
  const key = edit.group || edit.field;
  switch (key) {
    case "template.time": return <>
      {inlineNumber("Thời gian làm bài (giây)", template.testingMinutes * 60, (value) => onUpdateTemplate({ testingMinutes: Math.round(Number(value) / 60) }), { min: "60", step: "60" })}
      {inlineNumber("Khung giờ tổng (giây)", template.totalMinutes * 60, (value) => onUpdateTemplate({ totalMinutes: Math.round(Number(value) / 60) }), { min: "60", step: "60" })}
      <div className={styles.toggleField}><span><b>Tính thời gian chuẩn bị vào thời gian làm bài</b><small>Cộng giây chuẩn bị vào thời gian làm bài</small></span><Checkbox checked={template.prepTimeCountsTowardTestingMinutes ?? false} onCheckedChange={(checked) => onUpdateTemplate({ prepTimeCountsTowardTestingMinutes: checked === true })} aria-label="Tính thời gian chuẩn bị vào thời gian làm bài" /></div>
    </>;
    case "template.name": return <Field label="Tên template"><Input className="h-9 rounded-md px-2.5 text-xs" value={template.name} onChange={(event) => onUpdateTemplate({ name: event.target.value })} /></Field>;
    case "template.description": return <Field label="Mô tả"><Textarea className="min-h-24 rounded-md px-2.5 py-2 text-xs leading-relaxed" rows={4} value={template.description ?? ""} onChange={(event) => onUpdateTemplate({ description: event.target.value })} /></Field>;
    case "part.time": return part && <>
      {inlineNumber("Thời lượng Part (giây)", configuredPartTimeSec(part), (value) => onUpdatePart(part.id, { timeLimitSec: Number(value) }), { min: "0", step: "1" })}
      {inlineSelect("Cách áp dụng thời lượng", part.timeLimitMode ?? "HARD_LIMIT", timeModeOptions, (value) => onUpdatePart(part.id, { timeLimitMode: value as NonNullable<TemplatePart["timeLimitMode"]> }))}
    </>;
    case "part.rawPoints": return part && inlineNumber("Điểm thô Part", Number(part.rawPoints), (value) => onUpdatePart(part.id, { rawPoints: Number(value) }), { min: "0", step: "0.5" });
    case "part.weightPct": return part && inlineNumber("Trọng số (%)", Number(part.weightPct), (value) => onUpdatePart(part.id, { weightPct: Number(value) }), { min: "0", max: "100" });
    case "part.questionCount": return part && inlineNumber("Số câu hỏi", partQuestionCount(part), (value) => onUpdatePart(part.id, { questionCount: safeQuestionCount(value) }), { min: "0", step: "1" });
    case "part.support": return part && <>
      {!part.sections.length && inlineFormats(formats, part.allowedQuestionTypeCodes, (allowedQuestionTypeCodes) => onUpdatePart(part.id, { allowedQuestionTypeCodes }))}
      {inlineNumber("Chuẩn bị cho Part (giây)", part.prepTimeSec ?? "", (value) => onUpdatePart(part.id, { prepTimeSec: value === "" ? null : Number(value) }), { min: "0", emptyValueOnBlur: null, placeholder: "Không giới hạn" })}
      {!part.sections.length && <QuestionTimeLimitsEditor count={partQuestionCount(part)} values={part.questionTimeLimitsSec} onChange={(questionTimeLimitsSec) => onUpdatePart(part.id, { questionTimeLimitsSec })} />}
    </>;
    case "part.executionMode": return part && inlineSelect("Thứ tự làm Section", part.executionMode ?? "FREE_ORDER", executionModeOptions, (value) => onUpdatePart(part.id, { executionMode: value as NonNullable<TemplatePart["executionMode"]> }));
    case "part.allowBackNavigation": return part && inlineBool("Được quay lại Section trước", part.allowBackNavigation ?? true, (allowBackNavigation) => onUpdatePart(part.id, { allowBackNavigation }));
    case "part.skill": return part && inlineSelect("Kỹ năng", part.skill, skills.map((skill) => ({ value: skill, label: partSkillLabels[skill] })), (value) => onUpdatePart(part.id, { skill: value as PartSkill }));
    case "section.code": return section && <Field label="Mã Section"><Input className="h-9 rounded-md px-2.5 text-xs" value={section.code} onChange={(event) => onUpdateSection(section.id, { code: event.target.value.toUpperCase() })} /></Field>;
    case "section.summary": return section && <>
      {inlineNumber("Điểm tối đa", Number(section.maxPoints), (value) => onUpdateSection(section.id, { maxPoints: Number(value) }), { min: "0", step: "0.5" })}
      {inlineNumber("Số câu hỏi", safeQuestionCount(section.questionCount), (value) => onUpdateSection(section.id, { questionCount: safeQuestionCount(value) }), { min: "0", step: "1" })}
      {inlineFormats(formats, section.allowedQuestionTypeCodes, (allowedQuestionTypeCodes) => onUpdateSection(section.id, { allowedQuestionTypeCodes }))}
      {sectionPart && !hasPartTimeOverride(sectionPart) && <>
        {inlineNumber("Thời gian Section (giây)", section.timeLimitSec, (value) => onUpdateSection(section.id, { timeLimitSec: Number(value) }), { min: "0", step: "1" })}
        {inlineSelect("Cách áp dụng thời lượng", section.timeLimitMode ?? "HARD_LIMIT", timeModeOptions, (value) => onUpdateSection(section.id, { timeLimitMode: value as NonNullable<TemplateSection["timeLimitMode"]> }))}
      </>}
      {inlineNumber("Thời gian chuẩn bị (giây)", section.prepTimeSec ?? "", (value) => onUpdateSection(section.id, { prepTimeSec: value === "" ? null : Number(value) }), { min: "0", emptyValueOnBlur: null, placeholder: "Không giới hạn" })}
      <QuestionTimeLimitsEditor count={safeQuestionCount(section.questionCount)} values={section.questionTimeLimitsSec} onChange={(questionTimeLimitsSec) => onUpdateSection(section.id, { questionTimeLimitsSec })} />
    </>;
    case "section.executionMode": return section && inlineSelect("Thứ tự làm câu", section.executionMode ?? "FREE_ORDER", executionModeOptions, (value) => onUpdateSection(section.id, { executionMode: value as NonNullable<TemplateSection["executionMode"]> }));
    case "section.allowBackNavigation": return section && inlineBool("Quay lại câu trước", section.allowBackNavigation ?? true, (allowBackNavigation) => onUpdateSection(section.id, { allowBackNavigation }));
    case "section.selection": return section && <>
      {inlineSelect("Chế độ chọn", section.selectionMode ?? "FIXED", [{ value: "FIXED", label: "Dùng tất cả câu" }, { value: "CANDIDATE_CHOICE", label: "Thí sinh chọn N câu" }, { value: "RANDOM_N", label: "Máy chọn ngẫu nhiên N câu" }], (value) => onUpdateSection(section.id, { selectionMode: value as NonNullable<TemplateSection["selectionMode"]>, selectionCount: value === "FIXED" ? null : Math.min(section.selectionCount ?? 1, Math.max(1, safeQuestionCount(section.questionCount))) }))}
      {(section.selectionMode ?? "FIXED") !== "FIXED" && inlineNumber("Số câu cần chọn (N)", section.selectionCount ?? 1, (value) => onUpdateSection(section.id, { selectionCount: Number(value) }), { min: "1", max: String(Math.max(1, safeQuestionCount(section.questionCount))) })}
    </>;
    case "section.dependency": return section && <>
      {inlineSelect("Phụ thuộc vào Section", section.dependsOnTemplateSectionId ? String(section.dependsOnTemplateSectionId) : "none", [{ value: "none", label: "Không phụ thuộc" }, ...template.parts.flatMap((item) => item.sections).filter((item) => item.id !== section.id).map((item) => ({ value: String(item.id), label: `${item.code} · ${item.title}` }))], (value) => onUpdateSection(section.id, { dependsOnTemplateSectionId: value === "none" ? null : Number(value), dependencyType: value === "none" ? null : section.dependencyType ?? "COMPLETE_BEFORE" }))}
      {section.dependsOnTemplateSectionId != null && inlineSelect("Ý nghĩa phụ thuộc", section.dependencyType ?? "COMPLETE_BEFORE", [{ value: "COMPLETE_BEFORE", label: "Hoàn thành trước" }, { value: "ANSWER_BEFORE", label: "Cần câu trả lời trước" }, { value: "UNLOCK_CONDITION", label: "Mở khóa theo điều kiện" }, { value: "USE_PREVIOUS_RESPONSE", label: "Dùng câu trả lời trước làm ngữ cảnh" }], (value) => onUpdateSection(section.id, { dependencyType: value as NonNullable<TemplateSection["dependencyType"]> }))}
    </>;
    default: return null;
  }
}

function HoverTooltip({ content, children }: { content: string; children: ReactNode }) {
  const id = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const rect = anchorRef.current?.getBoundingClientRect();
    if (rect && typeof window !== "undefined") {
      const maxWidth = Math.min(280, window.innerWidth - 24);
      const left = rect.right + maxWidth + 10 < window.innerWidth
        ? rect.right + 9
        : Math.max(12, rect.left - maxWidth - 9);
      const top = Math.max(36, Math.min(window.innerHeight - 36, rect.top + rect.height / 2));
      setPosition({ left, top });
    }
    setOpen(true);
  };
  const scheduleClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  };
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  return <>
    <span ref={anchorRef} className={styles.tooltipAnchor} tabIndex={0} aria-describedby={open ? id : undefined} onMouseEnter={show} onMouseLeave={scheduleClose} onFocus={show} onBlur={scheduleClose}>{children}</span>
    {open && typeof document !== "undefined" && createPortal(
      <div id={id} role="tooltip" className={styles.hoverTooltip} style={{ left: position.left, top: position.top }} onMouseEnter={show} onMouseLeave={scheduleClose}>{content}</div>,
      document.body,
    )}
  </>;
}

function InspectorGroup({ title, children }: { title: string; children: ReactNode }) {
  return <section className={styles.inspectorGroup}><h3>{title}</h3><div>{children}</div></section>;
}

function ChoiceEditor({ question, onChange }: { question: BuilderQuestion; onChange: (config: QuestionAnswerConfiguration) => void }) {
  const choices = question.answerConfiguration.choices ?? [];
  const multi = question.type === "MULTIPLE_SELECT";
  const selected = new Set(question.answerConfiguration.correctChoiceIds ?? []);
  return <div className={styles.questionChoices}>
    {choices.map((choice, index) => <div className={`${styles.choiceRow} ${multi ? styles.choiceMulti : ""}`} key={choice.id}>
      <button type="button" className={`${styles.choiceCorrect} ${multi ? styles.choiceCorrectMultiple : ""} ${(multi ? selected.has(choice.id) : question.answerConfiguration.correctChoiceId === choice.id) ? styles.choiceCorrectOn : ""}`} aria-label={`Đặt phương án ${index + 1} là đáp án đúng`} title="Đánh dấu đáp án đúng" onClick={() => onChange(multi
        ? { ...question.answerConfiguration, correctChoiceIds: selected.has(choice.id) ? [...selected].filter((id) => id !== choice.id) : [...selected, choice.id] }
        : { ...question.answerConfiguration, correctChoiceId: choice.id })}>
        {multi ? <Check size={12} /> : <Circle size={12} />}
      </button>
      <span className={styles.choiceLetter}>{String.fromCharCode(65 + index)}</span>
      <Input className="h-7 rounded-none border-transparent bg-transparent px-1.5 text-[9px] shadow-none focus-visible:border-b-primary focus-visible:ring-0" aria-label={`Phương án ${index + 1}`} value={choice.text} onChange={(event) => onChange({ ...question.answerConfiguration, choices: choices.map((item) => item.id === choice.id ? { ...item, text: event.target.value } : item) })} />
      <button type="button" className={styles.iconButton} aria-label={`Xóa phương án ${index + 1}`} title="Xóa phương án" onClick={() => onChange({ ...question.answerConfiguration, choices: choices.filter((item) => item.id !== choice.id), correctChoiceId: question.answerConfiguration.correctChoiceId === choice.id ? undefined : question.answerConfiguration.correctChoiceId, correctChoiceIds: selected.has(choice.id) ? [...selected].filter((id) => id !== choice.id) : [...selected] })}><Trash2 size={13} /></button>
    </div>)}
    <button type="button" className={styles.addInline} onClick={() => onChange({ ...question.answerConfiguration, choices: [...choices, { id: `choice-${Date.now()}`, text: "" }] })}><Plus size={13} />Thêm phương án</button>
  </div>;
}

function Preview({ document, onClose, formats }: {
  document: TemplateSnapshot; onClose: () => void; formats: AllowedQuestionType[];
}) {
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [studentMode, setStudentMode] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const paperRef = useRef<HTMLDivElement>(null);
  const setAnswer = (id: string, value: string | string[]) => setAnswers((current) => ({ ...current, [id]: value }));
  const orderedParts = [...document.parts].sort((a, b) => a.partNo - b.partNo);
  const exportPdf = async () => {
    if (!paperRef.current || exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const { default: html2pdf } = await import("html2pdf.js");
      const fileName = (document.name.trim() || "exam-template").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-");
      const paper = paperRef.current.cloneNode(true) as HTMLDivElement;
      paper.classList.add(styles.pdfPaper);
      const pagination = { pagebreak: { mode: ["css"], avoid: ['[data-entity-type$="-lead"]', '[data-entity-type="document-title"]'] } };
      await html2pdf().set({
        ...pagination,
        margin: [16, 16, 16, 16],
        filename: `${fileName}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", scrollY: 0 },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      }).from(paper).save();
    } catch {
      setExportError("Không thể xuất PDF. Vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  };
  return <div className={styles.previewBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={styles.previewModal} role="dialog" aria-modal="true" aria-label="Xem trước bài thi">
      <header className={styles.previewHeader}><div><span className={styles.previewBrand}><BookOpen size={16} />{studentMode ? "MÔ PHỎNG THÍ SINH" : "BẢN XEM TRƯỚC"}</span><h2>{document.name}</h2><p>{document.subject.code} · {document.testingMinutes * 60} giây làm bài · {document.totalMinutes * 60} giây trong khung giờ</p></div><div><button type="button" className={styles.secondaryButton} onClick={() => setStudentMode((current) => !current)}><Eye size={14} />{studentMode ? "Xem bản đề" : "Mô phỏng thí sinh"}</button><button type="button" className={styles.secondaryButton} onClick={() => void exportPdf()} disabled={exporting}><FileDown size={14} />{exporting ? "Đang xuất…" : "Xuất PDF"}</button><button type="button" className={styles.iconButton} aria-label="Đóng xem trước" onClick={onClose}><X size={17} /></button></div></header>
      <main className={styles.previewScroll}>
        <div className={`${styles.previewPaper} ${styles.assessmentPaper}`} ref={paperRef}>
          <div dangerouslySetInnerHTML={{ __html: assessmentMasthead(document, orderedParts, "preview") }} />
          {orderedParts.map((part) => {
            const orderedSections = sortSections(part.sections);
            return <section data-entity-type="part" key={part.id}>
              <div dangerouslySetInnerHTML={{ __html: assessmentPartLead(part, formats, "preview") }} />
              {orderedSections.map((section, sectionIndex) => {
                const questionOffset = orderedSections.slice(0, sectionIndex).reduce((sum, earlier) => sum + safeQuestionCount(earlier.questionCount), 0);
                return <article data-entity-type="section" key={section.id}>
                  <div dangerouslySetInnerHTML={{ __html: assessmentSectionLead(part, section, formats, "preview") }} />
                  {hasVisibleRichContent(section.content) && <div className={styles.previewPassage} dangerouslySetInnerHTML={{ __html: sanitizeHtml(section.content) }} />}
                  {section.questions.map((question, index) => <div className={styles.previewQuestion} key={question.id}><div className={styles.previewQuestionHeading}><b>{questionOffset + index + 1}.</b><span>{question.points} điểm</span></div><div dangerouslySetInnerHTML={{ __html: sanitizeHtml(question.prompt) }} />
                {question.type === "LISTENING" && question.answerConfiguration.mediaUrl && <audio className={styles.previewAudio} controls preload="none" src={question.answerConfiguration.mediaUrl}>Trình duyệt không hỗ trợ phát audio.</audio>}
                {questionTypeRegistry[question.type].configurationKind === "choices" || questionTypeRegistry[question.type].configurationKind === "media-choices" ? <div className={styles.previewAnswerOptions}>{(question.answerConfiguration.choices ?? []).map((choice) => <label key={choice.id}><input type={question.type === "MULTIPLE_SELECT" ? "checkbox" : "radio"} name={`answer-${question.id}`} checked={question.type === "MULTIPLE_SELECT" ? (answers[question.id] as string[] | undefined)?.includes(choice.id) ?? false : answers[question.id] === choice.id} onChange={(event) => {
                  if (question.type === "MULTIPLE_SELECT") setAnswer(question.id, event.target.checked ? [...((answers[question.id] as string[] | undefined) ?? []), choice.id] : ((answers[question.id] as string[] | undefined) ?? []).filter((id) => id !== choice.id));
                  else setAnswer(question.id, choice.id);
                }} />{choice.text}</label>)}</div> : question.type === "TRUE_FALSE" ? <div className={styles.previewAnswerOptions}><label><input type="radio" name={`answer-${question.id}`} onChange={() => setAnswer(question.id, "true")} />True</label><label><input type="radio" name={`answer-${question.id}`} onChange={() => setAnswer(question.id, "false")} />False</label></div> : question.type === "MATCHING" ? <div className={styles.previewMatching}>{(question.answerConfiguration.matchingPairs ?? []).map((pair) => <label key={pair.id}><span>{pair.left}</span><select aria-label={`Ghép đáp án cho ${pair.left}`}><option value="">Chọn đáp án</option>{(question.answerConfiguration.matchingPairs ?? []).map((option) => <option key={option.id}>{option.right}</option>)}</select></label>)}</div> : question.type === "ESSAY" ? <textarea rows={5} placeholder="Nhập câu trả lời của bạn…" /> : <input className={styles.previewTextAnswer} placeholder="Nhập câu trả lời…" />}</div>)}
              </article>;
            })}
          </section>;
          })}
        </div>
      </main>
      <footer className={styles.previewFooter}><span role={exportError ? "alert" : undefined}>{exportError || (studentMode ? "Mô phỏng thí sinh · câu trả lời không được lưu" : "Bản đề theo thứ tự Part và Section của template")}</span><button type="button" onClick={onClose}>Quay lại chỉnh sửa</button></footer>
    </section>
  </div>;
}

export default function ExamTemplateBuilder({ templateId }: { templateId: number }) {
  const [readOnly, setReadOnly] = useState<boolean | null>(null);
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const templateRef = useRef<TemplateDetail | null>(null);
  const [questionMap, setQuestionMap] = useState<BuilderQuestionMap>({});
  const [sectionContent, setSectionContent] = useState<SectionContentMap>({});
  const [selected, setSelected] = useState<SelectedBuilderEntity>({ kind: "template" });
  const [rootExpanded, setRootExpanded] = useState(true);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [preview, setPreview] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const [pendingStructureDelete, setPendingStructureDelete] = useState<PendingStructureDelete | null>(null);
  const [deletingStructure, setDeletingStructure] = useState(false);
  const dirtyParts = useRef(new Set<number>());
  const dirtySections = useRef(new Set<number>());
  const metaDirty = useRef(false);
  const serverTimer = useRef<number | null>(null);
  const localTimer = useRef<number | null>(null);
  const saving = useRef(false);
  const draftLoaded = useRef(false);
  const [applyingSample, setApplyingSample] = useState(false);
  const [allowedQuestionTypes, setAllowedQuestionTypes] = useState<AllowedQuestionType[]>([]);

  useEffect(() => { templateRef.current = template; }, [template]);

  useEffect(() => {
    let active = true;
    void getSessionAccount().then((account) => {
      if (active) setReadOnly(account.role === "LECTURER");
    }).catch(() => { if (active) setReadOnly(true); });
    return () => { active = false; };
  }, []);

  const flushServerChanges = useCallback(async () => {
    if (readOnly || saving.current) return;
    const current = templateRef.current;
    if (!current) return;
    const overage = testingTimeOverage(current);
    if (overage) {
      setSaveState("error");
      setError(`Chưa lưu được template. ${overage}`);
      return;
    }
    const partIds = [...dirtyParts.current];
    const sectionIds = [...dirtySections.current];
    const saveMeta = metaDirty.current;
    if (!partIds.length && !sectionIds.length && !saveMeta) {
      setSaveState("saved");
      return;
    }
    saving.current = true;
    setSaveState("saving");
    setError("");
    try {
      const tasks: Promise<unknown>[] = [];
      for (const partId of partIds) {
        const part = current.parts.find((item) => item.id === partId);
        if (!part) continue;
        tasks.push(apiFetch(`/api/v1/template-parts/${part.id}`, { method: "PATCH", body: JSON.stringify({ partNo: part.partNo, title: part.title, skill: part.skill, description: part.description ?? "", prepTimeSec: part.prepTimeSec ?? null, timeLimitSec: configuredPartTimeSec(part), timeLimitMode: part.timeLimitMode ?? "HARD_LIMIT", executionMode: part.executionMode ?? "FREE_ORDER", audioPlaybackMode: part.audioPlaybackMode, audioPlayLimit: part.audioPlayLimit, allowBackNavigation: part.allowBackNavigation ?? true, weightPct: Number(part.weightPct), rawPoints: Number(part.rawPoints), ...(part.sections.length === 0 ? { questionCount: safeQuestionCount(part.questionCount), allowedQuestionTypeCodes: part.allowedQuestionTypeCodes ?? [], questionTimeLimitsSec: part.questionTimeLimitsSec ?? [] } : {}) }) }).then(() => dirtyParts.current.delete(partId)));
      }
      for (const sectionId of sectionIds) {
        const part = current.parts.find((item) => item.sections.some((section) => section.id === sectionId));
        const section = part?.sections.find((item) => item.id === sectionId);
        if (!part || !section) continue;
        tasks.push(apiFetch(`/api/v1/template-sections/${section.id}`, { method: "PATCH", body: JSON.stringify({ code: section.code, orderNo: section.orderNo, title: section.title, instructions: section.instructions, prepTimeSec: section.prepTimeSec, timeLimitSec: section.timeLimitSec, timeLimitMode: section.timeLimitMode ?? "HARD_LIMIT", executionMode: section.executionMode ?? "FREE_ORDER", audioPlaybackMode: section.audioPlaybackMode, audioPlayLimit: section.audioPlayLimit, allowBackNavigation: section.allowBackNavigation ?? true, maxPoints: Number(section.maxPoints), questionCount: section.questionCount, allowedQuestionTypeCodes: section.allowedQuestionTypeCodes ?? [], questionTimeLimitsSec: section.questionTimeLimitsSec ?? [] }) }).then(() => dirtySections.current.delete(sectionId)));
      }
      if (saveMeta) tasks.push(apiFetch(`/api/v1/templates/${current.id}`, { method: "PATCH", body: JSON.stringify({ code: current.code, name: current.name, description: current.description ?? "", totalMinutes: current.totalMinutes, testingMinutes: current.testingMinutes, prepTimeCountsTowardTestingMinutes: current.prepTimeCountsTowardTestingMinutes ?? false, isActive: current.isActive }) }).then(() => { metaDirty.current = false; }));
      await Promise.all(tasks);
      setSaveState("saved");
    } catch (cause) {
      setSaveState("error");
      setError(errorMessage(cause));
    } finally {
      saving.current = false;
    }
  }, [readOnly]);

  useEffect(() => {
    if (!template || (!dirtyParts.current.size && !dirtySections.current.size && !metaDirty.current)) return;
    if (serverTimer.current !== null) window.clearTimeout(serverTimer.current);
    serverTimer.current = window.setTimeout(() => void flushServerChanges(), 850);
    return () => { if (serverTimer.current !== null) window.clearTimeout(serverTimer.current); };
  }, [template, flushServerChanges]);

  useEffect(() => {
    if (readOnly === null) return;
    let active = true;
    void apiFetch<TemplateDetail>(`/api/v1/templates/${templateId}`).then((detail) => {
      if (!active) return;
      const normalizedDetail = { ...detail, parts: detail.parts.map((part) => {
        const legacyPartTitle = part.title.match(/^Part (\d+)(?:\s*[:·–-]\s*(.*))?$/u);
        const isGeneratedLegacyTitle = legacyPartTitle && Number(legacyPartTitle[1]) === part.partNo;
        const normalizedPartTitle = isGeneratedLegacyTitle ? legacyPartTitle[2]?.trim() || "New" : part.title;
        if (!readOnly && normalizedPartTitle !== part.title) dirtyParts.current.add(part.id);
        const sections = part.sections.map((section) => {
          const instructions = section.instructions.trim() === legacyAutoInstruction ? "" : section.instructions;
          if (!readOnly && instructions !== section.instructions) dirtySections.current.add(section.id);
          return { ...section, instructions, questionCount: safeQuestionCount(section.questionCount), allowedQuestionTypeCodes: section.allowedQuestionTypeCodes ?? [], questionTimeLimitsSec: section.questionTimeLimitsSec ?? [] };
        });
        return {
          ...part,
          title: normalizedPartTitle,
          prepTimeSec: part.prepTimeSec ?? null,
          timeLimitSec: configuredPartTimeSec(part),
          questionCount: safeQuestionCount(part.questionCount),
          allowedQuestionTypeCodes: part.allowedQuestionTypeCodes ?? [],
          questionTimeLimitsSec: part.questionTimeLimitsSec ?? [],
          sections,
        };
      }) };
      setTemplate(normalizedDetail);
      templateRef.current = normalizedDetail;
      const rawDraft = window.localStorage.getItem(localDraftKey(templateId));
      let draft: BuilderDraft = createBuilderDraft();
      if (rawDraft) {
        try {
          const parsed = JSON.parse(rawDraft) as BuilderDraft;
          if (parsed.version === 1 && parsed.questionsBySection && parsed.contentBySection) draft = parsed;
        } catch { window.localStorage.removeItem(localDraftKey(templateId)); }
      }
      setQuestionMap(draft.questionsBySection);
      setSectionContent(draft.contentBySection);
      draftLoaded.current = true;
      if (detail.parts.length) {
        const firstPart = detail.parts[0];
        setSelected(firstPart.sections[0] ? { kind: "section", partId: firstPart.id, sectionId: firstPart.sections[0].id } : { kind: "part", partId: firstPart.id });
        setExpanded(Object.fromEntries(detail.parts.map((part) => [part.id, true])));
      }
      setSaveState("saved");
    }).catch((cause) => {
      if (active) { setError(errorMessage(cause)); setSaveState("error"); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [templateId, readOnly]);

  useEffect(() => {
    if (!template || !draftLoaded.current) return;
    if (localTimer.current !== null) window.clearTimeout(localTimer.current);
    setSaveState((state) => state === "error" ? state : "saving");
    localTimer.current = window.setTimeout(() => {
      const draft: BuilderDraft = { version: 1, questionsBySection: questionMap, contentBySection: sectionContent };
      window.localStorage.setItem(localDraftKey(template.id), JSON.stringify(draft));
      setSaveState("saved");
    }, 650);
    return () => { if (localTimer.current !== null) window.clearTimeout(localTimer.current); };
  }, [template, questionMap, sectionContent]);

  useEffect(() => {
    if (!template?.subjectId) return;
    let active = true;
    void apiFetch<{ data: QuestionTypeCatalogRow[] }>(`/api/v1/question-type-definitions`)
      .then((result) => {
        if (!active) return;
        const types = new Map<string, AllowedQuestionType>();
        for (const type of result.data ?? []) {
          if (type.status !== "ACTIVE" || !type.implementationKey) continue;
          if (!types.has(type.code)) types.set(type.code, { code: type.code, label: type.name });
        }
        setAllowedQuestionTypes([...types.values()].sort((a, b) => a.label.localeCompare(b.label, "vi")));
      })
      .catch(() => { if (active) setAllowedQuestionTypes([]); });
    return () => { active = false; };
  }, [template?.subjectId]);

  const partFor = useCallback((partId: number) => template?.parts.find((part) => part.id === partId), [template]);
  const sectionFor = useCallback((sectionId: number) => template?.parts.flatMap((part) => part.sections).find((section) => section.id === sectionId), [template]);
  const questionFor = useCallback((sectionId: number, questionId: string) => (questionMap[sectionDraftKey(sectionId)] ?? []).find((question) => question.id === questionId), [questionMap]);

  const selectedPart = selected.kind === "template" ? undefined : partFor(selected.partId);
  const selectedSection = selected.kind === "section" || selected.kind === "question" ? sectionFor(selected.sectionId) : undefined;
  const selectedQuestion = selected.kind === "question" ? questionFor(selected.sectionId, selected.questionId) : undefined;
  const orderedParts = template ? [...template.parts].sort((a, b) => a.partNo - b.partNo) : [];
  const activePart = selectedPart ?? orderedParts[0];
  const orderedActiveSections = activePart ? sortSections(activePart.sections) : [];
  const activeSection = selectedSection ?? orderedActiveSections[0];
  const sectionKey = activeSection ? sectionDraftKey(activeSection.id) : "";
  const activeQuestions = sectionKey ? questionMap[sectionKey] ?? [] : [];
  const orderedSelectedSections = selectedPart ? sortSections(selectedPart.sections) : [];
  const selectedSectionQuestionStart = selectedSection && selectedPart
    ? orderedSelectedSections.slice(0, orderedSelectedSections.findIndex((section) => section.id === selectedSection.id)).reduce((sum, section) => sum + (questionMap[sectionDraftKey(section.id)]?.length ?? 0), 0) + 1
    : 1;
  const documentHtml = useMemo(() => template ? buildExamDocumentHtml(template, sectionContent, allowedQuestionTypes) : "", [template, sectionContent, allowedQuestionTypes]);
  const selectedDocumentType = selected.kind === "template" ? "document-title" : selected.kind;
  const selectedDocumentId = selected.kind === "template" ? String(templateId) : selected.kind === "question" ? selected.questionId : String(selected.kind === "part" ? selected.partId : selected.sectionId);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(`[data-editor-id="exam-document-${templateId}"]`);
    const entity = root?.querySelector<HTMLElement>(`[data-entity-type="${selectedDocumentType}"][data-entity-id="${CSS.escape(selectedDocumentId)}"]`);
    entity?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedDocumentType, selectedDocumentId, templateId]);
  const validationIssues = useMemo(() => {
    const issues: Array<{ id: string; label: string; partId?: number; sectionId?: number }> = [];
    if (!template?.parts.length) issues.push({ id: "no-parts", label: "Thêm ít nhất một Part vào template." });
    if (template) {
      const examWarning = examTimeWarning(template);
      if (examWarning) issues.push({ id: `exam-time-${template.id}`, label: examWarning });
      const prepAnswerWarning = prepAnswerTimeWarning(template);
      if (prepAnswerWarning) issues.push({ id: `prep-answer-time-${template.id}`, label: prepAnswerWarning });
      const weightWarning = templateWeightWarning(template);
      if (weightWarning) issues.push({ id: `template-weight-${template.id}`, label: weightWarning });
    }
    for (const part of template?.parts ?? []) {
      for (const warning of partAllocationWarnings(part)) issues.push({ id: `part-allocation-${part.id}-${warning}`, label: `${part.title}: ${warning}`, partId: part.id });
      if (!part.sections.length && safeQuestionCount(part.questionCount) <= 0) issues.push({ id: `part-${part.id}-question-count`, label: `${part.title}: chưa cấu hình số câu hỏi.`, partId: part.id });
      for (const section of part.sections) {
        if (safeQuestionCount(section.questionCount) <= 0) issues.push({ id: `section-${section.id}-question-count`, label: `${section.code}: chưa cấu hình số câu hỏi.`, partId: part.id, sectionId: section.id });
      }
    }
    return issues;
  }, [template]);

  const updateTemplate = useCallback((patch: Partial<TemplateDetail>) => {
    const current = templateRef.current;
    if (current && patch.totalMinutes !== undefined) {
      const partTime = current.parts.reduce((sum, part) => sum + partTimeLimitSec(part), 0);
      if (partTime > Math.max(0, Number(patch.totalMinutes) || 0) * 60) {
        setError("Tổng thời lượng các Part không thể vượt khung giờ đã cấu hình.");
        return false;
      }
    }
    if (current && patch.testingMinutes !== undefined && Number(patch.testingMinutes) > Number(patch.totalMinutes ?? current.totalMinutes)) {
      setError("Thời gian làm bài không thể vượt tổng thời lượng của đề.");
      return false;
    }
    setError("");
    metaDirty.current = true;
    setTemplate((current) => current ? { ...current, ...patch } : current);
    return true;
  }, []);
  const updatePart = useCallback((partId: number, patch: Partial<TemplatePart>) => {
    const current = templateRef.current;
    const part = current?.parts.find((item) => item.id === partId);
    if (current && part) {
      const nextPart = { ...part, ...patch };
      const nextSectionTime = sectionTimeTotalSec(part);
      const nextPartTime = configuredPartTimeSec(nextPart);
      const nextSectionPoints = sectionPointsTotal(part);
      const nextPartPoints = Math.max(0, Number(nextPart.rawPoints) || 0);
      if (patch.timeLimitSec !== undefined && nextPartTime > 0 && nextSectionTime > nextPartTime) {
        setError("Thời lượng Part không thể nhỏ hơn tổng thời lượng các Section.");
        return false;
      }
      if (patch.rawPoints !== undefined && nextSectionPoints > nextPartPoints) {
        setError("Tổng điểm Part không thể nhỏ hơn tổng điểm các Section.");
        return false;
      }
      if (patch.weightPct !== undefined) {
        const totalWeight = totalWeightPct(current.parts.map((item) => item === part ? nextPart : item));
        if (totalWeight > WEIGHT_PCT_MAX + 0.01) {
          setError(`Tổng trọng số các Part không thể vượt ${WEIGHT_PCT_MAX}% (thang ${FINAL_SCORE_SCALE} điểm).`);
          return false;
        }
      }
      if (patch.timeLimitSec !== undefined) {
        const partsTime = current.parts.reduce((sum, item) => sum + partTimeLimitSec(item === part ? nextPart : item), 0);
        if (partsTime > Math.max(0, Number(current.totalMinutes) || 0) * 60) {
          setError("Tổng thời lượng các Part không thể vượt khung giờ đã cấu hình.");
          return false;
        }
      }
    }
    const nextPatch = patch.questionCount === undefined ? patch : {
      ...patch,
      questionTimeLimitsSec: questionTimeLimitsForCount(patch.questionTimeLimitsSec ?? part?.questionTimeLimitsSec, safeQuestionCount(patch.questionCount)),
    };
    setError("");
    dirtyParts.current.add(partId);
    setTemplate((current) => current ? { ...current, parts: current.parts.map((part) => part.id === partId ? { ...part, ...nextPatch } : part) } : current);
    return true;
  }, []);
  const updateSection = useCallback((sectionId: number, patch: Partial<TemplateSection>) => {
    const current = templateRef.current;
    const parent = current?.parts.find((part) => part.sections.some((section) => section.id === sectionId));
    const section = parent?.sections.find((item) => item.id === sectionId);
    if (current && parent && section) {
      const nextSection = { ...section, ...patch };
      const nextSections = parent.sections.map((item) => item.id === sectionId ? nextSection : item);
      const nextSectionTime = nextSections.reduce((sum, item) => sum + Math.max(0, Number(item.timeLimitSec) || 0), 0);
      const parentTime = configuredPartTimeSec(parent);
      const nextSectionPoints = nextSections.reduce((sum, item) => sum + Math.max(0, Number(item.maxPoints) || 0), 0);
      const parentPoints = Math.max(0, Number(parent.rawPoints) || 0);
      if (patch.timeLimitSec !== undefined && parentTime > 0 && nextSectionTime > parentTime) {
        setError("Tổng thời lượng các Section không thể vượt thời lượng Part.");
        return false;
      }
      if (patch.maxPoints !== undefined && nextSectionPoints > parentPoints) {
        setError("Tổng điểm các Section không thể vượt tổng điểm Part.");
        return false;
      }
      if (patch.timeLimitSec !== undefined && parentTime === 0) {
        const partsTime = current.parts.reduce((sum, part) => {
          if (part.id !== parent.id) return sum + partTimeLimitSec(part);
          return sum + nextSectionTime;
        }, 0);
        if (partsTime > Math.max(0, Number(current.totalMinutes) || 0) * 60) {
          setError("Tổng thời lượng các Part không thể vượt khung giờ đã cấu hình.");
          return false;
        }
      }
    }
    const nextPatch = patch.questionCount === undefined ? patch : {
      ...patch,
      questionTimeLimitsSec: questionTimeLimitsForCount(patch.questionTimeLimitsSec ?? section?.questionTimeLimitsSec, safeQuestionCount(patch.questionCount)),
    };
    setError("");
    dirtySections.current.add(sectionId);
    setTemplate((current) => current ? { ...current, parts: current.parts.map((part) => {
      if (!part.sections.some((section) => section.id === sectionId)) return part;
      const sections = part.sections.map((section) => section.id === sectionId ? { ...section, ...nextPatch } : section);
      return { ...part, sections };
    }) } : current);
    return true;
  }, []);
  const updateQuestion = useCallback((sectionId: number, questionId: string, patch: Partial<BuilderQuestion>) => {
    const key = sectionDraftKey(sectionId);
    setQuestionMap((current) => ({ ...current, [key]: (current[key] ?? []).map((question) => question.id === questionId ? { ...question, ...patch } : question) }));
  }, []);
  const updateContent = useCallback((sectionId: number, content: string) => {
    const key = sectionDraftKey(sectionId);
    setSectionContent((current) => ({ ...current, [key]: content }));
  }, []);

  const [inlineEdit, setInlineEdit] = useState<InlineEditTarget | null>(null);
  const closeInlineEdit = useCallback(() => setInlineEdit(null), []);
  const requestInlineEdit = useCallback((request: { editField: string; editGroup: string; entityType: string; entityId: string }) => {
    if (readOnly) return;
    setError("");
    setInlineEdit({ field: request.editField, group: request.editGroup, entityType: request.entityType, entityId: request.entityId });
  }, [readOnly]);
  const openPreview = useCallback(() => { setInlineEdit(null); setPreview(true); }, []);

  const inlinePart = inlineEdit?.entityType === "part" ? template?.parts.find((part) => part.id === Number(inlineEdit.entityId)) : undefined;
  const inlineSection = inlineEdit?.entityType === "section" ? template?.parts.flatMap((part) => part.sections).find((section) => section.id === Number(inlineEdit.entityId)) : undefined;
  const inlineSectionPart = inlineSection ? template?.parts.find((part) => part.sections.some((section) => section.id === inlineSection.id)) : undefined;

  const syncDocumentText = useCallback((html: string) => {
    if (typeof DOMParser === "undefined") return;
    const parsed = new DOMParser().parseFromString(html, "text/html");
    for (const field of Array.from(parsed.querySelectorAll<HTMLElement>('[data-entity-type="field"]'))) {
      const kind = field.dataset.fieldKind;
      const rawId = field.dataset.entityId ?? "";
      const id = Number(field.dataset.entityId);
      if (!rawId || !kind) continue;
      const content = field.innerHTML;
      if (kind === "template-name") {
        const text = (field.textContent ?? "").trim();
        if (templateRef.current && text && templateRef.current.name !== text) updateTemplate({ name: text });
      } else if (kind === "template-description") {
        const description = Array.from(field.querySelectorAll("p")).map((p) => p.textContent ?? "").join("\n").trim();
        if (templateRef.current && (templateRef.current.description ?? "") !== description) updateTemplate({ description });
      } else if (kind === "part-title") {
        const part = templateRef.current?.parts.find((item) => item.id === id);
        const prefix = field.querySelector<HTMLElement>("[data-document-prefix]")?.dataset.prefixText ?? "";
        const text = field.textContent ?? "";
        const title = (prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text).trim();
        if (part && title && part.title !== title) updatePart(id, { title });
      } else if (kind === "section-title") {
        const section = templateRef.current?.parts.flatMap((part) => part.sections).find((item) => item.id === id);
        const prefix = field.querySelector<HTMLElement>("[data-document-prefix]")?.dataset.prefixText ?? "";
        const text = field.textContent ?? "";
        const title = (prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text).trim();
        if (section && title && section.title !== title) updateSection(id, { title });
      } else if (kind === "part-description") {
        const part = templateRef.current?.parts.find((item) => item.id === id);
        const instructions = hasVisibleRichContent(content) ? content : "";
        if (part && (part.description ?? "") !== instructions) updatePart(id, { description: instructions });
      } else if (kind === "section-instructions" || kind === "section-content") {
        const section = templateRef.current?.parts.flatMap((part) => part.sections).find((item) => item.id === id);
        if (kind === "section-instructions" && section) {
          const instructions = hasVisibleRichContent(content) ? content : "";
          if ((section.instructions || "") !== instructions) updateSection(id, { instructions });
        }
        if (kind === "section-content" && (sectionContent[String(id)] || "<p></p>") !== content) updateContent(id, content);
      } else if (kind === "question-prompt") {
        const question = Object.values(questionMap).flat().find((item) => item.id === rawId);
        const sectionId = Number(field.closest('[data-entity-type="section"]')?.getAttribute("data-entity-id"));
        const parent = templateRef.current?.parts.flatMap((part) => part.sections).find((item) => item.id === sectionId);
        if (question && parent && question.prompt !== content) updateQuestion(sectionId, question.id, { prompt: content });
      } else if (kind === "question-choice") {
        const questionId = rawId;
        const question = Object.values(questionMap).flat().find((item) => item.id === questionId);
        const sectionId = Number(field.closest('[data-entity-type="section"]')?.getAttribute("data-entity-id"));
        const prefix = /^[A-Z]\.\s?/u;
        const text = (field.textContent ?? "").replace(prefix, "");
        const choices = question?.answerConfiguration.choices ?? [];
        if (question && choices.some((choice) => choice.id === field.dataset.subId && choice.text !== text)) {
          updateQuestion(sectionId, question.id, { answerConfiguration: { ...question.answerConfiguration, choices: choices.map((choice) => choice.id === field.dataset.subId ? { ...choice, text } : choice) } });
        }
      }
    }
  }, [questionMap, sectionContent, updateContent, updatePart, updateQuestion, updateSection, updateTemplate]);

  const selectDocumentEntity = useCallback((entityType: string, entityId: string, fieldKind?: string) => {
    const id = Number(entityId);
    if (entityType === "document-title") { setSelected({ kind: "template" }); return; }
    if (entityType === "part" || fieldKind === "part-title" || fieldKind === "part-description") {
      setSelected({ kind: "part", partId: id });
      return;
    }
    if (entityType === "question") {
      const question = Object.entries(questionMap).find(([, items]) => items.some((item) => item.id === entityId));
      const sectionId = Number(question?.[0]);
      const partId = templateRef.current?.parts.find((part) => part.sections.some((section) => section.id === sectionId))?.id;
      if (partId && question) setSelected({ kind: "question", partId, sectionId, questionId: entityId });
      return;
    }
    const section = templateRef.current?.parts.flatMap((part) => part.sections).find((item) => item.id === id);
    const part = templateRef.current?.parts.find((item) => item.sections.some((itemSection) => itemSection.id === id));
    if (section && part) setSelected({ kind: "section", partId: part.id, sectionId: section.id });
  }, [questionMap]);

  const addPart = async () => {
    if (!template) return;
    setError("");
    try {
      const partNo = Math.max(0, ...template.parts.map((item) => item.partNo)) + 1;
      const part = await apiFetch<TemplatePartSaveResponse>(`/api/v1/templates/${template.id}/parts`, { method: "POST", body: JSON.stringify({ partNo, title: "New", skill: "VOCAB_GRAMMAR", description: "", prepTimeSec: null, timeLimitSec: 0, executionMode: "FREE_ORDER", allowBackNavigation: true, weightPct: 0, rawPoints: 0, questionCount: 0, allowedQuestionTypeCodes: [], questionTimeLimitsSec: [] }) });
      setTemplate((current) => current ? { ...current, parts: [...current.parts, { ...part, questionCount: safeQuestionCount(part.questionCount), allowedQuestionTypeCodes: part.allowedQuestionTypeCodes ?? [], questionTimeLimitsSec: part.questionTimeLimitsSec ?? [], sections: part.sections ?? [] }] } : current);
      setSelected({ kind: "part", partId: part.id });
      setExpanded((current) => ({ ...current, [part.id]: true }));
      setNotice(typeof part.affectedExamForms === "number" ? `Đã cập nhật cho ${part.affectedExamForms} bộ đề đang sử dụng template.` : "Đã thêm Part.");
    } catch (cause) { setError(errorMessage(cause)); }
  };
  const addSection = async (part: TemplatePart) => {
    setError("");
    const orderNo = Math.max(0, ...part.sections.map((section) => section.orderNo)) + 1;
    const sectionCode = `${part.partNo}.${orderNo}`;
    const section = await apiFetch<TemplateSectionSaveResponse>(`/api/v1/template-parts/${part.id}/sections`, { method: "POST", body: JSON.stringify({ code: sectionCode, orderNo, title: "New", instructions: "", prepTimeSec: 0, timeLimitSec: 0, executionMode: "FREE_ORDER", allowBackNavigation: true, maxPoints: 0, questionCount: 0, allowedQuestionTypeCodes: [], questionTimeLimitsSec: [] }) }).catch((cause: unknown) => { setError(errorMessage(cause)); return null; });
    if (!section) return null;
    setTemplate((current) => current ? { ...current, parts: current.parts.map((item) => {
      if (item.id !== part.id) return item;
      const sections = [...item.sections, { ...section, allowedQuestionTypeCodes: section.allowedQuestionTypeCodes ?? [], questionTimeLimitsSec: section.questionTimeLimitsSec ?? [] }];
      return { ...item, sections };
    }) } : current);
    setSelected({ kind: "section", partId: part.id, sectionId: section.id });
    setExpanded((current) => ({ ...current, [part.id]: true }));
    return section;
  };
  const applySampleStructure = async () => {
    if (!template || template.parts.length || applyingSample) return;
    setApplyingSample(true);
    setError("");
    const createdParts: TemplatePart[] = [];
    try {
      for (const preset of pen401SampleStructure) {
        const savedPart = await apiFetch<TemplatePartSaveResponse>(`/api/v1/templates/${template.id}/parts`, { method: "POST", body: JSON.stringify({ partNo: preset.partNo, title: preset.title, skill: preset.skill, description: preset.description ?? "", prepTimeSec: preset.prepTimeSec ?? null, timeLimitSec: preset.timeLimitSec, executionMode: "FREE_ORDER", allowBackNavigation: true, weightPct: preset.weightPct, rawPoints: preset.rawPoints }) });
        const sections: TemplateSection[] = [];
        for (const [index, sectionPreset] of preset.sections.entries()) {
          const savedSection = await apiFetch<TemplateSectionSaveResponse>(`/api/v1/template-parts/${savedPart.id}/sections`, { method: "POST", body: JSON.stringify({ code: sectionPreset.code, orderNo: index + 1, title: sectionPreset.title, instructions: sectionPreset.instructions?.trim() ?? "", prepTimeSec: sectionPreset.prepTimeSec ?? null, timeLimitSec: sectionPreset.timeLimitSec, executionMode: "FREE_ORDER", allowBackNavigation: true, maxPoints: sectionPreset.maxPoints, questionCount: sectionPreset.questionCount ?? 0, allowedQuestionTypeCodes: [], questionTimeLimitsSec: [] }) });
          sections.push({ ...savedSection, allowedQuestionTypeCodes: savedSection.allowedQuestionTypeCodes ?? [], questionTimeLimitsSec: savedSection.questionTimeLimitsSec ?? [] });
        }
        const created = { ...savedPart, timeLimitSec: configuredPartTimeSec(savedPart), sections };
        createdParts.push(created);
        setTemplate((current) => current ? { ...current, parts: [...current.parts, created] } : current);
        setExpanded((current) => ({ ...current, [created.id]: true }));
      }
      const firstPart = createdParts[0];
      const firstSection = firstPart?.sections[0];
      if (firstPart) setSelected(firstSection ? { kind: "section", partId: firstPart.id, sectionId: firstSection.id } : { kind: "part", partId: firstPart.id });
    setNotice("Đã tạo sẵn cấu trúc PEN401 từ file mẫu. Bạn có thể sửa instruction, thời lượng và số câu hỏi theo nhu cầu.");
    } catch (cause) {
      setError(errorMessage(cause));
      if (createdParts.length) setNotice("Đã tạo một phần cấu trúc trước khi gặp lỗi. Hãy kiểm tra danh sách Part rồi tiếp tục.");
    } finally {
      setApplyingSample(false);
    }
  };
  const deletePart = (part: TemplatePart) => setPendingStructureDelete({ kind: "part", part });
  const deleteSection = (part: TemplatePart, section: TemplateSection) => setPendingStructureDelete({ kind: "section", part, section });
  const confirmStructureDelete = async () => {
    if (!pendingStructureDelete || deletingStructure) return;
    const pending = pendingStructureDelete;
    setDeletingStructure(true);
    setError("");
    try {
      if (pending.kind === "part") {
        await apiFetch(`/api/v1/template-parts/${pending.part.id}`, { method: "DELETE" });
        dirtyParts.current.delete(pending.part.id);
        for (const section of pending.part.sections) {
          dirtySections.current.delete(section.id);
          setQuestionMap((current) => { const next = { ...current }; delete next[sectionDraftKey(section.id)]; return next; });
          setSectionContent((current) => { const next = { ...current }; delete next[sectionDraftKey(section.id)]; return next; });
        }
        setTemplate((current) => current ? { ...current, parts: current.parts.filter((item) => item.id !== pending.part.id) } : current);
        setSelected({ kind: "template" });
      } else {
        await apiFetch(`/api/v1/template-sections/${pending.section.id}`, { method: "DELETE" });
        dirtySections.current.delete(pending.section.id);
        setTemplate((current) => current ? { ...current, parts: current.parts.map((item) => {
          if (item.id !== pending.part.id) return item;
          const sections = renumberSectionsAfterDelete(item.sections.filter((row) => row.id !== pending.section.id), item.partNo);
          return { ...item, sections };
        }) } : current);
        setQuestionMap((current) => { const next = { ...current }; delete next[sectionDraftKey(pending.section.id)]; return next; });
        setSectionContent((current) => { const next = { ...current }; delete next[sectionDraftKey(pending.section.id)]; return next; });
        setSelected({ kind: "part", partId: pending.part.id });
      }
      setPendingStructureDelete(null);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setDeletingStructure(false);
    }
  };
  const deleteQuestion = useCallback((sectionId: number, questionId: string) => {
    if (!window.confirm("Xóa câu hỏi nháp này?")) return;
    const key = sectionDraftKey(sectionId);
    setQuestionMap((current) => ({ ...current, [key]: (current[key] ?? []).filter((question) => question.id !== questionId) }));
    if (selected.kind === "question" && selected.questionId === questionId) setSelected({ kind: "section", partId: selected.partId, sectionId });
  }, [selected]);

  const onDragStart = (item: DragItem, event: DragEvent<HTMLElement>) => { event.stopPropagation(); setDragItem(item); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.id.toString()); };
  const dropOnPart = (targetPartId: number, event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!dragItem || dragItem.kind !== "part" || !template || dragItem.id === targetPartId) return;
    const list = [...template.parts];
    const from = list.findIndex((part) => part.id === dragItem.id);
    const to = list.findIndex((part) => part.id === targetPartId);
    if (from < 0 || to < 0) return;
    const [item] = list.splice(from, 1); list.splice(to, 0, item);
    const reordered = list.map((part, index) => ({ ...part, partNo: index + 1 }));
    reordered.forEach((part) => dirtyParts.current.add(part.id));
    setTemplate({ ...template, parts: reordered }); setDragItem(null);
  };
  const dropOnSection = (partId: number, sectionId: number, event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!dragItem || dragItem.kind !== "section" || dragItem.partId !== partId || dragItem.id === sectionId || !template) return;
    const part = template.parts.find((item) => item.id === partId); if (!part) return;
    const list = [...part.sections]; const from = list.findIndex((row) => row.id === dragItem.id); const to = list.findIndex((row) => row.id === sectionId);
    if (from < 0 || to < 0) return;
    const [item] = list.splice(from, 1); list.splice(to, 0, item);
    const reordered = list.map((row, index) => ({ ...row, orderNo: index + 1 }));
    reordered.forEach((row) => dirtySections.current.add(row.id));
    setTemplate({ ...template, parts: template.parts.map((item) => item.id === partId ? { ...item, sections: reordered } : item) }); setDragItem(null);
  };
  const dropOnQuestion = useCallback((sectionId: number, targetQuestionId: string, event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!dragItem || dragItem.kind !== "question" || dragItem.sectionId !== sectionId || dragItem.id === targetQuestionId) return;
    const key = sectionDraftKey(sectionId);
    setQuestionMap((current) => {
      const list = [...(current[key] ?? [])]; const from = list.findIndex((item) => item.id === dragItem.id); const to = list.findIndex((item) => item.id === targetQuestionId);
      if (from < 0 || to < 0) return current;
      const [item] = list.splice(from, 1); list.splice(to, 0, item); return { ...current, [key]: list };
    });
    setDragItem(null);
  }, [dragItem]);

  const duplicateQuestion = useCallback((questionId: string) => {
    const parent = Object.entries(questionMap).find(([, list]) => list.some((question) => question.id === questionId));
    if (!parent) return;
    const [key, list] = parent; const original = list.find((question) => question.id === questionId); if (!original) return;
    const duplicate = { ...original, id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, answerConfiguration: { ...original.answerConfiguration, choices: original.answerConfiguration.choices?.map((choice) => ({ ...choice, id: `${choice.id}-${Date.now()}` })) } };
    setQuestionMap((current) => ({ ...current, [key]: [...(current[key] ?? []), duplicate] }));
  }, [questionMap]);
  useEffect(() => {
    const duplicate = (event: Event) => duplicateQuestion((event as CustomEvent<string>).detail);
    window.addEventListener("exam-builder:duplicate-question", duplicate);
    return () => window.removeEventListener("exam-builder:duplicate-question", duplicate);
  }, [duplicateQuestion]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); void flushServerChanges(); }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "p") { event.preventDefault(); openPreview(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [flushServerChanges, openPreview]);

  const submitTemplate = (event: FormEvent) => { event.preventDefault(); void flushServerChanges(); };
  const selectQuestion = (partId: number, sectionId: number, questionId: string) => setSelected({ kind: "question", partId, sectionId, questionId });
  const questionCount = orderedParts.reduce((sum, part) => sum + partQuestionCount(part), 0);
  const questionErrors = new Map<string, string[]>();

  if (loading || readOnly === null) return <div className={styles.builderLoading}><span className={styles.loadingMark} />Đang tải template và hướng dẫn biên soạn…</div>;
  if (!template) return <div className={styles.builderError}><AlertCircle size={18} /><div><b>Không tải được template</b><p>{error || "Hãy thử tải lại trang."}</p><Link href="/templates">Quay lại danh sách template</Link></div></div>;

  return <div className={styles.builderPage}>
    <header className={styles.builderMetaBar}>
      <Link href="/templates" className={styles.backLink} aria-label="Danh sách template" title="Danh sách template"><ArrowLeft size={16} /></Link>
      <div className={styles.templateIdentity}><strong>{template.name}</strong></div>
      <span className={styles.metaPill}>{template.parts.length} Part</span><span className={styles.metaPill}>{template.parts.reduce((sum, part) => sum + part.sections.length, 0)} Section</span><span className={styles.metaPill}>{questionCount} câu hỏi</span>
      <span className={styles.metaSpacer} />
      <div className={styles.builderTopActions}>
        <span className={`${styles.saveStatus} ${saveState === "error" ? styles.saveStatusError : ""}`}>{saveState === "saving" ? <><span className={styles.savingDot} />Đang lưu</> : saveState === "error" ? <><AlertCircle size={14} />Chưa lưu</> : <><Check size={13} />Đã lưu</>}</span>
        <button type="button" className={styles.secondaryButton} onClick={openPreview}><Eye size={14} />Xem trước</button>
        {!readOnly && <button type="button" className={styles.primaryButton} onClick={() => void flushServerChanges()}><Save size={14} />Lưu</button>}
      </div>
    </header>
    {error && <div className={styles.inlineError} role="alert"><AlertCircle size={14} />{error}<button type="button" onClick={() => setError("")} aria-label="Đóng thông báo"><X size={13} /></button></div>}
    {notice && <div className={styles.inlineNotice} role="status"><CheckCircle2 size={14} />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={13} /></button></div>}
    <main className={`${styles.builderWorkspace} ${leftCollapsed ? styles.leftIsCollapsed : ""} ${rightCollapsed ? styles.rightIsCollapsed : ""}`}>
      <ExamOutlinePanel
        collapsed={leftCollapsed}
        onCollapsedChange={setLeftCollapsed}
        footer={<><button type="button" className={styles.validationButton} onClick={() => setShowIssues((current) => !current)}><span className={validationIssues.length ? styles.validationCountError : styles.validationCountOk}>{validationIssues.length}</span><span>{validationIssues.length ? "Cần hoàn thiện" : "Nội dung hợp lệ"}</span><ChevronRight size={13} /></button>{showIssues && <div className={styles.validationPopover}>{validationIssues.length ? validationIssues.map((issue) => <button type="button" key={issue.id} onClick={() => { if (issue.partId && issue.sectionId) setSelected({ kind: "section", partId: issue.partId, sectionId: issue.sectionId }); else if (issue.partId) setSelected({ kind: "part", partId: issue.partId }); else setSelected({ kind: "template" }); setShowIssues(false); }}><AlertCircle size={13} />{issue.label}</button>) : <p><CheckCircle2 size={14} />Cấu trúc và số câu hỏi đã sẵn sàng.</p>}</div>}</>}
      >
        <div className={`${styles.outlineTemplate} ${selected.kind === "template" ? styles.outlineSelected : ""}`}>
          <button type="button" className={styles.disclosure} aria-label={rootExpanded ? "Thu gọn template" : "Mở template"} aria-expanded={rootExpanded} onClick={() => setRootExpanded((current) => !current)}>{rootExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
          <button type="button" className={styles.outlineTemplateSelect} onClick={() => setSelected({ kind: "template" })}><LayoutDashboard size={15} /><span>{template.name}</span>{examTimeWarning(template) || prepAnswerTimeWarning(template) || templateWeightWarning(template) ? <HoverTooltip content={[examTimeWarning(template), prepAnswerTimeWarning(template), templateWeightWarning(template)].filter(Boolean).join(" ")}><span className={`${styles.templateStatusDot} ${styles.templateStatusDotError}`} aria-label={[examTimeWarning(template), prepAnswerTimeWarning(template), templateWeightWarning(template)].filter(Boolean).join(" ")} /></HoverTooltip> : <span className={styles.templateStatusDot} />}</button>
        </div>
        {rootExpanded && <>
        {!readOnly && template.parts.length === 0 && <button type="button" className={styles.sampleSeedButton} disabled={applyingSample} onClick={() => void applySampleStructure()}><BookOpen size={14} /><span>{applyingSample ? "Đang tạo cấu trúc…" : "Khởi tạo theo file PEN401 mẫu"}</span></button>}
        {orderedParts.map((part) => {
          const isOpen = expanded[part.id] ?? true;
          const partQuestions = partQuestionCount(part);
          return <div className={styles.outlinePart} key={part.id} draggable={!readOnly} onDragStart={(event) => { if (!readOnly) onDragStart({ kind: "part", id: part.id }, event); }} onDragOver={(event) => { if (!readOnly) event.preventDefault(); }} onDrop={(event) => { if (!readOnly) dropOnPart(part.id, event); }}>
            <div className={`${styles.outlineRow} ${selected.kind === "part" && selected.partId === part.id ? styles.outlineSelected : ""}`}>
              <button type="button" className={styles.disclosure} aria-label={isOpen ? "Thu gọn Part" : "Mở Part"} onClick={() => setExpanded((current) => ({ ...current, [part.id]: !isOpen }))}>{isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>
              <span className={styles.outlinePartMark}>Part {part.partNo}</span>
              <button type="button" className={styles.outlineName} onClick={() => setSelected({ kind: "part", partId: part.id })}><span>{part.title}</span><small>{secondsLabel(partTimeLimitSec(part))} · {weightToPoints(part.weightPct)} đ · {Number(part.rawPoints)} điểm thô · {Number(part.weightPct)}% · {partQuestionCount(part)} câu</small></button>
              <span className={styles.outlineCount}>{partQuestions}</span>
              {partAllocationWarnings(part).length > 0 && <HoverTooltip content={partAllocationWarnings(part).join(" ")}><span className={styles.invalidIcon} aria-label={partAllocationWarnings(part).join(" ")}><AlertCircle size={13} /></span></HoverTooltip>}
              {!readOnly && <div className={styles.outlineRowActions}><button type="button" className={`${styles.outlineActionButton} ${styles.outlineDeleteAction}`} aria-label={`Xóa ${part.title}`} title="Xóa Part" onClick={() => void deletePart(part)}><Trash2 size={13} /></button></div>}
            </div>
            {isOpen && <div className={styles.outlineNested}>
              {sortSections(part.sections).map((section) => {
                const sectionQuestionCount = safeQuestionCount(section.questionCount);
                const invalid = sectionQuestionCount <= 0;
                return <div className={styles.outlineSection} key={section.id} draggable={!readOnly} onDragStart={(event) => { if (!readOnly) onDragStart({ kind: "section", id: section.id, partId: part.id }, event); }} onDragOver={(event) => { if (!readOnly) event.preventDefault(); }} onDrop={(event) => { if (!readOnly) dropOnSection(part.id, section.id, event); }}>
                  <div className={`${styles.outlineRow} ${selected.kind === "section" && selected.sectionId === section.id ? styles.outlineSelected : ""}`}>
                    <span className={styles.sectionMark}><FileQuestion size={13} /></span>
                    <button type="button" className={styles.outlineName} onClick={() => setSelected({ kind: "section", partId: part.id, sectionId: section.id })}><span>{section.code}{sectionTitleSuffix(section.code, section.title) ? ` · ${sectionTitleSuffix(section.code, section.title)}` : ""}</span><small>{hasPartTimeOverride(part) ? "" : `${secondsLabel(section.timeLimitSec)} · `}{sectionQuestionCount} câu</small></button>
                    {invalid ? <span className={styles.invalidIcon} aria-label="Cần hoàn thiện câu hỏi"><AlertCircle size={13} /></span> : <span className={styles.validIcon} aria-label="Câu hỏi hợp lệ"><CheckCircle2 size={13} /></span>}
                    {!readOnly && <div className={styles.outlineRowActions}><button type="button" className={`${styles.outlineActionButton} ${styles.outlineDeleteAction}`} aria-label={`Xóa ${section.title}`} title="Xóa Section" onClick={() => void deleteSection(part, section)}><Trash2 size={13} /></button></div>}
                  </div>
                </div>;
              })}
              {!readOnly && <button type="button" className={styles.addOutlineButton} onClick={() => void addSection(part)}><Plus size={13} />Thêm section</button>}
            </div>}
          </div>;
        })}
        {!readOnly && <button type="button" className={styles.addPartButton} onClick={() => void addPart()}><Plus size={14} />Thêm Part</button>}
        </>}
      </ExamOutlinePanel>

      <ExamDocumentPanel label="Tài liệu đề thi">
        <RichTextEditor id={`exam-document-${template.id}`} value={documentHtml} onChange={syncDocumentText} onEntitySelect={selectDocumentEntity} onEditRequest={requestInlineEdit} selectedDocumentEntity={{ type: selectedDocumentType, id: selectedDocumentId }} documentMode editable={!readOnly} placeholder="Bắt đầu soạn đề…" />
      </ExamDocumentPanel>

      {!rightCollapsed ? <aside className={styles.inspectorPanel} aria-label="Thuộc tính">
        <header className={styles.panelHeader}><div><Settings2 size={16} /><b>{selected.kind === "template" ? "Thuộc tính template" : selected.kind === "part" ? "Thuộc tính Part" : selected.kind === "section" ? "Thuộc tính Section" : "Thuộc tính câu hỏi"}</b></div><Button type="button" variant="ghost" size="icon-sm" aria-label="Thu gọn thuộc tính" title="Thu gọn thuộc tính" onClick={() => setRightCollapsed(true)}><PanelRightClose /></Button></header>
        <div className={styles.inspectorScroll} inert={readOnly}>
          {selected.kind === "template" && <>
            <InspectorGroup title="Thông tin"><Field label="Tên template"><Input className="h-9 rounded-md px-2.5 text-xs" value={template.name} onChange={(event) => updateTemplate({ name: event.target.value })} /></Field><Field label="Mô tả"><Textarea className="min-h-20 rounded-md px-2.5 py-2 text-xs" rows={3} value={template.description ?? ""} onChange={(event) => updateTemplate({ description: event.target.value })} placeholder="Mục đích và phạm vi của đề…" /></Field></InspectorGroup>
            <InspectorGroup title="Thời gian"><div className={styles.fieldGrid}><Field label="Khung giờ tổng (giây)"><NumberInput min="60" step="60" value={template.totalMinutes * 60} onValueChange={(value) => updateTemplate({ totalMinutes: Math.round(Number(value) / 60) })} /></Field><Field label="Thời gian làm bài (giây)" hint="Ngân sách dành cho timer trả lời. Thời gian chuẩn bị chỉ tính vào đây khi bật tùy chọn bên dưới."><NumberInput min="60" step="60" value={template.testingMinutes * 60} onValueChange={(value) => updateTemplate({ testingMinutes: Math.round(Number(value) / 60) })} /></Field></div><div className={styles.toggleField}><span><b>Tính thời gian chuẩn bị vào thời gian làm bài</b><small>Tắt: chuẩn bị chỉ tính trong khung giờ tổng.</small></span><Checkbox checked={template.prepTimeCountsTowardTestingMinutes ?? false} onCheckedChange={(checked) => updateTemplate({ prepTimeCountsTowardTestingMinutes: checked === true })} aria-label="Tính thời gian chuẩn bị vào thời gian làm bài" /></div></InspectorGroup>
            {examTimeWarning(template) && <p className={styles.allocationWarning}><AlertCircle size={13} />{examTimeWarning(template)}</p>}
            {templateWeightWarning(template) && <p className={styles.allocationWarning}><AlertCircle size={13} />{templateWeightWarning(template)}</p>}
            {prepAnswerTimeWarning(template) && <p className={styles.allocationWarning}><AlertCircle size={13} />{prepAnswerTimeWarning(template)}</p>}
            <div className={styles.toggleField}><span><b>Template đang hoạt động</b><small>Cho phép tạo bộ đề mới</small></span><Checkbox checked={template.isActive} onCheckedChange={(checked) => updateTemplate({ isActive: checked === true })} aria-label="Template đang hoạt động" /></div>
          </>}
          {selected.kind === "part" && selectedPart && <>
            <InspectorGroup title="Nhận diện"><div className={styles.fieldGrid}><Field label="Mã Part"><Input className="h-9 rounded-md px-2.5 text-xs" value={`Part ${selectedPart.partNo}`} readOnly /></Field><Field label="Tên Part"><Input className="h-9 rounded-md px-2.5 text-xs" value={selectedPart.title} onChange={(event) => updatePart(selectedPart.id, { title: event.target.value })} /></Field></div></InspectorGroup>
            <InspectorGroup title="Hướng dẫn"><Field label="Instructions:"><Textarea className="min-h-24 rounded-md px-2.5 py-2 text-xs leading-relaxed" data-instruction-inspector spellCheck={false} rows={5} value={htmlToEditorText(selectedPart.description ?? "")} placeholder="Viết hướng dẫn cho Part…" onChange={(event) => updatePart(selectedPart.id, { description: editorTextToHtml(event.target.value) })} /></Field></InspectorGroup>
            <InspectorGroup title="Cách thực hiện Section"><Field label="Thứ tự làm"><DropdownSelect className="dropdown-field" matchTriggerWidth ariaLabel="Thứ tự làm" value={selectedPart.executionMode ?? "FREE_ORDER"} onChange={(value) => updatePart(selectedPart.id, { executionMode: value as NonNullable<TemplatePart["executionMode"]> })} options={[{ value: "SEQUENTIAL", label: "Tuần tự theo thứ tự đã xếp" }, { value: "PARALLEL", label: "Chạy song song, timer cùng chạy" }, { value: "FREE_ORDER", label: "Tự do chọn Section tiếp theo" }]} /></Field><p className={styles.inspectorHint}>Tuần tự và tự do tính tổng timer các Section. Song song khởi chạy tất cả cùng lúc và tính theo Section lâu nhất.</p><Field label="Được quay lại Section trước"><DropdownSelect className="dropdown-field" matchTriggerWidth ariaLabel="Được quay lại Section trước" value={(selectedPart.allowBackNavigation ?? true) ? "true" : "false"} onChange={(value) => updatePart(selectedPart.id, { allowBackNavigation: value === "true" })} options={[{ value: "true", label: "Có, được quay lại" }, { value: "false", label: "Không, chỉ đi tiếp" }]} /></Field></InspectorGroup>
            <InspectorGroup title="Cấu hình"><Field label="Kỹ năng"><DropdownSelect className="dropdown-field" ariaLabel="Kỹ năng" value={selectedPart.skill} onChange={(value) => updatePart(selectedPart.id, { skill: value as PartSkill })} options={skills.map((skill) => ({ value: skill, label: partSkillLabels[skill] }))} /></Field>
            <Field label="Trọng số (%)"><NumberInput min="0" max="100" value={Number(selectedPart.weightPct)} onValueChange={(value) => updatePart(selectedPart.id, { weightPct: Number(value) })} /></Field>
            <Field label="Tổng điểm Part"><NumberInput min="0" step="0.5" value={Number(selectedPart.rawPoints)} onValueChange={(value) => updatePart(selectedPart.id, { rawPoints: Number(value) })} /></Field>
            {partAllocationWarnings(selectedPart).map((warning) => <p key={warning} className={styles.allocationWarning}><AlertCircle size={13} />{warning}</p>)}
            <Field label="Số câu hỏi" hint={selectedPart.sections.length ? "Tổng từ các Section." : "Nhập tổng số câu cho Part."}>{selectedPart.sections.length ? <Input type="number" min="0" step="1" className="h-9 rounded-md px-2.5 text-xs" value={partQuestionCount(selectedPart)} readOnly /> : <NumberInput min="0" step="1" value={partQuestionCount(selectedPart)} onValueChange={(value) => updatePart(selectedPart.id, { questionCount: safeQuestionCount(value) })} />}</Field>
            {selectedPart.sections.length === 0 && <div className={styles.allowedFormatField}><span>Dạng câu hỏi được phép</span><small>Áp dụng cho Part khi chưa có Section. Không chọn dạng nào thì cho phép tất cả.</small>
              <div className={styles.allowedFormatGroups}><fieldset><legend>Dạng đang hoạt động</legend>{allowedQuestionTypes.map((type) => {
                const selectedFormats = selectedPart.allowedQuestionTypeCodes ?? [];
                return <label key={type.code}><Checkbox checked={selectedFormats.includes(type.code)} onCheckedChange={(checked) => updatePart(selectedPart.id, { allowedQuestionTypeCodes: checked ? [...selectedFormats, type.code] : selectedFormats.filter((code) => code !== type.code) })} /><span>{type.label}</span></label>;
              })}</fieldset></div>
            </div>}
            </InspectorGroup>
            <InspectorGroup title="Thời gian"><Field label="Thời lượng Part (giây)" hint={selectedPart.sections.length ? "Ưu tiên thời lượng Part; nhập 0 để dùng tổng thời lượng Section." : undefined}><NumberInput min={0} step={1} value={configuredPartTimeSec(selectedPart)} onValueChange={(value) => updatePart(selectedPart.id, { timeLimitSec: Number(value) })} /></Field><Field label="Cách áp dụng thời lượng"><DropdownSelect className="dropdown-field" ariaLabel="Cách áp dụng thời lượng" value={selectedPart.timeLimitMode ?? "HARD_LIMIT"} onChange={(value) => updatePart(selectedPart.id, { timeLimitMode: value as NonNullable<TemplatePart["timeLimitMode"]> })} options={timeModeOptions} /></Field><Field label="Chuẩn bị cho Part (giây)" hint="Thời gian này được tính trước khi bắt đầu Part."><NumberInput min="0" value={selectedPart.prepTimeSec ?? ""} emptyValueOnBlur={null} placeholder="Không giới hạn" onValueChange={(value) => updatePart(selectedPart.id, { prepTimeSec: value === "" ? null : Number(value) })} /></Field>{selectedPart.sections.length === 0 && <QuestionTimeLimitsEditor count={partQuestionCount(selectedPart)} values={selectedPart.questionTimeLimitsSec} onChange={(questionTimeLimitsSec) => updatePart(selectedPart.id, { questionTimeLimitsSec })} />}</InspectorGroup>
            {!selectedPart.sections.length && <AudioPlaybackFields policy={selectedPart} onChange={(patch) => updatePart(selectedPart.id, patch)} />}
          </>}
          {selected.kind === "section" && selectedSection && selectedPart && <>
            <div className={styles.sectionInspectorIntro}><span className={styles.sectionInspectorNumber}>{selectedSection.code}</span><span className={styles.sectionInspectorTitle}><small>SECTION</small><b>{selectedSection.title}</b></span><span className={styles.sectionInspectorCount}>{safeQuestionCount(selectedSection.questionCount)} câu</span></div>
            <InspectorGroup title="Cách thực hiện câu hỏi"><div className={styles.executionModeChoices} role="group" aria-label="Thứ tự làm câu">{([
              { value: "SEQUENTIAL", title: "Tuần tự", detail: "Timer chạy lần lượt theo thứ tự câu." },
              { value: "PARALLEL", title: "Song song", detail: "Timer chạy đồng thời; dùng câu lâu nhất." },
              { value: "FREE_ORDER", title: "Tự do chọn câu", detail: "Đổi thứ tự câu; timer vẫn chạy nối tiếp." },
            ] as const).map((option) => { const active = (selectedSection.executionMode ?? "FREE_ORDER") === option.value; return <button key={option.value} type="button" className={`${styles.executionModeChoice} ${active ? styles.executionModeChoiceActive : ""}`} aria-pressed={active} onClick={() => updateSection(selectedSection.id, { executionMode: option.value })}><span><b>{option.title}</b><small>{option.detail}</small></span>{active && <Check size={14} aria-hidden="true" />}</button>; })}</div><Field label="Quay lại câu trước"><div className={styles.navigationChoice} role="group" aria-label="Quay lại câu trước"><button type="button" aria-pressed={selectedSection.allowBackNavigation ?? true} onClick={() => updateSection(selectedSection.id, { allowBackNavigation: true })}>Cho phép</button><button type="button" aria-pressed={!(selectedSection.allowBackNavigation ?? true)} onClick={() => updateSection(selectedSection.id, { allowBackNavigation: false })}>Không cho phép</button></div></Field></InspectorGroup>
            <InspectorGroup title="Nhận diện"><div className={styles.fieldGrid}><Field label="Mã Section"><Input className="h-9 rounded-md px-2.5 text-xs" value={selectedSection.code} onChange={(event) => updateSection(selectedSection.id, { code: event.target.value.toUpperCase() })} /></Field><Field label="Tên Section"><Input className="h-9 rounded-md px-2.5 text-xs" value={selectedSection.title} onChange={(event) => updateSection(selectedSection.id, { title: event.target.value })} /></Field></div></InspectorGroup>
            <InspectorGroup title="Hướng dẫn"><Field label="Nội dung hướng dẫn"><Textarea className="min-h-24 rounded-md px-2.5 py-2 text-xs leading-relaxed" data-instruction-inspector spellCheck={false} rows={5} value={htmlToEditorText(selectedSection.instructions)} placeholder="Viết hướng dẫn cho Section…" onChange={(event) => updateSection(selectedSection.id, { instructions: editorTextToHtml(event.target.value) })} /></Field></InspectorGroup>
            <InspectorGroup title="Quan hệ thực thi"><Field label="Phụ thuộc vào Section"><DropdownSelect className="dropdown-field" ariaLabel="Phụ thuộc vào Section" value={selectedSection.dependsOnTemplateSectionId ? String(selectedSection.dependsOnTemplateSectionId) : "none"} onChange={(value) => updateSection(selectedSection.id, { dependsOnTemplateSectionId: value === "none" ? null : Number(value), dependencyType: value === "none" ? null : selectedSection.dependencyType ?? "COMPLETE_BEFORE" })} options={[{ value: "none", label: "Không phụ thuộc" }, ...template.parts.flatMap((part) => part.sections).filter((section) => section.id !== selectedSection.id).map((section) => ({ value: String(section.id), label: `${section.code} · ${section.title}` }))]} /></Field>
              {selectedSection.dependsOnTemplateSectionId != null && <Field label="Ý nghĩa phụ thuộc"><DropdownSelect className="dropdown-field" ariaLabel="Ý nghĩa phụ thuộc" value={selectedSection.dependencyType ?? "COMPLETE_BEFORE"} onChange={(value) => updateSection(selectedSection.id, { dependencyType: value as NonNullable<TemplateSection["dependencyType"]> })} options={[{ value: "COMPLETE_BEFORE", label: "Hoàn thành trước" }, { value: "ANSWER_BEFORE", label: "Cần câu trả lời trước" }, { value: "UNLOCK_CONDITION", label: "Mở khóa theo điều kiện" }, { value: "USE_PREVIOUS_RESPONSE", label: "Dùng câu trả lời trước làm ngữ cảnh" }]} /></Field>}
              <p className={styles.inspectorHint}>Chia sẻ cùng stimulus/case không phải dependency; giữ nó ở liên kết stimulus.</p>
            </InspectorGroup>
            <InspectorGroup title="Cấu hình câu hỏi"><Field label="Số câu hỏi"><NumberInput min="0" step="1" value={safeQuestionCount(selectedSection.questionCount)} onValueChange={(value) => updateSection(selectedSection.id, { questionCount: safeQuestionCount(value) })} /></Field>
            <div className={styles.allowedFormatField}><span>Dạng câu hỏi được phép</span><small>Không chọn dạng nào thì cho phép tất cả.</small>
              <div className={styles.allowedFormatGroups}><fieldset><legend>Dạng đang hoạt động</legend>{allowedQuestionTypes.map((type) => {
                const selectedFormats = selectedSection.allowedQuestionTypeCodes ?? [];
                return <label key={type.code}><Checkbox checked={selectedFormats.includes(type.code)} onCheckedChange={(checked) => updateSection(selectedSection.id, { allowedQuestionTypeCodes: checked ? [...selectedFormats, type.code] : selectedFormats.filter((code) => code !== type.code) })} /><span>{type.label}</span></label>;
              })}</fieldset></div>
            </div></InspectorGroup>
            <InspectorGroup title="Thời gian"><QuestionTimeLimitsEditor count={safeQuestionCount(selectedSection.questionCount)} values={selectedSection.questionTimeLimitsSec} onChange={(questionTimeLimitsSec) => updateSection(selectedSection.id, { questionTimeLimitsSec })} /><Field label="Thời gian Section (giây)" hint={hasPartTimeOverride(selectedPart) ? "Để 0 nếu Section không cần thời lượng riêng; Part vẫn áp dụng thời gian chung." : "Để 0 nếu Section không cần thời lượng riêng."}><NumberInput min="0" value={selectedSection.timeLimitSec} onValueChange={(value) => updateSection(selectedSection.id, { timeLimitSec: Number(value) })} /></Field><Field label="Cách áp dụng thời lượng"><DropdownSelect className="dropdown-field" ariaLabel="Cách áp dụng thời lượng" value={selectedSection.timeLimitMode ?? "HARD_LIMIT"} onChange={(value) => updateSection(selectedSection.id, { timeLimitMode: value as NonNullable<TemplateSection["timeLimitMode"]> })} options={timeModeOptions} /></Field><Field label="Thời gian chuẩn bị (giây)"><NumberInput min="0" value={selectedSection.prepTimeSec ?? ""} emptyValueOnBlur={null} placeholder="Không giới hạn" onValueChange={(value) => updateSection(selectedSection.id, { prepTimeSec: value === "" ? null : Number(value) })} /></Field></InspectorGroup>
            <AudioPlaybackFields policy={selectedSection} onChange={(patch) => updateSection(selectedSection.id, patch)} />
            <InspectorGroup title="Chọn câu hỏi"><Field label="Chế độ chọn"><DropdownSelect className="dropdown-field" ariaLabel="Chế độ chọn" value={selectedSection.selectionMode ?? "FIXED"} onChange={(value) => updateSection(selectedSection.id, { selectionMode: value as NonNullable<TemplateSection["selectionMode"]>, selectionCount: value === "FIXED" ? null : Math.min(selectedSection.selectionCount ?? 1, Math.max(1, safeQuestionCount(selectedSection.questionCount))) })} options={[{ value: "FIXED", label: "Dùng tất cả câu" }, { value: "CANDIDATE_CHOICE", label: "Thí sinh chọn N câu" }, { value: "RANDOM_N", label: "Máy chọn ngẫu nhiên N câu" }]} /></Field>{(selectedSection.selectionMode ?? "FIXED") !== "FIXED" && <Field label="Số câu cần chọn (N)" hint="Điểm tối đa của Section phải bằng tổng điểm N câu được chọn. Mỗi câu là một đơn vị nguyên vẹn, giữ liên kết stimulus."><NumberInput min="1" max={Math.max(1, safeQuestionCount(selectedSection.questionCount))} value={selectedSection.selectionCount ?? 1} onValueChange={(value) => updateSection(selectedSection.id, { selectionCount: Number(value) })} /></Field>}</InspectorGroup>
            <InspectorGroup title="Điểm"><Field label="Điểm tối đa"><NumberInput min="0" step="0.5" value={Number(selectedSection.maxPoints)} onValueChange={(value) => updateSection(selectedSection.id, { maxPoints: Number(value) })} /></Field></InspectorGroup>
          </>}
          {selected.kind === "question" && selectedQuestion && selectedSection && <>
            <div className={styles.inspectorIntro}><span className={styles.inspectorIndex}><FileQuestion size={15} /></span><div><b>Câu {activeQuestions.findIndex((question) => question.id === selectedQuestion.id) + 1}</b><small>{selectedSection.code} · {selectedSection.title}</small></div></div>
            <InspectorGroup title="Câu hỏi">
            <Field label="Dạng câu hỏi"><DropdownSelect className="dropdown-field" ariaLabel="Dạng câu hỏi" value={selectedQuestion.type} onChange={(value) => { const replacement = createQuestion(value as QuestionType); updateQuestion(selectedSection.id, selectedQuestion.id, { type: replacement.type, answerConfiguration: replacement.answerConfiguration }); }} options={questionTypeOptions.map((option) => ({ value: option.type, label: option.label }))} /></Field>
            <p className={styles.inspectorHint}>{questionTypeRegistry[selectedQuestion.type].description}</p>
            <div className={styles.fieldGrid}><Field label="Điểm"><NumberInput min="0.5" step="0.5" value={selectedQuestion.points} onValueChange={(value) => updateQuestion(selectedSection.id, selectedQuestion.id, { points: Number(value) })} /></Field><Field label="Độ khó"><DropdownSelect className="dropdown-field" ariaLabel="Độ khó" value={selectedQuestion.difficulty} onChange={(value) => updateQuestion(selectedSection.id, selectedQuestion.id, { difficulty: value as BuilderQuestion["difficulty"] })} options={[{ value: "EASY", label: "Dễ" }, { value: "AVERAGE", label: "Trung bình" }, { value: "CHALLENGING", label: "Khó" }]} /></Field></div>
            </InspectorGroup>
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "choices" || questionTypeRegistry[selectedQuestion.type].configurationKind === "media-choices" ? <div className={styles.inspectorAnswer}><h3>Phương án và đáp án đúng</h3><p>Nội dung phương án cũng được hiển thị trong tài liệu ở giữa.</p>{selectedQuestion.type === "MULTIPLE_SELECT" && <small>Có thể chọn nhiều đáp án đúng.</small>}<ChoiceEditor question={selectedQuestion} onChange={(answerConfiguration) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration })} /></div> : null}
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "boolean" && <Field label="Đáp án đúng"><DropdownSelect className="dropdown-field" ariaLabel="Đáp án đúng" value={String(selectedQuestion.answerConfiguration.correctBoolean ?? true)} onChange={(value) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, correctBoolean: value === "true" } })} options={[{ value: "true", label: "Đúng" }, { value: "false", label: "Sai" }]} /></Field>}
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "fill" && <Field label="Đáp án chấp nhận"><Input className="h-9 rounded-md px-2.5 text-xs" value={selectedQuestion.answerConfiguration.acceptedAnswer ?? ""} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, acceptedAnswer: event.target.value } })} /></Field>}
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "short" && <Field label="Đáp án tham khảo"><Textarea className="min-h-16 rounded-md px-2.5 py-2 text-xs" rows={3} value={selectedQuestion.answerConfiguration.expectedAnswer ?? ""} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, expectedAnswer: event.target.value } })} /></Field>}
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "essay" && <Field label="Rubric chấm điểm"><Textarea className="min-h-20 rounded-md px-2.5 py-2 text-xs" rows={4} value={selectedQuestion.answerConfiguration.rubric ?? ""} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, rubric: event.target.value } })} placeholder="Nêu tiêu chí, mô tả mức điểm…" /></Field>}
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "matching" && <Field label="Cặp đáp án"><div className={styles.pairEditor}>{(selectedQuestion.answerConfiguration.matchingPairs ?? []).map((pair) => <div key={pair.id}><Input className="h-8 rounded-md px-2 text-[9px]" aria-label="Vế trái" value={pair.left} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, matchingPairs: selectedQuestion.answerConfiguration.matchingPairs?.map((item) => item.id === pair.id ? { ...item, left: event.target.value } : item) } })} /><ArrowDown size={12} /><Input className="h-8 rounded-md px-2 text-[9px]" aria-label="Vế phải" value={pair.right} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, matchingPairs: selectedQuestion.answerConfiguration.matchingPairs?.map((item) => item.id === pair.id ? { ...item, right: event.target.value } : item) } })} /></div>)}<button type="button" className={styles.addInline} onClick={() => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, matchingPairs: [...(selectedQuestion.answerConfiguration.matchingPairs ?? []), { id: `pair-${Date.now()}`, left: "", right: "" }] } })}><Plus size={13} />Thêm cặp</button></div></Field>}
            {questionTypeRegistry[selectedQuestion.type].configurationKind === "media-choices" && <Field label="Đường dẫn audio"><Input className="h-9 rounded-md px-2.5 text-xs" type="url" value={selectedQuestion.answerConfiguration.mediaUrl ?? ""} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { answerConfiguration: { ...selectedQuestion.answerConfiguration, mediaUrl: event.target.value } })} placeholder="https://…" /></Field>}
            <InspectorGroup title="Giải thích"><Field label="Giải thích đáp án"><Textarea className="min-h-20 rounded-md px-2.5 py-2 text-xs" rows={4} value={selectedQuestion.explanation} onChange={(event) => updateQuestion(selectedSection.id, selectedQuestion.id, { explanation: event.target.value })} placeholder="Giải thích cho người chấm hoặc người học…" /></Field></InspectorGroup>
            <div className={`${styles.questionValidation} ${questionErrors.get(selectedQuestion.id)?.length ? styles.questionValidationInvalid : styles.questionValidationValid}`}>
              {questionErrors.get(selectedQuestion.id)?.length ? <><AlertCircle size={14} /><div><b>Câu hỏi cần hoàn thiện</b><ul>{questionErrors.get(selectedQuestion.id)?.map((message) => <li key={message}>{message}</li>)}</ul></div></> : <><CheckCircle2 size={14} /><div><b>Câu hỏi đã đủ thông tin</b><small>Prompt, điểm và cấu hình đáp án hợp lệ.</small></div></>}
            </div>
            <div className={styles.localOnlyNote}><Info size={13} /><span>Câu hỏi nháp tự lưu trên thiết bị này. API hiện tại chỉ lưu Part và Section của template.</span></div>
          </>}
        </div>
      </aside> : <button className={styles.reopenPanel} type="button" title="Mở thuộc tính" onClick={() => setRightCollapsed(false)}><PanelRightOpen size={15} /><span>Thuộc tính</span></button>}
    </main>
    {pendingStructureDelete && <ConfirmDeleteDialog
      title={pendingStructureDelete.kind === "part" ? "Xóa Part?" : "Xóa Section?"}
      subject={pendingStructureDelete.kind === "part" ? `Part ${pendingStructureDelete.part.partNo} · ${pendingStructureDelete.part.title}` : `${pendingStructureDelete.section.code} · ${pendingStructureDelete.section.title}`}
      detail={pendingStructureDelete.kind === "part" ? `${pendingStructureDelete.part.sections.length} Section · ${pendingStructureDelete.part.sections.reduce((sum, section) => sum + safeQuestionCount(section.questionCount), 0)} câu hỏi theo cấu hình` : `Part ${pendingStructureDelete.part.partNo} · ${pendingStructureDelete.part.title}`}
      description={pendingStructureDelete.kind === "part" ? "Bạn sắp xóa Part này khỏi template." : "Bạn sắp xóa Section này khỏi template."}
      warning={pendingStructureDelete.kind === "part" ? "Các Section và câu hỏi nháp thuộc Part này cũng sẽ bị xóa." : "Cấu trúc liên kết trong các bộ đề đang dùng template này sẽ bị ảnh hưởng."}
      confirmLabel={pendingStructureDelete.kind === "part" ? "Xóa Part" : "Xóa Section"}
      busy={deletingStructure}
      onCancel={() => setPendingStructureDelete(null)}
      onConfirm={() => void confirmStructureDelete()}
    />}
    {inlineEdit && template && !readOnly && <InlineEditPopover
      anchorSelector={`[data-editor-id="exam-document-${templateId}"] [data-entity-type="${inlineEdit.entityType}"][data-entity-id="${CSS.escape(inlineEdit.entityId)}"] [data-edit-field="${inlineEdit.field}"]`}
      title={inlineTitles[inlineEdit.group || inlineEdit.field] ?? "Chỉnh sửa"}
      error={error}
      onClose={closeInlineEdit}
    >{inlineEdit && template && <InlineEditFields
      edit={inlineEdit}
      template={template}
      part={inlinePart}
      section={inlineSection}
      sectionPart={inlineSectionPart}
      formats={allowedQuestionTypes}
      onUpdateTemplate={updateTemplate}
      onUpdatePart={updatePart}
      onUpdateSection={updateSection}
    />}</InlineEditPopover>}
    {preview && <Preview document={buildTemplateSnapshot(template, sectionContent)} formats={allowedQuestionTypes} onClose={() => setPreview(false)} />}
  </div>;
}
