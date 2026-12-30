# cafe-game

A 3-D cafe tycoon game that runs in the browser. So far the player furnishes the cafe, hires staff, sets the menu and prices, orders stock and opens for the day. Guests come in through the door and find a seat, a waiter takes their order, a barista or cook makes it at their bench, and the waiter carries it over in their hands. They eat it a mouthful at a time, pay and leave, or give up when they wait too long, find no seat, think the price is too high or their order runs out. The day ends with a summary of sales, wages, rent and profit, and of what guests thought: the cafe's reputation, from one to five stars, decides how many people come the next day. Three days in a row ending in debt close the cafe, and the player starts a new one.

## Running it

- `pnpm install`, then `assist run dev` (or `pnpm dev`) and open port 5180. Drag to look around and scroll to zoom.
- Pick a piece in the Build panel and click a tile to buy it, or click a piece in the room to move, turn or sell it. With the room focused, arrow keys move over the tiles, Enter places or chooses a piece, R turns it and Escape cancels.
- The Staff, Menu and Stock tabs hire and let go staff, set what is sold and for how much, and order ingredients. Each coffee machine needs its own barista and each kitchen bench its own cook. Whatever still has to be done before opening is listed above the Open button.
- Press Open for the day to let guests in. The buttons below the day's figures pause it or run it at up to four times the speed. Nothing can be built, hired, priced or ordered until the day is over.
- A cafe that can't open can stay closed for the day, but wages and rent still have to be paid.
- The cafe is saved in the browser as it changes. A day cut short by a reload starts again from before it opened. To start afresh, remove `cafe-game` from the page's local storage.
- `pnpm build` writes the game to `dist/`.
- `assist verify` runs the typecheck, lint, knip and tests.

## How it fits together

- `src/cafe` holds the rules and never draws, so whole days can be run in tests. `layout.ts` says what stands where on the tile grid (one tile is one unit), `floor.ts` works out where people can walk and which chairs they can use, `route.ts` finds the way round furniture, `business.ts` holds the cash and the shop's prices, `placement.ts` says why a piece can't go somewhere, and `builder.ts` follows what the player is doing to the furniture. `game.ts` takes the cafe from building to trading to the summary and back. `day.ts` runs a day, moving everyone on by one step without changing the state it was given: `spots.ts` picks where people stand, `guests.ts` and `workers.ts` decide what each does next, `shift.ts` says what they are, `walking.ts` moves them, `routine.ts` paces how they work and eat, and `menu.ts`, `stock.ts` and `staff.ts` hold the dishes, ingredients and wages. `readiness.ts` says what the cafe still needs before it can open, `reputation.ts` turns how a day went into stars, and `save.ts` keeps the cafe in the browser and checks it before bringing it back.
- `src/view` draws the room, the furniture, the light, the people, the food and the labels over them. `people.ts` dresses everyone behind the loading screen, `tableware.ts` puts dishes on benches, in hands and on tables, and `pace.ts` lowers the drawing quality one step at a time when frames stay slow.
- `src/ui` draws the panels and turns the mouse and keyboard into building and trading.
- `src/core`, `src/scene` and `src/three` came from [spritesheet-maker at 329bfa2](https://github.com/staff0rd/spritesheet-maker/tree/329bfa2), cut down to what the game uses. They sculpt and dress characters from a seed, pose them, steer them round each other and take them on and off chairs. `src/scene/service.ts` is new here: working at a bench, carrying, eating and drinking, with hands placed by `src/scene/pose.ts` so they meet things whatever the body.
