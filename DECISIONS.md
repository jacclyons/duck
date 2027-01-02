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
- **Ducks are 1.8 m tall and 0.9 m wide.** The brief had them at 2.4 and 1.2 m, and Jack found them too big for the map: they were taller than the doors and the vending machines. `DUCK_HEIGHT` and `DUCK_RADIUS` set the size of players and the city's ducks alike. Speeds, jumps, weight and the distance of the camera stayed. So did the boxes that decide which duck E grabs, so grabbing is as easy as before.
- **A duck on a slope stands on it** as long as it moves along the ground and not away from it. Going by its upward speed alone, nobody could jump while walking up Mount Waddle.
- **Damage is two bits for each cell.** A cell is 3 m wide and deep and 3.2 m tall. Collision and drawing both follow from the bits.
- **Breaking happens before the physics step.** Bodies over 40 m/s look ahead with `Physics3D.sweep`.
- **Fast throws tear trees, lamps and track loose** and keep 80% of their speed. Without this, a throw stopped dead at the first lamp post.
- **Everything that can be thrown is a `bullet`**, so the engine stops it at a duck. Without that, a throw that was off center or came at 45 m/s and more could pass from one side of a duck to the other between two ticks. Frame times in a four-player match stayed the same.
- **Whether a thing came at a duck is judged from where both were before the step** (`Thing.cameAt`). By the end of it a fast one is past the duck's middle and seems to be leaving, and such hits were lost.
- **A light bump doesn't protect anyone.** Hits on a duck count 0.2 s apart, but one that is 1.5 times as hard counts at once. Before, a melon rolling into a player made them immune to the car behind it.
- **A hit over 9 m/s knocks a player over** (`KNOCK_OVER`), which takes something at about 13 m/s. The brief only shoved players below 15, and Jack found that cars hit them and moved them a tad. 15 is still what obliterates and pays. `node tests/hits.mjs` checks all of these.
- **Rooted things and wall signs** fall when what holds them goes.
- **A quiet player.** The relay keeps a lost player's seat for two minutes, so their duck would hold on to you all that time. Each player's input has a counter, and when it stops for 2 s their duck lets go and falls asleep until they return. A hidden tab does the same.
- **Rubble cap: 150**, as the brief suggested. It includes furniture that fell out of buildings. Over the cap, the oldest resting piece nobody can see shrinks away. 40 over, it may take ones in view.
- **A falling section breaks another building once, and its own building at most twice**, so one throw can't flatten the city.
- **Sleeping things cost time too.** One tick costs about 2.5 ms in a quiet city and 3 ms in a wrecked one, and most of that is the engine looking at each of about 1,400 bodies. So each shop has one wide awning and not three, and objects at rest leave their step first.

## Cars

- **Cars are an entity of their own, `CarE`.** Cheetah wants a car's wheels named in `defineEntity`, and the 1,250 other props shouldn't carry four wheels each. `Car` extends `Prop`, so a car can still be grabbed, thrown and wrecked like before, also with ducks in it.
- **Springs, wheels and brakes are scaled to a mass of 6 and a gravity of 32.** Cheetah's defaults are for 1,500 kg.
- **A seated duck has no collider and goes where its car goes.** So it can't be hit by its own car, and blocks nothing. The page draws it in the seat from the car's own place, at 74% of its size, or its head would go through the roof.
- **The first to get in drives, and three more can ride** in a car, seven in a bus and one on two wheels. A car on its roof hops back onto its wheels after 50 ticks, but only with a driver.
- **A driven car doesn't slow down when it hits a duck.** A thrown one loses 75% there, which would have stopped every drive at the first duck.
- **It tears posts and trees loose from 7 m/s, and goes through walls from 30**, which takes a boost. At 11, a flagpole stopped it dead in the city's slow corners.
- **A crash at 32 m/s throws everyone out**, and so does the sea.
- **The page doesn't send where a driver looks.** The view turns with the car all the time, and each change would make every other machine play ticks again. The match doesn't need it there.
- **Cars have a camera setting of their own**, which starts behind the car. It swings back there once the mouse has been still for a second.
- **The engines are made by the page, not read from files**, because their pitch has to follow the car. The four nearest run at once.
- **Measured** on January 1, 2027, with 27 parked cars in the city: 12 more draw calls (234 to 315 in three views), 13% more triangles, and no change in match time that stands out from the noise (2.9 to 3.0 ms before and after, in a headless Chrome).
- **A full room pays a little for them.** With eight players, match time went from about 8.3 to 9.9 ms running and from 8.8 to 11.4 wrecking, on average over two runs before and three after. The runs overlap, so the size is uncertain. Standing didn't change. The likely cause is that a third of what `tests/eight.mjs` throws are cars, and an awake car now has four wheels to work out. That wasn't tested by itself.

