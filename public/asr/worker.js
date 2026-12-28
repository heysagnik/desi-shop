/* Single-threaded tinyasr session. API: https://github.com/dkaraush/tinyasr/blob/HEAD/include/tinyasr.h */
const GREEDY = 1;
const ERR_BYTES = 512;
let asr;
let session = 0;

const memory = () => new Uint8Array(asr.memory.buffer);

function readString(pointer) {
  if (!pointer) return "";
  const bytes = memory();
  let end = pointer;
  while (bytes[end]) end++;
  return new TextDecoder().decode(bytes.slice(pointer, end));
}

function withBytes(bytes, read) {
  const pointer = asr.tinyasr_alloc(bytes.length);
  memory().set(bytes, pointer);
  try {
    return read(pointer, bytes.length);
  } finally {
    asr.tinyasr_dealloc(pointer, bytes.length);
  }
}

function create(make) {
  const error = asr.tinyasr_alloc(ERR_BYTES);
  memory()[error] = 0;
  const handle = make(error);
  const message = readString(error);
  asr.tinyasr_dealloc(error, ERR_BYTES);
  if (!handle) throw new Error(message || "tinyasr failed to start");
  return handle;
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buffer = await res.arrayBuffer();
  const head = new Uint8Array(buffer, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) return new Uint8Array(buffer);
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A module using one relaxed SIMD instruction: valid only where the browser supports them. */
const RELAXED_SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11,
]);
const runtime = () => (WebAssembly.validate(RELAXED_SIMD_PROBE) ? "tinyasr-relaxed.wasm" : "tinyasr.wasm");

async function init({ base, language, model }) {
  const [wasm, weights, vad] = await Promise.all(
    [runtime(), `${model}.tzf.gz`, "silero_vad.onnx.gz"].map((file) => download(base + file)),
  );
  const env = { now: () => performance.now() / 1000 };
  asr = (await WebAssembly.instantiate(wasm, { env })).instance.exports;

  const models = withBytes(weights, (w, wLength) =>
    withBytes(vad, (v, vLength) => create((error) => asr.tinyasr_load(w, wLength, v, vLength, error, ERR_BYTES))),
  );
  session = withBytes(new TextEncoder().encode(`${language}\0`), (code) =>
    create((error) => asr.tinyasr_session_new(models, code, asr.tinyasr_clock(), GREEDY, 0, error, ERR_BYTES)),
  );
}

function push(samples) {
  const size = samples.length * 4;
  const pointer = asr.tinyasr_alloc(size);
  new Float32Array(asr.memory.buffer, pointer, samples.length).set(samples);
  try {
    return JSON.parse(readString(asr.tinyasr_session_push(session, pointer, samples.length)));
  } finally {
    asr.tinyasr_dealloc(pointer, size);
  }
}

onmessage = async ({ data }) => {
  try {
    if (data.type === "init") {
      await init(data);
      postMessage({ type: "ready" });
    } else if (session) {
      const events = push(data.samples);
      if (events.length) postMessage({ type: "events", events });
    }
  } catch (err) {
    postMessage({ type: "error", message: String(err) });
  }
};
