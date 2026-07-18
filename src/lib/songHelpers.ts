/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Song, SongSection, LyricLine, SectionType, ChordAnchor } from "../types";

/**
 * Generate a random unique ID
 */
export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}

/**
 * Creates an empty, brand new Song template
 */
export function createBlankSong(): Song {
  const lineId = generateId();
  const sectionId = generateId();
  return {
    id: generateId(),
    metadata: {
      title: "New Song",
      artist: "Unknown Artist",
      originalKey: "C",
      tempo: "120",
      timeSignature: "4/4",
      capo: "0"
    },
    sections: [
      {
        id: sectionId,
        type: "verse",
        label: "Verse 1",
        lines: [
          {
            id: lineId,
            lyrics: "Enter lyrics here...",
            anchors: [
              { symbol: "C", position: 0 }
            ]
          }
        ]
      }
    ],
    createdAt: new Date().toISOString()
  };
}

/**
 * Segment details for absolute character-based chord anchoring
 */
export interface LineSegment {
  id: string;
  text: string;
  chord?: string;
  startIndex: number;
}

export function getLineSegments(lyrics: string, anchors: ChordAnchor[]): LineSegment[] {
  const cleanLyrics = lyrics || "";
  const sortedAnchors = [...anchors].sort((a, b) => a.position - b.position);
  const segments: LineSegment[] = [];

  if (sortedAnchors.length === 0) {
    segments.push({
      id: "seg-0",
      text: cleanLyrics || " ",
      startIndex: 0
    });
    return segments;
  }

  let lastIdx = 0;
  for (let i = 0; i < sortedAnchors.length; i++) {
    const anchor = sortedAnchors[i];
    const nextAnchor = sortedAnchors[i + 1];
    
    // Add prefix text segment if first anchor starts after 0
    if (i === 0 && anchor.position > 0) {
      segments.push({
        id: `seg-pre`,
        text: cleanLyrics.substring(0, anchor.position),
        startIndex: 0
      });
    }

    // Determine span of current segment
    const segmentEnd = nextAnchor ? nextAnchor.position : cleanLyrics.length;
    const textStart = Math.min(anchor.position, cleanLyrics.length);
    const textEnd = Math.min(segmentEnd, cleanLyrics.length);
    const segmentText = cleanLyrics.substring(textStart, textEnd);
    
    segments.push({
      id: `seg-${i}-${anchor.symbol}-${anchor.position}`,
      text: segmentText || " ", // Non-empty string allows chord to sit above
      chord: anchor.symbol,
      startIndex: anchor.position
    });

    lastIdx = textEnd;
  }

  // Add suffix text segment if any remaining lyrics
  if (lastIdx < cleanLyrics.length) {
    segments.push({
      id: `seg-post`,
      text: cleanLyrics.substring(lastIdx),
      startIndex: lastIdx
    });
  }

  return segments;
}

/**
 * Deep copy of a song
 */
export function cloneSong(song: Song): Song {
  return JSON.parse(JSON.stringify(song));
}

/**
 * Update metadata fields of a song
 */
export function updateSongMetadata(song: Song, fields: Partial<Song["metadata"]>): Song {
  const next = cloneSong(song);
  next.metadata = { ...next.metadata, ...fields };
  return next;
}

/**
 * Update a specific section in a song
 */
export function updateSection(song: Song, sectionId: string, fields: Partial<SongSection>): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      return { ...sec, ...fields };
    }
    return sec;
  });
  return next;
}

/**
 * Add a new section to a song
 */
export function addSection(song: Song, type: SectionType, label: string): Song {
  const next = cloneSong(song);
  next.sections.push({
    id: generateId(),
    type,
    label,
    lines: [
      {
        id: generateId(),
        lyrics: "New line...",
        anchors: []
      }
    ]
  });
  return next;
}

/**
 * Delete a specific section
 */
export function deleteSection(song: Song, sectionId: string): Song {
  const next = cloneSong(song);
  next.sections = next.sections.filter(sec => sec.id !== sectionId);
  // Guarantee at least one section exists
  if (next.sections.length === 0) {
    next.sections.push({
      id: generateId(),
      type: "verse",
      label: "Verse 1",
      lines: [
        {
          id: generateId(),
          lyrics: "Enter lyrics here...",
          anchors: []
        }
      ]
    });
  }
  return next;
}

/**
 * Reorder sections
 */
export function moveSection(song: Song, index: number, direction: 'up' | 'down'): Song {
  const next = cloneSong(song);
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= next.sections.length) return song;

  const temp = next.sections[index];
  next.sections[index] = next.sections[targetIndex];
  next.sections[targetIndex] = temp;

  return next;
}

/**
 * Update a specific lyric line in a specific section
 */
export function updateLyricLine(song: Song, sectionId: string, lineId: string, fields: Partial<LyricLine>): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const updatedLines = sec.lines.map(line => {
        if (line.id === lineId) {
          return { ...line, ...fields };
        }
        return line;
      });
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}

/**
 * Add a line to a specific section
 */
