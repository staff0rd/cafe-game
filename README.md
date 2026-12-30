# cafe-game

A 3-D cafe tycoon game that runs in the browser. So far guests visit a furnished cafe: they come in through the door, find their way round the furniture, pull out a chair, sit for a while and leave.

## Running it

- `pnpm install`, then `assist run dev` (or `pnpm dev`) and open port 5180. Drag to look around and scroll to zoom.
- `pnpm build` writes the game to `dist/`.
- `assist verify` runs the typecheck, lint, knip and tests.

## How it fits together

- `src/cafe` holds the rules and never draws, so whole days can be run in tests. `layout.ts` says what stands where on the tile grid (one tile is one unit), `floor.ts` works out where people can walk and which chairs they can use, `route.ts` finds the way round furniture, and `guests.ts` moves everyone on by one step without changing the state it was given.
- `src/view` draws the room, the furniture, the light and the people.
- `src/core`, `src/scene` and `src/three` came from [spritesheet-maker at 329bfa2](https://github.com/staff0rd/spritesheet-maker/tree/329bfa2), cut down to what the game uses. They sculpt and dress characters from a seed, pose them, steer them round each other and take them on and off chairs.