## The bus, the scooter and the bicycle

- **With somebody on it, each is the same entity as a car.** `Rides.build` spawns `CarE` with other boxes, wheels and springs, so everything that holds for a car holds for them too: seats, grabbing, throwing, crashes, other maps.
- **A parked one is only a box**, like any other loose thing (`RideE`). A body with wheels costs time on every tick, also asleep, and a city has over 50 of these. `Rides.use` swaps in the one with wheels when somebody gets on, and `Rides.leave` swaps the box back once it has stood still for 40 ticks without anybody. The page draws the wheels of a parked one itself. A parked car keeps its wheels.
- **What is spawned in a tick can't be read until the next one.** So a duck that gets on holds still for that one tick, and the ride it got on counts as fading, so that no second duck gets on it too.
- **Two wheels are four.** Each pair stands 34 cm apart, and the page draws one wheel between them. With a rider, `Car.balance` keeps it upright.
- **In the match a scooter stays upright, and only the page leans it.** The lean changes nothing that decides the game, so it isn't simulated. `src/page/sway.ts` also seats the riders along with it.
- **A rider has a box only while somebody rides.** Otherwise a parked bicycle would be as tall as a duck.
- **On two wheels a crash at 15 m/s throws you off**, and at 32 in a car or a bus. Small loose things don't, or every cone would.
- **A bus goes through walls from 21 m/s**, a car from 30, since a bus is heavier and never gets to 30. Two wheels don't get through with their rider.
- **What counts as standing still is measured in `Car.rested`**, not left to the body's own sleep. On wheels this close together some two-wheelers rocked a hair each tick for ever and never slept.
- **A bicycle has no engine**, so it ticks, rings a bell, and leaves soap bubbles in a boost where the others leave flames.
- **Measured:** the bus does 18.5 m/s (27 boosted), the scooter 24.5 (34) and the bicycle 18 (25). With eight players in one room the match takes as long as it did before there were rides: 8.9 and 9.2 ms a tick while all run around, against 8.7 and 9.3, in two runs each.

## The maps

- **Three maps in one match.** Cheetah can't load scenes on the web yet, so `Rules.choose` removes everything that was built and builds the other map a tick later. Anyone who joins gets it with the rest of the match.
- **Only a player who is alone can change the map**, so nobody loses the ground under them. The match checks it, not the page.
- **A room is always a new match** in Cheetah, and starts on the first map. The host's page picks the map again inside it, before it shows the code.
- **The match describes its ground** in `Land` cones and `Deck` pieces, and the page draws those. The two can't drift apart. What lies on the ground, such as grass, paths and ice, is only on the page.
- **Slopes rise 0.4 m for each meter**, which ducks can walk. Mount Waddle is three cones on top of each other, 24 m high.
- **Each piece of a bridge goes on for a meter just under the next one** (`Land.plank`). Where two boxes only met, ducks tripped over the edge and hopped up to 18 cm.
- **On ice, feet change a duck's speed by 1.3 times the difference each second** (`ICE_GRIP`), and a jump keeps the slide. Loose things slide because the lake has almost no friction.
- **Snowballs fall apart** when they hit hard. They come back with everything else when somebody rebuilds the map.
- **The menu shows the picked map itself** behind the cards. A switch takes 0.15 to 0.3 s, and the last picture stays until the new map is ready.