export function addLyricLine(song: Song, sectionId: string, afterLineId?: string): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const newLine: LyricLine = {
        id: generateId(),
        lyrics: "",
        anchors: []
      };

      if (!afterLineId) {
        return { ...sec, lines: [...sec.lines, newLine] };
      }

      const index = sec.lines.findIndex(l => l.id === afterLineId);
      if (index === -1) {
        return { ...sec, lines: [...sec.lines, newLine] };
      }

      const updatedLines = [...sec.lines];
      updatedLines.splice(index + 1, 0, newLine);
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}

/**
 * Delete a specific lyric line
 */
export function deleteLyricLine(song: Song, sectionId: string, lineId: string): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      let updatedLines = sec.lines.filter(l => l.id !== lineId);
      if (updatedLines.length === 0) {
        updatedLines = [{ id: generateId(), lyrics: "", anchors: [] }];
      }
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}

/**
 * Move a line up or down
 */
export function moveLyricLine(song: Song, sectionId: string, lineIndex: number, direction: 'up' | 'down'): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const targetIndex = direction === 'up' ? lineIndex - 1 : lineIndex + 1;
      if (targetIndex < 0 || targetIndex >= sec.lines.length) return sec;

      const lines = [...sec.lines];
      const temp = lines[lineIndex];
      lines[lineIndex] = lines[targetIndex];
      lines[targetIndex] = temp;
      return { ...sec, lines };
    }
    return sec;
  });
  return next;
}

/**
 * Split a line into two at a character index
 */
export function splitLyricLine(song: Song, sectionId: string, lineId: string, splitIndex: number): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const lineIndex = sec.lines.findIndex(l => l.id === lineId);
      if (lineIndex === -1) return sec;

      const currentLine = sec.lines[lineIndex];
      const lyrics1 = currentLine.lyrics.substring(0, splitIndex);
      const lyrics2 = currentLine.lyrics.substring(splitIndex);

      // Distribute anchors
      const anchors1: ChordAnchor[] = [];
      const anchors2: ChordAnchor[] = [];

      currentLine.anchors.forEach(anchor => {
        if (anchor.position <= splitIndex) {
          anchors1.push(anchor);
        } else {
          anchors2.push({
            symbol: anchor.symbol,
            position: anchor.position - splitIndex
          });
        }
      });

      const line1: LyricLine = {
        ...currentLine,
        lyrics: lyrics1,
        anchors: anchors1
      };

      const line2: LyricLine = {
        id: generateId(),
        lyrics: lyrics2,
        anchors: anchors2,
        pageIndex: currentLine.pageIndex,
        y: currentLine.y ? currentLine.y + 15 : undefined // slightly shift Y-coordinate
      };

      const updatedLines = [...sec.lines];
      updatedLines.splice(lineIndex, 1, line1, line2);
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}

/**
 * Merge a line with the line directly below it
 */
export function mergeWithNextLine(song: Song, sectionId: string, lineId: string): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const lineIndex = sec.lines.findIndex(l => l.id === lineId);
      if (lineIndex === -1 || lineIndex === sec.lines.length - 1) return sec;

      const currentLine = sec.lines[lineIndex];
      const nextLine = sec.lines[lineIndex + 1];

      const mergedLyrics = currentLine.lyrics + (nextLine.lyrics ? " " + nextLine.lyrics : "");
      const separatorLength = nextLine.lyrics ? 1 : 0;
      const offset = currentLine.lyrics.length + separatorLength;

      // Adjust anchors from next line
      const adjustedNextAnchors = nextLine.anchors.map(anchor => ({
        symbol: anchor.symbol,
        position: anchor.position + offset
      }));

      const mergedLine: LyricLine = {
        ...currentLine,
        lyrics: mergedLyrics,
        anchors: [...currentLine.anchors, ...adjustedNextAnchors]
      };

      const updatedLines = [...sec.lines];
      updatedLines.splice(lineIndex, 2, mergedLine);
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}

/**
 * Add / update chord anchor on a line
 */
export function upsertChordAnchor(song: Song, sectionId: string, lineId: string, anchor: ChordAnchor, editIndex?: number): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const updatedLines = sec.lines.map(line => {
        if (line.id === lineId) {
          let updatedAnchors = [...line.anchors];
          if (editIndex !== undefined && editIndex >= 0 && editIndex < updatedAnchors.length) {
            // Replace existing anchor
            updatedAnchors[editIndex] = anchor;
          } else {
            // Add new anchor, but prevent duplicate positions
            updatedAnchors = updatedAnchors.filter(a => a.position !== anchor.position);
            updatedAnchors.push(anchor);
          }
          return { ...line, anchors: updatedAnchors.sort((a, b) => a.position - b.position) };
        }
        return line;
      });
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}

/**
 * Delete a chord from a line
 */
export function deleteChordAnchor(song: Song, sectionId: string, lineId: string, anchorIndex: number): Song {
  const next = cloneSong(song);
  next.sections = next.sections.map(sec => {
    if (sec.id === sectionId) {
      const updatedLines = sec.lines.map(line => {
        if (line.id === lineId) {
          const updatedAnchors = [...line.anchors];
          updatedAnchors.splice(anchorIndex, 1);
          return { ...line, anchors: updatedAnchors };
        }
        return line;
      });
      return { ...sec, lines: updatedLines };
    }
    return sec;
  });
  return next;
}
