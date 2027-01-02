# DUCK!

A multiplayer browser game for up to 8 ducks. Pick a map, walk around it, pick things up with your mind, and throw them through buildings.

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

It builds the game, puts it online and prints the link. Open that link, choose **New Game** and a map, and send what **Copy Invite Link** gives you. Anyone with the link can play. The link stays up until nobody has played it for 7 days, and a room lasts up to an hour.

To try two players by yourself, open a second window with the invite link.

## The room list

**Join** lists the open rooms, with who opened them, the map and how many ducks are in. A switch under **New Game** keeps a room out of the list, and then only people with its code or link can join.

`npm run dev` lists the rooms of your own computer. Online, PurrNet keeps the list, and it needs a project:

1. On [purrnet.dev](https://purrnet.dev), make a free project. If its **Services** page has **Enable backend**, press it.
2. Copy the public key from **API keys**. It starts with `pk_pub_`.
3. Make a file called `.env.local` in this folder with the line `VITE_PURRNET_KEY=` and the key after it.
4. Run `npm run dev` and open a room. The first time, PurrNet answers with a link to sign in. Sign in, then open the room again.
5. Run `npm run share`.

Without a key the game still works online, with codes and links only.

## Maps

**New Game** and **Play Offline** ask for a map. Everyone in a room plays on the one it was opened with.

- **Duck City**: towers, a park and a beach on one island.
- **Sunset Keys**: six islands joined by bridges, and two without one that hold treasure.
- **Mount Waddle**: a snowy mountain with a town and a frozen lake. Ducks slide on the ice.

A blimp flies over every map, and hot-air balloons over the first two. You can stand on them. Throw something at one and it comes down burning, and blows up where it lands. Rebuilding the map brings them back.

## Story Mode

You are Subject 1, an experiment in a telekinesis lab on an island across the water from Duck City. Break out of your tank, wreck the machine that powers your collar, and leave through a wall. For now it has one level, for one player.

`src/match/lab.ts` builds the lab and `src/match/story.ts` has the level's rules. `src/page/story.ts` shows the goals, the voices and the end card, and `src/page/art/lab.ts` draws the tanks and the machine. `node tests/story.mjs` plays it.

## DuckDollars and the shop

Wrecking things earns DuckDollars:

| What you do | DuckDollars |
|---|---|
| Break a piece of a building, or make it fall | 1 each. A tower that comes down brings a few hundred |
| Tear a tree or a lamp post loose with a throw or a car | 5 |
| Obliterate one of the city's ducks | 25 |
| Obliterate a player | 100 |
| Bring down a balloon | 150 |
| Bring down the blimp | 300 |

A bonk pays nothing, and the same duck only pays again after 3 seconds.

The **Shop** is on the first screen and in the pause menu. It sells hats, faces, necks, backs, paint, trails and knockouts, which go off where you obliterate somebody. Pick something to see it on your duck, and drag the duck to turn it. Everyone in the room sees what you wear. None of it changes how you play.

Your money and your things stay in the browser you play in, because nobody signs in. Another browser, another device or the Home Screen app each has its own, and clearing the site's data clears them.

To add something to the shop, give it a new number, a name and a price in `src/page/catalog.ts` and a shape in `src/page/art/outfits.ts`. Never change or reuse a number, because players' browsers remember what they bought by it. What everything pays is in `src/match/tuning.ts`. The DuckDollar sign is `src/page/art/duckdollar.svg`. `node tests/shop.mjs` checks the money and the shop.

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
| F | Get into the car or bus beside you, or onto the scooter or bicycle. Again to get out |
| P | First or third person. Cars remember their own choice |
| 1 to 5 | Spin, dance, backflip, point, silent quack |
| R | Tap to send your duck back. Hold to rebuild the map for everyone |
| Esc | Pause menu. The match keeps running |
| I | Frame rate and match time |

In a car or a bus, or on a scooter or a bicycle:

| Input | Action |
|---|---|
| W and S | Drive, and brake or back up |
| A and D | Steer |
| Shift | Boost. At full boost a car or a bus goes through walls. A wall throws you off a scooter or a bicycle |
| Space | Drift |
| Left mouse button | Honk, or ring the bicycle's bell. Both scare the city's ducks |
| F | Get out. At speed that is a tumble |

A car seats four, a bus eight, and a scooter or a bicycle two. Whoever gets in first drives.

### On a phone or tablet

| Touch | Action |
|---|---|
| Left thumb | Move. Push to the edge of the circle to sprint |
| Drag anywhere else | Look, also while a finger holds a button |
| Jump, Big jump | Tap to jump. Hold Big jump to charge it, let go to launch |
| Grab | Grab what's under the crosshair. It lights up when there is something |
| Drive, Get out | Shows beside a car or a bus, and in one. Beside a scooter or a bicycle it says Ride, and on one Get off. While you drive, Jump becomes Drift and Grab becomes Honk |
| Throw, Drop, + and - | In place of Grab while you hold something. Hold Throw to charge it, drag to aim, let go |
| The three round buttons | Pause, first or third person, emotes |

Respawn and Rebuild the Island are in the pause menu.

## Put it on the Home Screen

The game has to be online first, with `npm run share`. Sharing again updates the same link, so the icon stays good.

A shared link goes away after 7 days without players, and the icon with it. To keep the link, open the second link that `npm run share` prints and pick the PurrNet project from [The room list](#the-room-list).

On an iPhone or iPad, open the link in Safari, tap Share (under ••• on newer versions) and choose Add to Home Screen. It then opens from its own icon with the whole screen to itself. Turn the phone on its side to play. It works upright too.

On Android, open the link in Chrome and choose Add to Home screen in its menu.

It still needs the internet, also to open. `node tests/icons.mjs` draws the icons again after the duck changes.

## Add a sound

Put the file in `src/sfx`, named as in the list at the top of `src/page/audio.ts`, such as `grab.mp3`. It plays as soon as the page reloads. Names without a file are silent. Every name has one now, so a new file replaces an old one. `src/sfx/CREDITS.md` says where the downloaded ones came from.

A sound can also list `files` of any name, and then it plays one of them at random each time, as `impact` does. `node tests/sounds.mjs` checks what plays and when.

## Where things are

- `src/match`: what decides the game. It runs on every machine and has to give the same result on each. `tuning.ts` holds the gameplay numbers, `city.ts`, `keys.ts` and `peak.ts` build the maps, `land.ts` makes their ground and `kinds.ts` lists the objects.
- `src/page`: what one player sees and hears. `art/themes.ts` holds the light, sky and water of each map.
- `public/maps`: the menu's pictures of the maps. `node tests/map-pictures.mjs` takes them again after a map changes.
- `src/game`: written by the build. Don't edit it.
- `src/page/shop.ts`, `booth.ts` and `wallet.ts`: the shop, the duck in it, and the money. `outfits.ts` and `flair.ts` draw what ducks wear and leave behind.
- `src/page/rooms.ts`: the list of open rooms. `tests/lobbies.ts` stands in for PurrNet's service on your own computer.
- `src/match/car.ts`: the cars. `src/page/art/cars.ts` has their four bodies, and `src/page/motor.ts` makes the sound of their engines. `node tests/drive.mjs` drives them.
- `src/match/ride.ts`: a parked bus, scooter or bicycle. `src/match/rides.ts`: how the bus, the scooter and the bicycle differ from a car: their seats, speeds, wheels and springs. `src/page/art/rides.ts` has their models, and `src/page/sway.ts` leans the two-wheelers.
- `src/page/touch.ts`: the controls on a touch screen. `public/manifest.json` and `public/icons` are for the Home Screen. `node tests/phone.mjs` plays with fingers.
- `tests`: scripts that play the game in Chrome, such as `node tests/destruction.mjs`. Each starts and stops its own server.
- `DECISIONS.md`: why things are the way they are, and what was measured.

## Deploy

`vercel.json` is ready, and nothing has been deployed. Online rooms on your own site need a PurrNet project key in the environment variable `VITE_PURRNET_KEY`. It ends up in the page, so use a publishable key and never one that starts with `sk_`.
