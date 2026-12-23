/**
 * Salamander Grand Piano (Yamaha C5) by Alexander Holm, CC BY 3.0 —
 * one velocity layer, every minor third from A0 to C8, trimmed to mono with a fade-out.
 * Keys between samples are pitch-shifted from the nearest one (at most 1.5 semitones).
 */
export const PIANO_SAMPLES: { midi: number; module: number }[] = [
  { midi: 21, module: require('../../assets/piano/A0.mp3') },
  { midi: 24, module: require('../../assets/piano/C1.mp3') },
  { midi: 27, module: require('../../assets/piano/Ds1.mp3') },
  { midi: 30, module: require('../../assets/piano/Fs1.mp3') },
  { midi: 33, module: require('../../assets/piano/A1.mp3') },
  { midi: 36, module: require('../../assets/piano/C2.mp3') },
  { midi: 39, module: require('../../assets/piano/Ds2.mp3') },
  { midi: 42, module: require('../../assets/piano/Fs2.mp3') },
  { midi: 45, module: require('../../assets/piano/A2.mp3') },
  { midi: 48, module: require('../../assets/piano/C3.mp3') },
  { midi: 51, module: require('../../assets/piano/Ds3.mp3') },
  { midi: 54, module: require('../../assets/piano/Fs3.mp3') },
  { midi: 57, module: require('../../assets/piano/A3.mp3') },
  { midi: 60, module: require('../../assets/piano/C4.mp3') },
  { midi: 63, module: require('../../assets/piano/Ds4.mp3') },
  { midi: 66, module: require('../../assets/piano/Fs4.mp3') },
  { midi: 69, module: require('../../assets/piano/A4.mp3') },
  { midi: 72, module: require('../../assets/piano/C5.mp3') },
  { midi: 75, module: require('../../assets/piano/Ds5.mp3') },
  { midi: 78, module: require('../../assets/piano/Fs5.mp3') },
  { midi: 81, module: require('../../assets/piano/A5.mp3') },
  { midi: 84, module: require('../../assets/piano/C6.mp3') },
  { midi: 87, module: require('../../assets/piano/Ds6.mp3') },
  { midi: 90, module: require('../../assets/piano/Fs6.mp3') },
  { midi: 93, module: require('../../assets/piano/A6.mp3') },
  { midi: 96, module: require('../../assets/piano/C7.mp3') },
  { midi: 99, module: require('../../assets/piano/Ds7.mp3') },
  { midi: 102, module: require('../../assets/piano/Fs7.mp3') },
  { midi: 105, module: require('../../assets/piano/A7.mp3') },
  { midi: 108, module: require('../../assets/piano/C8.mp3') },
];
