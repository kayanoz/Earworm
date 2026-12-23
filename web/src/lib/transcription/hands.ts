import type { NoteEvent } from '../music/types';

/**
 * Split notes between left and right hand.
 *
 * Notes are grouped into onset clusters (≈ things struck together). Within a
 * cluster the widest pitch gap near the running split point separates the
 * hands; single notes are assigned by distance to the split, which drifts
 * smoothly with the music so a bass line climbing into the tenor register is
 * still played by the left hand.
 */
export function assignHands(notes: NoteEvent[], initialSplit = 60): NoteEvent[] {
  if (notes.length === 0) return notes;
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  let split = initialSplit;
  let i = 0;
  while (i < sorted.length) {
    const groupStart = sorted[i].start;
    let j = i;
    while (j < sorted.length && sorted[j].start - groupStart < 0.06) j++;
    const group = sorted.slice(i, j).sort((a, b) => a.pitch - b.pitch);

    let cut = split;
    if (group.length >= 2) {
      let bestGap = 0;
      let bestCut = split;
      for (let g = 0; g < group.length - 1; g++) {
        const gap = group[g + 1].pitch - group[g].pitch;
        const mid = (group[g + 1].pitch + group[g].pitch) / 2;
        // Prefer big gaps close to the current split.
        const weighted = gap - Math.abs(mid - split) * 0.25;
        if (gap >= 5 && weighted > bestGap) {
          bestGap = weighted;
          bestCut = mid;
        }
      }
      cut = bestCut;
      // A single hand can span roughly a tenth; force a split for wider clusters.
      const span = group[group.length - 1].pitch - group[0].pitch;
      if (bestGap === 0 && span > 16) cut = (group[0].pitch + group[group.length - 1].pitch) / 2;
    }
    for (const n of group) n.hand = n.pitch < cut ? 'L' : 'R';
    if (group.length >= 2 && cut !== split) split = split * 0.7 + cut * 0.3;
    split = Math.max(48, Math.min(72, split));
    i = j;
  }
  return sorted;
}
