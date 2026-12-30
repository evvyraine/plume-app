import { create } from "zustand";
import { get, set, preferences, notify, tr } from "./store";
import { MODELS } from "./catalog";
import { saveModel, removeModel } from "./storage";
import { unpack } from "./audio/assets";

type Job = {
  size: number;
  total: number;
  chunks: Uint8Array<ArrayBuffer>[];
  controller: AbortController;
  paused: boolean;
  committing?: boolean;
};
const jobs = new Map<number, Job>();
export const useDownloads = create<ReadonlyMap<number, Job>>(() => new Map());
function updateCatalog() {
  useDownloads.setState(new Map(jobs), true);
}
export async function uninstall(i: number) {
  const file = MODELS[i].file;
  await removeModel(file);
  const { prefs, installed } = get();
  const remaining = installed.filter((name) => name !== file);
  set({ installed: remaining });
  if (prefs.selected === i) {
    const selected = Math.max(
      0,
      MODELS.findIndex((m) => remaining.includes(m.file)),
    );
    preferences({
      selected,
      spoken: remaining.length ? MODELS[selected].langs[0] : prefs.locale,
    });
  }
}
const remote = "https://dkaraush.github.io/tinyasr/models/";
export function halt(i: number, cancel: boolean) {
  const job = jobs.get(i);
  if (!job || job.committing) return;
  job.paused = true;
  job.controller.abort();
  if (cancel) jobs.delete(i);
  updateCatalog();
}
export async function download(i: number) {
  const m = MODELS[i];
  const controller = new AbortController(),
    signal = controller.signal;
  const job: Job = {
    size: 0,
    chunks: [],
    total: m.mb * 1e6,
    ...jobs.get(i),
    paused: false,
    controller,
  };
  jobs.set(i, job);
  updateCatalog();
  try {
    const opts: RequestInit = {
      signal,
      headers: job.size ? { Range: "bytes=" + job.size + "-" } : {},
    };
    let res;
    if (!window.resources && i === 0)
      res = await fetch("./models/" + m.file + ".gz", opts).catch(() => null);
    if (!res?.ok || res.headers.get("content-type")?.includes("text/html"))
      res = await fetch(remote + m.file + ".gz", opts);
    if (!res.ok) throw Error("HTTP " + res.status);
    signal.throwIfAborted();
    if (res.status !== 206) {
      job.size = 0;
      job.chunks = [];
    }
    const n = Number(res.headers.get("Content-Length"));
    if (n) job.total = job.size + n;
    const reader = res.body!.getReader();
    let last = 0;
    while (true) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      job.chunks.push(value);
      job.size += value.length;
      if (performance.now() - last > 120) {
        last = performance.now();
        updateCatalog();
      }
    }
    const bytes = await new Blob(job.chunks).arrayBuffer();
    const raw = await unpack(bytes);
    if (
      raw.byteLength < 10000000 ||
      String.fromCharCode(...new Uint8Array(raw, 0, 3)) !== "TZF"
    )
      throw Error("Invalid model");
    signal.throwIfAborted();
    job.committing = true;
    await saveModel(m.file, bytes);
    jobs.delete(i);
    const {
      installed,
      prefs: { locale },
    } = get();
    set({ installed: [...installed, m.file] });
    if (!installed.length)
      preferences({
        selected: i,
        spoken: m.langs.includes(locale) ? locale : m.langs[0],
      });
    updateCatalog();
    notify(tr("Модель установлена", "Model installed"));
  } catch (e) {
    if (!signal.aborted) {
      jobs.delete(i);
      updateCatalog();
      notify(
        tr(
          "Ошибка загрузки. Проверьте соединение и свободное место.",
          "Download failed. Check connection and storage.",
        ),
      );
      console.error(e);
    }
  }
}
