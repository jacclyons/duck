# Decisions

Choices made while building, and what was measured. The brief is in `docs/BRIEF.md`.

## Cheetah questions the docs didn't answer

Measured on a MacBook Pro (M4 Pro), in Chrome, with every browser on the same machine.

| Question | Answer |
|---|---|
| How many bodies can a browser handle with rollback? | 310 loose bodies kept awake, 9 ducks and 150 static blocks took 2.7 ms a frame on average with two or three players, and 6.3 ms at the 95th percentile. Sleeping bodies cost little |
| Does late joining slow down as a match grows? | `lateJoiners: "never-checked"` copies a player's state, so it doesn't depend on the match's length. Joining took 3 to 7 s, most of it loading the page |
| Can a body's `type` change mid-match? | Yes. Trees, lamps and track are static until something grabs or hits them |
| Can joints be made mid-match? | The API has them, but nothing here needed one, so this wasn't tested |
| Are two machines identical? | Yes. After ten random throws by two players, both worlds and a late joiner's had the same hash at the same tick |

## The match

- **Names of Cheetah's own.** Simulated code can't call plain functions, so shared sums are static methods of `Calc` and `Kinds`.
- **Damage is two bits for each cell.** A cell is 3 m wide and deep and 3.2 m tall. Collision and drawing both follow from the bits.
- **Breaking happens before the physics step.** Bodies over 40 m/s look ahead with `Physics3D.sweep`.
- **Fast throws tear trees, lamps and track loose** and keep 80% of their speed. Without this, a throw stopped dead at the first lamp post.
- **Rooted things and wall signs** fall when what holds them goes.
- **A quiet player.** The relay keeps a lost player's seat for two minutes, so their duck would hold on to you all that time. Each player's input has a counter, and when it stops for 2 s their duck lets go and falls asleep until they return. A hidden tab does the same.
- **Rubble cap: 150**, as the brief suggested. It includes furniture that fell out of buildings. Over the cap, the oldest resting piece nobody can see shrinks away. 40 over, it may take ones in view.
- **A falling section breaks another building once, and its own building at most twice**, so one throw can't flatten the city.
- **Sleeping things cost time too.** One tick costs about 2.5 ms in a quiet city and 3 ms in a wrecked one, and most of that is the engine looking at each of about 1,400 bodies. So each shop has one wide awning and not three, and objects at rest leave their step first.

## The maps

- **Three maps in one match.** Cheetah can't load scenes on the web yet, so `Rules.choose` removes everything that was built and builds the other map a tick later. Anyone who joins gets it with the rest of the match.
- **Only a player who is alone can change the map**, so nobody loses the ground under them. The match checks it, not the page.
- **A room is always a new match** in Cheetah, and starts on the first map. The host's page picks the map again inside it, before it shows the code.
- **The match describes its ground** in `Land` cones and `Deck` pieces, and the page draws those. The two can't drift apart. What lies on the ground, such as grass, paths and ice, is only on the page.
- **Slopes rise 0.4 m for each meter**, which ducks can walk. Mount Waddle is three cones on top of each other, 24 m high.
- **On ice, feet change a duck's speed by 1.3 times the difference each second** (`ICE_GRIP`), and a jump keeps the slide. Loose things slide because the lake has almost no friction.
- **Snowballs fall apart** when they hit hard. They come back with everything else when somebody rebuilds the map.
- **The menu shows the picked map itself** behind the cards. A switch takes 0.15 to 0.3 s, and the last picture stays until the new map is ready.

## The city

- **1,250 loose or rooted objects of 51 kinds**, 16 of them added after the first pass: picnic tables, coolers, rubber rings, sandcastles, melons, donuts, pianos, bathtubs, fridges, buses, dumpsters, boats, shopping carts, gnomes, bikes and toilets.
- **Nothing starts inside anything else.** `City.taken` remembers what stands where while a map is built, and an object that would overlap is left out. `node tests/map.mjs` checks it on every map. Ducks that wander into umbrellas can still push a few together.

## The sea

- **Falling in doesn't send you back.** The brief had the sea respawn you at the center, and Jack wanted to just go in the ocean. Ducks float, dive where they look, and walk out on the beach. R still sends you back. The city's ducks swim home.
- **The island is one cone** down to a flat seabed 16 m deep, so the same three hulls are the ground, the beach and the slope. The other maps' islands are cones down to the same seabed. The sea has no edge: its surface moves with the camera.
- **What sinks stays on the seabed** until no player is near or facing it, or for a minute. It used to vanish after 5 s, which now would be in plain view.
- **Jumping out of a throw** works after 2.5 s in the air without touching anything (`AIR_JUMP_TICKS`). The duck keeps tumbling while a big jump charges, and gets its balance back when it goes off.
- **Under water, nothing past 102 m is drawn**, because the haze hides it from 82 m. That takes a view toward the city from about 410 draw calls to 90.

## Playing together

