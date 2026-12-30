// TinyTranslate web worker wrapper, Apache 2.0. Source: dkaraush/tinytranslate/web
import { create } from "zustand";
import { asset, unpack } from "../audio/assets";
import { loadModel, saveModel, removeModel, keys } from "../storage";
import { TT_REMOTE, langName, requiredPacks } from "./catalog";

const TT_PREFIX = "tt:";

const workerSource = `
let x = null, MEM = null, corePtr = 0, trPtr = 0, activePair = "";
const langBufs = {}, inBufs = {}, outBufs = {};
const mem = () => new Uint8Array(MEM.buffer);
function str(p) {
  if (!p) return "";
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function put(b) {
  const p = x.tinytranslate_alloc(b.length);
  if (!p) throw new Error("WASM allocation failed (" + b.length + " bytes)");
  mem().set(b, p);
  return [p, b.length];
}
function free([p, n]) { x.tinytranslate_dealloc(p, n); }
function ensureCore(buf) {
  if (corePtr) return 0;
  const t = performance.now();
  const a = put(new Uint8Array(buf)), err = x.tinytranslate_alloc(256);
  mem()[err] = 0;
  const c = x.tinytranslate_core_load(a[0], a[1], err, 256);
  free(a);
  const e = c ? "" : str(err);
  x.tinytranslate_dealloc(err, 256);
  if (!c) throw new Error(e || "could not load core");
  corePtr = c;
  return performance.now() - t;
}
function ensurePair(src, tgt) {
  const key = src + "->" + tgt;
  if (activePair === key && trPtr) return 0;
  if (!corePtr) throw new Error("core not loaded");
  const sl = langBufs[src], ib = inBufs[src], tl = langBufs[tgt], ob = outBufs[tgt];
  if (!sl || !ib || !tl || !ob) throw new Error("language packs missing for " + key);
  const t = performance.now();
  if (trPtr) { x.tinytranslate_free(trPtr); trPtr = 0; activePair = ""; }
  const a = put(sl), b = put(ib), c = put(tl), d = put(ob), err = x.tinytranslate_alloc(256);
  mem()[err] = 0;
  const tr = x.tinytranslate_load(corePtr, a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1], err, 256);
  free(a); free(b); free(c); free(d);
  const e = tr ? "" : str(err);
  x.tinytranslate_dealloc(err, 256);
  if (!tr) throw new Error(e || "could not load " + key);
  trPtr = tr;
  activePair = key;
  return performance.now() - t;
}
onmessage = ev => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      const ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), {}).exports;
      x = ex;
      MEM = ex.memory;
      postMessage({ type: "ready" });
    } else if (m.type === "core") {
      const ms = ensureCore(m.buf);
      postMessage({ type: "core_loaded", ms });
    } else if (m.type === "pack") {
      if (m.kind === "lang") langBufs[m.lang] = new Uint8Array(m.buf);
      else if (m.kind === "in") inBufs[m.lang] = new Uint8Array(m.buf);
      else outBufs[m.lang] = new Uint8Array(m.buf);
      postMessage({ type: "pack_loaded", kind: m.kind, lang: m.lang });
    } else if (m.type === "evict") {
      if (trPtr) { x.tinytranslate_free(trPtr); trPtr = 0; activePair = ""; }
      if (m.file === "core.ttpack") { corePtr = 0; }
      else if (m.file.endsWith("_in.ttpack")) delete inBufs[m.file.slice(0, -10)];
      else if (m.file.endsWith("_out.ttpack")) delete outBufs[m.file.slice(0, -11)];
      else if (m.file.endsWith(".ttpack")) delete langBufs[m.file.slice(0, -7)];
      postMessage({ type: "evicted", file: m.file });
    } else if (m.type === "translate") {
      const loadMs = ensurePair(m.src, m.tgt);
      const utf8 = new TextEncoder().encode(m.text);
      const inp = put(utf8);
      const t0 = performance.now();
      try {
        const s = x.tinytranslate_stream_new(trPtr, inp[0], inp[1], 1, 4, m.ctrl || 0);
        if (!s) throw new Error("could not start translation stream");
        let last = "", steps = 0, firstMs = 0, lastEmit = 0;
        try {
          for (;;) {
            const p = x.tinytranslate_stream_next(s);
            if (!p) break;
            const txt = str(p);
            const now = performance.now();
            steps++;
            if (!firstMs) firstMs = now - t0;
            if (txt !== last) {
              last = txt;
              if (steps === 1 || now - lastEmit >= 20) {
                lastEmit = now;
                postMessage({ type: "partial", id: m.id, text: last, steps, ms: now - t0, firstMs });
              }
            }
          }
        } finally {
          x.tinytranslate_stream_free(s);
        }
        postMessage({ type: "done", id: m.id, text: last, ms: performance.now() - t0, firstMs, loadMs, steps });
      } finally {
        free(inp);
      }
    }
  } catch (err) {
    postMessage({ type: "error", id: m.id, text: String(err && err.stack || err) });
  }
};
`;

