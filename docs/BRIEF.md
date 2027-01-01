# Remake DUCK!

Rebuild my browser game DUCK! from scratch as a new project, with much better graphics, much more detailed destruction, and multiplayer running on PurrNet Cheetah. Keep the controls, the movement feel, the sounds, and the sense of humor.

DUCK! is a multiplayer physics sandbox for friends. You're a duck with telekinesis in a city full of loose stuff. You grab crates, cars, wandering ducks, and each other, then throw them hard enough to punch holes in buildings. It has no score, no rounds, and no way to win. The fun is launching your friend through a tower and watching the tower come down.

The remake is done when two people on different computers can open a link, throw each other through detailed buildings that break and collapse the same way on both screens, and the whole thing looks like a lost 2007 Nintendo game.

## How to work

- The old game is in `/Users/jacklyons/Documents/duck`. Read `duck.html` and `server.js` before you design anything. Treat that folder as read-only.
- Build the new game in a new sibling folder, `/Users/jacklyons/Documents/duck-remake`, with its own git repo. Commit locally at the end of each milestone. Don't push or deploy until I ask.
- Work through every milestone at the end of this document without stopping for approval. Make reasonable choices, write them down in `DECISIONS.md`, and keep going.
- Stop and ask me only for a Cheetah project key, new sound files, or permission to deploy.
- Play the game and look at screenshots as you go. Code that compiles isn't evidence that a throw feels good or that the city looks right.
- If something in this brief turns out to be impossible or too slow, build the closest version that works and tell me what you changed.

## What I copied from the old project


| `sfx/grab.mp3`, `throw.mp3`, `shatter.mp3`, `scream.mp3`, `scream2.mp3`, `bruh.mp3` | Use unchanged |
| `duckBGM.mp3` (81 seconds) | Looping music, unchanged |
| `duck.svg` | The "DUCK!" wordmark: heavy rounded letters in `#FFBE00`. Keep the shape and color; you can add gloss and depth when you render it |
| `favicon.svg` | Favicon |
| `duck-model.glb` | The duck. Use this exact shape. You can fix its scale, origin, facing, and height off the ground |

Never generate, synthesize, or download a sound. Where a new sound would help, add a silent entry to the audio manifest and list it in your final report so I can supply it.

## What must stay the same

### Controls

| Input | Action |
|---|---|
| Mouse | Look (pointer lock) |
| W A S D | Move relative to where you're looking |
| Shift | Sprint |
| Space | Jump, when grounded |
| Shift + Space | Hold to charge a telekinetic jump, release Space to launch |
| E | Grab what's under the crosshair. One press; you don't hold the key |
| Mouse wheel | Push or pull the held thing. Scroll up moves it farther away |
| Left mouse button | Hold to charge a throw, release to throw |
| Right mouse button | Drop |
| P | Switch between first person (the default) and third person |
| 1 2 3 4 5 | Emotes: spin, dance, backflip, point, quack |
| R | Reset (see "Changes I want" for the new behavior) |
| Esc | Pause menu. The match keeps running behind it |

The telekinetic jump works in mid-air, and you can chain them. That's how people climb towers, so keep it. A quick Shift + Space tap gives a small forward hop, which is how people move fast.

### Tuning numbers

One unit is one meter. These come from the code, and they override the comments in the old code, some of which are wrong. Put them all in one tuning file.

| Movement | Value |
|---|---|
| Gravity | 32 m/s² |
| Walk / sprint speed | 9.5 / 14.5 m/s, with no acceleration ramp |
| Jump velocity | 9.5 m/s, for a peak of about 1.3 m |
| Telekinetic jump strength | 18 to 55 over 1.5 s of charge |
| Telekinetic jump launch | Up at strength × 0.5, forward along yaw at strength × 0.9. Full charge peaks at about 11.6 m |
| Launch speed decay | Multiply by (1 - 4.5 × dt) each tick, and by 0.3 on landing |
| Duck hitbox | 1.2 wide, 2.4 tall, 1.2 deep |
| Mouse sensitivity | 0.004 radians per pixel, pitch limited to ±1.45 |
| Camera | 75 degree vertical FOV. Pivot is 1.35 above the duck's center. Offset from the pivot is (0, 0.05, 0.2) in first person and (0, 0.5, 5.5) in third |

