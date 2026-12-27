"use client";

import { useState } from "react";

export function useFieldDraft<T>(source: T) {
  const [edit, setEdit] = useState<{ source: T; value: T }>();
  if (edit && edit.source !== source) {
    setEdit(undefined);
  }
  const value = edit ? edit.value : source;
  return [value, (next: T) => setEdit({ source, value: next })] as const;
}
