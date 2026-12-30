import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTr, open, notify, tr } from "../store";
import { clock, type Project } from "../domain";
import { loadAudio } from "../storage";
import { Button } from "./Button";

export function Player({ project }: { project: Project }) {
  const t = useTr(),
    ref = useRef<HTMLAudioElement>(null);
  const [ready, setReady] = useState(false),
    [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0),
    [duration, setDuration] = useState(project.duration ?? 0);
  function unavailable() {
    setReady(false);
    notify(tr("Аудио недоступно", "Audio unavailable"));
  }
  useEffect(() => {
    const audio = ref.current!;
    let disposed = false,
      url: string | undefined;
    loadAudio(project.id)
      .then((blob) => {
        if (disposed) return;
        if (!blob) return unavailable();
        url = URL.createObjectURL(blob);
        audio.src = url;
        setReady(true);
      })
      .catch(() => {
        if (!disposed) unavailable();
      });
    return () => {
      disposed = true;
      audio.pause();
      if (url) URL.revokeObjectURL(url);
    };
  }, [project.id]);
  function toggle() {
    const audio = ref.current!;
    if (audio.paused)
      audio.play().catch((error) => {
        if (error.name !== "AbortError" && ref.current) unavailable();
      });
    else audio.pause();
  }
  return (
    <>
      <div className="row" id="status">
        <span>{t("Прослушивание", "Playback")}</span>
        <Button
          className="pill"
          action="restart"
          icon="restart"
          label={t("Начать заново", "Start over")}
          visible
          onClick={() => open({ kind: "restart" })}
        />
      </div>
      <div id="controls">
        <Button
          className="playback"
          icon={playing ? "pause" : "play"}
          label={playing ? t("Пауза", "Pause") : t("Воспроизвести", "Play")}
          disabled={!ready}
          onClick={toggle}
        />
        <div className="timeline min-w-0">
          <input
            type="range"
            min={0}
            max={duration}
            step=".01"
            disabled={!ready || !duration}
            value={time}
            aria-label={t("Позиция воспроизведения", "Playback position")}
            style={
              {
                "--played": (duration ? (time / duration) * 100 : 0) + "%",
              } as CSSProperties
            }
            onChange={(e) => {
              ref.current!.currentTime = e.target.valueAsNumber;
              setTime(e.target.valueAsNumber);
            }}
          />
          <small className="flex justify-between">
            <span>{clock(time)}</span>
            <span>{clock(duration)}</span>
          </small>
        </div>
        <audio
          hidden
          ref={ref}
          onError={unavailable}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onDurationChange={(e) => {
            if (Number.isFinite(e.currentTarget.duration))
              setDuration(e.currentTarget.duration);
          }}
        />
      </div>
    </>
  );
}
