/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Song, LyricLine, SongSection, ChordAnchor, SectionType, ParsedLayoutBlock, SongMetadata } from "../types";

/**
 * Clean chord punctuation and check if a word matches standard chord naming structures.
 */
export function isChord(word: string): boolean {
  // Clean leading/trailing brackets, parentheses, pipes, slashes, or hyphens
  const clean = word.replace(/^[\[\(\|\{\-\+]+|[\]\)\|\}\-\+]+$/g, "").trim();
  if (!clean) return false;
  
  // Regex pattern for standard musical chords (English and standard notation)
  // Matches base A-G, optional flat/sharp (b/#), optional extensions, optional slash bass chord
  const pattern = /^[A-G](b|#)?(m|maj|min|dim|aug|sus|add|maj7|min7|7|9|11|13|5|6|2|sus2|sus4|add9|add11|m7|m9|m11|maj9|dim7|m7b5|aug7)*(\/[A-G](b|#)?)?$/i;
  return pattern.test(clean);
}

/**
 * Class to map character indices in a reconstructed line back to visual page X coordinates.
 * Allows 100% mathematical, visual alignment matching.
 */
export class LineXMapper {
  private characterToX: number[] = [];

  constructor(blocks: ParsedLayoutBlock[]) {
    if (blocks.length === 0) return;

    // We process each block and interpolate X values for each character
    let currentStr = "";
    
    // Process first block
    const b0 = blocks[0];
    const b0Len = b0.text.length;
    for (let charIdx = 0; charIdx < b0Len; charIdx++) {
      const fraction = b0Len > 1 ? charIdx / (b0Len - 1) : 0;
      const xVal = b0.x + fraction * b0.width;
      this.characterToX.push(xVal);
    }
    currentStr += b0.text;

    // Process remaining blocks
    for (let i = 1; i < blocks.length; i++) {
      const prev = blocks[i - 1];
      const curr = blocks[i];
      const gap = curr.x - (prev.x + prev.width);
      
      // If there is a spatial gap, insert spaces and interpolate their X positions
      if (gap > 0.15) { // 0.15% page width threshold
        const charWidth = prev.width / Math.max(1, prev.text.length);
        const numSpaces = Math.max(1, Math.round(gap / (charWidth || 0.8)));
        const startX = prev.x + prev.width;
        for (let s = 0; s < numSpaces; s++) {
          const spaceX = startX + (s / numSpaces) * gap;
          this.characterToX.push(spaceX);
        }
        currentStr += " ".repeat(numSpaces);
      }

      const currLen = curr.text.length;
      for (let charIdx = 0; charIdx < currLen; charIdx++) {
        const fraction = currLen > 1 ? charIdx / (currLen - 1) : 0;
        const xVal = curr.x + fraction * curr.width;
        this.characterToX.push(xVal);
      }
      currentStr += curr.text;
    }
  }

  /**
   * Get visual X coordinate for a character index.
   */
  public getX(charIndex: number): number {
    if (this.characterToX.length === 0) return 0;
    if (charIndex < 0) return this.characterToX[0];
    if (charIndex >= this.characterToX.length) return this.characterToX[this.characterToX.length - 1];
    return this.characterToX[charIndex];
  }

  /**
   * Return character index closest to a given visual X coordinate.
   */
  public getClosestCharIndex(targetX: number): number {
    if (this.characterToX.length === 0) return 0;
    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < this.characterToX.length; i++) {
      const diff = Math.abs(this.characterToX[i] - targetX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    return closestIdx;
  }
}

interface ReconstructedLine {
  text: string;
  originalBlocks: ParsedLayoutBlock[];
  y: number; // Average Y position (0-100)
  pageIndex: number;
  role: "chord" | "lyric" | "section_header" | "metadata";
  mapper: LineXMapper;
}

/**
 * Fully deterministic PDF Chord Sheet Parser
 */
export function parsePdfDeterministically(
  blocks: ParsedLayoutBlock[],
  fileName: string
): Song {
  // 1. Group blocks by page index
  const pageMap = new Map<number, ParsedLayoutBlock[]>();
  for (const block of blocks) {
    if (!pageMap.has(block.pageIndex)) {
      pageMap.set(block.pageIndex, []);
    }
    pageMap.get(block.pageIndex)!.push(block);
  }

  const allReconstructedLines: ReconstructedLine[] = [];

  // Sort pages
  const sortedPages = Array.from(pageMap.keys()).sort((a, b) => a - b);

  for (const pageIdx of sortedPages) {
    const pageBlocks = pageMap.get(pageIdx)!;

    // 2. Cluster blocks into horizontal visual lines
    // Two blocks are on the same visual line if their Y-difference is small
    const lineGroups: ParsedLayoutBlock[][] = [];
    // Sort blocks by y coordinate first
    const sortedByY = [...pageBlocks].sort((a, b) => a.y - b.y);

    for (const block of sortedByY) {
      // Find an existing group with Y coordinate within 1.3% of page height
      const matchedGroup = lineGroups.find(
        g => Math.abs(g[0].y - block.y) <= 1.3
      );
      if (matchedGroup) {
        matchedGroup.push(block);
      } else {
        lineGroups.push([block]);
      }
    }

    // Sort blocks inside each line left-to-right (by x)
    for (const group of lineGroups) {
      group.sort((a, b) => a.x - b.x);
    }

    // Sort the visual lines top-to-bottom on the page
    lineGroups.sort((a, b) => a[0].y - b[0].y);

    // 3. Reconstruct text string and classify each visual line
    for (const group of lineGroups) {
      const avgY = group.reduce((sum, b) => sum + b.y, 0) / group.length;
      
      // Reconstruct text
      let text = group[0].text;
      for (let i = 1; i < group.length; i++) {
        const prev = group[i - 1];
        const curr = group[i];
        const gap = curr.x - (prev.x + prev.width);
        if (gap > 0.15) {
          const charWidth = prev.width / Math.max(1, prev.text.length);
          const numSpaces = Math.max(1, Math.round(gap / (charWidth || 0.8)));
          text += " ".repeat(numSpaces);
        }
        text += curr.text;
      }

      // Skip empty lines
      if (!text.trim()) continue;

      // Classify line
      let role: "chord" | "lyric" | "section_header" | "metadata" = "lyric";
      const trimmed = text.trim();

      // Section Header detection (RTL + LTR keywords)
      const sectionHeaderPattern = /^(intro|verse|chorus|bridge|outro|instrumental|solo|القرار|المذهب|كوبليه|السينيو|القرار\s*\d*|الكوبليه\s*\d*|الختام|مقدمة|نهاية|فاصل)[\s:\d\]\[]*$/i;
      const hasBrackets = trimmed.startsWith("[") && trimmed.endsWith("]");
      
      if (sectionHeaderPattern.test(trimmed) || (hasBrackets && trimmed.length < 20)) {
        role = "section_header";
      } 
      // Metadata detection
      else if (/^(title|artist|key|bpm|tempo|capo|composer|tune|words|music|genre|time signature)\s*:/i.test(trimmed)) {
        role = "metadata";
      } 
      // Chord vs Lyric classification
      else {
        const words = trimmed.split(/\s+/).filter(w => w.length > 0);
        let chordCount = 0;
        for (const w of words) {
          if (isChord(w)) chordCount++;
        }
        const ratio = words.length > 0 ? chordCount / words.length : 0;
        
        // Also clean punctuation for absolute separator check (e.g., "| C | G |")
        const cleanSeparators = trimmed.replace(/[|\[\]\/\-\s]+/g, "");
        
        if (ratio >= 0.7 || (cleanSeparators && isChord(cleanSeparators))) {
          role = "chord";
        }
      }

      allReconstructedLines.push({
        text,
        originalBlocks: group,
        y: avgY,
        pageIndex: pageIdx,
        role,
        mapper: new LineXMapper(group)
      });
    }
  }

  // 4. Group lines into Song Sections and handle Geometric Chord-to-Lyric Anchoring
  const metadata: SongMetadata = {
    title: fileName.replace(/\.[^/.]+$/, ""), // default title from file name
    artist: "Unknown Artist",
    originalKey: "C",
    tempo: "120",
    timeSignature: "4/4",
    capo: "0"
  };

  const sections: SongSection[] = [];
  let currentSection: SongSection | null = null;

  // Helper to ensure we have a section to append lines to
  function ensureActiveSection(type: SectionType, label: string) {
    if (!currentSection || currentSection.type !== type || currentSection.label !== label) {
      currentSection = {
        id: `sec_${Math.random().toString(36).substring(2, 9)}`,
        type,
        label,
        lines: []
      };
      sections.push(currentSection);
    }
    return currentSection;
  }

  // Iterate through lines to build the structured document model
  for (let i = 0; i < allReconstructedLines.length; i++) {
    const line = allReconstructedLines[i];

    // If metadata line, extract values
    if (line.role === "metadata") {
      const parts = line.text.split(":");
      const key = parts[0].trim().toLowerCase();
      const val = parts.slice(1).join(":").trim();

      if (key.includes("title")) metadata.title = val;
      else if (key.includes("artist")) metadata.artist = val;
      else if (key.includes("composer")) metadata.composer = val;
      else if (key.includes("key")) metadata.originalKey = val;
      else if (key.includes("tempo") || key.includes("bpm")) metadata.tempo = val;
      else if (key.includes("signature")) metadata.timeSignature = val;
      else if (key.includes("capo")) metadata.capo = val;
      continue;
    }

    // If section header, create a new section
    if (line.role === "section_header") {
      const rawLabel = line.text.replace(/[\[\]]/g, "").trim();
      let type: SectionType = "verse";
      const norm = rawLabel.toLowerCase();

      if (norm.includes("intro") || norm.includes("مقدمة")) type = "intro";
      else if (norm.includes("chorus") || norm.includes("القرار")) type = "chorus";
      else if (norm.includes("bridge") || norm.includes("فاصل")) type = "bridge";
      else if (norm.includes("outro") || norm.includes("نهاية") || norm.includes("الختام")) type = "outro";
      else if (norm.includes("instrumental") || norm.includes("عزف")) type = "instrumental";

      ensureActiveSection(type, rawLabel);
      continue;
    }

    // Ensure we have some default active section if none was defined
    if (!currentSection) {
      ensureActiveSection("verse", "Verse");
    }

    // If chord line, find closest lyric line BELOW it (on same page) to map chords
    if (line.role === "chord") {
      let lyricLineBelow: ReconstructedLine | null = null;
      
      // Look ahead to find the next lyric line on the SAME page
      for (let j = i + 1; j < allReconstructedLines.length; j++) {
        const nextLine = allReconstructedLines[j];
        if (nextLine.pageIndex !== line.pageIndex) break; // Cannot cross pages
        if (nextLine.role === "lyric") {
          lyricLineBelow = nextLine;
          break;
        }
        if (nextLine.role === "section_header") break; // Section boundaries block alignment
      }

      // Compute visual positions of all chords in the chord line
      const anchors: ChordAnchor[] = [];
      const text = line.text;
      
      // We extract all continuous non-whitespace words (which are chords) and their visual coordinates
      const regex = /\S+/g;
      let match;
      while ((match = regex.exec(text)) !== null) {
        const chordStr = match[0];
        const chordCharIdx = match.index;
        
        // Get the visual X of this chord
        const visualX = line.mapper.getX(chordCharIdx);

        if (lyricLineBelow) {
          // Mathematical visual mapping: project visualX directly onto the lyric line below!
          const anchorPos = lyricLineBelow.mapper.getClosestCharIndex(visualX);
          anchors.push({
            symbol: chordStr,
            position: anchorPos,
            confidence: 1.0 // Deterministic projection
          });
        } else {
          // Floating chord: no lyric line below on this page. Anchor to position 0 or space out
          anchors.push({
            symbol: chordStr,
            position: Math.round((visualX / 100) * 40), // distribute along line
            confidence: 1.0
          });
        }
      }

      // If we aligned to a lyric line below, let's create it (or find if we already appended it)
      if (lyricLineBelow) {
        // Create the lyric line with these mapped chord anchors
        const newLine: LyricLine = {
          id: `line_${Math.random().toString(36).substring(2, 9)}`,
          lyrics: lyricLineBelow.text,
          anchors: anchors.sort((a, b) => a.position - b.position),
          y: lyricLineBelow.y,
          pageIndex: lyricLineBelow.pageIndex
        };
        currentSection.lines.push(newLine);
        
        // Skip the next lyric line we just consumed so we don't duplicate it as an empty line!
        // We find its index and mark it processed or simply skip it when loop reaches it.
        (lyricLineBelow as any)._processed = true;
      } else {
        // Floating chords line: append as a lyric-less line (e.g., inside Intro/Outro)
        const newLine: LyricLine = {
          id: `line_${Math.random().toString(36).substring(2, 9)}`,
          lyrics: "",
          anchors: anchors.sort((a, b) => a.position - b.position),
          y: line.y,
          pageIndex: line.pageIndex
        };
        currentSection.lines.push(newLine);
      }
    } 
    // If lyric line, append if it wasn't already consumed as a chord target
    else if (line.role === "lyric") {
      if ((line as any)._processed) continue;

      const newLine: LyricLine = {
        id: `line_${Math.random().toString(36).substring(2, 9)}`,
        lyrics: line.text,
        anchors: [],
        y: line.y,
        pageIndex: line.pageIndex
      };
      currentSection.lines.push(newLine);
    }
  }

  // Filter out empty sections
  const finalSections = sections.filter(sec => sec.lines.length > 0);

  return {
    id: `song_${Math.random().toString(36).substring(2, 9)}`,
    metadata,
    sections: finalSections,
    createdAt: new Date().toISOString()
  };
}
