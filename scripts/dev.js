// Development: starts the backend (auto-restart) and the UI (Vite hot reload) together,
// in one terminal. Installs dependencies first if they are missing. No Docker needed:
// the database is a SQLite file created by the backend.
//
// Usage (from the project folder):  npm run dev        Stop with Ctrl+C.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const isWindows = process.platform === "win32";

const services = [
  { name: "backend ", dir: "backend-service", color: "\x1b[36m" },
  { name: "frontend", dir: "frontend-service", color: "\x1b[35m" },
];

for (const s of services) {
  const cwd = path.join(root, s.dir);
  if (!fs.existsSync(path.join(cwd, "node_modules"))) {
    console.log(`Installing ${s.dir} dependencies...`);
    const r = spawnSync("npm", ["install"], { cwd, stdio: "inherit", shell: true });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
}

const children = services.map((s) => {
  const child = spawn("npm", ["run", "dev"], { cwd: path.join(root, s.dir), shell: true });
  const prefix = `${s.color}[${s.name}]\x1b[0m `;
  const print = (stream) => (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) if (line) stream.write(prefix + line + "\n");
  };
  child.stdout.on("data", print(process.stdout));
  child.stderr.on("data", print(process.stderr));
  child.on("exit", (code) => {
    console.log(`${prefix}stopped (exit code ${code})`);
    stopAll();
  });
  return child;
});

let stopping = false;
function stopAll() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // On Windows, npm runs through cmd.exe: stop the whole process tree.
    if (isWindows) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(0), 300);
}

process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);

console.log("\nUI:     http://localhost:5173");
console.log("Mocks:  http://localhost:5173/mock/<path>  (or http://localhost:8000/mock/<path>)");
console.log("Press Ctrl+C to stop both.\n");
