import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";

export default defineConfig({
  base: "./",
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
  plugins: [
    react(),
    tailwind(),
    {
      name: "plume-offline",
      apply: "build",
      writeBundle(options, bundle) {
        const dir = options.dir!;
        const files = [
          ...Object.keys(bundle),
          "manifest.webmanifest",
          "192.png",
          "512.png",
          "tinyasr.wasm",
          "tinytranslate.wasm",
          "silero_vad.onnx.gz",
          "tinypar.tpar.gz",
          "latin.woff2",
          "cyrillic.woff2",
        ];
        const worker = readFileSync("sw.js", "utf8");
        const hash = createHash("sha256").update(worker);
        for (const file of files) hash.update(readFileSync(dir + "/" + file));
        const version = "plume-" + hash.digest("hex").slice(0, 12);
        writeFileSync(
          dir + "/sw.js",
          "const version = " +
            JSON.stringify(version) +
            ", shell = " +
            JSON.stringify(["./", ...files]) +
            ";\n" +
            worker,
        );
        const licenses = [
          "react",
          "react-dom",
          "scheduler",
          "zustand",
          "tailwindcss",
          "fflate",
        ].map(
          (pkg) =>
            pkg +
            "\n" +
            readFileSync("node_modules/" + pkg + "/LICENSE", "utf8"),
        );
        writeFileSync(dir + "/THIRD-PARTY.txt", licenses.join("\n\n"));
        for (const file of [
          "LICENSE",
          "Remix-LICENSE.txt",
          "FONT-LICENSE",
          "ZIP-LICENSE",
          "NOTICE.txt",
        ])
          copyFileSync(file, dir + "/" + file);
      },
    },
  ],
});
