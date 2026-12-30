import { create } from "zustand";
import {
  blank,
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

export type Page =
  | { kind: "settings" | "restart" }
  | { kind: "options"; project: Project; fromList?: boolean }
  | { kind: "edit" | "delete"; project: Project }
  | { kind: "models"; first?: boolean }
  | { kind: "languages"; index?: number };
type State = {
  prefs: Preferences;
  projects: Project[];
  current: Project;
  installed: string[];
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
  installed: [],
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
export function select(current: Project) {
  if (busy()) return;
  set({ current, sheet: false, query: "" });
  close();
}
export function update(project: Project) {
  const { projects, current } = get();
  const next = projects.some((p) => p.id === project.id)
    ? projects.map((p) => (p.id === project.id ? project : p))
    : [project, ...projects];
  set({
    projects: next,
    current: current.id === project.id ? project : current,
  });
  db.saveProjects(next).catch(failed);
}
export async function remove(project: Project) {
  const projects = get().projects.filter((p) => p.id !== project.id);
  await db.removeProject(projects, project.id);
  set({ projects });
  if (project.id === get().current.id) select(projects[0] ?? newProject());
  else close();
}
export function toggleSidebar() {
  if (mobile.matches) set((s) => ({ sheet: !s.sheet }));
  else set((s) => ({ collapsed: !s.collapsed }));
}
export async function boot() {
  try {
    const [prefs, saved, keys] = await Promise.all([
      db.loadPreferences(),
      db.loadProjects(),
      db.keys(),
    ]);
    const installed = MODELS.map((m) => m.file).filter((name) =>
      keys.includes(name),
    );
    const projects = saved ?? (window.resources ? samples() : []);
    set({ prefs: prefs ?? defaults, projects, installed });
    set({ current: projects[0] ?? newProject() });
    if (!window.resources && !prefs && !installed.length) {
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