## Story Mode

- **The story's lab is a fourth map**, and its level is a few extra rules in `story.ts`. So throwing, breaking, rollback and joining work there as everywhere else. The list under **New Game** doesn't show it, and the story never changes which map is picked there.
- **It is ready for co-op.** Eight tanks stand in the hall, one for each seat. A player starts in the tank with their seat's number and color, and a city duck is the experiment in every tank without a player. When somebody joins, the duck that had their tank becomes one of the staff. Only a menu that opens a room is missing.
- **The collar, the machine that powers it and the end belong to everyone.** The machine frees all of them at once, and the level ends when every player is outside.
- **The collar holds a throw at 48 m/s**, under the 55 that breaks a wall. Walls still crack, so a player sees that they could break. Big jumps don't charge with it on.
- **With the collar on, things rise 2 m when picked up, not 5.** At 5 the crate hung under the tank's lid, out of view. A throw then came down on the glass at a steep angle, and often only cracked it.
- **A tank's glass takes two hits, or one at 32 m/s.** A tap of the mouse button cracks it and a charged throw breaks it, which teaches the throw.
- **Telekinesis doesn't reach through glass.** When it did, E in the tank took a desk in the hall, and nobody had a reason to touch the crate.
- **The duck starts looking slightly down**, with the crosshair on the crate.
- **There is no way to lose.** The level has no health and no timer, and the end card counts the time and the damage. Holding R starts it over.
- **The walls are buildings of a style of their own, `LAB`**, one cell thick. So they break and collapse like a house, but have no doors, windows or furniture.
- **A tank's floor and lid, and its glass, are two entities**, or breaking the glass would take the floor along.

## The blimp and the balloons

- **They are in the match** (`src/match/aircraft.ts`), and only their flames, smoke and burning skin are on the page. They used to be decoration that the page moved by its own clock, so each player saw them somewhere else.
- **They fly lower than before**: the blimp at 46 m and the balloons at 40 to 62 m. A throw reaches 113 m straight up and less farther away, so at the old 104 m and 190 to 280 m out nobody could have hit one. Every round stays at least 5 m clear of buildings and of what stands on them, which `node tests/air.mjs` checks.
- **Anything thrown faster than 14 m/s sets one on fire**, a duck too. A duck that jumps or falls onto one doesn't, so they can be ridden: standing on one adds its speed to yours.
- **A burning one isn't moved by the physics engine.** The match sets its speed and angle each tick, so that the fall takes 3 to 5 seconds and looks the same every time. The end of the blimp that was hit sinks first. The engine only says what it runs into.
- **The crash breaks at most two buildings**, the one it hits and one more within 6 m. It tears trees loose, throws ducks and loose things up to 18 m around, and the throw's player gets the credit.
- **They come back when somebody rebuilds the map**, like the buildings.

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

## DuckDollars and the shop

- **The match says what was earned, and the page keeps it.** `Duck.pay` tells the page once the server has confirmed the tick (`View({ verified: true })`), so a guess that turns out wrong never pays. The balance can't be in the match, because every room is a new one.
- **The wallet is in the browser's storage**, since nobody signs in. A player can change it there and give themselves everything. That harms nobody, as nothing in the shop changes the game. Real accounts would need a server.
- **Each window reads the wallet again before it changes it**, so two open windows don't undo each other.
- **What a duck wears is in the match**, as seven numbers. That way somebody who joins later sees it too. The page sends it whenever it differs from the wallet, as it does with the name. A changed page could send any number, so the others only draw an item in the place it is sold for, and skip numbers they don't know.
- **Only an obliteration pays, not a bonk**, and the same duck pays at most every 3 s (`PAY_AGAIN`). Otherwise a friend standing still would be the best income.
- **A tree or lamp pulled up by hand pays nothing.** It has to be torn loose by a throw.
- **Prices go from 200 to 12,000.** Throwing at one 17-storey tower for 42 s earned 510, of which 433 came from its collapse, and at a small house 177. So the first hat takes a minute or less, and the crown about a quarter of an hour.
- **The shop draws with its own renderer.** The game keeps running behind it, and its canvas can't be in two places. It draws only while the shop is open.
- **All items share one material**, which takes what a surface is made of (plastic, metal, glowing, cloth, glossy) from each vertex. Each piece is one mesh, drawn only on ducks that wear it. Paint is a pattern in the ducks' own shader, so eight painted ducks are still one draw call.
- **Your own hat isn't in your view in first person**, but it is in your shadow.

