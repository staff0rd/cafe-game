import { element, write } from "./dom";

interface Stepper {
  box: HTMLElement;
  show: (value: string, canLower: boolean) => void;
}

/** A value between buttons that lower and raise it. */
export function createStepper(names: { less: string; more: string }, step: (by: 1 | -1) => void): Stepper {
  const make = (textContent: string, name: string, by: 1 | -1): HTMLButtonElement => {
    const button = element("button", { type: "button", textContent });
    button.setAttribute("aria-label", name);
    button.addEventListener("click", () => {
      step(by);
      if (button.disabled) more.focus();
    });
    return button;
  };
  const value = element("output");
  const less = make("−", names.less, -1);
  const more = make("+", names.more, 1);
  return {
    box: element("div", { className: "step" }, less, value, more),
    show: (words, canLower) => {
      write(value, words);
      less.disabled = !canLower;
    },
  };
}