| Telekinesis | Value |
|---|---|
| Grab range | 40 m from the camera |
| Hold distance | Starts at the current distance, adjustable from 2 to 40 m, 1.2 m per wheel notch |
| Hold target | In front of the player using yaw only, at a fixed height 5 m above where the object was grabbed (2 m above for a player). Looking up or down doesn't move the held thing |
| Follow speed | Exponential ease at 6.9 per second, so it covers 90% of the gap in a third of a second. It should feel floaty but obedient |
| Throw speed | 28 to 85 m/s, linear over 1.5 s of charge, in the aim direction. Mass doesn't change throw speed |
| Grab forgiveness | The target volume is 2× wider and 1.5× taller than the hitbox for players, and 1.2× wider for NPC ducks. A player in the line of fire wins over an object in front of them |

| Impact | Value |
|---|---|
| Speed that breaks a building | 55 m/s, which takes about 47% charge (0.7 s) at close range |
| Speed kept after breaking through | 40% |
| Object hits player | At 2 m/s or faster. Knockback is 0.7 × velocity, with upward speed at least 4 + 0.15 × speed. The object keeps 25% |
| Thrown NPC hits player | At 5 m/s or faster. Knockback is 0.6 × velocity, upward at least 5 + 0.2 × speed. The NPC keeps 35% |
| Object hits NPC | At 2 m/s or faster. Knockback is 0.53 × velocity, upward at least 4 + 0.2 × speed. The object keeps 30% |
| NPC hits NPC | At 5 m/s or faster. Knockback is 0.6 × velocity, upward at least 3 + 0.15 × speed. The thrower keeps 40% |
| Ragdoll and "OBLITERATED" | Knockback speed over 15 m/s. Slower hits shove you and count as a "BONK" |
| Ragdoll drag and bounce | Velocity × 0.995 per tick at 60 Hz. Floor bounce 0.3 with 0.7 sideways friction. Wall bounce 0.3 |
| Ragdoll recovery | When supported and slower than 2.5 m/s |

### Behavior

- Anything loose can be grabbed: props, NPC ducks, other players, and chunks of broken building.
- A thrown player is a projectile. They tumble, break buildings at 55 m/s, knock over whatever they hit, and then get up and keep playing.
- While someone holds you, you can look around but you can't move, grab, or throw. If you were holding something, you drop it.
- You spawn at (0, 2, 18). Leaving the map puts you back at the center.
- Player colors go to the first unused one of yellow `#F5D547`, sky `#7DD3FC`, lime `#A3E635`, rose `#FB7185`, and purple `#C084FC`. Add three more so that 8 players each get their own.

## Changes I want

The first group fixes problems in the old game. Don't reproduce them.

- Old clients and the old server disagreed about wrecked buildings. The server deleted the whole building while players still saw the remains, remote breaks were centered on the building instead of the impact, and people who joined late saw everything intact. In the remake, every player sees the same holes, including late joiners.
- Leftover building pieces floated in the air. Unsupported pieces now fall.
- Held objects passed through walls. They now collide with buildings and shove loose props aside. Cap their follow speed at 40 m/s, and drop the object if it's stuck more than 6 m from its target for 1.5 seconds.
- You could grab through buildings. Buildings now block the grab ray.
- You could only recover from a ragdoll at ground level, so landing on a roof left you stuck. You now recover on any surface, and after 6 seconds at the latest.
- The visible duck was half the height of its hitbox. Scale it up to fill the hitbox, with its base on the ground.

The second group is new behavior.

- Throws aim at the point under the crosshair. In the old game they flew parallel to the camera from the object's raised position, so they passed over whatever you aimed at. Put this behind a `THROW_CONVERGES` constant so I can compare the two.
- Tapping R respawns only you. Holding R for 1.5 seconds resets the whole world for everyone, including buildings, and the feed says who did it.
- The map edge is a shoreline. You splash into the lagoon and respawn at the center.
- The old map had 878 overlapping boxes, and about a quarter of them stood outside the playable area. Build 120 to 150 detailed buildings that don't overlap.

