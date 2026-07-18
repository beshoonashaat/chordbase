/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const ALL_KEYS = [
  { name: 'C', preferFlats: false },
  { name: 'C#', preferFlats: false },
  { name: 'Db', preferFlats: true },
  { name: 'D', preferFlats: false },
  { name: 'D#', preferFlats: false },
  { name: 'Eb', preferFlats: true },
  { name: 'E', preferFlats: false },
  { name: 'F', preferFlats: true },
  { name: 'F#', preferFlats: false },
  { name: 'Gb', preferFlats: true },
  { name: 'G', preferFlats: false },
  { name: 'G#', preferFlats: false },
  { name: 'Ab', preferFlats: true },
  { name: 'A', preferFlats: false },
  { name: 'A#', preferFlats: false },
  { name: 'Bb', preferFlats: true },
  { name: 'B', preferFlats: false }
];

export function getNoteValue(note: string): number {
  const sharpsIdx = SHARPS.indexOf(note);
  if (sharpsIdx !== -1) return sharpsIdx;
  const flatsIdx = FLATS.indexOf(note);
  if (flatsIdx !== -1) return flatsIdx;
  return -1;
}

export function transposeNote(note: string, semitones: number, preferFlats: boolean): string {
  const val = getNoteValue(note);
  if (val === -1) return note;
  
  const newVal = (val + semitones + 24) % 12;
  return preferFlats ? FLATS[newVal] : SHARPS[newVal];
}

/**
 * Transposes a chord symbol by a given semitone offset.
 * Example: C#m7/F# + 2 semitones -> D#m7/G#
 */
export function transposeChord(symbol: string, semitones: number, preferFlats: boolean): string {
  if (!symbol) return '';
  if (semitones === 0) return symbol;

  // Handle slash chords, e.g., C/E or F#m7/B
  const parts = symbol.split('/');
  const mainChord = parts[0];
  const slashNote = parts[1];

  // Parse main chord root note and modifiers
  // Matches A-G with optional # or b, followed by any modifier
  const mainMatch = mainChord.match(/^([A-G][#b]?)(.*)$/);
  if (!mainMatch) return symbol; // Return original if pattern mismatch

  const rootNote = mainMatch[1];
  const modifier = mainMatch[2];

  const transposedRoot = transposeNote(rootNote, semitones, preferFlats);
  let transposedChord = transposedRoot + modifier;

  if (slashNote) {
    const slashMatch = slashNote.match(/^([A-G][#b]?)(.*)$/);
    if (slashMatch) {
      const slashRoot = slashMatch[1];
      const slashMod = slashMatch[2];
      const transposedSlashRoot = transposeNote(slashRoot, semitones, preferFlats);
      transposedChord += '/' + transposedSlashRoot + slashMod;
    } else {
      // Just transpose the slash note directly if it matches note format
      const transposedSlash = transposeNote(slashNote, semitones, preferFlats);
      transposedChord += '/' + transposedSlash;
    }
  }

  return transposedChord;
}

/**
 * Calculates the semitones interval between an original key and a target key.
 * Example: C -> D returns 2
 */
export function calculateInterval(fromKey: string, toKey: string): number {
  if (!fromKey || !toKey) return 0;
  
  // Strip minor modifiers (e.g. Am -> A)
  const cleanFrom = fromKey.replace(/m|min|Minor|minor/, '').trim();
  const cleanTo = toKey.replace(/m|min|Minor|minor/, '').trim();

  const fromVal = getNoteValue(cleanFrom);
  const toVal = getNoteValue(cleanTo);

  if (fromVal === -1 || toVal === -1) return 0;

  return (toVal - fromVal + 12) % 12;
}
