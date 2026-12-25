/**
 * Builds the website as static files and copies them into the Android project,
 * then runs Gradle. Pass --web-only to stop before Gradle.
 */
import { cpSync, existsSync, readdirSync, renameSync, rmSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const androidDir = join(root, "android")
const exported = join(root, ".next-android")
const assets = join(androidDir, "app", "src", "main", "assets", "web")
const windows = process.platform === "win32"

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", ...options })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

rmSync(exported, { recursive: true, force: true })
run(process.execPath, ["scripts/vendor-cubing.mjs"])
run(process.execPath, [join("node_modules", "next", "dist", "bin", "next"), "build"], {
  env: { ...process.env, CUBERVERSE_TARGET: "android" },
})
if (!existsSync(join(exported, "timer", "index.html"))) {
  throw new Error(`The static export is missing from ${exported}`)
}

// Next turns a segment path into a flat file name by replacing "/" with ".",
// which misses the "\" of Windows: the router asks for __next.timer.__PAGE__.txt
// but finds only __next.timer/__PAGE__.txt. Flatten those folders ourselves.
for (const entry of readdirSync(exported, { recursive: true, withFileTypes: true })) {
  if (!entry.isDirectory() || !entry.name.startsWith("__next.")) continue
  const folder = join(entry.parentPath, entry.name)
  for (const file of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const from = join(file.parentPath, file.name)
    const flatName = [entry.name, ...relative(folder, from).split(sep)].join(".")
    renameSync(from, join(entry.parentPath, flatName))
  }
  rmSync(folder, { recursive: true })
}

rmSync(assets, { recursive: true, force: true })
cpSync(exported, assets, { recursive: true })
console.log(`Copied the site into ${assets}`)

if (!process.argv.includes("--web-only")) {
  run(join(androidDir, windows ? "gradlew.bat" : "gradlew"), ["assembleRelease"], {
    cwd: androidDir,
    shell: windows,
  })
  console.log("APK: android/app/build/outputs/apk/release/app-release.apk")
}