## Technology

Use TypeScript, Vite, plain Three.js with the WebGL renderer, and PurrNet Cheetah for the simulation, physics, and networking. Target desktop Chrome, Edge, Firefox, and Safari with a keyboard and mouse. Skip mobile.

### Read the Cheetah docs first

Cheetah came out on December 25, 2026 and is at version 0.x, so your training data won't cover it. Don't guess its API names. Start with `https://purrnet.dev/llms.txt`, which indexes every docs page as Markdown, then read the cheat sheet, the Three.js pages, and everything under simulated code, physics, input, and testing. The package READMEs are in `https://github.com/PurrNet/Cheetah-Web`. Pin exact package versions.

These facts were checked against the docs on December 31, 2026. If the docs now say something different, follow the docs.

- `npm create purr duck-remake` makes a Vite and Three.js project. It needs Node 24.22.1 or newer. The packages are `@purrnet/cheetah`, `@purrnet/three`, and `@purrnet/vite`.
- You write the match as TypeScript classes that extend `Simulated`, with `@simulate` methods that run each tick. It compiles to WebAssembly and runs identically on every machine, with prediction and rollback. Players send only their inputs.
- Physics is built in and deterministic (Box3D). Don't add Rapier, cannon-es, or any other physics engine.
- `Physics3D.Body` has `type`, `mass`, `velocity`, `impulse`, `gravityScale`, `enabled`, `bullet`, `asleep`, `layer`, `mask`, and per-axis rotation locks. `Physics3D.gravity` defaults to (0, -10, 0); set it to -32. Always set a mass, because the default density makes a 1 m box weigh a ton.
- Colliders are box, sphere, capsule, convex hull, and static mesh. One body can have several, each with an offset. You can turn a collider off or assign a new `size` while the match runs.
- `Physics3D.Hit` reports `other`, `point`, `normal`, and `speed`. Queries include `raycast`, `cast`, `overlap`, and `sweep(body, way)`.
- For mouse look, accumulate yaw and pitch on the page and pass them in with `sim.setInput(input)` every frame before `sim.frame()`. Mark them `@absolute`. Use `@accumulate` for the wheel. Input is limited to 254 bytes per player per tick.
- `View(() => ...)` plays a local effect once. `View({ verified: true }, () => ...)` waits until the tick is confirmed.
- `sim.instances(Class, geometry, material)` draws many simulated objects as one `InstancedMesh`.
- `Session.open()` returns a six-character room code, `Session.join(code)` joins, and `?join=CODE` in the URL joins on load. The default Consensus mode runs through PurrNet's relay with no player acting as host, for 2 to 64 players.
- Rooms work without an account on the dev server and on `npm run share` links. Any other site needs a public project key that starts with `pk_pub_`. Read it from an environment variable, and never put an `sk_` key in the game.
- The published site needs the headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, or it runs slower. Add them to `vercel.json`, and host fonts and every other asset yourself so nothing gets blocked.

The docs didn't answer these questions, so test them early: how many physics bodies a browser can handle with rollback, how large a match can get before late joining slows down, whether a body's `type` can change mid-match, and whether joints can be created mid-match.

### Keep the match and the picture separate

| Simulated, the same for everyone | Local, different on each screen |
|---|---|
| Duck position, aim, state, held target, charge | Camera, shake, FOV, hit freeze |
| Props, NPC ducks, building damage, large rubble | Dust, glass shards, sparks, small debris |
| Hits, knockback, KOs, names, colors, emotes | Sound, HUD, menus, duck animation, floppy parts |

Simulated code must not read the clock, the DOM, Three.js objects, or local fields. Send yaw, pitch, and the first or third person setting as input, so that the simulated grab ray starts where the player's crosshair does. Count charge time and timers in ticks. Run at 60 ticks per second so that the per-tick constants in the tables keep their old feel.

Draw the world from simulated state every frame. A wall panel is hidden because its bit says broken, and not because an event once told the page to hide it. When a prediction turns out wrong, the picture then corrects itself. Use instant `View` effects for dust, shake, and sound, and verified ones for KO text and the feed, so nobody sees a KO that didn't happen.

