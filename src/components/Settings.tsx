import { useState } from "react";
import { MODELS } from "../catalog";
import { palette, type Preferences } from "../domain";
import { language } from "../language";
import { download, halt, uninstall, useDownloads } from "../downloads";
import {
  useApp,
  useTr,
  push,
  get,
  preferences,
  languages,
  selectLanguage,
  failed,
} from "../store";
import { exportZip } from "../export";
import { Button, Line } from "./Button";

export function Settings() {
  const t = useTr(),
    { tone, locale, spoken } = useApp((s) => s.prefs),
    installed = useApp((s) => s.installed);
  return (
    <>
      <div className="hint">{t("Цвет акцента", "Accent color")}</div>
      <div
        id="colors"
        className="flex justify-between gap-1 mt-[14px] mb-[22px]"
      >
        {palette.map((color, i) => (
          <Button
            key={color}
            style={{ background: color }}
            icon={tone === color ? "check" : undefined}
            label={t("Цвет ", "Color ") + (i + 1)}
            onClick={() => preferences({ tone: color })}
          />
        ))}
      </div>
      <label className="row model">
        <span>{t("Интерфейс", "Interface")}</span>
        <select
          id="locale"
          value={locale}
          onChange={(e) =>
            preferences({ locale: e.target.value as Preferences["locale"] })
          }
        >
          <option value="ru">Русский</option>
          <option value="en">English</option>
        </select>
      </label>
      <Line
        action="languages"
        icon="global"
        label={
          t("Язык записи", "Speech language") + " · " + language(spoken, locale)
        }
        onClick={() => languages()}
      />
      <Line
        action="models"
        icon="download"
        label={
          t("Модели распознавания", "Speech models") + " · " + installed.length
        }
        onClick={() => push({ kind: "models" })}
      />
      <Line
        action="all"
        icon="inbox-2"
        label={t("Экспорт всех записей", "Export all recordings")}
        onClick={() => exportZip(get().projects).catch(failed)}
      />
    </>
  );
}
export function Languages({ index }: { index?: number }) {
  const t = useTr(),
    installed = useApp((s) => s.installed),
    { locale, selected, spoken } = useApp((s) => s.prefs);
  return (
    <>
      {MODELS.map(
        (m, i) =>
          installed.includes(m.file) &&
          (index === undefined || index === i) &&
          m.langs.map((code) => (
            <Line
              key={m.file + code}
              icon={i === selected && spoken === code ? "check" : "global"}
              label={language(code, locale)}
              onClick={() => selectLanguage(i, code)}
            />
          )),
      )}
      <Line
        action="models"
        icon="download"
        label={t("Скачать модель", "Download model")}
        onClick={() => push({ kind: "models" })}
      />
    </>
  );
}
function Pack({ i }: { i: number }) {
  const t = useTr(),
    { locale, selected } = useApp((s) => s.prefs);
  const m = MODELS[i],
    ready = useApp((s) => s.installed.includes(m.file)),
    jobs = useDownloads(),
    job = jobs.get(i);
  const percent = job
    ? Math.min(99, Math.floor((100 * job.size) / job.total))
    : 0;
  const names = [
    ...new Set(m.langs.map((l) => language(l.split(/[-_]/)[0], locale))),
  ];
  return (
    <div className="model row">
      <div>
        <strong>
          {names.join(", ")}
          {m.langs.some((l) => /[-_]/.test(l)) &&
            " · " + m.langs.length + t(" вар.", " variants")}
        </strong>
        <small>
          {m.mb} {t("МБ", "MB")}
          {ready
            ? " · " + t("Установлено", "Installed")
            : job
              ? " · " + percent + "%"
              : ""}
        </small>
        {job && <progress max="100" value={percent} />}
      </div>
      {ready ? (
        <>
          <Button
            className="pill"
            icon={selected === i ? "check" : "arrow-right-s"}
            label={t("Выбрать", "Select")}
            onClick={() => languages(i)}
          />
          <Button
            icon="delete-bin"
            label={t("Удалить", "Remove")}
            onClick={() => uninstall(i).catch(failed)}
          />
        </>
      ) : job ? (
        <>
          <Button
            icon={job.paused ? "play" : "pause"}
            label={job.paused ? t("Продолжить", "Resume") : t("Пауза", "Pause")}
            onClick={() => (job.paused ? download(i) : halt(i, false))}
          />
          <Button
            icon="close"
            label={t("Отмена", "Cancel")}
            onClick={() => halt(i, true)}
          />
        </>
      ) : (
        <Button
          className="pill"
          icon="download"
          label={t("Скачать", "Download")}
          onClick={() => download(i)}
        />
      )}
    </div>
  );
}
export function Models() {
  const t = useTr(),
    locale = useApp((s) => s.prefs.locale),
    [query, setQuery] = useState("");
  const matches = MODELS.flatMap((m, i) =>
    [
      m.name,
      m.file,
      ...m.langs.map((code) => language(code, locale)),
      ...m.langs,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase())
      ? [i]
      : [],
  );
  return (
    <>
      <p className="hint">
        {t(
          "Расшифровка работает на устройстве. Для записи и импорта скачайте языковой пакет.",
          "Transcription runs on this device. Download a language pack to record and import.",
        )}
      </p>
      <input
        className="field"
        type="search"
        id="query"
        placeholder={t("Найти язык", "Search languages")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div id="packs">
        {matches.length
          ? matches.map((i) => <Pack i={i} key={i} />)
          : t("Язык не найден", "No languages found")}
      </div>
    </>
  );
}
