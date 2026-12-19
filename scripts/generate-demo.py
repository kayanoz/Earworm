"""
Generate Earworm's bundled demo track, "Sunday Glow" – an original 16-bar
neo-soul/gospel piano piece written to showcase the theory engine.

Outputs
  assets/demo/sunday-glow.wav        mono 16-bit WAV, rendered with a simple additive piano model
  tests/fixtures/sunday-glow.json    ground-truth notes used by the unit tests

Usage:  python scripts/generate-demo.py      (requires numpy)
"""

import json
import os
import wave

import numpy as np

SR = 32000
BPM = 84
BEAT = 60.0 / BPM
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

notes = []  # (pitch, start_beats, dur_beats, velocity)


def n(pitch, start, dur, vel=0.7):
    notes.append((pitch, start, dur, vel))


def chord(pitches, start, dur, vel=0.62):
    for i, p in enumerate(pitches):
        n(p, start + i * 0.012, dur, vel)  # tiny human roll


def lh_octave(root, start, dur=1.9, vel=0.72):
    n(root, start, dur, vel)
    n(root + 12, start + 0.01, dur, vel * 0.9)


# MIDI helpers
Eb2, F2, G2, Ab2, Bb2, C3, Db3, D3, Eb3, E3, F3, G3, Ab3 = 39, 41, 43, 44, 46, 48, 49, 50, 51, 52, 53, 55, 56
Bb1, C2, Db2, E2 = 34, 36, 37, 40


def bar(b):
    return (b - 1) * 4.0


# Bar 1: Ebmaj9  (rootless 3-5-7-9 voicing)
lh_octave(Eb2, bar(1))
lh_octave(Bb1, bar(1) + 2)
chord([67, 70, 74, 77], bar(1), 1.9)
chord([67, 70, 74, 77], bar(1) + 2.5, 1.4, 0.55)
n(82, bar(1) + 1, 0.9, 0.7)
n(79, bar(1) + 3, 0.9, 0.65)

# Bar 2: Cm9
lh_octave(C2, bar(2))
lh_octave(G2 - 12 + 12, bar(2) + 2)
chord([63, 67, 70, 74], bar(2), 1.9)
chord([63, 67, 70, 74], bar(2) + 2.5, 1.4, 0.55)
n(79, bar(2) + 1, 0.9, 0.68)
n(77, bar(2) + 3, 0.9, 0.62)

# Bar 3: Fm9 (ii)
lh_octave(F2, bar(3))
lh_octave(C2, bar(3) + 2)
chord([63, 68, 72, 79], bar(3), 1.9)
chord([63, 68, 72, 79], bar(3) + 2.5, 1.4, 0.55)
n(80, bar(3) + 1, 0.9, 0.68)

# Bar 4: Bb13 (V)
lh_octave(Bb1, bar(4))
lh_octave(F2, bar(4) + 2)
chord([62, 67, 68, 72], bar(4), 1.9)
chord([62, 67, 68, 72], bar(4) + 2.5, 1.4, 0.55)
n(79, bar(4) + 1, 0.9, 0.68)
n(77, bar(4) + 3, 0.9, 0.6)

# Bar 5: Ebmaj9 (I)
lh_octave(Eb2, bar(5))
lh_octave(Bb1, bar(5) + 2)
chord([67, 70, 74, 77], bar(5), 3.8)
n(82, bar(5) + 1, 0.9, 0.7)
n(79, bar(5) + 2, 0.9, 0.66)

# Bar 6: Eb7 (V7/IV)
lh_octave(Eb2, bar(6))
lh_octave(Bb1, bar(6) + 2)
chord([67, 70, 73, 77], bar(6), 1.9)
chord([67, 70, 73, 77], bar(6) + 2.5, 1.4, 0.55)
n(79, bar(6) + 1, 0.9, 0.66)

# Bar 7: Abmaj7 (IV) → Abm6 (iv)
lh_octave(Ab2 - 12, bar(7), 1.9)
chord([67, 68, 72, 75], bar(7), 1.9)
lh_octave(Ab2 - 12, bar(7) + 2, 1.9)
chord([65, 68, 71, 75], bar(7) + 2, 1.9)

# Bar 8: Eb/G → E°7 (passing)
lh_octave(G2 - 12, bar(8), 1.9)
chord([67, 70, 75, 79], bar(8), 1.9)
lh_octave(E2, bar(8) + 2, 1.9)
chord([64, 67, 70, 73], bar(8) + 2, 1.9)

# Bar 9: Fm9 → E9 (tritone sub of Bb7)
lh_octave(F2, bar(9), 1.9)
chord([63, 68, 72, 79], bar(9), 1.9)
lh_octave(E2, bar(9) + 2, 1.9)
chord([62, 66, 68, 71], bar(9) + 2, 1.9)

# Bar 10: Ebmaj9 + fast Eb major pentatonic run (descending)
lh_octave(Eb2, bar(10), 3.8)
chord([67, 70, 74, 77], bar(10), 1.5, 0.5)
run = [87, 84, 82, 79, 77, 75, 72, 70, 67, 65, 63]
for i, p in enumerate(run):
    n(p, bar(10) + 1.5 + i * 0.2, 0.18 if i < len(run) - 1 else 1.2, 0.66)