Session settings: `maxPlayers` 8, with late joining on. "Play offline" uses single-player hosting and runs the same match code.

### Duck physics

Try this first: each duck has one dynamic capsule body. While walking, lock its rotation and set its horizontal velocity directly. When it's thrown or KO'd, unlock rotation and let physics tumble it. The floppy head and the body's squash and wobble are springs on the local model and don't need simulated joints. If that can't give solid walking on stairs and curbs, use Cheetah's `CharacterController` for walking and switch to a body for the ragdoll.

### Fast throws

At 85 m/s an object moves 1.4 m per tick, so it can skip through a thin wall. Worse, by the time a collision event fires, the solver has already bounced it. Before each physics step, sweep every body moving faster than 40 m/s along its path. If it's about to strike a building at 55 m/s or more, break the panels first, cut its speed to 40%, and let it continue through the hole. Punching through a wall is the moment the whole game builds up to, and a bounce ruins it.

## Destruction

This is the centerpiece. The old version cut a solid box into 2.5 m cubes, deleted those within 8 m of the impact, and spawned up to 80 plain boxes. Keep the immediacy and add detail.

### Buildings are hollow and made of parts

Assemble each building from a grid of modules about 2.5 to 3 m across: wall panels, windows, floor slabs, columns, stairs, and roof edges. Put simple interiors behind the walls, such as desks, sofas, shelves, lamps, and colored wallpaper, so that a hole shows you a room. Rooftops have air conditioners, water tanks, solar panels, gardens, and signs that come loose and can be grabbed.

Store damage as a compact bitset per building, one set for cracked and one for broken. That's the only building state the match needs.

An intact building uses a few large box colliders. Once it's damaged, replace the affected storeys with boxes merged from the surviving modules, using as few boxes as you can. Players must be able to walk in through a hole, stand on the exposed floor, and throw things out.

### What an impact does

| Impact speed | Result |
|---|---|
| Under 25 m/s | Thud, dust puff, scuff mark |
| 25 to 55 m/s | Panels near the impact crack: spiderwebbed glass, missing tiles, falling flakes. Everyone sees the same cracks, and nothing breaks off |
| 55 m/s and up | Modules break within a radius that grows from 5 m at 55 m/s to 8 m at 85 m/s. Scale the radius by 0.85 for the lightest props up to 1.25 for a car |

Push debris away from the impact point and along the projectile's path, with some lift. Debris near the center flies fastest.

### Three layers of debris

1. Large rubble is simulated. Spawn up to 24 pieces per impact. Ducks can stand on it, get hit by it, and grab it. Cap the total at about 150 across the map, then tune that number from the stress test. When you reach the cap, shrink away the oldest piece that's at rest, not held, and out of every player's view.
2. Small debris is local and instanced: glass, tiles, bricks, splinters, paper, and office junk. Allow a few thousand pieces with cheap ballistic motion, a bounce or two against the ground, and a fade after about 10 seconds.
3. Dust and light are particles: a bright puff at impact, rolling dust at the base of a collapse, and glitter from falling glass.

### Collapse

After each break, find every module that's still connected to the ground through surviving modules. Anything disconnected falls. If a storey has lost 60% of its columns and walls, everything above it falls too, leaning toward the damaged side.

Each falling section is one simulated body with one box collider, drawn as all of its modules. Allow up to 6 sections per event and turn smaller leftovers into rubble. When a section lands, it breaks into rubble and dust and hurts ducks using the object-hits-player rule. If it strikes another building at 25 m/s or more, it damages that building once. Stop there, so that one throw can't flatten the city.

Delay the collapse slightly. A groan of dust and a few falling tiles for about 0.4 seconds, and then it goes.

### Materials break differently

- Glass towers lose whole sheets of glass that shatter on the way down, leaving the frame and floors exposed.
- White concrete breaks into thick chunks with bent rebar.
- Shops and beach houses splinter into planks, plaster, awnings, and sign letters.
- Tiled buildings shed tiles in a ripple outward from the impact.
- Greenhouse domes shatter panel by panel and spill plants.
- Water tanks burst into a splash that pushes nearby props.

