import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useApp, useTr, update, open, notify, tr, get } from "../store";
import { mobile, clock, type Project } from "../domain";
import { start } from "../audio/Session";
import { Button } from "./Button";
import { Studio } from "./Studio";

const subscribe = (fn: () => void) => {
  mobile.addEventListener("change", fn);
  return () => mobile.removeEventListener("change", fn);
};
function Heading({ project, active }: { project: Project; active: boolean }) {
  const t = useTr(),
    locale = useApp((s) => s.prefs.locale);
  const phone = useSyncExternalStore(subscribe, () => mobile.matches);
  const editable = !active && !phone;
  const [editing, setEditing] = useState(false);
  const date = new Date(project.date);
  const meta =
    date.toLocaleDateString(locale, { day: "numeric", month: "long" }) +
    " • " +
    date.toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }) +
    (project.duration ? " • " + clock(project.duration) : "");
  const label = t("Переименовать", "Rename");
  return (
    <div id="heading">
      <h1
        tabIndex={editable ? 0 : -1}
        title={editable ? label : undefined}
        onClick={() => editable && setEditing(true)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && editable && e.key === "Enter")
            setEditing(true);
        }}
      >
        {editable && editing ? (
          <input
            autoFocus
            maxLength={100}
            aria-label={label}
            defaultValue={project.title}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") e.currentTarget.value = project.title;
              if (["Enter", "Escape"].includes(e.key))
                e.currentTarget.parentElement?.focus();
            }}
            onBlur={(e) => {
              const title = e.target.value.trim();
              setEditing(false);
              if (title && title !== project.title)
                update({ ...project, title });
            }}
          />
        ) : (
          project.title
        )}
      </h1>
      <small>{meta}</small>
    </div>
  );
}
function Header({ project, active }: { project: Project; active: boolean }) {
  const t = useTr(),
    file = useRef<HTMLInputElement>(null);
  return (
    <header className="row">
      <Heading key={project.id} project={project} active={active} />
      <Button
        id="upload"
        disabled={active}
        className="pill"
        icon="upload-cloud-2"
        label={t("Импорт", "Import")}
        visible
        onClick={() =>
          get().installed.length
            ? file.current?.click()
            : open({ kind: "models", first: true })
        }
      />
      <Button
        id="more"
        disabled={active}
        icon="more"
        label={t("Действия", "Actions")}
        onClick={() => open({ kind: "options", project })}
      />
      <input
        type="file"
        id="file"
        ref={file}
        accept="audio/*,video/*"
        hidden
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) start(selected);
          e.target.value = "";
        }}
      />
    </header>
  );
}
async function copy(article: HTMLElement, text: string) {
  if (!text) return notify(tr("Пока нет текста", "No text yet"));
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(article);
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const copied = document.execCommand("copy");
    selection.removeAllRanges();
    if (!copied) return;
  }
  notify(tr("Текст скопирован", "Copied"));
}
function fade(el: HTMLElement) {
  el.parentElement!.style.setProperty(
    "--top",
    el.scrollTop > 4 ? "38px" : "0px",
  );
  el.parentElement!.style.setProperty(
    "--bottom",
    el.scrollHeight - el.scrollTop - el.clientHeight > 4 ? "68px" : "0px",
  );
}
function Transcript({
  project,
  active,
}: {
  project: Project;
  active: boolean;
}) {
  const t = useTr(),
    ref = useRef<HTMLElement>(null),
    follow = useRef(true);
  const { text } = project;
  const previous = useRef("");
  let split = 0;
  if (active)
    while (split < text.length && text[split] === previous.current[split])
      split++;
  useLayoutEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => fade(el));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    previous.current = text;
    const el = ref.current!;
    if (!active) el.scrollTop = 0;
    else if (follow.current) el.scrollTop = el.scrollHeight;
    fade(el);
  }, [text, active]);
  const empty = active
    ? t("Слушаю…", "Listening…")
    : project.audio
      ? t("Речь не обнаружена", "No speech detected")
      : t(
          "Начните запись или импортируйте аудиофайл.",
          "Start recording or import an audio file.",
        );
  return (
    <section id="paper" className="flex flex-col min-h-0 flex-1">
      <div id="tools" className="row">
        <span>{t("Расшифровка", "Transcript")}</span>
        {!active && (
          <Button
            action="edit"
            icon="edit-2"
            label={t("Редактировать", "Edit")}
            onClick={() => open({ kind: "edit", project })}
          />
        )}
        <Button
          action="copy"
          icon="file-copy"
          label={t("Скопировать", "Copy")}
          onClick={() => copy(ref.current!, text)}
        />
      </div>
      <div id="fade" className="flex min-h-0 flex-1">
        <article
          ref={ref}
          tabIndex={0}
          dir="auto"
          className="reveal"
          data-empty={empty}
          onScroll={(e) => {
            const el = e.currentTarget;
            follow.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            fade(el);
          }}
        >
          {text &&
            (active ? (
              <>
                {text.slice(0, split)}
                <span className="fresh" key={text}>
                  {text.slice(split)}
                </span>
              </>
            ) : (
              text.split(/\n\n/).map((p, i) => <p key={i}>{p}</p>)
            ))}
        </article>
      </div>
    </section>
  );
}
export function Workspace() {
  const project = useApp((s) => s.current),
    active = useApp((s) => !!s.session);
  return (
    <main
      key={project.id}
      className="page-open flex flex-col flex-1 min-w-0 max-w-[1210px] mx-auto my-auto h-full gap-[18px]"
    >
      <Header project={project} active={active} />
      <Transcript key={project.id} project={project} active={active} />
      <Studio />
    </main>
  );
}
