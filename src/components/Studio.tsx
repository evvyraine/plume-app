import { Player } from "./Player";
import { get, useApp, useTr, languages } from "../store";
import { clock } from "../domain";
import { start } from "../audio/Session";
import { language } from "../language";
import { Button, Icon } from "./Button";

const bars = Array.from({ length: 42 }, (_, i) =>
  Math.round(
    5 +
      (Math.sin(i * 1.79) ** 2 * 0.65 + 0.35) *
        (0.5 + 0.5 * Math.cos(i * 0.51)) *
        Math.min(68, i * 2.2),
  ),
);
function Wave() {
  return (
    <div
      className="wave flex flex-1 items-center h-[76px] gap-1"
      aria-hidden="true"
    >
      {bars.map((height, i) => (
        <i
          key={i}
          className="flex-1 min-w-0 rounded-full bg-tone transition-[height] duration-100"
          style={{ height }}
        />
      ))}
    </div>
  );
}
function Timer() {
  const seconds = useApp((s) => s.seconds);
  return <div id="timer">{clock(seconds)}</div>;
}
function Recorder() {
  const t = useTr(),
    prefs = useApp((s) => s.prefs),
    phase = useApp((s) => s.phase),
    progress = useApp((s) => s.progress);
  const paused = phase === "pause";
  const title = phase
    ? {
        record: t("Идёт запись", "Recording"),
        pause: t("На паузе", "Paused"),
        saving: t("Сохранение…", "Saving…"),
        loading: t("Подготовка…", "Preparing…"),
        import: t("Расшифровка", "Transcribing"),
      }[phase]
    : t("Запись", "Record");
  return (
    <>
      <div id="status" className="row">
        <span>{title}</span>
        {phase ? (
          <small id="progress">{progress > 0 && progress + "%"}</small>
        ) : (
          <Button
            className="pill"
            action="languages"
            icon="global"
            label={language(prefs.spoken, prefs.locale)}
            visible
            onClick={() => languages()}
          >
            <Icon name="arrow-down-s" />
          </Button>
        )}
      </div>
      <div id="controls">
        {!phase ? (
          <>
            <Wave />
            <Button
              action="record"
              id="mic"
              icon="mic"
              label={t("Начать запись", "Start recording")}
              onClick={() => start()}
            />
            <Wave />
          </>
        ) : paused || phase === "record" ? (
          <>
            <div>
              <Button
                className="pill"
                action="toggle"
                icon={paused ? "play" : "pause"}
                label={paused ? t("Продолжить", "Resume") : t("Пауза", "Pause")}
                onClick={() => get().session?.toggle()}
              />
            </div>
            <Button
              id="mic"
              className={paused ? "" : "live"}
              action="stop"
              icon="stop"
              label={t("Завершить", "Finish")}
              onClick={() => get().session?.stop()}
            />
            <Timer />
          </>
        ) : phase === "saving" ? (
          "…"
        ) : (
          <Button
            action="abort"
            className="pill"
            icon="close"
            label={t("Отменить", "Cancel")}
            visible
            onClick={() => get().session?.cancel()}
          />
        )}
      </div>
    </>
  );
}
export function Studio() {
  const project = useApp((s) => s.current),
    active = useApp((s) => !!s.session);
  return (
    <section id="studio">
      {!active && project.audio ? (
        <Player key={project.id} project={project} />
      ) : (
        <Recorder />
      )}
    </section>
  );
}