## Telekinesis

Keep the cyan `#7DD3FC` identity, the spinning ring, and the orbiting sparks. Upgrade them:

- Put a thin soap-bubble shell around the held thing, with rim reflections and a slight wobble.
- Run a soft ribbon of light from the duck's head to the object, and bend it when the object lags behind.
- Lift pebbles, petals, and bits of paper off the ground near the object.
- While charging, tighten the ring, speed up the sparks, and make the object tremble. At full charge, give one clear pulse so players can time it by eye.
- On release, pop the bubble into droplets and leave a glossy streak behind the object.
- Highlight whatever E would grab with a soft cyan rim, so that players know before they press it.

The held player sees the bubble from the inside.

## Art direction

Aim for the look of Nintendo's Wii years around 2007, crossed with Frutiger Aero: glossy, sunny, clean, optimistic, and a bit toy-like. For mood, think of the Wii Menu, Wii Sports, Super Mario Galaxy's rim lighting, Mario Kart Wii's bright cities, and the water, grass, glass, and bubbles of Windows Vista and 7 wallpapers. Use these as mood references only. Don't put Nintendo or Microsoft names, characters, logos, fonts, music, or copied designs in the game.

The old game was nearly black brick towers and navy ground under a pale sky. The new one should feel like noon on the first day of summer vacation.

### Palette

| Use | Colors |
|---|---|
| Sky, top to horizon | `#1A8CE8`, `#5CC3F7`, `#D6F4FF` |
| Sunlight and shade | `#FFF6DC` light, `#9CC9EE` blue-tinted shade. Shadows are never black |
| Grass and leaves | `#5DB81E`, `#8FDB2F`, `#C9F26B` |
| Water | `#0E9FD8` deep, `#7FE9E4` shallow |
| Buildings | `#F7FBFD` white, `#DCE6EC` cool gray, `#BFEAFB` glass, with candy accents |
| Ducks and brand | `#FFBE00` yellow, `#FF8A1F` bill |
| Accents | `#FF5FA2` pink, `#8CD600` lime, `#7DD3FC` telekinesis |

### Materials and light

- Ducks, cars, and toys look like polished vinyl: physical materials with clearcoat, soft broad highlights, and a pale blue rim light.
- Glass reflects the sky and clouds from an environment map. Use fresnel opacity for most of it, because true transmission is too slow for a whole city.
- Water has gentle waves, a clear shallow edge, sun glitter, and foam along the shore.
- Use one warm sun with soft cascaded shadows, strong sky fill, and light ambient occlusion. Generate the environment map from the sky.
- Use `NeutralToneMapping`, or whatever keeps these colors saturated. The old game used ACES, which washes out bright colors.
- Bloom only on true highlights. Show a small lens flare when you look toward the sun.
- Add life: big soft clouds, drifting dandelion seeds and bubbles, wind in the grass and trees, a blimp, hot-air balloons, slow wind turbines, and fish in the shallows.

Avoid these: purple or indigo gradients, neon cyberpunk, dark translucent cards with thin borders, flat-shaded low-poly, cream backgrounds, photorealistic grime, film grain, chromatic aberration, heavy vignettes, and plain untextured boxes.

### The duck

Use `duck-model.glb` as it is: two stacked spheres, bug eyes, a flat orange bill, and a cone tail. It's a fan favorite because it's so simple, so don't add parts or detail to it. Smooth the shading and give it the vinyl material. Tint only the yellow parts with the player's color, and leave the bill and eyes alone.

Animate it in code by moving, tilting, and squashing the body and head: waddle, sprint lean, stretch in the air, squash on landing, head turning toward the aim point, panicked wiggling while held, and a limp flop as a ragdoll with a short dazed shake on recovery. Rebuild the five emotes the same way.

### The city

Build a small island city in a bright lagoon, about 340 m across, generated from a fixed seed so that everyone gets the same one.

