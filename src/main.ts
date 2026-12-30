import { Builder } from "./cafe/builder";
import { newBusiness } from "./cafe/business";
import { refurnish, startCafe, stepCafe } from "./cafe/guests";
import { addControls } from "./ui/controls";
import { drawPanels } from "./ui/panels";
import { CafeDrawing, tileInSight } from "./view/cafe";
import { BuildMarks } from "./view/marks";
import { People } from "./view/people";
import { createStage } from "./view/stage";

const STEP_SECONDS = 1 / 60;
/** The most a slow frame, or coming back to a hidden tab, moves things on. */
const MAX_FRAME_SECONDS = 0.1;

const byId = (id: string): HTMLElement => document.getElementById(id)!;

async function start(): Promise<void> {
  const stage = createStage(byId("stage"));
  const builder = new Builder(newBusiness());
  const { layout } = builder.business;
  const cafe = new CafeDrawing(stage.scene);
  const marks = new BuildMarks(stage.scene);
  const people = new People(stage.scene);
  await people.prepare();

  let to = startCafe(layout, builder.floor, Date.now());
  let from = to;
  let framed = 0;
  builder.onChange(() => {
    const { business, floor, held } = builder;
    cafe.show(business.layout, held?.id);
    marks.show(builder);
    if (to.layout !== business.layout) from = to = refurnish(to, business.layout, floor);
    if (framed !== business.layout.cols) {
      framed = business.layout.cols;
      stage.frame(business.layout);
    }
  });
  drawPanels({ header: byId("top"), body: byId("body"), tip: byId("tip"), pick: byId("pick"), floor: stage.canvas }, builder);
  addControls(
    stage.canvas,
    { tileAt: (x, y) => tileInSight(stage.sight(x, y)), pieceAt: (x, y) => cafe.pieceInSight(stage.sight(x, y)) },
    builder,
  );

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
    cafe.moveChairs(people.show(to.layout, from.guests, to.guests, behind / STEP_SECONDS));
    stage.render(elapsed);
    document.getElementById("load")?.remove();
  });
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.querySelector("#load p");
  if (message) message.textContent = "The cafe could not be drawn. It needs a browser with WebGL turned on.";
});
