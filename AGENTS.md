# PurrNet Cheetah web game

A multiplayer game. Its match runs the same on every machine, with prediction and rollback, so you never send messages
or sync state yourself.

## Docs

The API changes between versions, so write from the docs:

- PurrNet's MCP server, `https://purrnet.dev/api/mcp` (HTTP, no account). Find a page with `search_docs` and read it with
  `read_docs_page`. Pass product `cheetah` and engine `three-js`, whatever draws the game.
- Without it, `node_modules/@purrnet/cheetah/README.md` and the pages in its `docs` folder.

## Where things are

- `src/match/`: the match, in classes that extend `Simulated`. `controls.ts` is what each player sends.
- `src/main.ts` and `src/page/`: the page that draws the match, plays sounds and reads the keys.
- `DECISIONS.md`: why things are the way they are. Read it before changing the match.
- `src/game/`: written by the build. Never edit it.

What decides the game (movement, health, score, a door) belongs in the match, even if only one player sees it. The page
only draws it, plays sounds and takes input.

## Check your work

- `npm run build` builds the match and checks the types.
- `npm run dev` runs the game. A mistake shows over the page, at its line.
- `npm run share` puts the game online and prints a link. Run it only when the person wants to share the game.
