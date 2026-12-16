"use client";

import { Plus, Trash2 } from "lucide-react";
import DropdownSelect from "@/components/DropdownSelect";
import type { QuestionAuthoringField } from "@/lib/question-engine";

type Props = { fields: QuestionAuthoringField[]; value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void; level?: number };

export function defaultAuthoringData(fields: QuestionAuthoringField[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.key, field.defaultValue ?? (field.type === "BOOLEAN" ? false : field.type === "GROUP" ? defaultAuthoringData(field.children ?? []) : field.type === "REPEATABLE_GROUP" ? [] : "")]));
}

function shown(field: QuestionAuthoringField, values: Record<string, unknown>) {
  return (field.displayConditions ?? []).every((condition) => condition.notEquals !== undefined ? values[condition.field] !== condition.notEquals : condition.equals === undefined || values[condition.field] === condition.equals);
}

export default function DynamicAuthoringFields({ fields, value, onChange, level = 0 }: Props) {
  const set = (key: string, next: unknown) => onChange({ ...value, [key]: next });
  return <div className={level ? "dynamic-field-children" : "dynamic-authoring-fields"}>
    {[...fields].sort((a, b) => a.displayOrder - b.displayOrder).filter((field) => shown(field, value)).map((field) => {
      const current = value[field.key];
      if (field.type === "GROUP") return <fieldset className="dynamic-field-group" key={field.key}><legend>{field.label}{field.required ? " *" : ""}</legend>{field.description && <small>{field.description}</small>}<DynamicAuthoringFields fields={field.children ?? []} value={current && typeof current === "object" && !Array.isArray(current) ? current as Record<string, unknown> : defaultAuthoringData(field.children ?? [])} onChange={(next) => set(field.key, next)} level={level + 1} /></fieldset>;
      if (field.type === "REPEATABLE_GROUP") {
        const rows = Array.isArray(current) ? current as Array<Record<string, unknown>> : [];
        const min = Number(field.validation?.minItems ?? 0); const max = Number(field.validation?.maxItems ?? 50);
        return <fieldset className="dynamic-field-group" key={field.key}><legend>{field.label}{field.required ? " *" : ""}</legend>{field.description && <small>{field.description}</small>}{rows.map((row, index) => <div className="dynamic-repeat-row" key={`${field.key}-${index}`}><div><b>{field.label} {index + 1}</b><DynamicAuthoringFields fields={field.children ?? []} value={row} onChange={(next) => set(field.key, rows.map((item, position) => position === index ? next : item))} level={level + 1} /></div><button type="button" className="icon-button" aria-label={`Xóa ${field.label} ${index + 1}`} disabled={rows.length <= min} onClick={() => set(field.key, rows.filter((_, position) => position !== index))}><Trash2 size={15} /></button></div>)}<button type="button" className="secondary-button dynamic-add-row" disabled={rows.length >= max} onClick={() => set(field.key, [...rows, defaultAuthoringData(field.children ?? [])])}><Plus size={14} /> Thêm mục</button><small>{min > 0 ? `Tối thiểu ${min}` : ""}{min > 0 ? " · " : ""}Tối đa {max} mục</small></fieldset>;
      }
      const currentValue = typeof current === "string" || typeof current === "number" ? String(current) : "";
      const common = { required: field.required, placeholder: field.description ?? field.label, value: currentValue, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(field.key, field.type === "NUMBER" ? (event.target.value === "" ? "" : Number(event.target.value)) : event.target.value) };
      return <label className="dynamic-field" key={field.key}>{field.label}{field.required ? " *" : ""}{field.type === "TEXTAREA" || field.type === "RICH_TEXT" ? <textarea {...common} rows={field.type === "RICH_TEXT" ? 5 : 3} /> : field.type === "SELECT" ? <DropdownSelect value={currentValue} onChange={(next) => set(field.key, next)} options={[{ value: "", label: "Chọn…" }, ...(field.options ?? [])]} ariaLabel={field.label} className="dropdown-field" /> : field.type === "BOOLEAN" ? <span className="dynamic-checkbox"><input type="checkbox" checked={Boolean(current)} onChange={(event) => set(field.key, event.target.checked)} /> Có</span> : <input {...common} type={field.type === "NUMBER" ? "number" : "text"} min={typeof field.validation?.min === "number" ? field.validation.min : undefined} max={typeof field.validation?.max === "number" ? field.validation.max : undefined} placeholder={field.type === "IMAGE" || field.type === "AUDIO" || field.type === "VIDEO" ? "Dán URL hoặc chọn từ thư viện" : common.placeholder} />}{field.description && <small>{field.description}</small>}</label>;
    })}
  </div>;
}