- **The engine gets a camera that never moves.** Cheetah puts the camera named in `Simulation.load` into every input. With the real one, each turn of a player's head made everybody else play ticks again: 2.8 for each new one while walking. With a still camera it is 0.1. Nothing in the match reads the camera.
- **The look is sent 20 times a second** while somebody else is in the room, and at once when a button changes, so throws keep their exact aim. Alone, it is sent every tick.
- **No `predictionRange`.** It saved one or two milliseconds, and at 30 m it crashed the match in at least two of four runs, inside the physics engine (`BOX3D ASSERTION: contact->colorIndex == B3_NULL_INDEX`). 60 m wasn't tested for long enough to trust. Without it, no run has crashed.
- **The engine delays your own input** in a shared game when corrections cost it more than 4 ms a frame. It measured 0 to 6 ticks with two players and 5 to 8 with eight. There is no setting for it. A cheaper tick lowers it.
- **The room list is PurrNet's lobby service**, called over HTTP from `page/rooms.ts`. Cheetah and its relay can't list rooms. The requests were read from PurrNet's open-source C# client, because the docs only show that client. They haven't run against the real service with a real key yet, only up to its refusal of a wrong one.
- **One player keeps the room in the list**: the one who came first and is still there. The service forgets an entry after 30 s, so a room nobody is in goes by itself. Whether a room is listed is in the match (`Rules.listed`), so the next player can go on with it.
- **Rooms are listed unless the player says no.** A listed room shows its first player's name to everyone who opens Join.
- **Nobody signs in.** The service wants to know who asks, so the page makes a random number once and keeps it in the browser.
- **A full room and a wrong code have the same reason** in Cheetah ("failed"), so the page tells them apart by the sentence that comes with it.

## Phones

- The buttons on the screen press the same keys as a keyboard, through `PlayerInput`. The match has no idea who plays on a phone, so phones and computers play together.
- The stick points in 24 directions. Every change goes to the other players and may make them play ticks again, and a thumb never rests still.
- Big jump has its own button. On a keyboard it is Shift and Space together, but a thumb at the edge of the stick already sprints, so a jump at full speed would always have charged.
- A finger that holds a button also looks around. Otherwise a throw couldn't be aimed while it charges, since that takes the same thumb.
- The page pauses when the phone goes to another app, which would otherwise leave a finger pressed down.
- There is no service worker, so the game doesn't open without the internet. A saved old build couldn't join a room of a new one.
- The status bar of the Home Screen app is `default`. With `black-translucent`, iOS 26.5 left a strip of 59 points empty at the bottom when held upright. On its side there is no status bar either way. iOS stores this with the icon, so a change only shows after the icon is added again.
- A phone starts on medium graphics and goes to low by itself, once, if it stays under about 45 frames a second. It stops doing that as soon as the player picks the graphics.
- WebDriver in the iOS simulator turns two fingers into one, so two thumbs at once were checked with an Xcode UI test, whose pinch is two real touches.

## Drawing

- **Shading, glow and lens flare** come after the scene is drawn (`src/page/post.ts`). Low quality skips them.
- **Everything is drawn once while the page loads**, hidden things included. Without that, the first collapse froze for about 200 ms while its shaders were made. One run still had a single frame of 61 ms when a tower first split. The worst frame of the last collapse measured was 14 ms.

## Sound

- **Impacts keep 70 ms apart**, unless the new one is twice as loud to the player. A wrecked tower set off 186 a second, and each cut off the one before. Now it is at most 18.
- **Hits skip their file's quiet start**, which is 0.34 s in `hit-other-duck` and about 0.1 s in the two impacts. The page finds the place itself, and the files stay as they are.
- **The charge repeats only from 1.21 to 1.46 s.** The whole file swells, fades and ends in silence, so a throw held at full charge would go quiet. It pulses eight times a second, and both ends of the loop are between two pulses.
- **The menu dings**, at a new pitch each time, when the pointer reaches a button and when it clicks one. It quacked at first, and `quack.m4a` is still there.
- **The menu and room sounds are KDE's Oxygen set**, from 2008 like the look of the menu. They replaced Windows XP's own, which aren't free to publish.
- **No "bruh" when a player is hit or thrown.** The brief asked for it, and Jack had it taken out.
- **Browsers keep the page silent** until the first click.

## Measured

January 1, 2027, on a MacBook Pro (M4 Pro) at 1920 x 1080 and medium quality. No MacBook Air was available.

| What | Target | Measured |
|---|---|---|
| Frame rate, one player | 60 | 120, the screen's limit, in every view and during a collapse |
| Draw calls in a typical view | under 400 | 197 to 207 in the city, 409 with all of it in view. 71 to 190 on Sunset Keys, 94 to 210 on Mount Waddle |
| Match time, one player | | 1.4 to 1.6 ms on average |
| Match time, two players | | 3.2 ms standing, 6.0 running, 4.6 wrecking |
| Match time, eight players | under 6 ms on average | 3.8 ms standing, 9.3 running, 8.5 wrecking. **Missed** |
| Menu on screen, release build, same machine | 10 s at 50 Mbps | 0.4 s. The whole game is 6.9 MB, about 1.1 s of download at that speed |

The eight players were eight browsers on one computer, which makes the numbers worse than eight computers would. After half a minute of wrecking, a frame's match time was 63 ms with all eight open, and 4.2 ms in the same wrecked city once seven were closed. How much of the eight-player miss remains on separate computers hasn't been measured.
