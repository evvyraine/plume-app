import { useEffect, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  boot,
  flushProjectSaves,
  get,
  syncTranslationProject,
  useApp,
} from "./store";
import { Navigation, Sidebar } from "./components/Sidebar";
import { Workspace } from "./components/Workspace";
import { Translator } from "./components/Translator";
import { Dialog, Toast } from "./components/Dialogs";
import { useTranslate } from "./translate/engine";
import "./styles/index.css";

function TranslationSync() {
  const activeId = useApp((s) => s.activeTranslateId);
  const src = useApp((s) => s.prefs.translateSrc || "en");
  const tgt = useApp((s) => s.prefs.translateTgt || "ru");
  const input = useTranslate((s) => s.input);
  const output = useTranslate((s) => s.output);
  const formality = useTranslate((s) => s.formality);
  const speaker = useTranslate((s) => s.speaker);
  const listener = useTranslate((s) => s.listener);
  const variant = useTranslate((s) => s.variant);
  useEffect(() => {
    if (!activeId) return;
    const project = get().projects.find(
      (p) => p.id === activeId && p.kind === "translation",
    );
    if (!project) return;
    syncTranslationProject(project, {
      text: input,
      translation: output,
      src,
      tgt,
      formality,
      speaker,
      listener,
      variant,
    });
  }, [
    activeId,
    src,
    tgt,
    input,
    output,
    formality,
    speaker,
    listener,
    variant,
  ]);
  return null;
}
function App() {
  const { locale, tone } = useApp((s) => s.prefs),
    mode = useApp((s) => s.mode),
    page = useApp((s) => s.pages.at(-1)),
    sheet = useApp((s) => s.sheet),
    collapsed = useApp((s) => s.collapsed);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.style.setProperty("--tone", tone);
    document.body.classList.toggle("sheet", sheet);
    document.body.classList.toggle("collapsed", collapsed);
    document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content =
      getComputedStyle(document.body).backgroundColor;
  }, [locale, tone, sheet, collapsed]);
  return (
    <>
      <TranslationSync />
      <Navigation />
      <Sidebar />
      {mode === "translate" ? <Translator /> : <Workspace />}
      {page ? <Dialog page={page} /> : <Toast />}
    </>
  );
}
window.addEventListener("pagehide", flushProjectSaves);
window.addEventListener("beforeunload", (e) => {
  flushProjectSaves();
  if (get().session) {
    e.preventDefault();
    e.returnValue = true;
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushProjectSaves();
});
boot().then(() => {
  createRoot(document.getElementById("root")!).render(<App />);
  if (
    import.meta.env.PROD &&
    !window.resources &&
    "serviceWorker" in navigator &&
    location.protocol !== "file:"
  )
    navigator.serviceWorker.register("./sw.js").catch(console.warn);
});
