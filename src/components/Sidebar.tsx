import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { mobile, clock, type Project } from "../domain";
import {
  set,
  get,
  open,
  select,
  createProject,
  preferences,
  toggleSidebar,
  useApp,
  useTr,
  busy,
} from "../store";
import { useGesture } from "../useGesture";
import { Button, Icon } from "./Button";
import { ProjectOptions } from "./Dialogs";

export function Navigation() {
  const t = useTr(),
    mode = useApp((s) => s.mode),
    sheet = useApp((s) => s.sheet),
    ref = useRef<HTMLElement>(null);
  useGesture(ref, "open");
  return (
    <nav
      ref={ref}
      className="flex flex-col flex-none items-center bg-tint text-berry w-(--rail) py-[25px] z-1"
    >
      <div id="logo">
        <Icon name="quill-pen" />
      </div>
      <div id="nav" className="flex flex-col mt-[42px] gap-[14px] flex-1">
        <Button
          icon="home-5"
          action="home"
          label={t("Главная", "Home")}
          className={!sheet && mode === "transcribe" ? "on" : ""}
          onClick={() => {
            preferences({ mode: "transcribe" });
            set({ mode: "transcribe", sheet: false });
            document
              .querySelector("article")
              ?.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
        <Button
          icon="translate-2"
          action="translate"
          label={t("Перевод", "Translate")}
          className={!sheet && mode === "translate" ? "on" : ""}
          onClick={() => {
            if (!busy()) {
              preferences({ mode: "translate" });
              set({ mode: "translate", sheet: false });
            }
          }}
        />
        <Button
          icon="inbox-2"
          action="projects"
          label={t("Проекты", "Projects")}
          className={sheet ? "on" : ""}
          onClick={toggleSidebar}
        />
        <Button
          icon="settings-4"
          action="settings"
          label={t("Настройки", "Settings")}
          onClick={() => {
            if (!busy()) {
              set({ sheet: false });
              open({ kind: "settings" });
            }
          }}
        />
      </div>
    </nav>
  );
}
type Menu = { project: Project; x: number; y: number };
function ContextMenu({
  menu,
  dismiss: onClosed,
}: {
  menu: Menu;
  dismiss: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(async () => {
    const el = ref.current;
    if (!el?.matches(":popover-open")) return;
    el.hidePopover();
    await Promise.allSettled(el.getAnimations().map((a) => a.finished));
    if (el.isConnected && !el.matches(":popover-open")) onClosed();
  }, [onClosed]);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showPopover();
    el.style.left =
      Math.max(8, Math.min(menu.x, innerWidth - el.offsetWidth - 8)) + "px";
    el.style.top =
      Math.max(8, Math.min(menu.y, innerHeight - el.offsetHeight - 8)) + "px";
    el.querySelector("button")?.focus({ preventScroll: true });
    // Only a new press outside dismisses the menu, never the initiating mouseup.
    const outside = (e: Event) => {
      if (!el.contains(e.target as Node)) dismiss();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    mobile.addEventListener("change", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
      mobile.removeEventListener("change", dismiss);
    };
  }, [menu, dismiss]);
  return (
    <div
      id="context"
      ref={ref}
      popover="manual"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          dismiss();
      }}
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest("button"))
          dismiss();
      }}
    >
      <ProjectOptions project={menu.project} />
    </div>
  );
}
function ProjectFilter() {
  const t = useTr(),
    filter = useApp((s) => s.prefs.projectFilter ?? "all");
  const options = [
    {
      value: "all" as const,
      label: t("Все", "All"),
      icon: "inbox-2" as const,
    },
    {
      value: "translate" as const,
      label: t("Переводы", "Translations"),
      icon: "translate-2" as const,
    },
    {
      value: "transcribe" as const,
      label: t("Расшифровки", "Transcripts"),
      icon: "file-text" as const,
    },
  ];
  return (
    <div
      id="projectFilter"
      role="radiogroup"
      aria-label={t("Что показывать", "Show")}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={filter === option.value}
          title={option.label}
          onClick={() => preferences({ projectFilter: option.value })}
        >
          <Icon name={option.icon} />
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}
function ProjectList() {
  const t = useTr(),
    projects = useApp((s) => s.projects),
    mode = useApp((s) => s.mode),
    activeTranslateId = useApp((s) => s.activeTranslateId),
    filter = useApp((s) => s.prefs.projectFilter ?? "all"),
    currentId = useApp((s) => s.current.id),
    query = useApp((s) => s.query.toLowerCase());
  const current = mode === "translate" ? activeTranslateId : currentId;
  const [menu, setMenu] = useState<Menu | null>(null);
  const dismiss = useCallback(() => setMenu(null), []);
  const list = useRef<HTMLDivElement>(null),
    held = useRef(false),
    press = useRef<{ timer: number; x: number; y: number } | null>(null);
  function cancel() {
    clearTimeout(press.current?.timer);
    press.current = null;
  }
  function options(project: Project, x: number, y: number) {
    if (get().session || get().pages.length) return;
    if (mobile.matches) open({ kind: "options", project, fromList: true });
    else setMenu({ project, x, y });
  }
  function begin(e: PointerEvent, project: Project) {
    cancel();
    held.current = false;
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    const { clientX: x, clientY: y } = e;
    press.current = {
      x,
      y,
      timer: window.setTimeout(() => {
        held.current = true;
        cancel();
        options(project, x, y);
      }, 500),
    };
  }
  useEffect(() => {
    const el = list.current!;
    function end(e: TouchEvent) {
      if (held.current && e.cancelable) e.preventDefault();
      held.current = false;
    }
    el.addEventListener("touchend", end, { passive: false });
    return () => {
      cancel();
      el.removeEventListener("touchend", end);
    };
  }, []);
  const today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const filtered = projects
    .filter((p) => {
      const kind = p.kind === "translation" ? "translate" : "transcribe";
      if (filter !== "all" && filter !== kind) return false;
      return (p.title + " " + p.text + " " + (p.translation ?? ""))
        .toLowerCase()
        .includes(query);
    });
  const emptyLabel =
    filter === "translate"
      ? t("Нет переводов", "No translations")
      : filter === "transcribe"
        ? t("Нет расшифровок", "No transcripts")
        : t("Нет проектов", "No projects");
  let last = "";
  return (
    <>
      <div
        id="list"
        ref={list}
        className="overflow-auto overscroll-contain pb-6 [scrollbar-width:none]"
        onScroll={cancel}
        onPointerCancel={cancel}
        onPointerUp={cancel}
        onPointerMove={(e) => {
          const start = press.current;
          if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8)
            cancel();
        }}
      >
        {!filtered.length && <p className="hint">{emptyLabel}</p>}
        {filtered.map((p) => {
          const d = new Date(p.date).toDateString();
          const group =
            d === today.toDateString()
              ? t("Сегодня", "Today")
              : d === yesterday.toDateString()
                ? t("Вчера", "Yesterday")
                : t("Ранее", "Earlier");
          const first = last !== group;
          last = group;
          return (
            <Fragment key={p.id}>
              {first && (
                <div className="mt-[22px] mx-3 mb-[10px] text-[14px] font-[550] text-sub">
                  {group}
                </div>
              )}
              <button
                className={
                  "item " +
                  (current === p.id ? "current " : "") +
                  (p.kind === "translation" ? "translation" : "")
                }
                data-action={"open:" + p.id}
                onPointerDown={(e) => begin(e, p)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (press.current) held.current = true;
                  cancel();
                  options(p, e.clientX, e.clientY);
                }}
                onClick={() => select(p)}
              >
                <div className="row">
                  <div className="item-title">
                    <Icon
                      name={p.kind === "translation" ? "translate-2" : "file-text"}
                    />
                    <span className="truncate block font-[610] text-[16px] tracking-[-.026em]">
                      {p.title}
                    </span>
                  </div>
                  <small>
                    {p.kind === "translation"
                      ? `${(p.src || "en").toUpperCase()} → ${(p.tgt || "ru").toUpperCase()}`
                      : clock(p.duration || 0)}
                  </small>
                </div>
                <p className="line-clamp-2 text-[14px] leading-[1.46] text-sub wrap-anywhere mt-[6px] mb-0">
                  {((p.kind === "translation" ? p.translation || p.text : p.text) || "")
                    .slice(0, 160) || t("Без текста", "No text")}
                </p>
              </button>
            </Fragment>
          );
        })}
      </div>
      {menu && <ContextMenu menu={menu} dismiss={dismiss} />}
    </>
  );
}
export function Sidebar() {
  const t = useTr(),
    query = useApp((s) => s.query),
    mode = useApp((s) => s.mode),
    sheet = useApp((s) => s.sheet),
    collapsed = useApp((s) => s.collapsed);
  const ref = useRef<HTMLElement>(null);
  const [phone, setPhone] = useState(mobile.matches);
  useGesture(ref, "close");
  useEffect(() => {
    function resize() {
      setPhone(mobile.matches);
      set({ sheet: false });
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !get().pages.length) set({ sheet: false });
    }
    mobile.addEventListener("change", resize);
    document.addEventListener("keydown", escape);
    return () => {
      mobile.removeEventListener("change", resize);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <>
      <div id="shade" onClick={() => set({ sheet: false })} />
      <aside
        ref={ref}
        inert={phone ? !sheet : collapsed}
        className="flex flex-col flex-none bg-paper w-(--side) pt-6 px-[18px]"
      >
        <div id="grip" />
        <div className="row pl-[10px] pr-1" id="sideHead">
          <strong className="text-[28px]">Plume</strong>
          <Button
            icon="add"
            label={
              mode === "translate"
                ? t("Новый перевод", "New translation")
                : t("Новый проект", "New project")
            }
            action="new"
            onClick={() => createProject()}
          />
        </div>
        <label id="search">
          <Icon name="search" />
          <input
            type="search"
            id="filter"
            placeholder={t("Поиск по проектам", "Search projects")}
            value={query}
            onChange={(e) => set({ query: e.target.value })}
          />
        </label>
        <ProjectFilter />
        <ProjectList />
      </aside>
    </>
  );
}
