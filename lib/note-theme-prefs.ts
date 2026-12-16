// Copyright (C) 2026 Ezequiel Martino
// SPDX-License-Identifier: AGPL-3.0-only
'use server';
import { authenticatedFetch } from "./api";
import { API_BASE_URL } from "./config";

export async function setNoteThemePreference(noteTheme: string): Promise<void> {
  const response = await authenticatedFetch(`${API_BASE_URL}/user/preferences`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ noteTheme }),
  });
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  const saved = (await response.json()) as { noteTheme: string | null };
  if (saved.noteTheme !== noteTheme) throw new Error("Note theme was not saved");
}
