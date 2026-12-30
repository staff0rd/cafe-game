import { Vector3 } from "three";
import type { Day } from "../cafe/day";
import { DISHES } from "../cafe/menu";
import type { Guest, Worker } from "../cafe/shift";
import { element, money, write } from "../ui/dom";
import type { Stage } from "./stage";

const LOW_PATIENCE = 0.35;
const GUEST_HEIGHT = 1.6;
const WORKER_HEIGHT = 1.85;
const PAID_SECONDS = 1.6;
const PAID_RISE = 0.5;

interface Bubble {
  text: string;
  /** How full its bar is, from 0 to 1. */
  level: number;
  kind: "" | "low" | "work";
  over: Vector3;
}

function guestBubble({ position, patience, activity, order }: Guest): Bubble | undefined {
  const waiting = activity.kind === "queueing" && !activity.journey ? "Waiting for a seat" : undefined;
  const ordered = order && order.stage !== "eating" ? (order.stage === "asking" ? "Ready to order" : DISHES[order.dish].name) : undefined;
  const text = waiting ?? ordered;
  const kind = patience < LOW_PATIENCE ? "low" : "";
  return text ? { text, level: patience, kind, over: new Vector3(position.x, GUEST_HEIGHT, position.z) } : undefined;
}

function workerBubble({ position, job }: Worker, guests: readonly Guest[]): Bubble | undefined {
  const order = job?.kind === "making" ? guests.find(({ id }) => id === job.guest)?.order : undefined;
  if (!job || !order) return undefined;
  const { name, making } = DISHES[order.dish];
  const over = new Vector3(position.x, WORKER_HEIGHT, position.z);
  return { text: `Making ${name.toLowerCase()}`, level: job.elapsed / making, kind: "work", over };
}

/** What guests want and how patient they are, what staff are making, and the money as it comes in. */
export class Labels {
  private readonly bubbles = new Map<string, { box: HTMLElement; text: HTMLElement; level: HTMLElement }>();
  private readonly paid = new Set<{ box: HTMLElement; at: Vector3; age: number }>();
  private salesShown = 0;

  constructor(
    private readonly over: HTMLElement,
    private readonly onCanvas: Stage["onCanvas"],
  ) {}

  show(day: Day | undefined, seconds: number): void {
    const wanted = new Map<string, Bubble>();
    for (const guest of day?.guests ?? []) {
      const bubble = guestBubble(guest);
      if (bubble) wanted.set(`guest${guest.id}`, bubble);
    }
    for (const worker of day?.staff ?? []) {
      const bubble = workerBubble(worker, day!.guests);
      if (bubble) wanted.set(`staff${worker.id}`, bubble);
    }
    for (const [key, { box }] of this.bubbles) {
      if (wanted.has(key)) continue;
      box.remove();
      this.bubbles.delete(key);
    }
    for (const [key, bubble] of wanted) this.draw(key, bubble);
    this.showSales(day, seconds);
  }

  private draw(key: string, { text, level, kind, over }: Bubble): void {
    let parts = this.bubbles.get(key);
    if (!parts) {
      const [words, bar] = [element("span"), element("b")];
      const box = element("div", {}, words, element("i", {}, bar));
      this.over.append(box);
      this.bubbles.set(key, (parts = { box, text: words, level: bar }));
    }
    parts.box.className = `bubble ${kind}`.trim();
    write(parts.text, text);
    parts.level.style.width = `${Math.max(0, Math.min(1, level)) * 100}%`;
    this.pin(parts.box, over);
  }

  private showSales(day: Day | undefined, seconds: number): void {
    const sales = day?.sales ?? [];
    for (const { guest, price } of sales.slice(this.salesShown)) {
      const payer = day!.guests.find(({ id }) => id === guest);
      if (!payer) continue;
      const box = element("div", { className: "paid", textContent: `+${money(price)}` });
      this.over.append(box);
      this.paid.add({ box, at: new Vector3(payer.position.x, GUEST_HEIGHT, payer.position.z), age: 0 });
    }
    this.salesShown = sales.length;
    for (const note of this.paid) {
      note.age += seconds;
      if (note.age > PAID_SECONDS || !day) {
        note.box.remove();
        this.paid.delete(note);
      } else {
        this.pin(note.box, note.at.clone().setY(note.at.y + note.age * PAID_RISE));
      }
    }
  }

  private pin(box: HTMLElement, point: Vector3): void {
    const { x, y } = this.onCanvas(point);
    box.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }
}