## Phones

- The buttons on the screen press the same keys as a keyboard, through `PlayerInput`. The match has no idea who plays on a phone, so phones and computers play together.
- The stick points in 24 directions. Every change goes to the other players and may make them play ticks again, and a thumb never rests still.
- Big jump has its own button. On a keyboard it is Shift and Space together, but a thumb at the edge of the stick already sprints, so a jump at full speed would always have charged.
- A finger that holds a button also looks around. Otherwise a throw couldn't be aimed while it charges, since that takes the same thumb.
- The charge bar is at the bottom of the screen, because Jack found it in the way under the crosshair. On an upright phone the stick and the buttons meet there, so it goes just above them.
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
- **A crash plays two sounds at once**, a deep boom and a sharp crunch, and a lower pitch for the blimp.
- **Reaching a button in the menu plays `hover.m4a`, and a click is silent.** Jack picked the sound and had the quack taken out. It doesn't play when a click puts a new button under a still pointer. An Oxygen ding did both jobs before, and `oxygen-message-contact-in.wav` is still there.
- **The menu and room sounds are KDE's Oxygen set**, from 2008 like the look of the menu. They replaced Windows XP's own, which aren't free to publish.
- **No "bruh" when a player is hit or thrown.** The brief asked for it, and Jack had it taken out.
- **Being knocked out plays a low punch, not a chime.** The Oxygen error sound before it jumped up an octave, and Jack found it too happy. `oxygen-dialog-error-critical.mp3` is still there. A hit too weak to knock a player out plays the same punch for them, softer, and louder the harder it was.
- **Under water the music goes through a low-pass filter at 500 Hz**, when the camera is under and not when the duck is, so it fits what's on the screen. Treble drops by 18 dB and the whole track by 3, which a phone's speaker can still play. It also slows to 85%, and its pitch sinks with it. The other sounds stay clear.
- **The sound starts with the page, where the browser allows it.** Chrome does for a site somebody has often played with sound, and for the installed game. Everywhere else the browser keeps a page silent until the first click, tap or key, and no page can change that. Moving the mouse doesn't count. Any click or key on the page is enough, not only one on a button. This also gave sound to players who join by link, who never click in the menu and heard nothing before.

## Measured

January 1, 2027, on a MacBook Pro (M4 Pro) at 1920 x 1080 and medium quality. No MacBook Air was available.

| What | Target | Measured |
|---|---|---|
| Frame rate, one player | 60 | 120, the screen's limit, in every view and during a collapse |
| Draw calls in a typical view | under 400 | 218 to 232 in the city, 427 with all of it in view. 71 to 190 on Sunset Keys, 94 to 210 on Mount Waddle |
| Match time, one player | | 1.5 to 1.7 ms on average |
| Match time, two players | | 3.2 ms standing, 6.0 running, 4.6 wrecking |
| Match time, eight players | under 6 ms on average | 3.8 to 4.3 ms standing, 8.8 to 10.9 running, 9.7 to 12.6 wrecking, in three runs. **Missed** |
| Menu on screen, release build, same machine | 10 s at 50 Mbps | 0.4 s. The whole game was 6.9 MB then, about 1.1 s of download at that speed, and has 0.6 MB of new sounds since |

The eight players were eight browsers on one computer, which makes the numbers worse than eight computers would. After half a minute of wrecking, a frame's match time was 63 ms with all eight open, and 4.2 ms in the same wrecked city once seven were closed. How much of the eight-player miss remains on separate computers hasn't been measured.
