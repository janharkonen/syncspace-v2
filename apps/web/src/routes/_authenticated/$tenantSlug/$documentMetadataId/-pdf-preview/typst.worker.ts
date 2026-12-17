// Compiles Typst documents off the main thread, so typing stays smooth while the
// preview re-renders on every keystroke.

import interBoldItalicUrl from "@expo-google-fonts/inter/700Bold_Italic/Inter_700Bold_Italic.ttf?url";
import interBoldUrl from "@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url";
import interItalicUrl from "@expo-google-fonts/inter/400Regular_Italic/Inter_400Regular_Italic.ttf?url";
import interRegularUrl from "@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url";
import interSemiBoldUrl from "@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf?url";
import { CompileFormatEnum, createTypstCompiler } from "@myriaddreamin/typst.ts/compiler";
import { loadFonts } from "@myriaddreamin/typst.ts/dist/esm/options.init.mjs";
import { createTypstRenderer } from "@myriaddreamin/typst.ts/renderer";
import compilerWasmUrl from "@myriaddreamin/typst-ts-web-compiler/wasm?url";
import rendererWasmUrl from "@myriaddreamin/typst-ts-renderer/wasm?url";
import type { TypstJob, TypstWorkerRequest, TypstWorkerResponse } from "./protocol";

const MAIN_FILE_PATH = "/main.typ";
const DATA_FILE_PATH = "/data.json";

// Fonts are bundled and served from our own origin: typst.ts would otherwise fetch
// its default fonts from a third-party CDN, which leaks the user's IP address.
const FONT_URLS = [
  interRegularUrl,
  interItalicUrl,
  interSemiBoldUrl,
  interBoldUrl,
  interBoldItalicUrl,
];

const compiler = createTypstCompiler();
const renderer = createTypstRenderer();

const ready = Promise.all([
  compiler.init({
    getModule: () => compilerWasmUrl,
    beforeBuild: [loadFonts(FONT_URLS, { assets: false })],
  }),
  renderer.init({ getModule: () => rendererWasmUrl }),
]);

let currentSource: string | undefined;
const encoder = new TextEncoder();

async function compile(job: TypstJob, format: CompileFormatEnum): Promise<Uint8Array> {
  await ready;
  // Only re-parse the template when it changes; data edits stay incremental
  if (job.source !== currentSource) {
    compiler.addSource(MAIN_FILE_PATH, job.source);
    currentSource = job.source;
  }
  compiler.mapShadow(DATA_FILE_PATH, encoder.encode(job.data));
  const { result, diagnostics } = await compiler.compile({
    mainFilePath: MAIN_FILE_PATH,
    format,
    diagnostics: "full",
  });
  if (!result) {
    const messages = (diagnostics ?? [])
      .filter((diagnostic) => diagnostic.severity === "error")
      .map((diagnostic) => `${diagnostic.path}:${diagnostic.range}: ${diagnostic.message}`);
    throw new Error(messages.join("\n") || "Typst compilation failed");
  }
  return result;
}

function reply(response: TypstWorkerResponse) {
  const transfer = response.ok && response.format === "pdf" ? [response.output.buffer] : [];
  self.postMessage(response, { transfer });
}

self.addEventListener("message", async (event: MessageEvent<TypstWorkerRequest>) => {
  const { id, format, ...job } = event.data;
  try {
    if (format === "pdf") {
      const pdf = await compile(job, CompileFormatEnum.pdf);
      reply({ id, ok: true, format, output: new Uint8Array(pdf) });
    } else {
      const vector = await compile(job, CompileFormatEnum.vector);
      const svg = await renderer.renderSvg({
        format: "vector",
        artifactContent: vector,
        // Leave out the interactive script; the preview only needs the pages and their styles
        data_selection: { body: true, defs: true, css: true, js: false },
      });
      reply({ id, ok: true, format, output: svg });
    }
  } catch (error) {
    reply({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
