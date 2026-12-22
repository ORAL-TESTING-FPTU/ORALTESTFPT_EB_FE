"use client";

import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import type { QuestionAuthoringField } from "@/lib/question-engine";

type Props = { fields: QuestionAuthoringField[]; value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void; level?: number };

export function defaultAuthoringData(fields: QuestionAuthoringField[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.key, field.defaultValue ?? (field.type === "BOOLEAN" ? false : field.type === "GROUP" ? defaultAuthoringData(field.children ?? []) : field.type === "REPEATABLE_GROUP" ? [] : "")]));
}

export function isAuthoringFieldVisible(field: QuestionAuthoringField, values: Record<string, unknown>) {
  return (field.displayConditions ?? []).every((condition) => condition.notEquals !== undefined ? values[condition.field] !== condition.notEquals : condition.equals === undefined || values[condition.field] === condition.equals);
}

function placeholderFor(field: QuestionAuthoringField) {
  if (field.type === "IMAGE" || field.type === "AUDIO" || field.type === "VIDEO") return "Dán URL hoặc chọn từ thư viện";
  if (field.type === "NUMBER") return `Nhập ${field.label.toLocaleLowerCase("vi")}`;
  if (field.type === "TEXTAREA" || field.type === "RICH_TEXT") return `Nhập ${field.label.toLocaleLowerCase("vi")}…`;
  return `Nhập ${field.label.toLocaleLowerCase("vi")}`;
}

export default function DynamicAuthoringFields({ fields, value, onChange, level = 0 }: Props) {
  const idPrefix = useId();
  const set = (key: string, next: unknown) => onChange({ ...value, [key]: next });

  return <div className={level ? "dynamic-field-children" : "dynamic-authoring-fields"}>
    {[...fields].sort((a, b) => a.displayOrder - b.displayOrder).filter((field) => isAuthoringFieldVisible(field, value)).map((field) => {
      const current = value[field.key];
      const fieldId = `${idPrefix}-${field.key}`;
      const descriptionId = `${fieldId}-description`;
      const numberStep = field.key === "correctAnswer" || field.key === "tolerance" ? "any" : undefined;

      if (field.type === "GROUP") return <fieldset className="dynamic-field-group" key={field.key} aria-describedby={field.description ? descriptionId : undefined}>
        <legend>{field.label}{field.required ? " *" : ""}</legend>
        {field.description && <small id={descriptionId}>{field.description}</small>}
        <DynamicAuthoringFields fields={field.children ?? []} value={current && typeof current === "object" && !Array.isArray(current) ? current as Record<string, unknown> : defaultAuthoringData(field.children ?? [])} onChange={(next) => set(field.key, next)} level={level + 1} />
      </fieldset>;

      if (field.type === "REPEATABLE_GROUP") {
        const rows = Array.isArray(current) ? current as Array<Record<string, unknown>> : [];
        const min = Number(field.validation?.minItems ?? 0);
        const max = Number(field.validation?.maxItems ?? 50);
        const constraintsId = `${fieldId}-constraints`;

        return <fieldset className="dynamic-field-group" data-field-key={field.key} key={field.key} aria-describedby={[field.description ? descriptionId : null, constraintsId].filter(Boolean).join(" ")}>
          <legend>{field.label}{field.required ? " *" : ""}</legend>
          {field.description && <small id={descriptionId}>{field.description}</small>}
          {rows.map((row, index) => {
            const rowLabel = `${field.label} ${index + 1}`;
            return <div className="dynamic-repeat-row" key={`${field.key}-${index}`} role="group" aria-labelledby={`${fieldId}-row-${index}`}>
              <div>
                <b id={`${fieldId}-row-${index}`}>{rowLabel}</b>
                <DynamicAuthoringFields fields={field.children ?? []} value={row} onChange={(next) => set(field.key, rows.map((item, position) => position === index ? next : item))} level={level + 1} />
              </div>
              <button type="button" className="icon-button" aria-label={`Xóa ${rowLabel}`} title={`Xóa ${rowLabel}`} disabled={rows.length <= min} onClick={() => set(field.key, rows.filter((_, position) => position !== index))}>
                <Trash2 size={15} />
              </button>
            </div>;
          })}
          <button type="button" className="secondary-button dynamic-add-row" aria-label={`Thêm ${field.label}`} disabled={rows.length >= max} onClick={() => set(field.key, [...rows, defaultAuthoringData(field.children ?? [])])}>
            <Plus size={14} /> Thêm {field.label.toLocaleLowerCase("vi")}
          </button>
          <small id={constraintsId} aria-live="polite">{rows.length}/{max} mục{min > 0 ? ` · Tối thiểu ${min} mục` : ""}</small>
        </fieldset>;
      }

      const currentValue = typeof current === "string" || typeof current === "number" ? String(current) : "";
      const common = {
        id: fieldId,
        required: field.required,
        "aria-describedby": field.description ? descriptionId : undefined,
        placeholder: placeholderFor(field),
        value: currentValue,
        onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(field.key, field.type === "NUMBER" ? (event.target.value === "" ? "" : Number(event.target.value)) : event.target.value),
      };

      return <label className="dynamic-field" key={field.key} htmlFor={field.type === "SELECT" ? undefined : fieldId}>
        {field.label}{field.required ? " *" : ""}
        {field.type === "TEXTAREA" || field.type === "RICH_TEXT"
          ? <textarea {...common} rows={field.type === "RICH_TEXT" ? 3 : 2} />
          : field.type === "SELECT"
            ? <DropdownSelect value={currentValue} onChange={(next) => set(field.key, next)} options={[{ value: "", label: `Chọn ${field.label.toLocaleLowerCase("vi")}…` }, ...(field.options ?? [])]} ariaLabel={field.label} className="dropdown-field" />
            : field.type === "BOOLEAN"
              ? <span className="dynamic-checkbox"><input id={fieldId} type="checkbox" checked={Boolean(current)} onChange={(event) => set(field.key, event.target.checked)} aria-describedby={field.description ? descriptionId : undefined} /> Có</span>
              : <input {...common} type={field.type === "NUMBER" ? "number" : "text"} step={field.type === "NUMBER" ? numberStep : undefined} min={typeof field.validation?.min === "number" ? field.validation.min : undefined} max={typeof field.validation?.max === "number" ? field.validation.max : undefined} />}
        {field.description && <small id={descriptionId}>{field.description}</small>}
      </label>;
    })}
  </div>;
}
