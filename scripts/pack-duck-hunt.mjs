// Puts a Unity web build of Duck Hunt into the site.
//
//   node scripts/pack-duck-hunt.mjs C:/path/to/DuckHuntWeb/WebBuild/duck-hunt
//
// The files are gzipped here and unpacked by the page (src/components/duck-hunt/loadGame.ts), so the
// host needs no special settings. Each build gets its own folder name, so browsers can cache it for good.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";

const source = process.argv[2];
if (!source)
  throw new Error("Say where the Unity build is: node scripts/pack-duck-hunt.mjs <folder>");

/** GitHub warns about files over 50 MB, so bigger ones are split. */
const PART_SIZE = 40 * 1024 * 1024;
const root = path.join(import.meta.dirname, "..");
const games = path.join(root, "public", "games");
const buildFolder = path.join(source, "Build");
const names = await readdir(buildFolder);

function find(ending) {
  const name = names.find((file) => file.endsWith(ending));
  if (!name) throw new Error(`No ${ending} file in ${buildFolder}`);
  return readFile(path.join(buildFolder, name));
}

const [loader, data, framework, code] = await Promise.all(
  [".loader.js", ".data", ".framework.js", ".wasm"].map(find),
);
const hash = createHash("sha256");
for (const file of [loader, data, framework, code]) hash.update(file);
const folder = `duck-hunt-${hash.digest("hex").slice(0, 10)}`;
const target = path.join(games, folder);
await mkdir(target, { recursive: true });

let bytes = 0;
async function pack(name, contents) {
  const packed = await promisify(gzip)(contents, { level: 9 });
  bytes += packed.length;
  const parts = [];
  for (let start = 0; start < packed.length; start += PART_SIZE) {
    const part = `${name}-${parts.length + 1}.bin`;
    await writeFile(path.join(target, part), packed.subarray(start, start + PART_SIZE));
    parts.push(part);
  }
  return parts;
}

await writeFile(path.join(target, "loader.js"), loader);
const build = {
  folder: `/games/${folder}`,
  loader: "loader.js",
  data: await pack("data", data),
  framework: await pack("framework", framework),
  code: await pack("code", code),
  bytes,
};
await writeFile(
  path.join(root, "src", "components", "duck-hunt", "build.json"),
  // (short lists stay on one line, the way the code formatter wants them)
  `${JSON.stringify(build, null, 2).replace(/\[\s+([^\]]*?)\s+\]/g, (_, list) => `[${list.replace(/\s+/g, " ")}]`)}\n`,
);

// Older builds of this game are no longer used by the page.
for (const old of await readdir(games)) {
  if (/^duck-hunt-[0-9a-f]{10}$/.test(old) && old !== folder) {
    await rm(path.join(games, old), { recursive: true });
  }
}
console.log(`${folder}: ${(bytes / 1024 / 1024).toFixed(1)} MB to download`);
