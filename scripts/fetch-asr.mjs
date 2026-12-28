// Downloads the tinyasr runtime (GPL-3.0) and English models into public/asr/vendor.
import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const RUNTIME = "https://raw.githubusercontent.com/dkaraush/tinyasr/HEAD/web/";
const MODELS = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/";
const FILES = [
  [RUNTIME, "tinyasr.wasm"],
  [RUNTIME, "tinyasr-relaxed.wasm"],
  [MODELS, "en-ru-uk.tzf.gz"],
  [MODELS, "silero_vad.onnx.gz"],
];
const ATTEMPTS = 4;
const OUT = new URL("../public/asr/vendor/", import.meta.url);

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt === ATTEMPTS) throw new Error(`${url}: ${res.status}`);
    await sleep(attempt * 2000);
  }
}

await mkdir(OUT, { recursive: true });
for (const [base, name] of FILES) {
  const target = new URL(name, OUT);
  if (await stat(target).catch(() => null)) continue;
  const partial = new URL(`${name}.part`, OUT);
  await writeFile(partial, await download(base + name));
  await rename(partial, target);
  console.log(`fetched ${name}`);
}
