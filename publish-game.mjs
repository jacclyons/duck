#!/usr/bin/env node
// Publishes a web build of a game, made with any engine, and prints the link to play it.
// https://purrnet.dev/docs - needs Node.js 18 or newer and nothing else.
//
//   node publish-game.mjs <build folder> --title "My game"
//
// With no project the game is temporary: it is deleted after days without a play. To keep it, publish to a PurrNet
// project: an AI client connected to PurrNet gets a key for that (publish_web_game), given here in PURRNET_PUBLISH_KEY.
//
// A project's game can go on the public games site (https://purrnet.dev/games) in the same run. It is unlisted without:
//
//   --list --by "Your name" --description "What it is" [--tags puzzle,co-op] [--cover cover.jpg]
//
// What it writes: .purrnet-web-game-<build folder>.json beside the build folder, so publishing again updates the same
// link. It holds the token that manages a temporary game: keep it out of a public repository. And .purrnet/web-games.json
// in your user folder, with your last temporary games, so one link can keep them all.
import { mkdir, open, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const SITE = (process.env.PURRNET_SITE || "https://purrnet.dev").replace(/\/+$/, "");
const ATTEMPTS = 5;
const PARALLEL = 4;
/** Games remembered per folder and per user: as many as one network may keep temporarily. */
const KEPT_GAMES = 5;
const MB = 1024 * 1024;
/** Left behind by systems and engines, never part of a game. */
const SKIPPED = /^(\.|__MACOSX$|Thumbs\.db$|desktop\.ini$)|_(DoNotShip|ButDontShipItWithYourGame)$/;

/** Keys and certificates with their key: the site refuses the same. */
const PRIVATE_KEY = /\.(pem|key|pfx|p12|jks|keystore)$/i;
/** What a project's own folder holds, and a web build never does. */
const PROJECT_FILE = /^(package\.json|node_modules|ProjectSettings|project\.(?!json$)\w+)$/;

class Problem extends Error {}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Keys and the game itself go to the site: only over https, except to this machine. */
function checkSite() {
  if (!/^(https:\/\/[^/@]+|http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?)$/.test(SITE)) throw new Problem(`PURRNET_SITE is "${SITE}": it must be an https address.`);
}

function readArguments(args) {
  const options = { folder: null, title: null, isNew: false, list: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--title") options.title = args[++i] ?? "";
    else if (args[i] === "--list") options.list = true;
    else if (["--by", "--description", "--tags", "--cover"].includes(args[i])) options[args[i].slice(2)] = args[++i] ?? "";
    else if (args[i] === "--new") options.isNew = true;
    else if (args[i].startsWith("--")) throw new Problem(`Unknown option ${args[i]}. Use: node publish-game.mjs <build folder> [--title "My game"] [--new]`);
    else if (options.folder) throw new Problem(`One folder at a time: ${options.folder} and ${args[i]} were given. Put quotes around a path with spaces.`);
    else options.folder = args[i];
  }
  if (!options.folder) throw new Problem('Say which folder holds the web build: node publish-game.mjs <build folder> --title "My game"');
  const extra = ["by", "description", "tags", "cover"].find((name) => options[name] !== undefined);
  if (extra && !options.list) throw new Problem(`--${extra} is for the games site: add --list to put the game there.`);
  return options;
}

async function filesOf(root, at = "") {
  const found = [];
  for (const entry of await readdir(join(root, at), { withFileTypes: true })) {
    if (SKIPPED.test(entry.name)) continue;
    const path = at ? `${at}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...(await filesOf(root, path)));
    else if (entry.isFile()) found.push({ path, size: (await stat(join(root, path))).size });
    // A link could bring in a file from anywhere on this machine: left out.
    else console.warn(`Left out ${path}: it is a link, not a file.`);
  }
  return found;
}

/** The folder with index.html: the one given, or the only one inside it that has it. */
async function buildFolder(given) {
  const root = resolve(given);
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) throw new Problem(`${root} is not a folder. Build the game for the web first, then give the folder that holds its index.html.`);
  const has = (folder) => stat(join(folder, "index.html")).then((s) => s.isFile(), () => false);
  // Everybody can download what is published: a project's source and settings are not to be
  const notProject = async (folder) => {
    const project = (await readdir(folder)).find((name) => PROJECT_FILE.test(name));
    if (!project) return folder;
    const builds = [];
    for (const name of ["dist", "build", "builds/web", "Builds/Web", "export"]) if (await has(join(folder, name))) builds.push(name);
    throw new Problem(`${folder} holds ${project}, so it is the project and not its web build. Build the game for the web, then give the folder it was built into${builds.length ? `, which looks to be ${join(folder, builds[0])}` : ""}.`);
  };
  await notProject(root);
  if (await has(root)) return root;
  const inside = [];
  for (const entry of await readdir(root, { withFileTypes: true })) if (entry.isDirectory() && (await has(join(root, entry.name)))) inside.push(join(root, entry.name));
  if (inside.length === 1) return notProject(inside[0]);
  throw new Problem(`There is no index.html in ${root}. Give the folder the engine exported to. If the engine lets you name the exported page, name it index.html.`);
}

/** The game's page on the games site. The game itself is up by now, so what fails here says so. */
async function list(options, gameId, key, cover) {
  const tags = options.tags?.split(",").map((tag) => tag.trim()).filter(Boolean);
  try {
    if (cover) await call(`/api/web-games/${gameId}/cover`, { method: "PUT", token: key, body: cover, type: "image/jpeg" });
    const { page } = await call("/api/web-games", { token: key, json: { action: "list", gameId, listed: true, creator: options.by, description: options.description, tags } });
    console.log(`\nIts page on the games site, where anyone can find it:\n${page}`);
  } catch (err) {
    if (!(err instanceof Problem)) throw err;
    throw new Problem(`The game is published at the link above, but it is not on the games site as you asked: ${err.message}`);
  }
}

async function call(path, { method = "POST", token, body, json, type = "application/octet-stream" } = {}) {
  for (let attempt = 1; ; attempt++) {
    const headers = { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": json ? "application/json" : type };
    // Never sent on to wherever an answer points: the keys are for this site alone.
    const response = await fetch(SITE + path, { method, headers, redirect: "manual", body: json ? JSON.stringify(json) : body }).catch((err) => ({ failed: err }));
    // Null when the connection broke halfway through the answer: what was asked for may be done, and is asked again.
    const answer = response.failed ? null : await response.json().catch(() => null);
    if (response.ok && answer) return answer;
    const wait = Number(response.headers?.get("retry-after")) || 2 ** attempt;
    const again = response.failed || response.ok || response.status >= 500 || (response.status === 429 && answer?.code !== "too_many_temporary_games");
    if (!again || attempt >= ATTEMPTS || wait > 60) {
      const problem = new Problem(answer?.error || (response.failed || response.ok ? `${SITE} could not be reached. Check the internet connection and try again.` : `${SITE} answered ${response.status}. Try again in a few minutes.`));
      problem.code = answer?.code;
      throw problem;
    }
    await sleep(wait * 1000);
  }
}

/**
 * This user's temporary games, `game` first, from whatever folder they were published. Only a convenience: where the
 * list cannot be read or written, it is `game` alone. The website leaves out those that are gone or in a project.
 */
async function temporaryGames(game) {
  const folder = join(homedir(), ".purrnet");
  const path = join(folder, "web-games.json");
  const all = await readFile(path, "utf8").then(JSON.parse).catch(() => null);
  const known = Array.isArray(all?.[SITE]) ? all[SITE].filter((old) => old?.gameId && old.manageToken && old.gameId !== game.gameId) : [];
  const games = [game, ...known].slice(0, KEPT_GAMES);
  // Written whole or not at all: another publish may be reading it.
  const written = `${path}.${process.pid}`;
  await mkdir(folder, { recursive: true, mode: 0o700 })
    .then(() => writeFile(written, `${JSON.stringify({ ...all, [SITE]: games }, null, 2)}\n`, { mode: 0o600 }))
    .then(() => rename(written, path))
    .catch(() => {});
  return games;
}

async function sendFile(root, plan, file, sent) {
  const handle = await open(join(root, file.path), "r");
  try {
    for (let chunk = 0; chunk < file.chunks; chunk++) {
      const start = chunk * plan.chunkBytes;
      const piece = Buffer.alloc(Math.min(plan.chunkBytes, file.size - start));
      let filled = 0;
      while (filled < piece.length) {
        const { bytesRead } = await handle.read(piece, filled, piece.length - filled, start + filled);
        if (!bytesRead) throw new Problem(`${file.path} changed while it was being published. Wait for the build to finish and publish again.`);
        filled += bytesRead;
      }
      await call(`/api/web-games/uploads/${plan.buildId}/${file.idx}/${chunk}`, { method: "PUT", token: plan.uploadToken, body: piece });
      sent(piece.length);
    }
  } finally {
    await handle.close();
  }
}

async function main() {
  const options = readArguments(process.argv.slice(2));
  checkSite();
  const root = await buildFolder(options.folder);
  const files = await filesOf(root);
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const secret = files.find((file) => PRIVATE_KEY.test(file.path));
  if (secret) throw new Problem(`${secret.path} looks like a private key, and everybody can download what is published. Take it out of ${root}, or rename it if it is part of the game.`);
  if (files.some((file) => file.path.endsWith(".map"))) console.warn("This build has source maps (.map), so anyone can read the game's source. Turn them off in the build if you mind.");
  const key = process.env.PURRNET_PUBLISH_KEY || null;
  if (options.list && !key) throw new Problem("Only a game in a PurrNet project can be on the games site. Publish without --list, or give a project's key in PURRNET_PUBLISH_KEY.");
  // Read before anything is sent: a wrong path stops here.
  const cover = options.cover
    ? await readFile(resolve(options.cover)).catch(() => {
        throw new Problem(`The cover ${resolve(options.cover)} could not be read.`);
      })
    : null;
  if (cover && !(cover[0] === 0xff && cover[1] === 0xd8)) throw new Problem("The cover must be a JPEG, at most 1280 × 720 pixels and 500 KB. The project's Web games page takes any picture.");
  // A file per build folder: several published at the same time never write over each other's.
  const notePath = join(dirname(root), `.purrnet-web-game-${basename(root)}.json`);
  const notes = await readFile(notePath, "utf8").then(JSON.parse).catch(() => ({}));
  // One entry per site and kind of game: a key publishes to a project, no key a temporary game. A key does not say which
  // project it is for, so a folder published to several keeps a game of each, the last one first.
  const noteKey = `${SITE} ${key ? "project" : "temporary"}`;
  const before = [notes[noteKey] ?? []].flat();

  // Before anything is started: a game this folder cannot remember would get a new link every time.
  const remember = () =>
    writeFile(notePath, `${JSON.stringify(notes, null, 2)}\n`, { mode: 0o600 }).catch((err) => {
      throw new Problem(`${notePath} could not be written (${err.code ?? err.message}). It remembers the game's link for the next publish: make the folder writable, or move the build to one that is.`);
    });
  await remember();

  // Sent again after a lost answer, the same request does not make a second game.
  const publish = (game) =>
    call("/api/web-games", {
      token: key,
      json: { action: "publish", files, title: options.title ?? (game ? undefined : basename(root)), gameId: game?.gameId, manageToken: game?.manageToken, requestId: randomBytes(32).toString("hex") },
    });
  let plan;
  let known;
  for (const game of options.isNew ? [] : before) {
    try {
      plan = await publish(game);
      known = game;
      break;
    } catch (err) {
      if (err.code !== "game_not_found") throw err;
    }
  }
  if (!plan) {
    if (before.length && !options.isNew) console.log("The game published from here before is gone or in another project: publishing a new one, with a new link.");
    plan = await publish(null);
  }
  // Written before the upload, so one that is cut off can still be continued under the same link.
  const manageToken = plan.manageToken ?? known?.manageToken ?? undefined;
  const others = key ? before.filter((game) => game.gameId !== plan.gameId).slice(0, KEPT_GAMES - 1) : [];
  notes[noteKey] = [{ gameId: plan.gameId, manageToken }, ...others];
  await remember();
  // The site says which files it wants: only ones that were listed for it, never another file of this machine.
  const listed = new Map(files.map((file) => [file.path, file.size]));
  const unknown = plan.files.find((file) => listed.get(file.path) !== file.size);
  if (unknown) throw new Problem(`${SITE} asked for "${unknown.path}", which is not one of the files of this build. Nothing was sent. Get publish-game.mjs again and publish once more.`);

  console.log(`Publishing ${files.length} files, ${(total / MB).toFixed(1)} MB`);
  let done = 0;
  let shown = 0;
  const sent = (bytes) => {
    done += bytes;
    const percent = total ? Math.floor((done / total) * 100) : 100;
    if (percent >= shown + 10) console.log(`${(shown = percent)}%`);
  };
  const queue = [...plan.files];
  const worker = async () => {
    try {
      for (let file = queue.shift(); file; file = queue.shift()) await sendFile(root, plan, file, sent);
    } catch (err) {
      // One file that cannot go up ends the publish: the others stop with it.
      queue.length = 0;
      throw err;
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  const game = await call(`/api/web-games/uploads/${plan.buildId}/finish`, { token: plan.uploadToken });

  console.log(`\nPlay it here, and send the link to anyone:\n${game.url}`);
  if (options.list) await list(options, plan.gameId, key, cover);
  if (manageToken) console.log(`\n${notePath} holds the token that manages this game: do not commit it to a public repository.`);
  if (game.temporary) {
    const mine = await temporaryGames({ gameId: plan.gameId, manageToken });
    const others = mine.length > 1 ? " It offers your other temporary games too." : "";
    console.log(`\nThis is a temporary link, not for a real release: it is deleted after ${game.daysWithoutPlay} days without a play. To keep it up, open this link and pick a PurrNet project.${others} The link is only for you:\n${SITE}/keep-game#${mine.map((kept) => `game=${kept.gameId}&token=${kept.manageToken}`).join("&")}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Problem ? err.message : err);
  process.exitCode = 1;
});
