import { Builder } from "./cafe/builder";
import { newBusiness } from "./cafe/business";
import { Game } from "./cafe/game";
import { keepSaved, loadBusiness } from "./cafe/save";
import { addControls } from "./ui/controls";
import { drawPanels } from "./ui/panels";
import { drawTrading } from "./ui/trading";
import { CafeDrawing, tileInSight } from "./view/cafe";
import { Labels } from "./view/labels";
import { BuildMarks } from "./view/marks";
import { People } from "./view/people";
import { drawPictures } from "./view/pictures";
import { createStage } from "./view/stage";

/** The most a slow frame, or coming back to a hidden tab, moves things on. */
const MAX_FRAME_SECONDS = 0.1;

const byId = (id: string): HTMLElement => document.getElementById(id)!;

async function start(): Promise<void> {
  const stage = createStage(byId("stage"));
  const builder = new Builder(loadBusiness(() => localStorage) ?? newBusiness());
  const cafe = new CafeDrawing(stage.scene);
  const marks = new BuildMarks(stage.scene);
  const people = new People(stage.scene);
  const labels = new Labels(byId("labels"), stage.onCanvas);

  let framed = 0;
  builder.onChange(() => {
    const { business, held } = builder;
    cafe.show(business.layout, held?.id);
    marks.show(builder);
    if (framed !== business.layout.cols) {
      framed = business.layout.cols;
      stage.frame(business.layout);
    }
  });
  const loading = document.querySelector("#load p")!;
  await people.prepare(
    (ready, all) => void (loading.textContent = `Dressing the guests and staff, ${ready + 1} of ${all}`),
    () => stage.render(0),
  );

  const game = new Game(builder, Date.now);
  keepSaved(game, () => localStorage);
  const closePanel = drawPanels(
    { header: byId("top"), bar: byId("bar"), panels: byId("panels"), tip: byId("tip"), pick: byId("pick"), floor: stage.canvas },
    game,
    drawPictures(),
  );
  drawTrading(
    { clock: byId("clock"), alerts: byId("alerts"), foot: byId("foot"), speeds: byId("speed"), dialog: byId("summary") as HTMLDialogElement },
    game,
  );
  addControls(
    stage.canvas,
    { tileAt: (x, y) => tileInSight(stage.sight(x, y)), pieceAt: (x, y) => cafe.pieceInSight(stage.sight(x, y)) },
    builder,
    closePanel,
  );

  let last: number | undefined;
  stage.onFrame((time) => {
    const elapsed = last === undefined ? 0 : (time - last) / 1000;
    last = time;
    game.advance(Math.min(elapsed, MAX_FRAME_SECONDS));
    cafe.moveChairs(people.show(game.before, game.day, game.progress));
    stage.render(elapsed);
    labels.show(game.day, elapsed);
    document.getElementById("load")?.remove();
  });
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.querySelector("#load p");
  if (message) message.textContent = "The cafe could not be drawn. It needs a browser with WebGL turned on.";
});
