# DUCK!

A multiplayer browser game for up to 8 ducks. Walk around an island city, pick things up with your mind, and throw them through buildings.

Made with TypeScript, Three.js and PurrNet Cheetah, which runs the same match on every player's machine.

## Run it

```sh
npm install
npm run dev
```

Open http://localhost:5173. Press Ctrl+C in the terminal to stop it.

## Play with a friend

`npm run dev` only serves your own computer. To get a link you can send someone, run:

```sh
npm run share
```

It builds the game, puts it online and prints the link. Open that link, choose **New Game**, and send what **Copy Invite Link** gives you. Anyone with the link can play. The link stays up until nobody has played it for 7 days, and a room lasts up to an hour.

To try two players by yourself, open a second window with the invite link.

## Controls

| Input | Action |
|---|---|
| Mouse | Look |
| W A S D | Move. Under water, swim the way you look |
| Shift | Sprint |
| Space | Jump, or swim up. It also gets you out of a throw after 2.5 seconds in the air |
| Shift + Space | Hold to charge a telekinetic jump, release Space to launch |
| E | Grab what's under the crosshair |
| Mouse wheel | Push or pull what you hold |
| Left mouse button | Hold to charge a throw, release to throw |
| Right mouse button | Drop |
| P | First or third person |
| 1 to 5 | Spin, dance, backflip, point, silent quack |
| R | Tap to send your duck back. Hold to reset the city for everyone |
| Esc | Pause menu. The match keeps running |
| I | Frame rate and match time |

## Add a sound

Put the file in `src/sfx`, named as in the list at the top of `src/page/audio.ts`, such as `grab.mp3`. It plays as soon as the page reloads. Names without a file are silent. Every name has one now, so a new file replaces an old one. `src/sfx/CREDITS.md` says where the downloaded ones came from.

A sound can also list `files` of any name, and then it plays one of them at random each time, as `impact` does. `node tests/sounds.mjs` checks what plays and when.

## Where things are

- `src/match`: what decides the game. It runs on every machine and has to give the same result on each. `tuning.ts` holds the gameplay numbers, `city.ts` builds the island and `kinds.ts` lists the objects.
- `src/page`: what one player sees and hears.
- `src/game`: written by the build. Don't edit it.
- `tests`: scripts that play the game in Chrome, such as `node tests/destruction.mjs`. Each starts and stops its own server.
- `DECISIONS.md`: why things are the way they are, and what was measured.

## Deploy

`vercel.json` is ready, and nothing has been deployed. Online rooms on your own site need a PurrNet project key in the environment variable `VITE_PURRNET_KEY`. It ends up in the page, so use a publishable key and never one that starts with `sk_`.