# Bar 11: Abmaj9
lh_octave(Ab2 - 12, bar(11))
lh_octave(Eb2, bar(11) + 2)
chord([67, 70, 72, 75], bar(11), 1.9)
chord([67, 70, 72, 75], bar(11) + 2.5, 1.4, 0.55)
n(80, bar(11) + 1, 0.9, 0.66)

# Bar 12: Db9 (♭VII7 – backdoor)
lh_octave(Db2, bar(12))
lh_octave(Ab2 - 12, bar(12) + 2)
chord([65, 68, 71, 75], bar(12), 1.9)
chord([65, 68, 71, 75], bar(12) + 2.5, 1.4, 0.55)
n(77, bar(12) + 1, 0.9, 0.62)

# Bar 13: Ebmaj9 with gospel grace-note crushes (Gb→G, Db→D… sliding up)
lh_octave(Eb2, bar(13))
lh_octave(Bb1, bar(13) + 2)
chord([67, 70, 74], bar(13), 3.8, 0.55)
for beat_, (g, t) in zip([0.5, 1.5, 2.5, 3.25], [(78, 79), (73, 74), (78, 79), (81, 82)]):
    n(g, bar(13) + beat_, 0.12, 0.55)
    n(t, bar(13) + beat_ + 0.14, 0.7, 0.68)

# Bar 14: Cm7 → F9 (V/V)
lh_octave(C2, bar(14), 1.9)
chord([63, 67, 70, 74], bar(14), 1.9)
lh_octave(F2, bar(14) + 2, 1.9)
chord([63, 67, 69, 72], bar(14) + 2, 1.9)

# Bar 15: Fm9 → Bb9sus4 → Bb13
lh_octave(F2, bar(15), 1.9)
chord([63, 68, 72, 79], bar(15), 1.9)
lh_octave(Bb1, bar(15) + 2, 0.95)
chord([63, 65, 68, 72], bar(15) + 2, 0.95)
lh_octave(Bb1, bar(15) + 3, 0.95)
chord([62, 67, 68, 72], bar(15) + 3, 0.95)

# Bar 16: Ebmaj9 – arpeggiated ending
lh_octave(Eb2, bar(16), 4.0)
for i, p in enumerate([58, 62, 65, 67, 70, 74, 77, 79]):
    n(p, bar(16) + i * 0.25, 4.0 - i * 0.25, 0.6)

TOTAL_BEATS = 16 * 4 + 1.5


def render():
    length = int((TOTAL_BEATS * BEAT + 2.5) * SR)
    out = np.zeros(length, dtype=np.float64)
    rng = np.random.default_rng(7)
    for pitch, sb, db, vel in notes:
        f0 = 440.0 * 2 ** ((pitch - 69) / 12)
        start = int(sb * BEAT * SR)
        dur = db * BEAT
        tail = 0.35
        nsamp = int((dur + tail) * SR)
        t = np.arange(nsamp) / SR
        sig = np.zeros(nsamp)
        B = 0.0004  # inharmonicity
        for k in range(1, 9):
            fk = f0 * k * np.sqrt(1 + B * k * k)
            if fk > SR / 2 - 500:
                break
            amp = (1.0 / k ** 1.1) * (1.0 if k == 1 else 0.6)
            decay = 0.9 + 0.12 * k + f0 / 900.0
            sig += amp * np.sin(2 * np.pi * fk * t + rng.uniform(0, 2 * np.pi)) * np.exp(-decay * t)
        attack = np.minimum(1, t / 0.004)
        release = np.where(t > dur, np.exp(-(t - dur) / 0.08), 1.0)
        sig *= attack * release * (0.25 + 0.75 * vel) * 0.16
        end = min(length, start + nsamp)
        out[start:end] += sig[: end - start]
    # Gentle room: two short reflections
    for delay, g in [(0.023, 0.18), (0.041, 0.1)]:
        d = int(delay * SR)
        out[d:] += out[:-d] * g
    out /= max(1e-9, np.max(np.abs(out))) / 0.89
    return (out * 32767).astype(np.int16)


def main():
    os.makedirs(os.path.join(ROOT, "assets", "demo"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "tests", "fixtures"), exist_ok=True)
    pcm = render()
    with wave.open(os.path.join(ROOT, "assets", "demo", "sunday-glow.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    truth = [
        {
            "pitch": p,
            "start": round(sb * BEAT, 4),
            "end": round((sb + db) * BEAT, 4),
            "velocity": v,
            "hand": "L" if p < 55 else "R",
        }
        for p, sb, db, v in sorted(notes, key=lambda x: (x[1], x[0]))
    ]
    with open(os.path.join(ROOT, "tests", "fixtures", "sunday-glow.json"), "w") as f:
        json.dump({"bpm": BPM, "key": "Eb major", "notes": truth}, f, indent=1)
    print(f"{len(notes)} notes, {len(pcm) / SR:.1f}s")


if __name__ == "__main__":
    main()
