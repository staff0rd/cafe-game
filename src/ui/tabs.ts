import type { Game } from "../cafe/game";
import type { Need } from "../cafe/readiness";
import { element } from "./dom";
import { icon } from "./icons";

export interface Panel {
  id: Need["panel"];
  name: string;
  /** Fills in the panel, and keeps it up to date. Anything short about the whole panel can go after its title. */
  draw: (page: HTMLElement, title: HTMLElement) => void;
}

/** The buttons that open what can be managed while the cafe is closed, one panel at a time. Returns what closes the open one. */
export function drawBar({ bar, panels }: { bar: HTMLElement; panels: HTMLElement }, game: Game, list: readonly Panel[]): () => void {
  const { builder } = game;
  const shown = list.map(({ id: about, name, draw }) => {
    const id = `panel-${about}`;
    const title = element("h2", { id: `${id}-title`, textContent: name });
    const shut = element("button", { type: "button", className: "close", textContent: "×" });
    shut.setAttribute("aria-label", `Close ${name}`);
    const page = element("div", { className: "page" });
    const panel = element("section", { id, className: "panel", hidden: true }, element("header", {}, title, shut), page);
    panel.setAttribute("aria-labelledby", title.id);
    const mark = element("span", { className: "mark", hidden: true }, element("span", { className: "unseen", textContent: ", needed before opening" }));
    const button = element("button", { type: "button" }, icon(about), name, mark);
    button.setAttribute("aria-controls", id);
    button.addEventListener("click", () => {
      if (!panel.hidden) return close();
      show(panel);
      builder.cancel();
    });
    shut.addEventListener("click", close);
    draw(page, title);
    bar.append(button);
    panels.append(panel);
    return { about, button, mark, panel };
  });

  function show(chosen?: HTMLElement): void {
    for (const { button, panel } of shown) {
      panel.hidden = panel !== chosen;
      button.setAttribute("aria-expanded", String(panel === chosen));
    }
  }
  function close(): void {
    const open = shown.find(({ panel }) => !panel.hidden);
    if (!open) return;
    show();
    builder.cancel();
    open.button.focus();
  }

  show();
  builder.onChange(() => {
    bar.hidden = builder.locked;
    if (builder.locked) return show();
    const needed = new Set(game.missing.map(({ panel }) => panel));
    for (const { about, mark } of shown) mark.hidden = !needed.has(about);
  });
  return close;
}
