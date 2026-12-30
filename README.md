# cafe-game

A 3-D cafe tycoon game that runs in the browser. So far the player furnishes the cafe, and guests visit it: they come in through the door, find their way round the furniture, pull out a chair, sit for a while and leave. Changing the furniture clears the room, and new guests come in to the new layout.

## Running it

- `pnpm install`, then `assist run dev` (or `pnpm dev`) and open port 5180. Drag to look around and scroll to zoom.
- Pick a piece in the Build panel and click a tile to buy it, or click a piece in the room to move, turn or sell it. With the room focused, arrow keys move over the tiles, Enter places or chooses a piece, R turns it and Escape cancels.
- `pnpm build` writes the game to `dist/`.
- `assist verify` runs the typecheck, lint, knip and tests.

## How it fits together

- `src/cafe` holds the rules and never draws, so whole days can be run in tests. `layout.ts` says what stands where on the tile grid (one tile is one unit), `floor.ts` works out where people can walk and which chairs they can use, `route.ts` finds the way round furniture, `business.ts` holds the cash and the shop's prices, `placement.ts` says why a piece can't go somewhere, `builder.ts` follows what the player is doing to the furniture, and `guests.ts` moves everyone on by one step without changing the state it was given.
- `src/view` draws the room, the furniture, the light and the people.
- `src/ui` draws the panels and turns the mouse and keyboard into building.
- `src/core`, `src/scene` and `src/three` came from [spritesheet-maker at 329bfa2](https://github.com/staff0rd/spritesheet-maker/tree/329bfa2), cut down to what the game uses. They sculpt and dress characters from a seed, pose them, steer them round each other and take them on and off chairs.
