import type { Builder } from "../cafe/builder";
import { element } from "./dom";

export interface Panel {
  name: string;
  /** Fills in the panel, and keeps it up to date. */
  draw: (page: HTMLElement) => void;
}

/** The buttons that open what can be managed while the cafe is closed, one panel at a time. Returns what closes the open one. */
export function drawBar({ bar, panels }: { bar: HTMLElement; panels: HTMLElement }, builder: Builder, list: readonly Panel[]): () => void {
  const shown = list.map(({ name, draw }) => {
    const id = `panel-${name.toLowerCase()}`;
    const title = element("h2", { id: `${id}-title`, textContent: name });
    const shut = element("button", { type: "button", className: "close", textContent: "×" });
    shut.setAttribute("aria-label", `Close ${name}`);
    const page = element("div", { className: "page" });
    const panel = element("section", { id, className: "panel", hidden: true }, element("header", {}, title, shut), page);
    panel.setAttribute("aria-labelledby", title.id);
    const button = element("button", { type: "button", textContent: name });
    button.setAttribute("aria-controls", id);
    button.addEventListener("click", () => {
      if (!panel.hidden) return close();
      show(panel);
      builder.cancel();
    });
    shut.addEventListener("click", close);
    draw(page);
    bar.append(button);
    panels.append(panel);
    return { button, panel };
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
    if (builder.locked) show();
  });
  return close;
}
