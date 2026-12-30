import type { Flat } from "../three/avoidance";
import { DISHES } from "./menu";
import { changeOrder, finished, type Guest, journeyTo, type Order, othersNear, seatOf, type Shift, type Worker } from "./shift";
import { assignBenches, type Spots } from "./spots";
import type { StaffMember } from "./staff";
import { hasGoods, takeGoods } from "./stock";
import { stand, STILL, TURN_SPEED, turnToward, walkOn, yawTowards } from "./walking";

const WALK_SPEED = 1.9;
/** How long a waiter stands to write an order down, pick a dish up and set it down. */
const PAUSES = { taking: 0.6, fetching: 0.4, serving: 0.5 } as const;
/** The stage an order is at while someone does each job. */
const DURING = { making: "making", taking: "asking", fetching: "ready", serving: "carried" } as const satisfies Record<string, Order["stage"]>;
/** How often someone's hands go back and forth as they work, a second. */
const WORK_PACE = 0.8;

type JobKind = keyof typeof DURING;

export function startStaff(staff: readonly StaffMember[], { benches, rests }: Spots): Worker[] {
  const assigned = assignBenches(staff, benches);
  return staff.map(({ id, look, role }) => {
    const bench = assigned.get(id);
    const position = bench?.at ?? rests.get(id)!;
    const yaw = bench ? yawTowards(position, bench.centre) : 0;
    return { id, look, role, bench: bench?.id, position, velocity: STILL, yaw, pose: { clip: "idle", cycle: 0 } };
  });
}

const working = (seconds: number) => ({ clip: "reach", cycle: 0.55 - 0.45 * Math.cos(seconds * WORK_PACE * 2 * Math.PI) });

/** Who has waited longest of the guests whose order is at this stage. */
function mostPressing(guests: readonly Guest[], stage: Order["stage"], suits: (guest: Guest, order: Order) => boolean): Guest | undefined {
  return guests
    .filter((guest) => guest.order?.stage === stage && suits(guest, guest.order))
    .sort((a, b) => a.patience - b.patience)[0];
}

/** Drops a job when its guest has given up and gone. */
function keepJob(worker: Worker, { guests }: Shift): Worker {
  const { job } = worker;
  if (!job || guests.find(({ id }) => id === job.guest)?.order?.stage === DURING[job.kind]) return worker;
  return { ...worker, job: undefined, journey: undefined };
}

function make(worker: Worker, shift: Shift): Worker {
  const { guests, spots, seconds } = shift;
  const bench = spots.benches.find(({ id }) => id === worker.bench)!;
  const { job } = worker;
  if (!job) {
    const next = mostPressing(guests, "queued", (_, { dish }) => DISHES[dish].bench === bench.type);
    if (!next) return { ...worker, pose: stand(worker, seconds) };
    const { uses } = DISHES[next.order!.dish];
    if (!hasGoods(shift.stock, uses)) {
      guests[guests.indexOf(next)] = finished(next, shift, "Their order ran out");
      return { ...worker, pose: stand(worker, seconds) };
    }
    shift.stock = takeGoods(shift.stock, uses);
    changeOrder(shift, next.id, { stage: "making", bench: bench.id });
    return { ...worker, job: { kind: "making", guest: next.id, elapsed: 0 } };
  }
  const elapsed = job.elapsed + seconds;
  const { dish } = guests.find(({ id }) => id === job.guest)!.order!;
  if (elapsed < DISHES[dish].making) return { ...worker, job: { ...job, elapsed }, pose: working(elapsed) };
  changeOrder(shift, job.guest, { stage: "ready" });
  return { ...worker, job: undefined, pose: stand(worker, seconds) };
}

/** Where a waiter goes for a job, and what they face while they do it. */
function placeFor(kind: JobKind, guest: Guest, { spots }: Shift): { spot: Flat; facing: Flat } {
  if (kind === "fetching") {
    const bench = spots.benches.find(({ id }) => id === guest.order!.bench)!;
    return { spot: bench.pickup, facing: bench.centre };
  }
  const seat = seatOf(guest)!;
  return { spot: spots.service.get(seat.id)!, facing: guest.position };
}

function startJob(worker: Worker, kind: Exclude<JobKind, "making">, guest: Guest, shift: Shift): Worker {
  const journey = journeyTo(shift, worker.position, placeFor(kind, guest, shift).spot);
  return { ...worker, job: { kind, guest: guest.id, elapsed: 0 }, journey };
}

function lookForWork(worker: Worker, shift: Shift): Worker {
  const claimed = new Set(shift.staff.map(({ job }) => job?.guest));
  const unclaimed = ({ id }: Guest): boolean => !claimed.has(id);
  const ready = mostPressing(shift.guests, "ready", unclaimed);
  if (ready) return startJob(worker, "fetching", ready, shift);
  const asking = mostPressing(shift.guests, "asking", unclaimed);
  return asking ? startJob(worker, "taking", asking, shift) : worker;
}

function wait(worker: Worker, index: number, shift: Shift): Worker {
  const rest = shift.spots.rests.get(worker.id);
  if (worker.journey) return walk(worker, index, shift);
  if (!rest || (worker.position.x === rest.x && worker.position.z === rest.z)) {
    return { ...worker, yaw: turnToward(worker.yaw, 0, TURN_SPEED * shift.seconds), pose: stand(worker, shift.seconds) };
  }
  return { ...worker, journey: journeyTo(shift, worker.position, rest) };
}

function walk(worker: Worker, index: number, shift: Shift): Worker {
  const { floor, seconds } = shift;
  const { walker, journey } = walkOn(worker, worker.journey!, { floor, others: othersNear(shift, index), seconds, speed: WALK_SPEED });
  return { ...walker, journey };
}

function serve(worker: Worker, index: number, shift: Shift): Worker {
  const busy = worker.job ? worker : lookForWork(worker, shift);
  const { job } = busy;
  if (!job || job.kind === "making") return wait(busy, index, shift);
  if (busy.journey) return walk(busy, index, shift);

  const { seconds } = shift;
  const guest = shift.guests.find(({ id }) => id === job.guest)!;
  const elapsed = job.elapsed + seconds;
  if (elapsed < PAUSES[job.kind]) {
    const yaw = turnToward(busy.yaw, yawTowards(busy.position, placeFor(job.kind, guest, shift).facing), TURN_SPEED * seconds);
    return { ...busy, yaw, pose: stand(busy, seconds), job: { ...job, elapsed } };
  }
  switch (job.kind) {
    case "taking":
      changeOrder(shift, guest.id, { stage: "queued" });
      return { ...busy, job: undefined };
    case "fetching":
      changeOrder(shift, guest.id, { stage: "carried" });
      return startJob(busy, "serving", guest, shift);
    case "serving":
      changeOrder(shift, guest.id, { stage: "eating" });
      return { ...busy, job: undefined };
  }
}

export function stepWorker(before: Worker, index: number, shift: Shift): Worker {
  const worker = keepJob(before, shift);
  if (worker.bench !== undefined) return make(worker, shift);
  return worker.role === "waiter" ? serve(worker, index, shift) : wait(worker, index, shift);
}
