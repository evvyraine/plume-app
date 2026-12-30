import { useLayoutEffect, useRef, useState } from "react";
import { isTranslation, type Project } from "../domain";
import {
  useApp,
  useTr,
  get,
  set,
  close,
  back,
  open,
  languages,
  select,
  newProject,
  remove,
  update,
  failed,
  translateDraft,
  type Page,
} from "../store";
import { language } from "../language";
import { start } from "../audio/Session";
import { exportZip } from "../export";
import { Settings, Models, Languages } from "./Settings";
import { TranslateModels, TranslateOptionsFields } from "./Translator";
import { Button, Line } from "./Button";
import { useGesture } from "../useGesture";

export function ProjectOptions({
  project,
  allowNew = false,
}: {
  project: Project;
  allowNew?: boolean;
}) {
  const t = useTr();
  return (
    <>
      <Line
        icon="edit-2"
        label={t("Редактировать", "Edit")}
        onClick={() => open({ kind: "edit", project })}
      />
      {project.text && !isTranslation(project) && (
        <Line
          icon="translate-2"
          label={t("Перевести", "Translate")}
          onClick={() => translateDraft(project.text)}
        />
      )}
      <Line
        icon="download"
        label={t("Экспорт проекта", "Export project")}
        onClick={() => exportZip([project]).catch(failed)}
      />
      {allowNew && (
        <Line
          icon="add"
          label={t("Новый проект", "New project")}
          onClick={() => select(newProject())}
        />
      )}
      <Line
        icon="delete-bin"
        label={t("Удалить", "Delete")}
        onClick={() => open({ kind: "delete", project })}
      />
    </>
  );
}
function Editor({ project }: { project: Project }) {
  const t = useTr(),
    translation = isTranslation(project),
    [title, setTitle] = useState(project.title),
    [text, setText] = useState(project.text),
    [translated, setTranslated] = useState(project.translation ?? "");
  return (
    <div className={translation ? "translation-editor" : undefined}>
      <input
        className="field"
        id="name"
        maxLength={100}
        aria-label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      {translation && (
        <div className="hint tt-editor-label">
          {t("Исходный текст", "Source text")}
        </div>
      )}
      <textarea
        id="text"
        dir="auto"
        aria-label={translation ? t("Исходный текст", "Source text") : "Transcript"}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {translation && (
        <>
          <div className="hint tt-editor-label">
            {t("Перевод", "Translation")}
          </div>
          <textarea
            id="translation"
            dir="auto"
            aria-label={t("Перевод", "Translation")}
            value={translated}
            onChange={(e) => setTranslated(e.target.value)}
          />
        </>
      )}
      <Button
        className="primary"
        action="save"
        label={t("Готово", "Done")}
        visible
        icon="check"
        onClick={() => {
          update({
            ...project,
            title: title.trim() || project.title,
            text: text.trim(),
            ...(translation ? { translation: translated.trim() } : {}),
          });
          close();
        }}
      />
    </div>
  );
}
function useContent(page: Page) {
  const t = useTr(),
    prefs = useApp((s) => s.prefs);
  switch (page.kind) {
    case "settings":
      return { title: t("Настройки", "Settings"), content: <Settings /> };
    case "models":
      return {
        title: page.first
          ? t("Выберите первую модель", "Choose a first model")
          : t("Модели TinyASR", "TinyASR models"),
        content: <Models />,
      };
    case "tt-models":
      return {
        title: t("Модели TinyTranslate", "TinyTranslate models"),
        content: <TranslateModels />,
      };
    case "translate-options":
      return {
        title: t("Опции перевода", "Translation options"),
        content: <TranslateOptionsFields prefix="tt-dialog" />,
      };
    case "languages":
      return {
        title: t("Язык записи", "Speech language"),
        content: <Languages index={page.index} />,
      };
    case "options":
      return {
        title: page.fromList ? page.project.title : t("Проект", "Project"),
        content: (
          <ProjectOptions project={page.project} allowNew={!page.fromList} />
        ),
      };
    case "edit":
      return {
        title: isTranslation(page.project)
          ? t("Редактирование перевода", "Edit translation")
          : t("Редактирование", "Edit transcript"),
        content: <Editor project={page.project} />,
      };
    case "delete":
      return {
        title: t("Удалить проект?", "Delete project?"),
        content: (
          <>
            <p>{page.project.title}</p>
            <Button
              action="confirm"
              className="primary"
              icon="delete-bin"
              label={t("Удалить", "Delete")}
              visible
              onClick={() => remove(page.project).catch(failed)}
            />
          </>
        ),
      };
    case "restart":
      return {
        title: t("Начать заново?", "Start over?"),
        content: (
          <>
            <p>
              {t(
                "После завершения новой записи она заменит прежнюю запись и расшифровку.",
                "Finishing a new recording will replace this audio and transcript.",
              )}
            </p>
            <Line
              icon="global"
              label={language(prefs.spoken, prefs.locale)}
              onClick={() => languages()}
            />
            <Button
              action="retake"
              className="primary"
              icon="mic"
              label={t("Начать запись", "Start recording")}
              visible
              onClick={() => start(undefined, true)}
            />
          </>
        ),
      };
  }
}
export function Toast() {
  const toast = useApp((s) => s.toast);
  return (
    <div role="status" id="toast">
      {toast}
    </div>
  );
}
export function Dialog({ page }: { page: Page }) {
  const t = useTr(),
    depth = useApp((s) => s.pages.length),
    closing = useApp((s) => s.closing);
  const ref = useRef<HTMLDialogElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const previousHeight = useRef(0);
  const { title, content } = useContent(page);
  useGesture(ref, "dialog");
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!,
      body = panel.current!;
    body.scrollTop = 0;
    const from = previousHeight.current,
      to = el.offsetHeight;
    previousHeight.current = to;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const options = { duration: 240, easing: "ease-out" };
    body.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      options,
    );
    if (from && from !== to)
      el.animate([{ height: from + "px" }, { height: to + "px" }], options);
  }, [page]);
  useLayoutEffect(() => {
    if (!closing) return;
    const el = ref.current!;
    const transitions = el
      .getAnimations()
      .filter((a) => a instanceof CSSTransition);
    Promise.allSettled(transitions.map((a) => a.finished)).then(() => {
      if (get().closing) set({ pages: [], closing: false });
    });
  }, [closing]);
  return (
    <dialog
      ref={ref}
      className={closing ? "closing" : ""}
      aria-labelledby="dialogLabel"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          close();
      }}
    >
      <div id="modalTitle" className="row">
        {depth > 1 && (
          <Button
            icon="arrow-left"
            label={t("Назад", "Back")}
            action="back"
            onClick={back}
          />
        )}
        <strong id="dialogLabel">{title}</strong>
        <Button
          icon="close"
          label={t("Закрыть", "Close")}
          action="close"
          onClick={close}
        />
      </div>
      <div id="panel" ref={panel}>
        {content}
      </div>
      <Toast />
    </dialog>
  );
}