export type DownloadState = {
  label: string;
  size: number;
  total: number;
  phase: "download" | "unpack" | "load";
};

export type TranslateState = {
  ready: boolean;
  busy: boolean;
  input: string;
  output: string;
  status: string;
  error: string;
  download: DownloadState | null;
  installed: string[];
  formality: number;
  speaker: number;
  listener: number;
  variant: number;
  steps: number;
  ms: number;
  firstMs: number;
};

export const useTranslate = create<TranslateState>(() => ({
  ready: false,
  busy: false,
  input: "",
  output: "",
  status: "",
  error: "",
  download: null,
  installed: [],
  formality: 0,
  speaker: 0,
  listener: 0,
  variant: 0,
  steps: 0,
  ms: 0,
  firstMs: 0,
}));

let worker: Worker | null = null;
let initPromise: Promise<void> | null = null;
let reqId = 0;
let activeAbort: AbortController | null = null;
const loadedInWorker = new Set<string>();
const waiters = new Map<
  string,
  { resolve: () => void; reject: (e: Error) => void }
>();

export async function refreshInstalledPacks() {
  try {
    const all = await keys();
    const installed = all
      .filter((k): k is string => typeof k === "string" && k.startsWith(TT_PREFIX))
      .map((k) => k.slice(TT_PREFIX.length));
    useTranslate.setState({ installed });
  } catch {
    // Ignore storage lookup errors
  }
}

function handleMessage(ev: MessageEvent) {
  const m = ev.data;
  if (m.type === "ready") {
    useTranslate.setState({ ready: true });
    waiters.get("ready")?.resolve();
    waiters.delete("ready");
  } else if (m.type === "core_loaded") {
    loadedInWorker.add("core");
    waiters.get("core")?.resolve();
    waiters.delete("core");
  } else if (m.type === "pack_loaded") {
    const key = m.kind + ":" + m.lang;
    loadedInWorker.add(key);
    waiters.get(key)?.resolve();
    waiters.delete(key);
  } else if (m.type === "evicted") {
    waiters.get("evict:" + m.file)?.resolve();
    waiters.delete("evict:" + m.file);
  } else if (m.type === "partial") {
    if (m.id !== reqId) return;
    useTranslate.setState({
      output: m.text,
      steps: m.steps,
      ms: m.ms,
      firstMs: m.firstMs,
      status: "streaming",
    });
  } else if (m.type === "done") {
    if (m.id !== reqId) return;
    useTranslate.setState({
      output: m.text,
      busy: false,
      steps: m.steps,
      ms: m.ms,
      firstMs: m.firstMs,
      status: "done",
    });
  } else if (m.type === "error") {
    if (m.id !== undefined && m.id !== reqId) return;
    useTranslate.setState({
      busy: false,
      download: null,
      status: "error",
      error: m.text || "Translation error",
    });
    for (const [k, w] of waiters) {
      w.reject(new Error(m.text));
      waiters.delete(k);
    }
  }
}

async function ensureWorker() {
  if (worker && useTranslate.getState().ready) return;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const wasm = await asset("tinytranslate.wasm");
    const url = URL.createObjectURL(
      new Blob([workerSource], { type: "text/javascript" }),
    );
    const w = new Worker(url);
    const release = () => URL.revokeObjectURL(url);
    w.addEventListener("message", release, { once: true });
    w.addEventListener("error", release, { once: true });
    w.onmessage = handleMessage;
    w.onerror = () => {
      useTranslate.setState({
        ready: false,
        busy: false,
        download: null,
        status: "error",
        error: "Worker failed",
      });
      initPromise = null;
      worker = null;
    };
    worker = w;
    await new Promise<void>((resolve, reject) => {
      waiters.set("ready", { resolve, reject });
      w.postMessage({ type: "init", wasm }, [wasm]);
    });
  })();
  try {
    await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

async function fetchPackCompressed(
  file: string,
  label: string,
  estMb: number,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const cached = await loadModel(TT_PREFIX + file).catch(() => undefined);
  if (cached && cached.byteLength > 0) return cached;

  const totalEst = estMb * 1e6;
  useTranslate.setState({
    download: { label, size: 0, total: totalEst, phase: "download" },
  });
  let res = await fetch(TT_REMOTE + file + ".gz", { signal });
  if (!res.ok) res = await fetch(TT_REMOTE + file, { signal });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);

  const total = Number(res.headers.get("content-length")) || totalEst;
  const reader = res.body!.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  let last = 0;
  while (true) {
    const { done, value } = await reader.read();
    signal.throwIfAborted();
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (performance.now() - last > 80) {
      last = performance.now();
      useTranslate.setState({
        download: { label, size, total, phase: "download" },
      });
    }
  }
  const bytes = await new Blob(chunks).arrayBuffer();
  await saveModel(TT_PREFIX + file, bytes).catch(() => {});
  await refreshInstalledPacks();
  return bytes;
}

