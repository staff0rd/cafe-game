import { type Business, buyPiece, canAfford, canExpand, expand, movePiece, sellPiece, SHOP } from "./business";
import { createFloor, type Floor } from "./floor";
import type { Piece, PieceType } from "./layout";
import { whyNot } from "./placement";
import { findServiceSpots, type ServiceSpots } from "./spots";

export type Tile = Pick<Piece, "c" | "r">;

interface Notice {
  text: string;
  bad: boolean;
}

const turned = (piece: Piece): Piece => ({ ...piece, rot: ((piece.rot + 1) % 4) as Piece["rot"] });

/** What the player is doing to the furniture, by mouse or keyboard. */
export class Builder {
  floor: Floor;
  /** The seats and benches that can be used, now the furniture is where it is. */
  service: ServiceSpots;
  /** The piece about to be put down: a new one, or one being moved. */
  held?: Piece;
  /** Why the held piece can't go where it is. */
  refusal?: string;
  /** The piece chosen to be moved, turned or sold. */
  picked?: Piece;
  tile: Tile = { c: 5, r: 4 };
  /** Whether the tile is being chosen from the keyboard, so it needs showing. */
  stepping = false;
  /** Whether the cafe is open, so nothing can be changed. */
  locked = false;
  private message?: Notice;
  private readonly watchers: (() => void)[] = [];

  constructor(public business: Business) {
    this.floor = createFloor(business.layout);
    this.service = findServiceSpots(business.layout, this.floor);
  }

  onChange(watcher: () => void): void {
    this.watchers.push(watcher);
    watcher();
  }

  get notice(): Notice | undefined {
    if (!this.held) return this.message;
    if (this.refusal) return { text: this.refusal, bad: true };
    return { text: `Click a tile to place the ${SHOP[this.held.type].name.toLowerCase()}. R turns it, Esc stops.`, bad: false };
  }

  get moving(): boolean {
    return this.held !== undefined && this.held.id !== this.business.nextPieceId;
  }

  /** Puts everything down and stops the player changing the cafe. */
  lock(): void {
    this.letGo();
    this.locked = true;
    this.changed();
  }

  /** Lets the player change the cafe again, with what a day of trading left them. */
  unlock(business: Business): void {
    this.business = business;
    this.locked = false;
    this.changed();
  }

  /** Swaps this cafe for another one altogether. */
  restart(business: Business): void {
    this.letGo();
    this.furnish(business);
    this.unlock(business);
  }

  /** Changes the staff, menu or stock, which leaves the furniture where it is. */
  manage(change: (business: Business) => Business, said?: string): void {
    if (this.locked) return;
    this.letGo();
    this.business = change(this.business);
    if (said) this.message = { text: said, bad: false };
    this.changed();
  }

  /** Takes a new piece from the shop, or puts it back if it was already in hand. */
  take(type: PieceType): void {
    if (this.locked) return;
    const again = this.held?.type === type && !this.moving;
    this.letGo();
    if (!again && canAfford(this.business, type)) this.hold({ id: this.business.nextPieceId, type, ...this.tile, rot: 0 });
    this.changed();
  }

  aim(tile: Tile): void {
    if (this.locked) return;
    if (!this.held || (this.held.c === tile.c && this.held.r === tile.r)) return;
    this.hold({ ...this.held, ...tile });
    this.changed();
  }

  step(across: number, down: number): void {
    if (this.locked) return;
    const { cols, rows } = this.business.layout;
    const within = (at: number, count: number): number => Math.max(0, Math.min(count - 1, at));
    this.tile = { c: within(this.tile.c + across, cols), r: within(this.tile.r + down, rows) };
    this.stepping = true;
    if (this.held) {
      this.hold({ ...this.held, ...this.tile });
    } else {
      const piece = this.pieceAt(this.tile);
      this.message = { text: piece ? `${SHOP[piece.type].name}. Enter chooses it.` : "Empty tile", bad: false };
    }
    this.changed();
  }

  /** Puts the held piece down on the tile it is over, or chooses the piece on the current tile. */
  use(): void {
    if (this.locked) return;
    if (this.held) this.put(this.held);
    else this.pick(this.pieceAt(this.tile)?.id);
  }

  pick(id: number | undefined): void {
    if (this.locked) return;
    this.letGo();
    this.picked = this.business.layout.pieces.find((piece) => piece.id === id);
    if (this.picked) this.tile = { c: this.picked.c, r: this.picked.r };
    this.changed();
  }

  move(): void {
    if (this.locked) return;
    const { picked } = this;
    if (!picked) return;
    this.letGo();
    this.hold(picked);
    this.changed();
  }

  turn(): void {
    if (this.locked) return;
    if (this.held) {
      this.hold(turned(this.held));
    } else if (this.picked) {
      const piece = turned(this.picked);
      const refusal = whyNot(this.business.layout, this.floor, piece);
      this.message = refusal ? { text: refusal, bad: true } : undefined;
      if (!refusal) {
        this.furnish(movePiece(this.business, piece));
        this.picked = piece;
      }
    }
    this.changed();
  }

  sell(): void {
    if (this.locked) return;
    if (!this.picked) return;
    this.furnish(sellPiece(this.business, this.picked));
    this.letGo();
    this.changed();
  }

  expand(): void {
    if (this.locked) return;
    if (!canExpand(this.business)) return;
    const { held } = this;
    const wasMoving = this.moving;
    this.furnish(expand(this.business));
    if (held && !wasMoving && !canAfford(this.business, held.type)) this.letGo();
    else if (held) this.hold(held);
    this.changed();
  }

  cancel(): void {
    if (this.locked) return;
    this.letGo();
    this.changed();
  }

  private pieceAt({ c, r }: Tile): Piece | undefined {
    return this.business.layout.pieces.find((piece) => piece.c === c && piece.r === r);
  }

  private hold(piece: Piece): void {
    this.held = piece;
    this.tile = { c: piece.c, r: piece.r };
    this.refusal = whyNot(this.business.layout, this.floor, piece);
  }

  private put(piece: Piece): void {
    if (this.refusal) return;
    if (this.moving) {
      this.furnish(movePiece(this.business, piece));
      this.letGo();
    } else {
      this.furnish(buyPiece(this.business, piece));
      if (canAfford(this.business, piece.type)) {
        this.hold({ ...piece, id: this.business.nextPieceId });
      } else {
        this.letGo();
        this.message = { text: "There isn't enough cash for another", bad: false };
      }
    }
    this.changed();
  }

  private letGo(): void {
    this.held = this.refusal = this.picked = this.message = undefined;
    this.stepping = false;
  }

  private furnish(business: Business): void {
    this.business = business;
    this.floor = createFloor(business.layout);
    this.service = findServiceSpots(business.layout, this.floor);
  }

  private changed(): void {
    for (const watcher of this.watchers) watcher();
  }
}
