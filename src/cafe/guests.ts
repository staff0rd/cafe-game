import { bumps, type Flat } from "../three/avoidance";
import { approachOf, gettingUp, headingAt, type Seat, SEATED_SECONDS, seated, seatPoint, sittingDown } from "../three/seating";
import { outdoors } from "./floor";
import { DOOR, type Layout } from "./layout";
import { dishesToOffer, viewOfPrice } from "./menu";
import { finished, type Guest, journeyTo, othersNear, seatOf, type Shift } from "./shift";
import { EATING_SECONDS, mealPose } from "./routine";
import { apart, setOff, stand, STILL, TURN_SPEED, turnToward, walkOn, yawTowards } from "./walking";

const WALK_SPEED = 1.3;
/** The doorway and the pavement beside it are too narrow to pass in, so people take turns. */
const DOORSTEP: Flat = { x: -0.4, z: DOOR.r };
const DOORSTEP_REACH = 0.8;
/** How far back people going out stand to let someone in. */
const HOLD_BACK = 1.3;
/** Nobody sets off for the door from outside while someone this close to it is on their way out. */
const LEAVING_REACH = 3;
const ARRIVAL_GAP = 1.2;

const CHOOSING_SECONDS = 2;
/** How much faster than they breathe guests turn to face the food that has come. */
const TURN_TO_FOOD = 6;
/** How long guests will wait for a seat, and for their order once they have chosen. */
const QUEUE_SECONDS = 25;
const ORDER_SECONDS = 60;

type Doing<K extends Guest["activity"]["kind"]> = Extract<Guest["activity"], { kind: K }>;

const inDoorway = (layout: Layout, { activity, position }: Guest): boolean =>
  (activity.kind === "arriving" || (activity.kind === "queueing" && activity.journey !== undefined)) &&
  (outdoors(layout, position) || apart(position, DOORSTEP) < DOORSTEP_REACH);

function mustLetIn(guest: Guest, to: Flat, { layout, guests }: Shift): boolean {
  if (guest.activity.kind !== "leaving" || outdoors(layout, guest.position)) return false;
  const distance = apart(to, DOORSTEP);
  return distance < HOLD_BACK && distance < apart(guest.position, DOORSTEP) && guests.some((other) => inDoorway(layout, other));
}

/** Whether nobody is heading for, or getting in or out of, a seat too close to use at the same time. */
function clearOfOthers(seat: Seat, { floor, guests }: Pick<Shift, "floor" | "guests">): boolean {
  return guests.every((guest) => {
    const other = seatOf(guest);
    return !other || guest.activity.kind === "seated" || !floor.tight(seat, other);
  });
}

function findSeat(shift: Shift): Seat | undefined {
  const taken = new Set(shift.guests.map((guest) => seatOf(guest)?.id));
  const free = shift.spots.seats.filter((seat) => !taken.has(seat.id) && clearOfOthers(seat, shift));
  return free[Math.floor(shift.random() * free.length)];
}

const queueing = ({ activity }: Guest): boolean => activity.kind === "queueing";

function walk(guest: Guest, activity: Doing<"arriving" | "leaving">, index: number, shift: Shift): Guest | undefined {
  const { walker, journey } = walkOn(guest, activity.journey, {
    floor: shift.floor,
    others: othersNear(shift, index),
    seconds: shift.seconds,
    speed: WALK_SPEED,
    heldBack: (to) => mustLetIn(guest, to, shift),
  });
  if (journey) return { ...walker, activity: { ...activity, journey } };
  return activity.kind === "leaving" ? undefined : { ...walker, activity: { kind: "sittingDown", seat: activity.seat, elapsed: 0 } };
}

function queue(guest: Guest, activity: Doing<"queueing">, index: number, shift: Shift): Guest {
  const { floor, seconds, guests } = shift;
  if (guests.find(queueing)?.id === guest.id) {
    const seat = findSeat(shift);
    if (seat) return { ...guest, patience: 1, activity: { kind: "arriving", seat, journey: journeyTo(shift, guest.position, approachOf(seat)) } };
  }
  if (activity.journey) {
    const { walker, journey } = walkOn(guest, activity.journey, { floor, others: othersNear(shift, index), seconds, speed: WALK_SPEED });
    return { ...walker, activity: { ...activity, journey } };
  }
  const patience = guest.patience - seconds / QUEUE_SECONDS;
  if (patience > 0) return { ...guest, patience, pose: stand(guest, seconds) };
  shift.complaints.push("No free seat");
  return { ...guest, patience: 0, activity: { kind: "leaving", journey: journeyTo(shift, guest.position, floor.exit) } };
}

/** Choosing, waiting for their order, eating and paying. */
function dine(guest: Guest, activity: Doing<"seated">, shift: Shift): Guest {
  const { spots, staff, menu, stock, random, seconds, sales } = shift;
  const { order } = guest;
  if (activity.finished) return guest;
  if (!order) {
    if (activity.elapsed < CHOOSING_SECONDS) return guest;
    const manned = new Set(staff.map(({ bench }) => bench));
    const benches = new Set(spots.benches.filter(({ id }) => manned.has(id)).map(({ type }) => type));
    const choices = dishesToOffer(menu, stock, benches);
    if (choices.length === 0) return finished(guest, shift, "Nothing they wanted was in stock");
    const dish = choices[Math.floor(random() * choices.length)];
    if (viewOfPrice(dish, menu[dish].price) === "too much") return finished(guest, shift, "Prices too high");
    return { ...guest, order: { dish, stage: "asking" } };
  }
  if (order.stage === "eating") {
    const eaten = activity.eaten + seconds;
    if (eaten < EATING_SECONDS) return { ...guest, pose: mealPose(order.dish, eaten), activity: { ...activity, eaten } };
    sales.push({ guest: guest.id, dish: order.dish, price: menu[order.dish].price, patience: guest.patience });
    return finished(guest, shift);
  }
  // Nobody walks out on food they can see coming.
  if (order.stage === "carried") return guest;
  const patience = guest.patience - seconds / ORDER_SECONDS;
  return patience > 0 ? { ...guest, patience } : finished({ ...guest, patience: 0 }, shift, "Waited too long");
}

