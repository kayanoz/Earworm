/**
 * The theory knowledge base. Every analysis "moment" links to one of these
 * concepts so the learner can go from "what happened at 1:32" to "why it
 * works and how to use it".
 */

export type ConceptCategory = 'Progressions' | 'Chords' | 'Voicings' | 'Licks & Runs' | 'Technique' | 'Foundations';

export interface ConceptExample {
  label: string;
  /** Chords or melodic fragments as MIDI notes. A chord is struck together; set `arpeggiate` to roll it. */
  steps: { name: string; notes: number[] }[];
  arpeggiate?: boolean;
}

export interface Concept {
  id: string;
  title: string;
  category: ConceptCategory;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  body: string[];
  practice: string[];
  example?: ConceptExample;
}

// MIDI helpers for readable examples (C4 = 60).
const C3 = 48;
const C4 = 60;

export const CONCEPTS: Concept[] = [
  {
    id: 'two-five-one',
    title: 'The ii–V–I',
    category: 'Progressions',
    level: 'Beginner',
    summary: 'The most important progression in jazz, gospel and R&B: predominant → dominant → home.',
    body: [
      'A ii–V–I strings together the three harmonic functions in their strongest order. The ii chord (predominant) leans toward the V chord (dominant), and the V chord’s tension resolves to I (tonic).',
      'The magic is in the guide tones – the 3rds and 7ths. In Dm7 → G7 → Cmaj7 the 7th of each chord slides down a half step to become the 3rd of the next (C → B, F → E), so the progression almost plays itself with tiny hand movements.',
      'The roots move down by fifths (D → G → C), the strongest root motion in tonal music. That is why ii–V–I sounds like an inevitable arrival rather than just three chords.',
      'In minor keys the same shape becomes iiø7 → V7(♭9) → i: the half-diminished ii and the altered V add darker colour.',
    ],
    practice: [
      'Play only the guide tones (3rd and 7th) of each chord in the left hand and listen to the half-step resolutions.',
      'Take the progression through all 12 keys, moving down by whole steps (C, B♭, A♭ …) – it is how pros drill it.',
      'Add the 9th to the ii and I chords and the 13th to the V for an instant neo-soul sound.',
    ],
    example: {
      label: 'ii–V–I in C',
      steps: [
        { name: 'Dm9', notes: [38, 53, 57, 60, 64] },
        { name: 'G13', notes: [43, 53, 57, 59, 64] },
        { name: 'Cmaj9', notes: [36, 52, 55, 59, 62] },
      ],
    },
  },
  {
    id: 'two-five',
    title: 'Unresolved ii–V',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'A ii–V that sets up a key and then sidesteps it – a classic way to create forward motion.',
    body: [
      'Composers often use a ii–V purely for its motion and then go somewhere unexpected. The ear predicts the I chord; delaying or replacing it keeps the music moving.',
      'Chains of ii–Vs that move down by half or whole steps are the backbone of tunes like “Tune Up” and countless gospel turnarounds.',
    ],
    practice: [
      'Play ii–V in C (Dm7–G7), then resolve to an unexpected chord such as A♭maj7 or Em7 and listen to the surprise.',
      'Practice ii–V chains: Em7–A7 → Dm7–G7 → Cmaj7.',
    ],
  },
  {
    id: 'authentic-cadence',
    title: 'Authentic cadence (V → I)',
    category: 'Progressions',
    level: 'Beginner',
    summary: 'Dominant resolving to tonic – the strongest “full stop” in music.',
    body: [
      'The V chord contains the leading tone (the 7th scale degree), which pulls up a half step to the tonic. Add the 7th of the V chord and you get a tritone (B–F in G7) that resolves inward to C–E.',
      'Pianists colour the V with 9ths, 13ths or altered tones (♭9, ♯9, ♭13) to make the arrival even more satisfying.',
    ],
    practice: [
      'Play G7 → C slowly and sing the B → C and F → E resolutions.',
      'Try G7♭9 → C and G13 → C and notice how each colour changes the emotion.',
    ],
    example: {
      label: 'V7 → I in C',
      steps: [
        { name: 'G7', notes: [C3 + 7, C4 - 1, C4 + 5, C4 + 7] },
        { name: 'C', notes: [C3, C4, C4 + 4, C4 + 7] },
      ],
    },
  },
  {
    id: 'plagal-cadence',
    title: 'Plagal cadence (IV → I)',
    category: 'Progressions',
    level: 'Beginner',
    summary: 'The “Amen” cadence – a softer, warmer way home.',
    body: [
      'IV → I resolves without a leading tone, so it feels like settling rather than arriving. The common tone (the tonic note sits in both chords) gives it its smooth, hymn-like character.',
      'Gospel and soul players use it constantly, often inserting a minor iv in between (IV → iv → I) for extra emotion.',
    ],
    practice: ['Play F → C in C major, then F → Fm → C and compare.'],
    example: {
      label: 'IV → I in C',
      steps: [
        { name: 'F/C', notes: [C3, C4, C4 + 5, C4 + 9] },
        { name: 'C', notes: [C3, C4, C4 + 4, C4 + 7] },
      ],
    },
  },
  {
    id: 'minor-plagal',
    title: 'Minor plagal (iv → I)',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'Borrowing the minor iv chord for a bittersweet return home.',
    body: [
      'The minor iv chord is borrowed from the parallel minor key. Its ♭6 scale degree (A♭ in C) falls a half step to the 5th of the tonic (G), a tear-jerking voice-leading move heard in everything from the Beatles to Radiohead to church music.',
      'The classic gospel move is IV → iv → I: the 3rd of the IV (A) slides chromatically down to A♭ and then to G.',
    ],
    practice: ['In C: F → Fm → C. Then try Fm6 or Fm(maj7) for a cinematic colour.'],
    example: {
      label: 'IV → iv → I in C',
      steps: [
        { name: 'F', notes: [C3 + 5, C4, C4 + 5, C4 + 9] },
        { name: 'Fm', notes: [C3 + 5, C4, C4 + 5, C4 + 8] },
        { name: 'C', notes: [C3, C4, C4 + 4, C4 + 7] },
      ],
    },
  },
  {
    id: 'deceptive-cadence',
    title: 'Deceptive cadence (V → vi)',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'The dominant promises home – and lands on the relative minor instead.',
    body: [
      'vi shares two notes with I (in C: Am has C and E), so it satisfies the resolution partly while denying the full arrival. Songwriters use it to extend a section or to add a wistful turn.',
    ],
    practice: ['Play G7 → Am, then G7 → C, and feel the difference in “finality”.'],
  },
  {
    id: 'secondary-dominant',
    title: 'Secondary dominants',
    category: 'Chords',
    level: 'Intermediate',
    summary: 'Borrowing a V7 chord to make any chord feel like a temporary home.',
    body: [
      'Any major or minor chord in the key can be preceded by its own dominant. In C major, A7 is “V7 of ii” – it pulls to Dm7 just as G7 pulls to C. The raised note (C♯ in A7) is a temporary leading tone.',
      'Secondary dominants add colour and momentum while staying anchored to the key. Strings of them (E7 → A7 → D7 → G7 → C) produce the classic ragtime / circle-of-fifths sound.',
    ],
    practice: [
      'In C, play V7/ii (A7) → Dm7, V7/vi (E7) → Am, and V7/IV (C7) → F.',
      'Spot them in songs: any dominant 7th chord that isn’t built on the 5th degree is usually a secondary dominant.',
    ],
    example: {
      label: 'A7 → Dm7 (V7/ii → ii)',
      steps: [
        { name: 'A7', notes: [C3 + 9, C4 + 1, C4 + 7, C4 + 9] },
        { name: 'Dm7', notes: [C3 + 2, C4, C4 + 5, C4 + 9] },
      ],
    },
  },
  {
    id: 'tritone-sub',
    title: 'Tritone substitution',
    category: 'Chords',
    level: 'Advanced',
    summary: 'Replacing V7 with the dominant chord a tritone away for a slick chromatic bass line.',
    body: [
      'G7 and D♭7 share the same tritone (B/C♭ and F). Because that tritone is what drives a dominant’s resolution, D♭7 can replace G7 and still resolve to C – but now the bass slides down a half step (D♭ → C).',
      'The result is the smooth chromatic descent you hear in jazz ballads, neo-soul and gospel: Dm7 → D♭7 → Cmaj7.',
    ],
    practice: [
      'Play Dm9 → D♭9 → Cmaj9 with the right hand barely moving.',
      'Try the “double” version: ii–♭II–I with a ♭II7(♯11) for extra shimmer.',
    ],
    example: {
      label: 'Dm7 → D♭7 → Cmaj7',
      steps: [
        { name: 'Dm9', notes: [38, 53, 57, 60, 64] },
        { name: 'D♭9', notes: [37, 53, 56, 59, 63] },
        { name: 'Cmaj9', notes: [36, 52, 55, 59, 62] },
      ],
    },
  },
  {
    id: 'modal-interchange',
    title: 'Modal interchange (borrowed chords)',
    category: 'Chords',
    level: 'Intermediate',
    summary: 'Borrowing chords from the parallel minor (or major) key for instant mood shifts.',
    body: [
      'C major and C minor share the same tonic, so chords from C minor – Fm (iv), A♭ (♭VI), B♭ (♭VII), E♭ (♭III) – can be borrowed into C major. Each brings a darker, more cinematic colour.',
      '♭VI → ♭VII → I is the “Mario cadence”, a triumphant borrowed ending. ♭VII → I is the rock/backdoor resolution.',
    ],
    practice: ['In C: C → A♭ → B♭ → C. Then C → Fm → C. Notice which notes change compared to F and A minor.'],
    example: {
      label: '♭VI → ♭VII → I in C',
      steps: [
        { name: 'A♭', notes: [C3 + 8, C4, C4 + 3, C4 + 8] },
        { name: 'B♭', notes: [C3 + 10, C4 + 2, C4 + 5, C4 + 10] },
        { name: 'C', notes: [C3, C4 + 4, C4 + 7, C4 + 12] },
      ],
    },
  },
  {
    id: 'backdoor',
    title: 'Backdoor progression',
    category: 'Progressions',
    level: 'Advanced',
    summary: 'iv7 → ♭VII7 → I: arriving home through the back door instead of via V.',
    body: [
      'The ♭VII7 chord (B♭7 in C) shares the ♭6 (A♭) and 4th (F) with the minor iv chord. Instead of the leading tone rising, the ♭7 and ♭6 resolve downward. The result is warm and soulful – a staple of standards like “Lady Bird” and gospel endings.',
    ],
    practice: ['In C: Fm7 → B♭7 → Cmaj7. Then compare with Dm7 → G7 → Cmaj7.'],
  },
  {
    id: 'passing-diminished',
    title: 'Passing diminished chords',
    category: 'Chords',
    level: 'Intermediate',
    summary: 'A diminished 7th chord used as a chromatic stepping stone between two chords.',
    body: [
      'A °7 chord stacks minor 3rds, so it is full of tension and contains two tritones. Placed between two chords whose roots are a whole step apart (C → C♯°7 → Dm7), it creates a chromatic bass walk and works as a disguised dominant (C♯°7 ≈ A7♭9 without the root).',
      'Gospel players use passing diminished chords everywhere, especially walking up from I to ii and from IV to V (F → F♯°7 → C/G).',
    ],
    practice: ['C → C♯°7 → Dm7 → D♯°7 → C/E. Keep the right hand voicing close and let the bass climb chromatically.'],
    example: {
      label: 'C → C♯°7 → Dm7',
      steps: [
        { name: 'C', notes: [C3, C4 + 4, C4 + 7, C4 + 12] },
        { name: 'C♯°7', notes: [C3 + 1, C4 + 4, C4 + 7, C4 + 10] },
        { name: 'Dm7', notes: [C3 + 2, C4 + 5, C4 + 9, C4 + 12] },
      ],
    },
  },
  {
    id: 'circle-progression',
    title: 'Circle-of-fifths motion',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'A chain of roots falling by fifths – each chord pulls into the next.',
    body: [
      'Root motion down a perfect 5th (or up a 4th) is the strongest harmonic gravity in Western music. Chain several of them (iii → vi → ii → V → I) and the harmony feels unstoppable.',
      'Turning some of the chords into dominant 7ths (III7 → VI7 → II7 → V7) creates the vintage “rhythm changes” bridge sound.',
    ],
    practice: ['Play Em7 → Am7 → Dm7 → G7 → Cmaj7, then make every chord a dominant 7th.'],
  },
  {
    id: 'pop-axis',
    title: 'The four-chord loop (I–V–vi–IV)',
    category: 'Progressions',
    level: 'Beginner',
    summary: 'The “axis” progression behind hundreds of pop hits.',
    body: [
      'I, V, vi and IV are the four primary chords of a major key. Looping them in any rotation (vi–IV–I–V is the moody version) gives a strong sense of key with constant motion.',
      'Pianists keep it fresh with inversions so the bass moves stepwise (C – G/B – Am – F) and by adding 9ths and sus chords.',
    ],
    practice: ['Play C – G/B – Am – F with smooth voice-leading, then start the loop on Am.'],
  },
  {
    id: 'turnaround',
    title: 'Turnaround (I–vi–ii–V)',
    category: 'Progressions',
    level: 'Beginner',
    summary: 'The progression that “turns around” to the top of a section.',
    body: [
      'I–vi–ii–V is a ii–V–I with a vi in front – a mini circle of fifths. Converting vi into VI7 (a secondary dominant) intensifies the pull: C – A7 – Dm7 – G7.',
    ],
    practice: ['Loop C – Am7 – Dm7 – G7, then C – A7 – Dm7 – G7, then C – E♭°7 – Dm7 – D♭7.'],
  },
  {
    id: 'chromatic-bass',
    title: 'Chromatic bass lines',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'Bass notes moving by half steps to connect chords smoothly.',
    body: [
      'When the bass moves chromatically the harmony gains a strong sense of direction even if the upper chords are simple. Slash chords and inversions (C – C/B – C/B♭ – F/A) are the usual tools – this is called a line cliché when the chord stays the same while one voice moves.',
    ],
    practice: ['Play C – C/B – Am – Am/G – F – F/E – Dm – G with a descending bass.'],
  },
  {
    id: 'pedal-point',
    title: 'Pedal point',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'Holding one bass note while the chords above it change.',
    body: [
      'A pedal creates tension (the chords clash against the bass) and stability (the bass never moves) at the same time. Dominant pedals build anticipation before a big return; tonic pedals create floating, cinematic intros.',
    ],
    practice: ['Hold C in the bass and play C – Dm/C – Em/C – F/C – G/C above it.'],
  },
  {
    id: 'sus-resolution',
    title: 'Suspensions (sus4 → 3)',
    category: 'Chords',
    level: 'Beginner',
    summary: 'Delaying the 3rd of a chord by holding the 4th, then releasing it.',
    body: [
      'A sus4 chord replaces the 3rd with the 4th, removing the major/minor identity and creating gentle tension. Resolving the 4th down to the 3rd is one of the oldest expressive devices in music.',
      'Gospel and worship pianists use 7sus4 → 7 on dominant chords (G7sus4 → G7 → C) for a churchy, singing quality.',
    ],
    practice: ['Play Gsus4 → G, then G7sus4 → G7 → C.'],
    example: {
      label: 'G7sus4 → G7 → C',
      steps: [
        { name: 'G7sus4', notes: [C3 + 7, C4 + 0, C4 + 5, C4 + 7] },
        { name: 'G7', notes: [C3 + 7, C4 - 1, C4 + 5, C4 + 7] },
        { name: 'C', notes: [C3, C4, C4 + 4, C4 + 7] },
      ],
    },
  },
  {
    id: 'chromatic-mediant',
    title: 'Chromatic mediants',
    category: 'Chords',
    level: 'Advanced',
    summary: 'Jumping between major chords a third apart for a cinematic lift.',
    body: [
      'Chords whose roots are a major or minor 3rd apart and share the same quality (C → E, C → A♭) keep one common tone while the others shift chromatically. The effect is dramatic and colourful – film composers love it.',
    ],
    practice: ['C → E → C, then C → A♭ → C. Hold the common tone in the top voice.'],
  },
  {
    id: 'modulation',
    title: 'Key changes (modulation)',
    category: 'Progressions',
    level: 'Intermediate',
    summary: 'Moving the tonal centre to a new key.',
    body: [
      'Modulations refresh a song. Common routes: up a half/whole step for a final chorus, to the relative minor/major, or via a pivot chord that belongs to both keys. Often a ii–V of the new key announces the change.',
    ],
    practice: ['Play a I–IV–V–I in C, then use D7 (V of G) to move into G major.'],
  },
  {
    id: 'extended-chords',
    title: 'Extensions: 9ths, 11ths & 13ths',
    category: 'Chords',
    level: 'Intermediate',
    summary: 'Stacking 3rds above the 7th for the rich colours of jazz, neo-soul and gospel.',
    body: [
      'Extensions are chord tones beyond the octave: the 9th (= 2nd), 11th (= 4th) and 13th (= 6th). They add colour without changing the chord’s function.',
      'Rules of thumb: add 9ths to almost anything; use the natural 11 on minor chords (m11) but ♯11 on major and dominant chords; 13ths sound best on dominants. Pianists usually drop the 5th (and often the root) to make room.',
    ],
    practice: ['Turn C – Am – Dm – G into Cmaj9 – Am9 – Dm11 – G13.'],
  },
  {
    id: 'altered-dominant',
    title: 'Altered dominants',
    category: 'Chords',
    level: 'Advanced',
    summary: 'Adding ♭9, ♯9, ♯11 or ♭13 to a V chord for maximum tension.',
    body: [
      'Altered tensions sit a half step away from the notes of the target chord, so they resolve powerfully. G7♭9 → C: the A♭ falls to G. G7♯9 is the “Hendrix chord” sound – major and minor 3rd at once.',
    ],
    practice: ['Play G7 → G7♭9 → G7♯9 → G7♭13, each resolving to Cmaj7, and listen to each tension resolve.'],
    example: {
      label: 'G7♭9 → Cmaj7',
      steps: [
        { name: 'G7♭9', notes: [C3 + 7, C4 - 1, C4 + 5, C4 + 8] },
        { name: 'Cmaj7', notes: [C3, C4 - 1, C4 + 4, C4 + 7] },
      ],
    },
  },
  {
    id: 'shell-voicing',
    title: 'Shell voicings',
    category: 'Voicings',
    level: 'Beginner',
    summary: 'Root + 3rd + 7th: the skeleton of every jazz chord.',
    body: [
      'A shell voicing keeps only the notes that define the chord: the root (where), the 3rd (major or minor) and the 7th (type of 7th). The 5th adds little, so it is dropped.',
      'Shells free the right hand for melody and extensions, and keep the left hand out of the muddy low register.',
    ],
    practice: ['Play Dm7 – G7 – Cmaj7 as R-7, R-3, R-7 shells in the left hand – the 3rds and 7ths will voice-lead automatically.'],
    example: {
      label: 'Shells: Dm7 – G7 – Cmaj7',
      steps: [
        { name: 'Dm7', notes: [C3 + 2, C3 + 12] },
        { name: 'G7', notes: [C3 - 5, C3 - 1] },
        { name: 'Cmaj7', notes: [C3, C3 + 11] },
      ],
    },
  },
  {
    id: 'rootless-voicing',
    title: 'Rootless voicings',
    category: 'Voicings',
    level: 'Advanced',
    summary: 'Leaving the root out (to the bassist or your other hand) for a sophisticated sound.',
    body: [
      'Popularised by Bill Evans and Wynton Kelly, rootless voicings use 3-5-7-9 or 7-9-3-5 shapes. Without the root, the same voicing can serve several chords – a Dm9 rootless shape is also an F6/9 and a G13sus.',
      'They are compact, voice-lead beautifully and leave the bottom octave open for the bass.',
    ],
    practice: ['Dm9 (F-A-C-E) → G13 (F-A-B-E) → Cmaj9 (E-G-B-D): only one or two notes move each time.'],
    example: {
      label: 'Rootless ii–V–I in C',
      steps: [
        { name: 'Dm9', notes: [53, 57, 60, 64] },
        { name: 'G13', notes: [53, 57, 59, 64] },
        { name: 'Cmaj9', notes: [52, 55, 59, 62] },
      ],
    },
  },
  {
    id: 'quartal-voicing',
    title: 'Quartal voicings',
    category: 'Voicings',
    level: 'Advanced',
    summary: 'Chords built from stacked 4ths – open, modern and ambiguous.',
    body: [
      'Stacking perfect 4ths (D-G-C-F) avoids the strong major/minor identity of tertian chords. McCoy Tyner, Herbie Hancock and modern worship pianists use quartal voicings for an open, modal sound (think “So What”).',
    ],
    practice: ['Play D-G-C-F and E-A-D-G over a D bass and move the shape diatonically through D Dorian.'],
    example: {
      label: 'Quartal shapes over D',
      steps: [
        { name: 'Dm11 (quartal)', notes: [C3 + 2, C4 + 2, C4 + 7, C4 + 12, C4 + 17] },
        { name: 'Em11 (quartal)', notes: [C3 + 2, C4 + 4, C4 + 9, C4 + 14, C4 + 19] },
      ],
    },
  },
  {
    id: 'upper-structure',
    title: 'Upper-structure triads',
    category: 'Voicings',
    level: 'Advanced',
    summary: 'A triad in the right hand over a shell in the left to create lush extensions.',
    body: [
      'Instead of thinking “G13♯11”, think “A major triad over G7”. The triad supplies 9-♯11-13 in one simple shape. Upper structures are how pianists play complex chords fluently.',
      'Common ones over a dominant 7th: II (9-♯11-13), ♭VI (♭13-R-♭9 … darker), ♭III (♯9-5-♭9 … altered).',
    ],
    practice: ['Left hand G-B-F (G7 shell). Right hand: A major, then E♭ major, then B♭ major triads.'],
    example: {
      label: 'A/G7 (G13♯11)',
      steps: [{ name: 'G13♯11', notes: [C3 - 5, C3 - 1, C3 + 5, C4 + 9, C4 + 13, C4 + 16] }],
    },
  },
  {
    id: 'cluster-voicing',
    title: 'Cluster voicings',
    category: 'Voicings',
    level: 'Intermediate',
    summary: 'Notes a 2nd apart for a dense, shimmering colour.',
    body: [
      'Placing a 9th right next to the 3rd or root (e.g. C-D-E) creates gentle friction. Neo-soul and gospel players often “crunch” a 2nd inside the right-hand voicing to make chords sound expensive.',
    ],
    practice: ['Voice Cmaj9 as E-G-B-D in the right hand, then try B-C-D-E for a tighter crunch.'],
  },
  {
    id: 'inversions',
    title: 'Inversions & slash chords',
    category: 'Foundations',
    level: 'Beginner',
    summary: 'Putting a note other than the root in the bass.',
    body: [
      'An inversion changes which chord tone is lowest: first inversion has the 3rd in the bass (C/E), second inversion the 5th (C/G). Slash chords write this as Chord/Bass.',
      'Inversions let the bass move stepwise and keep the upper voices close together – essential for smooth, professional-sounding playing.',
    ],
    practice: ['Play C – G/B – Am – C/G – F and notice the bass descending by step.'],
  },
  {
    id: 'octave-bass',
    title: 'Octave bass',
    category: 'Technique',
    level: 'Beginner',
    summary: 'Doubling the bass note in octaves for weight and drive.',
    body: [
      'Left-hand octaves fill out the low end, especially in gospel, ballads and solo piano where there is no bass player. Keep the hand relaxed and let the wrist do the work.',
    ],
    practice: ['Play a I–vi–IV–V progression with left-hand octaves on beats 1 and 3.'],
  },
  {
    id: 'grace-notes',
    title: 'Grace notes & crushes',
    category: 'Licks & Runs',
    level: 'Intermediate',
    summary: 'Sliding into a note from a half or whole step away.',
    body: [
      'Gospel, blues and R&B pianists rarely land on a melody note “cold”. They crush the note below (often a black key sliding off to a white key: E♭ → E) a split second before the target.',
      'The slide imitates vocal scoops and gives the line a soulful, human feel.',
    ],
    practice: ['Over a C chord, slide E♭ → E with the same finger, then A♭ → A over F.'],
    example: {
      label: 'E♭ → E crush over C',
      arpeggiate: true,
      steps: [
        { name: 'E♭', notes: [63] },
        { name: 'E', notes: [64] },
        { name: 'G', notes: [67] },
        { name: 'C', notes: [72] },
      ],
    },
  },
  {
    id: 'pentatonic-lick',
    title: 'Pentatonic licks',
    category: 'Licks & Runs',
    level: 'Beginner',
    summary: 'Five-note scales that never clash – the go-to vocabulary for fills.',
    body: [
      'The major pentatonic (1-2-3-5-6) and minor pentatonic (1-♭3-4-5-♭7) remove the half steps from the scale, so every note sounds consonant over the key. That is why they are the default for fast fills and runs.',
      'On piano, pentatonic runs are often played in 2-3 note groupings, cascading downward across octaves.',
    ],
    practice: ['Play C major pentatonic (C-D-E-G-A) in groups of four, descending over two octaves.'],
    example: {
      label: 'C major pentatonic run',
      arpeggiate: true,
      steps: [
        { name: 'A', notes: [81] },
        { name: 'G', notes: [79] },
        { name: 'E', notes: [76] },
        { name: 'D', notes: [74] },
        { name: 'C', notes: [72] },
        { name: 'A', notes: [69] },
        { name: 'G', notes: [67] },
        { name: 'E', notes: [64] },
      ],
    },
  },
  {
    id: 'blues-lick',
    title: 'Blues-scale licks',
    category: 'Licks & Runs',
    level: 'Intermediate',
    summary: 'Minor pentatonic plus the ♭5 “blue note”.',
    body: [
      'The blues scale (1-♭3-4-♭5-5-♭7) adds a chromatic passing tone between the 4th and 5th. Played over major chords, the ♭3 → 3 rub is the essence of blues, gospel and funk piano.',
    ],
    practice: ['C blues scale: C-E♭-F-G♭-G-B♭. Play it over a C7 left hand and slide ♭3 → 3.'],
  },
  {
    id: 'chromatic-run',
    title: 'Chromatic runs',
    category: 'Licks & Runs',
    level: 'Intermediate',
    summary: 'Every note in a row by half steps – a quick way to connect two targets.',
    body: [
      'Chromatic approach notes and runs create urgent motion toward a target. They work because the ear hears the destination; the chromatic notes are passing tension.',
    ],
    practice: ['Use the fingering 1-3-1-3 on black/white pairs, with 1-2 on adjacent white keys (E-F, B-C).'],
  },
  {
    id: 'arpeggio-run',
    title: 'Arpeggiated runs',
    category: 'Licks & Runs',
    level: 'Intermediate',
    summary: 'Spreading a chord’s notes across the keyboard.',
    body: [
      'Arpeggios outline the harmony while adding motion – from simple broken triads to sweeping 4-octave flourishes. Pianists often arpeggiate extended chords (maj9, m11) so the colour tones ring.',
    ],
    practice: ['Arpeggiate Cmaj9 (C-E-G-B-D) up two octaves, crossing the thumb under after the 4th note.'],
  },
  {
    id: 'scale-run',
    title: 'Scale runs',
    category: 'Licks & Runs',
    level: 'Beginner',
    summary: 'Fast diatonic runs that connect phrases.',
    body: [
      'Runs are usually played on the key’s scale or the current chord’s mode. Aim at a chord tone on a strong beat; the notes in between are decoration.',
    ],
    practice: ['Practice the scale of the song’s key in 2 octaves with correct fingering, then try starting from different chord tones.'],
  },
  {
    id: 'trill',
    title: 'Trills & tremolos',
    category: 'Technique',
    level: 'Intermediate',
    summary: 'Rapid alternation between two notes to sustain intensity.',
    body: [
      'Trills (adjacent notes) and tremolos (wider intervals, often octaves or 3rds) keep the sound alive on a decaying instrument. Gospel pianists use right-hand tremolos to build climaxes.',
    ],
    practice: ['Trill E-F with fingers 2-3, then tremolo a C-E third with 1-3. Stay relaxed and use forearm rotation.'],
  },
  {
    id: 'harmonic-function',
    title: 'Harmonic function',
    category: 'Foundations',
    level: 'Beginner',
    summary: 'Tonic, predominant and dominant – the roles chords play.',
    body: [
      'Chords fall into three families. Tonic chords (I, vi, iii) feel stable. Predominant chords (ii, IV) create motion away from home. Dominant chords (V, vii°) create tension that wants to resolve.',
      'Most progressions cycle tonic → predominant → dominant → tonic. Knowing a chord’s function lets you substitute freely: any predominant can replace another.',
    ],
    practice: ['Play I – IV – V – I, then substitute: I – ii – V – I and vi – IV – V – I.'],
  },
  {
    id: 'roman-numerals',
    title: 'Roman numerals',
    category: 'Foundations',
    level: 'Beginner',
    summary: 'Naming chords by their scale degree so progressions work in any key.',
    body: [
      'Roman numerals describe chords relative to the key: uppercase for major (I, IV, V), lowercase for minor (ii, iii, vi), ° for diminished, ø for half-diminished. Accidentals (♭VII) mark chords borrowed from outside the key.',
      'Thinking in numerals is the secret to transposing songs and recognising the same progressions across thousands of songs.',
    ],
    practice: ['Name the chords of a song you know in numerals, then play it in three different keys.'],
  },
];

export const CONCEPT_BY_ID: Record<string, Concept> = Object.fromEntries(CONCEPTS.map((c) => [c.id, c]));

export const CONCEPT_CATEGORIES: ConceptCategory[] = [
  'Foundations',
  'Progressions',
  'Chords',
  'Voicings',
  'Licks & Runs',
  'Technique',
];
