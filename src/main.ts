import { createFloor } from "./cafe/floor";
import { startCafe, stepCafe } from "./cafe/guests";
import { STARTING_LAYOUT } from "./cafe/layout";
import { drawCafe } from "./view/cafe";
import { People } from "./view/people";
import { createStage } from "./view/stage";

const STEP_SECONDS = 1 / 60;
/** The most a slow frame, or coming back to a hidden tab, moves things on. */
const MAX_FRAME_SECONDS = 0.1;

async function start(container: HTMLElement): Promise<void> {
  const stage = createStage(container);
  const floor = createFloor(STARTING_LAYOUT);
  const moveChairs = drawCafe(stage.scene, STARTING_LAYOUT, floor);
  stage.frame(STARTING_LAYOUT);
  const people = new People(stage.scene);
  await people.prepare();

  let to = startCafe(STARTING_LAYOUT, floor, Date.now());
  let from = to;
  let behind = 0;
  let last: number | undefined;
  stage.onFrame((time) => {
    const elapsed = last === undefined ? 0 : (time - last) / 1000;
    last = time;
    behind += Math.min(elapsed, MAX_FRAME_SECONDS);
    while (behind >= STEP_SECONDS) {
      from = to;
      to = stepCafe(to, STEP_SECONDS);
      behind -= STEP_SECONDS;
    }
    moveChairs(people.show(STARTING_LAYOUT, from.guests, to.guests, behind / STEP_SECONDS));
    stage.render(elapsed);
    document.getElementById("load")?.remove();
  });
}

start(document.getElementById("stage")!).catch((error: unknown) => {
  console.error(error);
  const message = document.querySelector("#load p");
  if (message) message.textContent = "The cafe could not be drawn. It needs a browser with WebGL turned on.";
});