function sit(guest: Guest, activity: Doing<"sittingDown" | "seated" | "gettingUp">, index: number, shift: Shift): Guest {
  const { seconds } = shift;
  const { seat } = activity;
  if (activity.kind === "seated" && guest.order?.stage === "eating") {
    // Meals start and end part-way between breaths, so the pose joins up with the "seated" clip.
    const facing = (Math.floor(activity.elapsed / SEATED_SECONDS) + 1) * SEATED_SECONDS - seconds / 2;
    const elapsed = Math.min(facing, activity.elapsed + TURN_TO_FOOD * seconds);
    const turned = { ...activity, elapsed };
    if (elapsed === facing) return dine({ ...guest, activity: turned }, turned, shift);
    const { clip, cycle } = seated(elapsed);
    return { ...guest, pose: { clip, cycle }, activity: turned };
  }
  const elapsed = activity.elapsed + seconds;
  if (activity.kind === "seated") {
    const breath = Math.floor(elapsed / SEATED_SECONDS) > Math.floor(activity.elapsed / SEATED_SECONDS);
    if (breath && activity.finished && clearOfOthers(seat, shift)) return { ...guest, activity: { kind: "gettingUp", seat, elapsed: 0 } };
    const { clip, cycle } = seated(elapsed);
    const still = { ...activity, elapsed };
    return dine({ ...guest, pose: { clip, cycle }, activity: still }, still, shift);
  }

  const moment = activity.kind === "sittingDown" ? sittingDown(elapsed) : gettingUp(elapsed);
  if (!moment && activity.kind === "sittingDown") {
    const { clip, cycle, chair, feet } = seated(0);
    return {
      ...guest,
      position: seatPoint(seat, feet),
      pose: { clip, cycle },
      chair,
      activity: { kind: "seated", seat, elapsed: 0, eaten: 0, finished: false },
    };
  }
  const position = moment ? seatPoint(seat, moment.feet) : approachOf(seat);
  if (bumps(guest.position, position, othersNear(shift, index))) {
    return guest.pose.clip === "walk" ? { ...guest, pose: stand(guest, seconds) } : guest;
  }
  if (!moment) {
    const journey = journeyTo(shift, position, shift.floor.exit);
    return { ...guest, position, chair: undefined, pose: stand(guest, seconds), activity: { kind: "leaving", journey } };
  }
  const { clip, cycle, walked, chair } = moment;
  return {
    ...guest,
    position,
    yaw: turnToward(guest.yaw, headingAt(seat, moment.heading), TURN_SPEED * seconds),
    pose: { clip, cycle, walked },
    chair,
    activity: { ...activity, elapsed },
  };
}

/** What a guest does next, or undefined once they are out of sight. */
export function stepGuest(guest: Guest, index: number, shift: Shift): Guest | undefined {
  const { activity } = guest;
  switch (activity.kind) {
    case "arriving":
    case "leaving":
      return walk(guest, activity, index, shift);
    case "queueing":
      return queue(guest, activity, index, shift);
    default:
      return sit(guest, activity, index, shift);
  }
}

export function wayIn({ layout, floor, guests }: Pick<Shift, "layout" | "floor" | "guests">): boolean {
  return guests.every(({ position, activity }) => {
    if (apart(position, floor.arrival) < ARRIVAL_GAP) return false;
    if (activity.kind !== "leaving") return true;
    return outdoors(layout, position) ? position.x >= 0 : apart(position, DOORSTEP) > LEAVING_REACH;
  });
}

/** Someone new on the pavement, coming in to a free seat or to wait for one, or walking on when there is no room to wait. */
export function arrive(id: number, shift: Shift): Guest {
  const { floor, spots, guests, random } = shift;
  const { arrival } = floor;
  const activity = ((): Guest["activity"] => {
    const seat = guests.some(queueing) ? undefined : findSeat(shift);
    if (seat) return { kind: "arriving", seat, journey: journeyTo(shift, arrival, approachOf(seat)) };
    const spot = spots.queue.find((place) => !guests.some((other) => other.activity.kind === "queueing" && other.activity.spot === place));
    if (spot) return { kind: "queueing", spot, journey: journeyTo(shift, arrival, spot) };
    shift.complaints.push("No free seat");
    return { kind: "leaving", journey: setOff([floor.onward]) };
  })();
  const towards = "journey" in activity && activity.journey ? activity.journey.route[0] : floor.onward;
  return {
    id,
    look: Math.floor(random() * 2 ** 32),
    position: arrival,
    velocity: STILL,
    yaw: yawTowards(arrival, towards),
    pose: { clip: "idle", cycle: 0 },
    patience: 1,
    activity,
  };
}
