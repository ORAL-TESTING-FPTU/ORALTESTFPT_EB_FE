"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  value: number | string | null | undefined;
  onValueChange: (value: string) => void | boolean;
  emptyValueOnBlur?: number | null;
};

const displayValue = (value: Props["value"]) => value === null || value === undefined ? "" : String(value);

/** Keeps an editable text draft so controlled numeric fields can be cleared before re-entry. */
export default function NumberInput({ value, onValueChange, emptyValueOnBlur, onFocus, onBlur, ...props }: Props) {
  const [draft, setDraft] = useState(() => displayValue(value));
  const [previousValue, setPreviousValue] = useState(value);
  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(displayValue(value));
  }

  return <input
    {...props}
    type="number"
    value={draft}
    onFocus={(event) => {
      if (Number(value) === 0 && draft === "0") setDraft("");
      onFocus?.(event);
    }}
    onChange={(event) => {
      const next = event.currentTarget.value;
      setDraft(next);
      if (next !== "" && onValueChange(next) === false) setDraft(displayValue(value));
    }}
    onBlur={(event) => {
      if (draft === "") {
        const emptyValue = emptyValueOnBlur === undefined ? 0 : emptyValueOnBlur;
        const display = displayValue(emptyValue);
        setDraft(display);
        if (onValueChange(display) === false) setDraft(displayValue(value));
      }
      onBlur?.(event);
    }}
  />;
}
