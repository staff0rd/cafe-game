import type { Builder } from "../cafe/builder";
import { element } from "./dom";

export interface Tab {
  name: string;
  /** Fills in the tab's panel, and keeps it up to date. */
  draw: (panel: HTMLElement) => void;
}

/** What can be managed while the cafe is closed, one panel at a time. */
export function drawTabs({ tabs: list, body }: { tabs: HTMLElement; body: HTMLElement }, builder: Builder, tabs: readonly Tab[]): void {
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", "Manage");
  const shown = tabs.map(({ name, draw }, index) => {
    const id = name.toLowerCase();
    const panel = element("div", { id: `panel-${id}`, className: "page" });
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", `tab-${id}`);
    const tab = element("button", { type: "button", id: `tab-${id}`, textContent: name });
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    tab.addEventListener("click", () => choose(index));
    draw(panel);
    list.append(tab);
    body.append(panel);
    return { tab, panel };
  });

  function show(chosen: number): void {
    shown.forEach(({ tab, panel }, index) => {
      tab.setAttribute("aria-selected", String(index === chosen));
      tab.tabIndex = index === chosen ? 0 : -1;
      panel.hidden = index !== chosen;
    });
    body.scrollTop = 0;
  }
  function choose(index: number): void {
    show(index);
    builder.cancel();
  }

  list.addEventListener("keydown", ({ key }) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
    if (!step) return;
    const next = (shown.findIndex(({ tab }) => tab.tabIndex === 0) + step + shown.length) % shown.length;
    choose(next);
    shown[next].tab.focus();
  });
  show(0);
  builder.onChange(() => {
    list.hidden = body.hidden = builder.locked;
  });
}
