import { workerSource, processorSource } from "../runtime";
import { get, set, open, close, notify, tr } from "../store";
import { MODELS } from "../catalog";
import { blank, type Project } from "../domain";
import { loadModel, saveRecording } from "../storage";
import { asset, unpack } from "./assets";
import { mono, wav, sourceURL } from "./pcm";

export type Phase = "loading" | "import" | "record" | "pause" | "saving";
type Word = { text: string; join?: boolean };
type RecognitionEvent =
  | { type: "commit" | "replace"; words: Word[] }
  | { type: "partial"; open: Word[]; tail: Word[] };
type WorkerMessage =
  | { type: "ready" | "loaded" | "filedone" | "stopped" }
  | { type: "events"; ev: RecognitionEvent[] }
  | { type: "progress"; done: number }
  | { type: "error"; text: string };
export function start(file?: File, replace = false) {
  const { session, installed, prefs } = get();
  if (session) return;
  if (!installed.includes(MODELS[prefs.selected].file))
    return open({ kind: "models", first: true });
  close();
  const next = new Session(file, replace);
  set({ session: next, phase: "loading", seconds: 0, progress: 0 });
  void next.begin();
}
export class Session {
  private readonly old = get().current;
  private readonly model = MODELS[get().prefs.selected].file;
  private readonly lang = get().prefs.spoken;
  private chunks: Int16Array<ArrayBuffer>[] = [];
  private frames = 0;
  private words: Word[] = [];
  private phase: Phase = "loading";
  private ctx!: AudioContext;
  private stream!: MediaStream;
  private worker!: Worker;
  private project!: Project;
  constructor(
    private file: File | undefined,
    private replace: boolean,
  ) {}
  async begin() {
    try {
      if (!this.file) {
        this.ctx = new AudioContext();
        await this.ctx.resume();
        if (this !== get().session) return this.release();
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        if (this !== get().session) return this.release();
        const url = sourceURL(processorSource);
        try {
          await this.ctx.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      const [wasm, vad, para, buf] = await Promise.all([
        asset("tinyasr.wasm"),
        asset("silero_vad.onnx.gz").then(unpack),
        asset("tinypar.tpar.gz").then(unpack),
        loadModel(this.model).then(unpack),
      ]);
      if (this !== get().session) return;
      const src = sourceURL(workerSource);
      this.worker = new Worker(src);
      URL.revokeObjectURL(src);
      this.worker.onerror = (e) => this.fail(e);
      this.worker.onmessage = async ({
        data: m,
      }: MessageEvent<WorkerMessage>) => {
        if (this !== get().session) return;
        try {
          if (m.type === "ready")
            this.worker.postMessage({ type: "model", file: this.model, buf }, [
              buf,
            ]);
          if (m.type === "loaded") await this.start();
          if (m.type === "events") this.events(m.ev);
          if (m.type === "progress")
            set({ progress: Math.round(m.done * 100) });
          if (m.type === "error") throw Error(m.text);
          if (["filedone", "stopped"].includes(m.type)) await this.finish();
        } catch (e) {
          this.fail(e);
        }
      };
      this.worker.postMessage({ type: "init", threads: 1, wasm, vad, para }, [
        wasm,
        vad,
        para,
      ]);
    } catch (e) {
      this.fail(e);
    }
  }
  async start() {
    const x = this.file ? await mono(this.file) : null;
    if (this !== get().session) return;
    this.project = blank(
      this.file?.name.replace(/\.[^.]+$/, "") ||
        tr("Запись ", "Recording ") +
          new Date().toLocaleTimeString(get().prefs.locale, {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }),
    );
    if (this.replace) {
      this.project.id = this.old.id;
      this.project.title = this.old.title;
    }
    this.project.lang = this.lang;
    this.phase = x ? "import" : "record";
    set({ current: this.project, phase: this.phase });
    if (x) {
      this.frames = x.length;
      this.worker.postMessage(
        { type: "file", file: this.model, x, lang: this.lang },
        [x.buffer],
      );
      return;
    }
    this.worker.postMessage({
      type: "start",
      file: this.model,
      lang: this.lang,
    });
    const node = new AudioWorkletNode(this.ctx, "p");
    node.port.onmessage = ({ data: x }: MessageEvent<Float32Array>) => {
      if (this.phase !== "record") return;
      this.chunks.push(
        Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, v * 32767))),
      );
      this.frames += x.length;
      this.worker.postMessage({ type: "audio", x }, [x.buffer]);
      const seconds = Math.floor(this.frames / 16000);
      if (get().seconds !== seconds) set({ seconds });
    };
    const input = this.ctx.createMediaStreamSource(this.stream);
    input.connect(node);
    node.connect(this.ctx.destination);
    this.stream.getAudioTracks()[0].onended = () => this.stop();
  }
  events(events: RecognitionEvent[]) {
    if (!events.some((e) => ["commit", "replace", "partial"].includes(e.type)))
      return;
    let partial: Word[] = [];
    for (const e of events) {
      if (e.type === "replace") this.words = [];
      if (e.type === "replace" || e.type === "commit")
        this.words.push(...e.words);
      if (e.type === "partial") partial = e.open.concat(e.tail);
    }
    const content = this.words
      .concat(partial)
      .map(
        (w, i) =>
          (i && !w.join && !w.text.startsWith("\n") ? " " : "") + w.text,
      )
      .join("")
      .trim();
    if (content !== this.project.text) {
      this.project = { ...this.project, text: content };
      set({ current: this.project });
    }
  }
  toggle() {
    this.phase = this.phase === "record" ? "pause" : "record";
    set({ phase: this.phase });
  }
  stop() {
    if (!["record", "pause"].includes(this.phase)) return;
    this.phase = "saving";
    this.release();
    set({ phase: this.phase });
    this.worker.postMessage({ type: "stop" });
  }
  release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== "closed") this.ctx.close();
  }
  cancel() {
    this.release();
    this.worker?.terminate();
    if (get().session !== this) return;
    set({ session: null, current: this.old, phase: undefined });
  }
  fail(e: unknown) {
    console.error(e);
    if (this !== get().session) return this.release();
    this.cancel();
    notify(
      e instanceof Error && e.name === "NotAllowedError"
        ? tr("Разрешите доступ к микрофону", "Allow microphone access")
        : tr(
            "Не удалось обработать аудио. Проверьте формат, модель и доступ к микрофону.",
            "Check audio format, model and microphone access.",
          ),
    );
  }
  async finish() {
    this.phase = "saving";
    set({ phase: this.phase });
    const audio = this.file || wav(this.chunks);
    const current: Project = { ...this.project };
    current.duration = this.frames / 16000;
    current.audio = true;
    current.mime = audio.type;
    current.ext =
      this.file?.name
        .split(".")
        .at(-1)
        ?.replace(/[^a-z0-9]/gi, "")
        .slice(0, 8) || "wav";
    this.worker.terminate();
    this.release();
    const projects = [
      current,
      ...get().projects.filter((p) => p.id !== current.id),
    ];
    try {
      await saveRecording(projects, current.id, audio);
      if (!current.text) notify(tr("Речь не обнаружена", "No speech detected"));
    } catch {
      notify(
        tr(
          "Не хватает места. Экспортируйте запись до перезагрузки.",
          "Storage full. Export before reloading.",
        ),
      );
    }
    set({ session: null, phase: undefined, current, projects });
  }
}
