// Copyright (C) 2026 Ezequiel Martino
// SPDX-License-Identifier: AGPL-3.0-only
'use server';
import { authenticatedFetch } from "./api";
import { API_BASE_URL } from "./config";
import { parseResponse } from "./http";

export async function getNoteThemePreference(): Promise<string | null> {
  const response = await authenticatedFetch(`${API_BASE_URL}/user/preferences`);
  const data = await parseResponse<{ noteTheme: string | null }>(response);
  return data.noteTheme ?? null;
}

export async function setNoteThemePreference(noteTheme: string): Promise<{ error: string | null }> {
  const response = await authenticatedFetch(`${API_BASE_URL}/user/preferences`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ noteTheme }),
  });
  if (!response.ok) {
    return { error: `Request failed with status ${response.status}` };
  }
  return { error: null };
}
