import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useApp, useTr, preferences, open, notify, tr } from "../store";
import { mobile } from "../domain";
import {
  TT_LANGS,
  TT_VARIANTS,
  langName,
  requiredPacks,
} from "../translate/catalog";
import {
  useTranslate,
  runTranslate,
  cancelTranslateDownload,
  removeTranslatePack,
  clearAllTranslatePacks,
} from "../translate/engine";
import { Button } from "./Button";
import { Select } from "./Select";

const LANG_OPTIONS = TT_LANGS.map((lang) => ({
  value: lang.code,
  label: lang.name,
  short: lang.name.replace(/\s*\([^)]*\)\s*$/, ""),
}));

async function copyText(text: string) {
  if (!text) return notify(tr("Пока нет текста", "No text yet"));
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  notify(tr("Текст скопирован", "Copied"));
}

export function TranslateModels() {
  const t = useTr();
  const installed = useTranslate((s) => s.installed);
  return (
    <>
      <div id="tt-packs">
        {installed.length ? (
          installed.map((file) => {
            const label =
              file === "core.ttpack"
                ? t("Ядро модели (core)", "Core model")
                : file.endsWith("_in.ttpack")
                  ? `${langName(file.slice(0, -10))} · ${t("вход", "input")}`
                  : file.endsWith("_out.ttpack")
                    ? `${langName(file.slice(0, -11))} · ${t("выход", "output")}`
                    : `${langName(file.slice(0, -7))} · ${t("словарь", "vocab")}`;
            return (
              <div className="model row" key={file}>
                <div>
                  <strong>{label}</strong>
                  <small>{file}</small>
                </div>
                <Button
                  icon="delete-bin"
                  label={t("Удалить", "Remove")}
                  onClick={() => removeTranslatePack(file)}
                />
              </div>
            );
          })
        ) : (
          <p className="hint">
            {t(
              "Пакеты перевода ещё не загружены.",
              "No translation packs downloaded yet.",
            )}
          </p>
        )}
      </div>
      {installed.length > 0 && (
        <Button
          className="primary"
          icon="delete-bin"
          label={t("Удалить все пакеты", "Remove all packs")}
          visible
          onClick={() => clearAllTranslatePacks()}
        />
      )}
    </>
  );
}

export function TranslateOptionsFields({ prefix }: { prefix: string }) {
  const t = useTr();
  const tgt = useApp((s) => s.prefs.translateTgt || "ru");
  const { formality, speaker, listener, variant, busy } = useTranslate();
  const variants = TT_VARIANTS[tgt];
  const styleOptions = [
    { value: "0", label: t("Авто", "Auto") },
    { value: "2", label: t("На «ты»", "Informal") },
    { value: "4", label: t("На «вы»", "Formal") },
    { value: "8", label: t("Мн. число", "Plural you") },
  ];
  const speakerOptions = [
    { value: "0", label: t("Авто", "Auto") },
    { value: "1", label: t("Женский", "Female") },
    { value: "32", label: t("Мужской", "Male") },
  ];
  const listenerOptions = [
    { value: "0", label: t("Авто", "Auto") },
    { value: "16", label: t("Женский", "Female") },
    { value: "64", label: t("Мужской", "Male") },
  ];
  const variantOptions = variants
    ? variants.map(([id, label]) => ({ value: String(id), label }))
    : [];
  return (
    <div className="tt-options-fields">
      <div className="tt-option-row">
        <span>{t("Стиль", "Formality")}</span>
        <Select
          id={`${prefix}-formality`}
          value={String(formality)}
          options={styleOptions}
          onChange={(value) =>
            useTranslate.setState({ formality: Number(value) })
          }
          label={t("Стиль", "Formality")}
          icon="sparkling-line"
          variant="field"
          active={formality !== 0}
          disabled={busy}
        />
      </div>
      <div className="tt-option-row">
        <span>{t("Я", "Speaker")}</span>
        <Select
          id={`${prefix}-speaker`}
          value={String(speaker)}
          options={speakerOptions}
          onChange={(value) =>
            useTranslate.setState({ speaker: Number(value) })
          }
          label={t("Пол говорящего", "Speaker gender")}
          icon="user-voice-line"
          variant="field"
          active={speaker !== 0}
          disabled={busy}
        />
      </div>
      <div className="tt-option-row">
        <span>{t("Вы", "Listener")}</span>
        <Select
          id={`${prefix}-listener`}
          value={String(listener)}
          options={listenerOptions}
          onChange={(value) =>
            useTranslate.setState({ listener: Number(value) })
          }
          label={t("Пол собеседника", "Listener gender")}
          icon="user-received-line"
          variant="field"
          active={listener !== 0}
          disabled={busy}
        />
      </div>
      {variants && (
        <div className="tt-option-row">
          <span>{t("Вариант", "Variant")}</span>
          <Select
            id={`${prefix}-variant`}
            value={String(variant)}
            options={variantOptions}
            onChange={(value) =>
              useTranslate.setState({ variant: Number(value) })
            }
            label={t("Вариант", "Variant")}
            icon="global"
            variant="field"
            active={variant !== 0}
            disabled={busy}
          />
        </div>
      )}
    </div>
  );
}

