export type Hand = 'L' | 'R';

export interface NoteEvent {
  pitch: number;
  /** Seconds. */
  start: number;
  /** Seconds. */
  end: number;
  /** 0..1 */
  velocity: number;
  hand: Hand;
}
