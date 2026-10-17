import type { Drawing, DrawingTool, Point } from '../core/drawings.ts';
import type { Mapper } from './mapper.ts';

export const MOUSE_TOLERANCE = 6;
export const TOUCH_TOLERANCE = 14;
/** Dragging further than this while placing a first point makes it a drag (release places the second point). */
export const DRAG_SLOP = 6;
export const NOTE_DOUBLE_MS = 350;
export const DEFAULT_NOTE = 'Note';

export interface DrawState {
  tool: DrawingTool | null;
  /** Points placed so far for the drawing being made. */
  pending: Point[];
  /** Where the next point would go (follows the pointer). */
  preview: Point | null;
  selectedId: string | null;
  /** The ruler, kept until the next one or Escape. */
  measure: { a: Point; b: Point } | null;
  /** The colour of the next drawing (and of the selected one when it changes). */
  color: string;
}

/** How far the trader is into drawing, for a hint such as "tap where it should end". */
export interface DrawProgress {
  tool: DrawingTool;
  placed: number;
  needed: number;
}

export interface DrawDeps {
  drawings(): Drawing[];
  /** Replace the list. No event: the controller emits `changed` itself. */
  store(next: Drawing[]): void;
  mapper(): Mapper | null;
  fontSize(): number;
  now(): number;
  redraw(): void;
  changed(list: readonly Drawing[]): void;
  selection(id: string | null): void;
  progress(info: DrawProgress | null): void;
  /** A note was just made, or double-tapped: ask for its words. */
  edit(d: Drawing): void;
}

export type Drag =
  | { kind: 'create'; id: number; x: number; y: number; moved: boolean }
  | { kind: 'consumed'; id: number }
  | { kind: 'handle'; id: number; drawing: string; index: number; moved: boolean }
  | { kind: 'move'; id: number; origin: Drawing; idx: number; price: number; moved: boolean; x: number; y: number };

export function createDrawState(color: string): DrawState {
  return { tool: null, pending: [], preview: null, selectedId: null, measure: null, color };
}