export function Translator() {
  const t = useTr();
  const prefs = useApp((s) => s.prefs);
  const activeTranslateId = useApp((s) => s.activeTranslateId);
  const src = prefs.translateSrc || "en";
  const tgt = prefs.translateTgt || "ru";
  const {
    input,
    output,
    busy,
    status,
    error,
    download,
    formality,
    speaker,
    listener,
    variant,
    installed,
  } = useTranslate();
  const outRef = useRef<HTMLElement>(null);
  const lastRun = useRef("");
  const previousProject = useRef<string | null | undefined>(undefined);
  const lastError = useRef("");
  const variants = TT_VARIANTS[tgt];
  const autoKey = [
    src,
    tgt,
    formality,
    speaker,
    listener,
    variant,
    input,
  ].join("\u001f");
  const optionsActive =
    formality !== 0 || speaker !== 0 || listener !== 0 || variant !== 0;

  const optionsPopover = useRef<HTMLDivElement>(null);
  const optionsClosingRef = useRef(false);
  const optionsTimer = useRef<number | null>(null);
  const optionsFocused = useRef(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsClosing, setOptionsClosing] = useState(false);

  const clearOptionsTimer = useCallback(() => {
    if (optionsTimer.current !== null) {
      window.clearTimeout(optionsTimer.current);
      optionsTimer.current = null;
    }
  }, []);
  const finishOptionsClose = useCallback(() => {
    const el = optionsPopover.current;
    if (el?.matches(":popover-open")) el.hidePopover();
    optionsClosingRef.current = false;
    optionsTimer.current = null;
    setOptionsClosing(false);
    setOptionsOpen(false);
  }, []);
  const requestCloseOptions = useCallback(
    (restoreFocus = true) => {
      if (!optionsOpen || optionsClosingRef.current) return;
      optionsClosingRef.current = true;
      setOptionsClosing(true);
      if (restoreFocus)
        document.getElementById("tt-options")?.focus({ preventScroll: true });
      clearOptionsTimer();
      optionsTimer.current = window.setTimeout(finishOptionsClose, 170);
    },
    [optionsOpen, clearOptionsTimer, finishOptionsClose],
  );
  function openOptions() {
    clearOptionsTimer();
    optionsClosingRef.current = false;
    optionsFocused.current = false;
    setOptionsClosing(false);
    setOptionsOpen(true);
  }
  function toggleOptions() {
    if (optionsOpen) {
      requestCloseOptions(true);
      return;
    }
    if (mobile.matches) {
      open({ kind: "translate-options" });
      return;
    }
    openOptions();
  }

  useEffect(() => {
    if (!variants && variant !== 0) {
      useTranslate.setState({ variant: 0 });
    }
  }, [variants, variant]);

  // A saved translation is shown as-is; only new or empty projects auto-translate.
  useEffect(() => {
    const first = previousProject.current === undefined;
    if (!first && previousProject.current === activeTranslateId) return;
    previousProject.current = activeTranslateId;
    if (activeTranslateId) {
      const project = useApp
        .getState()
        .projects.find((p) => p.id === activeTranslateId);
      lastRun.current = project?.translation?.trim() ? autoKey : "";
    } else if (!first) {
      lastRun.current = "";
    }
  }, [activeTranslateId]);

  useLayoutEffect(() => {
    if (!optionsOpen || optionsClosing) return;
    const el = optionsPopover.current;
    const btn = document.getElementById("tt-options");
    if (!el || !btn) return;
    if (mobile.matches) {
      requestCloseOptions(false);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(360, vw - 16);
    el.style.width = width + "px";
    el.style.maxHeight = Math.max(180, vh - 16) + "px";
    if (!el.matches(":popover-open")) el.showPopover();
    const rect = btn.getBoundingClientRect();
    const height = el.offsetHeight;
    const left = Math.min(
      Math.max(8, rect.right - width),
      Math.max(8, vw - width - 8),
    );
    let top = rect.bottom + 8;
    if (top + height > vh - 8) top = Math.max(8, vh - height - 8);
    el.style.left = Math.round(left) + "px";
    el.style.top = Math.round(top) + "px";
    if (!optionsFocused.current) {
      optionsFocused.current = true;
      el.querySelector<HTMLElement>(".select-trigger")?.focus({
        preventScroll: true,
      });
    }
  }, [optionsOpen, optionsClosing, tgt, requestCloseOptions]);

  useEffect(() => {
    if (!optionsOpen || optionsClosing) return;
    const el = optionsPopover.current;
    const btn = document.getElementById("tt-options");
    if (!el) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (el.contains(target) || btn?.contains(target)) return;
      if (target.closest?.(".select-menu")) return;
      requestCloseOptions(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector(".select-menu")) return;
      e.preventDefault();
      requestCloseOptions(true);
    };
    const dismiss = () => requestCloseOptions(false);
    const scroll = (e: Event) => {
      const target = e.target as Node | null;
      if (!target || el.contains(target)) return;
      if (target instanceof Element && target.closest(".select-menu")) return;
      requestCloseOptions(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", scroll, true);
    mobile.addEventListener("change", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", scroll, true);
      mobile.removeEventListener("change", dismiss);
    };
  }, [optionsOpen, optionsClosing, requestCloseOptions]);

  useEffect(
    () => () => {
      clearOptionsTimer();
      const el = optionsPopover.current;
      if (el?.matches(":popover-open")) el.hidePopover();
    },
    [clearOptionsTimer],
  );

  useEffect(() => {
    if (input.trim()) return;
    lastRun.current = "";
    const state = useTranslate.getState();
    if (state.busy || state.download) cancelTranslateDownload();
    if (state.output || state.status || state.error) {
      useTranslate.setState({ output: "", status: "", error: "" });
    }
  }, [input]);

  useEffect(() => {
    if (!input.trim()) return;
    if (src === tgt) {
      if (lastRun.current === autoKey) return;
      lastRun.current = autoKey;
      useTranslate.setState({
        output: input,
        busy: false,
        status: "same",
        error: "",
      });
      return;
    }
    if (busy || lastRun.current === autoKey) return;
    const have = new Set(installed);
    if (!requiredPacks(src, tgt).every((pack) => have.has(pack.file))) return;
    const timer = window.setTimeout(() => {
      lastRun.current = autoKey;
      runTranslate(src, tgt);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    autoKey,
    input,
    src,
    tgt,
    busy,
    installed,
    activeTranslateId,
  ]);

  useEffect(() => {
    if (status === "error" && error) {
      if (lastError.current === error) return;
      lastError.current = error;
      notify(tr("Ошибка перевода: ", "Translation error: ") + error);
    } else if (status !== "error") {
      lastError.current = "";
    }
  }, [status, error]);

  function translateNow() {
    if (busy || !input.trim()) return;
    lastRun.current = autoKey;
    runTranslate(src, tgt);
  }

  function setSrc(next: string) {
    if (next === tgt) {
      const alt = TT_LANGS.find((l) => l.code !== next)?.code ?? "ru";
      preferences({ translateSrc: next, translateTgt: alt });
    } else {
      preferences({ translateSrc: next });
    }
  }

  function setTgt(next: string) {
    if (next === src) {
      const alt = TT_LANGS.find((l) => l.code !== next)?.code ?? "en";
      preferences({ translateSrc: alt, translateTgt: next });
    } else {
      preferences({ translateTgt: next });
    }
    useTranslate.setState({ variant: 0 });
  }

  function swap() {
    preferences({ translateSrc: tgt, translateTgt: src });
    if (output) {
      useTranslate.setState({
        input: output,
        output: "",
        status: "",
        error: "",
        variant: 0,
      });
    } else {
      useTranslate.setState({ variant: 0 });
    }
  }

  const dlPercent =
    download && download.total > 0
      ? Math.min(99, Math.floor((100 * download.size) / download.total))
      : 0;

  return (
    <main
      id="translator"
      className="page-open flex flex-col flex-1 min-w-0 max-w-[1210px] mx-auto my-auto h-full gap-[18px]"
    >
      <header className="row">
        <div id="heading">
          <h1>{t("Перевод", "Translate")}</h1>
        </div>
        <Button
          id="tt-options"
          action="tt-options"
          className={"tt-options-btn" + (optionsActive ? " active" : "")}
          icon="equalizer-line"
          label={t("Опции перевода", "Translation options")}
          aria-haspopup="dialog"
          aria-expanded={optionsOpen && !optionsClosing}
          aria-controls="tt-options-popover"
          onClick={toggleOptions}
        />
        <Button
          id="tt-models-btn"
          className="pill"
          icon="download"
          label={t("Модели", "Models")}
          visible
          onClick={() => open({ kind: "tt-models" })}
        />
      </header>

      <div
        id="tt-options-popover"
        ref={optionsPopover}
        popover="manual"
        role="dialog"
        aria-labelledby="tt-options-title"
        className={optionsClosing ? "closing" : ""}
      >
        <strong id="tt-options-title">
          {t("Опции перевода", "Translation options")}
        </strong>
        <TranslateOptionsFields prefix="tt-pop" />
      </div>

      <div className="tt-controls">
        <div className="tt-bar">
          <Select
            id="tt-src"
            className="tt-lang"
            value={src}
            options={LANG_OPTIONS}
            onChange={setSrc}
            label={t("Исходный язык", "Source language")}
            variant="field"
            disabled={busy}
            searchable
            searchPlaceholder={t("Поиск языка…", "Search languages…")}
            emptyLabel={t("Язык не найден", "No language found")}
          />
          <Button
            id="tt-swap"
            action="tt-swap"
            icon="arrow-left-right"
            label={t("Поменять языки", "Swap languages")}
            disabled={busy}
            onClick={swap}
          />
          <Select
            id="tt-tgt"
            className="tt-lang"
            value={tgt}
            options={LANG_OPTIONS}
            onChange={setTgt}
            label={t("Целевой язык", "Target language")}
            variant="field"
            disabled={busy}
            searchable
            searchPlaceholder={t("Поиск языка…", "Search languages…")}
            emptyLabel={t("Язык не найден", "No language found")}
          />
          <Button
            id="tt-go"
            action="tt-go"
            className="primary"
            icon="translate-2"
            label={busy ? t("Перевод…", "Translating…") : t("Перевести", "Translate")}
            visible
            disabled={busy || !input.trim()}
            onClick={translateNow}
          />
        </div>
      </div>

      {download && (
        <section className="tt-download row">
          <div className="flex-1 min-w-0">
            <small>
              {download.phase === "download"
                ? `${t("Загрузка", "Downloading")} ${download.label}… ${(
                    download.size / 1e6
                  ).toFixed(1)} / ${(download.total / 1e6).toFixed(1)} ${t(
                    "МБ",
                    "MB",
                  )}`
                : download.phase === "unpack"
                  ? `${t("Распаковка", "Unpacking")} ${download.label}…`
                  : `${t("Загрузка в память", "Loading")} ${download.label}…`}
            </small>
            {download.phase === "download" && (
              <progress max={100} value={dlPercent} />
            )}
          </div>
          <Button
            icon="close"
            label={t("Отмена", "Cancel")}
            onClick={cancelTranslateDownload}
          />
        </section>
      )}

      <div className="tt-grid">
        <section className="tt-pane">
          <div className="tt-pane-head row">
            <span>{langName(src)}</span>
            <small>{input.length}</small>
            {input && !busy && (
              <Button
                action="tt-clear"
                icon="close"
                label={t("Очистить", "Clear")}
                onClick={() =>
                  useTranslate.setState({
                    input: "",
                    output: "",
                    status: "",
                    error: "",
                  })
                }
              />
            )}
          </div>
          <textarea
            id="tt-input"
            dir="auto"
            spellCheck={false}
            placeholder={t(
              "Введите или вставьте текст… (Ctrl/Cmd + Enter)",
              "Type or paste text… (Ctrl/Cmd + Enter)",
            )}
            value={input}
            onChange={(e) => useTranslate.setState({ input: e.target.value })}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                translateNow();
              }
            }}
          />
        </section>

        <section className="tt-pane">
          <div className="tt-pane-head row">
            <span>{langName(tgt)}</span>
            <Button
              action="tt-copy"
              icon="file-copy"
              label={t("Скопировать", "Copy")}
              disabled={!output}
              onClick={() => copyText(output)}
            />
          </div>
          <article
            id="tt-output"
            ref={outRef}
            tabIndex={0}
            dir="auto"
            className={output ? "reveal" : ""}
            data-empty={
              busy
                ? t("Перевожу…", "Translating…")
                : t("Здесь появится перевод.", "Translation appears here.")
            }
          >
            {output}
          </article>
        </section>
      </div>
    </main>
  );
}
