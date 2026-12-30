import { create } from "zustand";
import {
  blank,
  blankTranslation,
  defaults,
  translate,
  mobile,
  type Preferences,
  type Project,
} from "./domain";
import * as db from "./storage";
import { MODELS } from "./catalog";
import { samples } from "./samples";
import type { Session, Phase } from "./audio/Session";
import {
  refreshInstalledPacks,
  cancelTranslateDownload,
  useTranslate,
} from "./translate/engine";

export type Mode = "transcribe" | "translate";
export type Page =
  | { kind: "settings" | "restart" | "tt-models" | "translate-options" }
  | { kind: "options"; project: Project; fromList?: boolean }
  | { kind: "edit" | "delete"; project: Project }
  | { kind: "models"; first?: boolean }
  | { kind: "languages"; index?: number };
type State = {
  prefs: Preferences;
  projects: Project[];
  current: Project;
  activeTranslateId: string | null;
  installed: string[];
  mode: Mode;
  sheet: boolean;
  collapsed: boolean;
  query: string;
  pages: Page[];
  closing: boolean;
  toast: string;
  session: Session | null;
  phase?: Phase;
  seconds: number;
  progress: number;
};
export const useApp = create<State>(() => ({
  prefs: defaults,
  projects: [],
  current: blank(""),
  activeTranslateId: null,
  installed: [],
  mode: "transcribe",
  sheet: false,
  collapsed: false,
  query: "",
  pages: [],
  closing: false,
  toast: "",
  session: null,
  seconds: 0,
  progress: 0,
}));
export const { getState: get, setState: set } = useApp;
export const useTr = () => translate(useApp((s) => s.prefs.locale));
export const tr = (ru: string, en: string) =>
  translate(get().prefs.locale)(ru, en);
