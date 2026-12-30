import { strToU8, zipSync } from "fflate";
import type { Project } from "./domain";
import { loadAudio } from "./storage";
import { notify, tr } from "./store";
export async function exportZip(items: Project[]) {
  notify(tr("Собираю архив…", "Preparing archive…"));
  const files: Record<string, Uint8Array> = {
    "plume.json": strToU8(JSON.stringify(items, null, 2)),
  };
  for (const p of items) {
    const name =
      p.id.slice(0, 8) +
      "-" +
      p.title.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 72);
    if (p.kind === "translation") {
      files[name + "." + (p.src || "source") + ".txt"] = strToU8(p.text);
      files[name + "." + (p.tgt || "translation") + ".txt"] = strToU8(
        p.translation ?? "",
      );
    } else {
      files[name + ".txt"] = strToU8(p.text);
    }
    if (p.audio) {
      const blob = await loadAudio(p.id);
      if (!blob) throw Error("Missing recording");
      files[name + "." + p.ext] = new Uint8Array(await blob.arrayBuffer());
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
      type: "application/zip",
    }),
  );
  a.download = "Plume.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  notify(tr("Архив готов", "Archive ready"));
}
