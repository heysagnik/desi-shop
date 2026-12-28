// Runs Next.js (`dev` or `start`) together with the local NeuTTS voice server.
import { spawn } from "node:child_process";

const python = process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python";

const run = (command, args) => spawn(command, args, { stdio: "inherit" });

const voice = run(python, ["api/speak.py"]);
const web = run(process.execPath, ["node_modules/next/dist/bin/next", ...process.argv.slice(2)]);

voice.on("error", () => console.error("Voice is off: run `npm run setup` first."));
voice.on("exit", (code) => code && console.error("Voice server stopped; text chat still works."));
web.on("exit", (code) => {
  voice.kill();
  process.exitCode = code ?? 0;
});