let timer: number;
export function notify(toast: string) {
  set({ toast });
  clearTimeout(timer);
  timer = window.setTimeout(() => set({ toast: "" }), 3500);
}
export function failed(error: unknown) {
  console.error(error);
  notify(tr("Не удалось выполнить действие", "Action failed"));
}
export function busy() {
  if (!get().session) return false;
  notify(
    tr(
      "Сначала завершите запись или импорт",
      "Finish the current session first",
    ),
  );
  return true;
}
export function preferences(changes: Partial<Preferences>) {
  const prefs = { ...get().prefs, ...changes };
  set({ prefs });
  db.savePreferences(prefs).catch(failed);
}
export function open(page: Page) {
  if (!busy()) set({ pages: [page], closing: false });
}
export function push(page: Page) {
  set((s) => ({ pages: [...s.pages, page] }));
}
export function back() {
  set((s) => ({ pages: s.pages.slice(0, -1) }));
}
export function close() {
  if (get().pages.length) set({ closing: true });
}
export function languages(index?: number) {
  const page: Page = get().installed.length
    ? { kind: "languages", index }
    : { kind: "models", first: true };
  if (get().pages.length) push(page);
  else open(page);
}
export function selectLanguage(selected: number, spoken: string) {
  preferences({ selected, spoken });
  const root = get().pages[0];
  if (root.kind === "settings" || root.kind === "restart") open(root);
  else close();
}
export const newProject = () => blank(tr("Новая запись", "New recording"));
const DEFAULT_TRANSLATION_TITLES = ["Новый перевод", "New translation"];
export function translationTitle(text: string) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return tr("Новый перевод", "New translation");
  return clean.length > 52 ? clean.slice(0, 52).trimEnd() + "…" : clean;
}
function isDefaultTranslationTitle(title: string) {
  return !title.trim() || DEFAULT_TRANSLATION_TITLES.includes(title);
}
function loadTranslationState(project: Project) {
  cancelTranslateDownload();
  useTranslate.setState({
    input: project.text ?? "",
    output: project.translation ?? "",
    status: "",
    error: "",
    busy: false,
    download: null,
    formality: project.formality ?? 0,
    speaker: project.speaker ?? 0,
    listener: project.listener ?? 0,
    variant: project.variant ?? 0,
    steps: 0,
    ms: 0,
    firstMs: 0,
  });
}
export function select(project: Project) {
  if (busy()) return;
  const state = get();
  if (project.kind === "translation") {
    const src = project.src || state.prefs.translateSrc || "en";
    const tgt = project.tgt || state.prefs.translateTgt || "ru";
    const changed = state.activeTranslateId !== project.id;
    preferences({
      mode: "translate",
      activeTranslate: project.id,
      translateSrc: src,
      translateTgt: tgt,
    });
    if (changed) loadTranslationState({ ...project, src, tgt });
    set({
      mode: "translate",
      activeTranslateId: project.id,
      sheet: false,
      query: "",
    });
  } else {
    preferences({ mode: "transcribe", current: project.id });
    set({
      current: project,
      mode: "transcribe",
      sheet: false,
      query: "",
    });
  }
  close();
}
export function translateDraft(text: string) {
  if (busy()) return;
  cancelTranslateDownload();
  useTranslate.setState({
    input: text,
    output: "",
    status: "",
    error: "",
    busy: false,
    download: null,
    steps: 0,
    ms: 0,
    firstMs: 0,
  });
  preferences({ mode: "translate", activeTranslate: undefined });
  set({ mode: "translate", activeTranslateId: null, sheet: false, query: "" });
  close();
}
export function createProject() {
  if (busy()) return;
  const state = get();
  if (state.mode !== "translate") {
    select(newProject());
    return;
  }
  const active = state.activeTranslateId
    ? state.projects.find(
        (p) => p.id === state.activeTranslateId && p.kind === "translation",
      )
    : undefined;
  const translateState = useTranslate.getState();
  const src = state.prefs.translateSrc || active?.src || "en";
  const tgt = state.prefs.translateTgt || active?.tgt || "ru";
  const seed = active ? null : translateState;
  const project = blankTranslation(
    translationTitle(seed?.input ?? ""),
    src,
    tgt,
    seed?.input ?? "",
    seed?.output ?? "",
  );
  if (seed) {
    project.formality = seed.formality;
    project.speaker = seed.speaker;
    project.listener = seed.listener;
    project.variant = seed.variant;
  }
  const projects = [project, ...state.projects];
  set({
    projects,
    mode: "translate",
    activeTranslateId: project.id,
    sheet: false,
    query: "",
  });
  saveProjectsNow();
  preferences({
    mode: "translate",
    activeTranslate: project.id,
    translateSrc: src,
    translateTgt: tgt,
  });
  loadTranslationState(project);
  close();
}
let projectSaveTimer: number | undefined;
function saveProjectsNow() {
  clearTimeout(projectSaveTimer);
  projectSaveTimer = undefined;
  db.saveProjects(get().projects).catch(failed);
}
function saveProjectsSoon() {
  clearTimeout(projectSaveTimer);
  projectSaveTimer = window.setTimeout(() => {
    projectSaveTimer = undefined;
    db.saveProjects(get().projects).catch(failed);
  }, 300);
}
export function flushProjectSaves() {
  if (projectSaveTimer !== undefined) saveProjectsNow();
}
export function update(project: Project) {
  const state = get();
  const next = state.projects.some((p) => p.id === project.id)
    ? state.projects.map((p) => (p.id === project.id ? project : p))
    : [project, ...state.projects];
  set({
    projects: next,
    current: state.current.id === project.id ? project : state.current,
  });
  if (project.kind === "translation" && state.activeTranslateId === project.id) {
    const src = project.src || state.prefs.translateSrc || "en";
    const tgt = project.tgt || state.prefs.translateTgt || "ru";
    preferences({ translateSrc: src, translateTgt: tgt });
    loadTranslationState({ ...project, src, tgt });
  }
  saveProjectsNow();
}
export function patchProject(project: Project, soon = false) {
  const state = get();
  if (!state.projects.some((p) => p.id === project.id)) return;
  const next = state.projects.map((p) => (p.id === project.id ? project : p));
  set({
    projects: next,
    current: state.current.id === project.id ? project : state.current,
  });
  if (soon) saveProjectsSoon();
  else saveProjectsNow();
}
export function syncTranslationProject(
  project: Project,
  fields: Pick<
    Project,
    | "text"
    | "translation"
    | "src"
    | "tgt"
    | "formality"
    | "speaker"
    | "listener"
    | "variant"
  >,
) {
  const title =
    isDefaultTranslationTitle(project.title) && fields.text.trim()
      ? translationTitle(fields.text)
      : project.title;
  const sameTranslation = (project.translation ?? "") === (fields.translation ?? "");
  const sameOptions =
    project.src === fields.src &&
    project.tgt === fields.tgt &&
    (project.formality ?? 0) === (fields.formality ?? 0) &&
    (project.speaker ?? 0) === (fields.speaker ?? 0) &&
    (project.listener ?? 0) === (fields.listener ?? 0) &&
    (project.variant ?? 0) === (fields.variant ?? 0);
  if (
    project.title === title &&
    project.text === fields.text &&
    sameTranslation &&
    sameOptions
  )
    return;
  // Only typing is debounced; a finished translation and option changes are saved at once.
  const soon = !sameTranslation || !sameOptions ? false : true;
  patchProject({ ...project, ...fields, title }, soon);
}
export async function remove(project: Project) {
  const state = get();
  const projects = state.projects.filter((p) => p.id !== project.id);
  clearTimeout(projectSaveTimer);
  projectSaveTimer = undefined;
  await db.removeProject(projects, project.id);
  const activeTranslateId =
    state.activeTranslateId === project.id ? null : state.activeTranslateId;
  set({ projects, activeTranslateId });
  if (project.id === state.current.id) {
    const next = projects.find((p) => p.kind !== "translation") ?? newProject();
    if (state.mode === "translate") {
      preferences({ current: next.id });
      set({ current: next });
      close();
    } else {
      select(next);
    }
  } else {
    if (project.id === state.activeTranslateId) {
      preferences({ activeTranslate: undefined });
      loadTranslationState(
        blankTranslation(
          "",
          state.prefs.translateSrc || "en",
          state.prefs.translateTgt || "ru",
        ),
      );
    }
    close();
  }
}
export function toggleSidebar() {
  if (mobile.matches) set((s) => ({ sheet: !s.sheet }));
  else set((s) => ({ collapsed: !s.collapsed }));
}
export async function boot() {
  try {
    const [rawPrefs, saved, keys] = await Promise.all([
      db.loadPreferences(),
      db.loadProjects(),
      db.keys(),
    ]);
    const installed = MODELS.map((m) => m.file).filter((name) =>
      keys.includes(name),
    );
    const projects = saved ?? (window.resources ? samples() : []);
    const prefs: Preferences = { ...defaults, ...(rawPrefs ?? {}) };
    const transcripts = projects.filter((p) => p.kind !== "translation");
    const current =
      transcripts.find((p) => p.id === prefs.current) ??
      transcripts[0] ??
      newProject();
    const activeProject = prefs.activeTranslate
      ? projects.find(
          (p) => p.id === prefs.activeTranslate && p.kind === "translation",
        )
      : undefined;
    const activeTranslateId = activeProject?.id ?? null;
    const mode: Mode = prefs.mode === "translate" ? "translate" : "transcribe";
    prefs.current = current.id;
    prefs.activeTranslate = activeTranslateId ?? undefined;
    set({ prefs, projects, installed, current, mode, activeTranslateId });
    if (activeProject) loadTranslationState(activeProject);
    refreshInstalledPacks();
    if (!window.resources && !rawPrefs && !installed.length) {
      open({ kind: "models", first: true });
      preferences({});
    }
  } catch (error) {
    console.error(error);
    const projects = samples();
    set({ projects, current: projects[0] });
    notify(tr("Локальное хранилище недоступно", "Local storage unavailable"));
  }
}