- The spawn plaza has a fountain, lawns, benches, and a large glossy duck statue.
- Downtown has 12 to 16 glass and white towers, 45 to 95 m tall.
- Main Street has shops, cafes, and apartments, 10 to 25 m tall, with awnings and signs.
- The park has a pond, a footbridge, hills, and flowers. Most NPC ducks hang around here.
- The eco campus has domes, greenhouses, wind turbines, and rounded white buildings.
- The beachfront has a boardwalk, huts, umbrellas, and a pier.

Connect them with roads, sidewalks, crossings, streetlights, and an elevated monorail track that can be knocked down. Leave long sight lines and open squares, because throwing needs room.

Scatter about 160 loose props and start them asleep: crates, traffic cones, trash cans, mailboxes, vending machines, potted palms, cafe tables, beach balls, scooters, and cars. Keep relative masses between 0.6 (cone) and 6 (car). The old props were plain colored boxes and cylinders, so each of these needs a real model. Cars should dent, lose a door, and pop their hood when they hit hard.

## NPC ducks

Keep 20 of them wandering at 2.5 to 5 m/s, stopping now and then, and turning around before the shoreline. Add some personality: they waddle in small groups, swim in the pond, sit on the grass, look up at things floating overhead, scatter from a collapse, and run from anyone who just threw one of their friends. Keep the AI cheap and deterministic.

## Game feel

Keep what works in the old version, and match these values to start:

| Effect | Value |
|---|---|
| Screen shake | Trauma from 0 to 1, decaying 1.6 per second, with strength = trauma². At full strength, offset 0.25 m and roll 0.05 radians |
| Trauma added | Your KO 0.45, your bonk 0.2, being thrown 0.5, being hit up to 0.6, hard landing up to 0.4, throwing 0.02 to 0.06, nearby break up to 0.5 falling off with distance |
| FOV kick | Sprint +6, throw +5, telekinetic jump +8, capped at 12, decaying at 6 per second |
| KO freeze | 90 ms for the attacker, 70 ms for the player who was thrown |
| KO flash | White at 50%, fading over 0.25 s |
| Hit text | "BONK!" or "OBLITERATED" at the impact point, rising and fading over 0.9 s |
| Feed | Top right, "A BONKED B" or "A OBLITERATED B", five lines at most, 4 seconds each. Skip hits under 5 m/s, and count one hit per pair of players every 0.4 s |

The match is shared, so the KO freeze can't slow simulated time. Hold the drawn pose of the camera, the victim, and the projectile, and then ease them back to the live state within 100 ms.

Keep the hitmarker, the charge bar, the landing dust, and the name tags over every duck. Apply shake to the camera only, so that it never moves your aim. In third person, stop the camera from going through walls.

## Sound

Use the Web Audio API. Play other players' sounds in 3D from where they happen, and your own sounds flat. Vary pitch by about ±6% so that repeats don't grate, and limit how many copies of a sound can overlap. Start with sound effects at 70% volume and music at 35%.

| Sound | When it plays |
|---|---|
| `grab` | You grab something |
| `throw` | You throw something |
| `scream` or `scream2`, at random | An NPC duck is thrown |
| `bruh` | A player is hit or thrown. The attacker hears it on a confirmed hit too |
| `shatter` | A building breaks. Play it lower and louder for bigger breaks |
| `duckBGM` | Loops during play and pauses with the pause menu |

Add silent manifest entries for at least: quack, jump, landing, drop, charge loop, object impact, NPC hit, glass, collapse rumble, splash, and menu hover. The quack is the menu click sound. Ducks don't quack in the match, so the quack emote is silent.

## Menus and HUD

Model the menu on a 2007 console home screen. Behind it, the camera slowly circles the live island. In front sit large, rounded, glossy white tiles in a grid, with soft gray shadows. Hovering lifts a tile and gives it a cyan outline, and pressing it squishes. The wordmark sits on top with a wet highlight.

