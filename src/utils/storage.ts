import type { DubProject, UiLanguage } from "../types/dubbing";

const PROJECTS_KEY = "zinexo_dub_projects_v1";
const UI_LANG_KEY = "zinexo_dub_ui_lang_v1";

export function loadSavedProjects(): DubProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DubProject[]) : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: DubProject[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects.slice(0, 12)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadUiLanguage(): UiLanguage {
  try {
    const saved = localStorage.getItem(UI_LANG_KEY);
    if (saved === "fa" || saved === "en") return saved;
  } catch {
    // Ignore
  }
  return "en";
}

export function saveUiLanguage(lang: UiLanguage): void {
  try {
    localStorage.setItem(UI_LANG_KEY, lang);
  } catch {
    // Ignore
  }
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