async function ensurePack(
  pack: ReturnType<typeof requiredPacks>[number],
  signal: AbortSignal,
) {
  if (loadedInWorker.has(pack.key)) return;
  const label =
    pack.kind === "core"
      ? "core"
      : `${langName(pack.lang)} (${
          pack.kind === "lang"
            ? "vocab"
            : pack.kind === "in"
              ? "input"
              : "output"
        })`;
  const compressed = await fetchPackCompressed(
    pack.file,
    label,
    pack.estMb,
    signal,
  );
  signal.throwIfAborted();
  useTranslate.setState({
    download: { label, size: 0, total: 0, phase: "unpack" },
  });
  const buf = await unpack(compressed);
  signal.throwIfAborted();
  useTranslate.setState({
    download: { label, size: 0, total: 0, phase: "load" },
  });
  await new Promise<void>((resolve, reject) => {
    waiters.set(pack.key, { resolve, reject });
    if (pack.kind === "core") {
      worker!.postMessage({ type: "core", buf }, [buf]);
    } else {
      worker!.postMessage(
        { type: "pack", kind: pack.kind, lang: pack.lang, buf },
        [buf],
      );
    }
  });
}

export async function runTranslate(src: string, tgt: string) {
  const state = useTranslate.getState();
  const text = state.input;
  if (!text.trim()) {
    useTranslate.setState({ output: "", status: "", error: "" });
    return;
  }
  if (src === tgt) {
    useTranslate.setState({
      output: text,
      status: "same",
      error: "",
      busy: false,
    });
    return;
  }

  activeAbort?.abort();
  const controller = new AbortController();
  activeAbort = controller;
  const id = ++reqId;
  const ctrl =
    state.formality |
    state.speaker |
    state.listener |
    ((state.variant & 7) << 7);

  useTranslate.setState({
    busy: true,
    error: "",
    status: "preparing",
    steps: 0,
    ms: 0,
    firstMs: 0,
  });

  try {
    await ensureWorker();
    controller.signal.throwIfAborted();
    for (const pack of requiredPacks(src, tgt)) {
      await ensurePack(pack, controller.signal);
    }
    controller.signal.throwIfAborted();
    useTranslate.setState({ download: null, status: "translating" });
    worker!.postMessage({ type: "translate", id, src, tgt, text, ctrl });
  } catch (err) {
    if (controller.signal.aborted) return;
    useTranslate.setState({
      busy: false,
      download: null,
      status: "error",
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export function cancelTranslateDownload() {
  activeAbort?.abort();
  activeAbort = null;
  reqId++;
  useTranslate.setState({
    busy: false,
    download: null,
    status: "",
    error: "",
  });
}

export async function removeTranslatePack(file: string) {
  await removeModel(TT_PREFIX + file);
  if (file === "core.ttpack") loadedInWorker.delete("core");
  else if (file.endsWith("_in.ttpack"))
    loadedInWorker.delete("in:" + file.slice(0, -10));
  else if (file.endsWith("_out.ttpack"))
    loadedInWorker.delete("out:" + file.slice(0, -11));
  else if (file.endsWith(".ttpack"))
    loadedInWorker.delete("lang:" + file.slice(0, -7));
  if (worker) {
    await new Promise<void>((resolve) => {
      waiters.set("evict:" + file, { resolve, reject: () => resolve() });
      worker!.postMessage({ type: "evict", file });
    });
  }
  await refreshInstalledPacks();
}

export async function clearAllTranslatePacks() {
  const list = [...useTranslate.getState().installed];
  for (const file of list) {
    await removeTranslatePack(file);
  }
}