- The tiles are New Game, Join, Play Offline, How to Play, and Settings. The player's name ("Ducktag", 24 characters at most, remembered between visits) is always visible and editable.
- New Game opens a room and shows the code with Copy Code and Copy Invite Link buttons.
- The old menu listed open rooms. Cheetah's docs don't describe a room list, so leave it out and use codes and invite links.
- Show clear messages for a wrong code, a full room, a lost connection, and a version mismatch.
- The pause menu has Resume, Invite, Settings, and Return to Menu. Browsers can refuse to lock the pointer again right after Esc, so handle that failure and let the player click to resume.
- Settings cover mouse sensitivity, FOV, music and effects volume, shake amount, reduced flashing, and graphics quality.
- The HUD stays small: crosshair, charge bar, room code, player count, feed, and a contextual hint such as "E Grab". Put FPS behind a debug key.

Use M PLUS Rounded 1c for the interface. Keep Dokdo, the old game's hand-drawn font, for "BONK!" and "OBLITERATED". Both are on Google Fonts; download them into the project. Draw icons as SVG instead of using emoji. Names come from other players, so always insert them as plain text.

## Performance targets

- 60 fps at 1080p on a MacBook Air-class laptop at medium quality, including during a collapse. Dropping to 45 fps for a moment is fine.
- Average simulation time under 6 ms per frame with 8 players, including rollback.
- Under 400 draw calls in a typical view, using instancing, merged static geometry, and lower detail at a distance.
- Playable within 10 seconds on a 50 Mbps connection.

If you miss a target, cut in this order: small debris, shadow resolution, distant detail, rubble cap, NPC count. Protect the throw, the break, and the collapse.

## Milestones

Finish and check each one before you start the next.

1. Cheetah stress test. In gray boxes, get two browsers into one room with mouse look working. Then run 8 simulated ducks, 160 props, 150 rubble pieces, and one static box for each of 150 buildings. Record simulation time, rollback cost, and how long a late joiner takes. Settle the open questions from the technology section and set the caps. Write the results in `DECISIONS.md`.
2. Feel. Movement, both cameras, telekinetic jump, grab, hold, throw, ragdoll, and NPCs in gray boxes, matching the tuning tables. Play the old and new versions back to back.
3. Destruction. Modular buildings, cracks, breaks, walk-in holes, collapse, and all three debris layers, still in simple materials.
4. Multiplayer. Names, colors, rooms, invite links, late joining into a wrecked city, players leaving while holding or being held, and reconnecting.
5. Art. Sky, light, water, the duck, one finished block of city, then the rest. Get that first block right before you build more.
6. Interface, sound, and effects. Menus, HUD, settings, audio, telekinesis visuals, and everything under "Game feel".
7. Polish and performance. Hit the targets, fix what you find by playing, and prepare the Vercel build without deploying it.

If Cheetah has a bug that blocks you, make the smallest example that shows it and tell me. Don't switch to another networking library on your own.

## How to check your work

Write automated checks for the things that are easy to break and hard to notice. Cheetah's testing docs show how to drive the page with Playwright and read the match through a `window.check()` hook; leave those hooks out of the published build. Use two separate browsers for multiplayer tests, because a background tab doesn't run the match. Cover at least these:

- Jump height, telekinetic jump height, and throw speed match the tables.
- A full-charge crate goes through a wall and keeps moving. A 30% throw cracks the wall and doesn't break it.
- After ten random throws, both players have identical damage bits for every building.
- Someone who joins after the destruction sees the same damage and can walk through the same holes.
- If a player disconnects while holding a duck, that duck is released.
- A run with Cheetah's `desyncCheck` option on reports nothing.

For visuals, take screenshots at 1920 × 1080 from fixed spots: the plaza, looking up at downtown, the park, the beach, inside a broken building, mid-collapse, holding a car in first person, a third-person close-up of the duck, and the menu. After each art pass, compare them with the art direction section, name the three weakest things you see, and fix them. Measure frame rate in a real browser window on the GPU, because headless rendering gives misleading numbers.

## Out of scope

Don't add scoring, rounds, health, weapons, unlocks, accounts, chat, or mobile controls. If you have ideas beyond this brief, list them in your final report and don't build them. Examples are wriggling free when someone holds you, buildings that slowly regrow, and a public room list.

## Final report

When everything is done, tell me how to run it, how to play with a friend, what you measured against the performance targets, what differs from this brief and why, which sounds are missing, and what you'd improve next.
