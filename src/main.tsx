import { useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { boot, get, useApp } from "./store";
import { Navigation, Sidebar } from "./components/Sidebar";
import { Workspace } from "./components/Workspace";
import { Dialog, Toast } from "./components/Dialogs";
import "./styles/index.css";

function App() {
  const { locale, tone } = useApp((s) => s.prefs),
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
      <Navigation />
      <Sidebar />
      <Workspace />
      {page ? <Dialog page={page} /> : <Toast />}
    </>
  );
}
window.addEventListener("beforeunload", (e) => {
  if (get().session) {
    e.preventDefault();
    e.returnValue = true;
  }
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
