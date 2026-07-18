/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Song, SongSection, LyricLine } from "../types";

/**
 * Helper to build space-padded chord lines for monospace plain text rendering.
 */
export function buildSpaceAlignedLines(line: LyricLine): { chords: string; lyrics: string } {
  const lyrics = line.lyrics || "";
  const anchors = [...line.anchors].sort((a, b) => a.position - b.position);
  
  let chordsLine = "";
  let lastPos = 0;

  for (const anchor of anchors) {
    // Determine target index in chordsLine.
    // If the position is further than the current chordsLine length, pad it with spaces.
    const targetPos = anchor.position;
    if (chordsLine.length < targetPos) {
      chordsLine += " ".repeat(targetPos - chordsLine.length);
    }
    
    // Insert the chord. If we are overlapping, add a space after it.
    chordsLine += anchor.symbol;
  }

  return {
    chords: chordsLine,
    lyrics: lyrics
  };
}

/**
 * Export to ChordPro Format
 */
export function exportToChordPro(song: Song): string {
  const lines: string[] = [];
  const meta = song.metadata;

  if (meta.title) lines.push(`{title: ${meta.title}}`);
  if (meta.artist) lines.push(`{artist: ${meta.artist}}`);
  if (meta.composer) lines.push(`{composer: ${meta.composer}}`);
  if (meta.originalKey) lines.push(`{key: ${meta.originalKey}}`);
  if (meta.tempo) lines.push(`{tempo: ${meta.tempo}}`);
  if (meta.timeSignature) lines.push(`{time_signature: ${meta.timeSignature}}`);
  if (meta.capo && meta.capo !== "0") lines.push(`{capo: ${meta.capo}}`);
  if (meta.comments) lines.push(`{comment: ${meta.comments}}`);
  
  if (lines.length > 0) lines.push(""); // spacer

  for (const section of song.sections) {
    let directive = "verse";
    if (["chorus", "bridge", "intro", "outro"].includes(section.type)) {
      directive = section.type;
    }

    lines.push(`{start_of_${directive}: ${section.label}}`);

    for (const line of section.lines) {
      let lineStr = "";
      let lastIdx = 0;
      const sortedAnchors = [...line.anchors].sort((a, b) => a.position - b.position);
      
      for (const anchor of sortedAnchors) {
        lineStr += (line.lyrics || "").substring(lastIdx, anchor.position);
        lineStr += `[${anchor.symbol}]`;
        lastIdx = anchor.position;
      }
      lineStr += (line.lyrics || "").substring(lastIdx);
      lines.push(lineStr || " ");
    }

    lines.push(`{end_of_${directive}}`);
    lines.push(""); // blank line after section
  }

  return lines.join("\n").trim();
}

/**
 * Export to Plain Text (Standard spaced layout)
 */
export function exportToPlainText(song: Song): string {
  const lines: string[] = [];
  const meta = song.metadata;

  lines.push(`TITLE: ${meta.title || "Untitled"}`);
  lines.push(`ARTIST: ${meta.artist || "Unknown"}`);
  if (meta.originalKey) lines.push(`KEY: ${meta.originalKey}`);
  if (meta.tempo) lines.push(`TEMPO: ${meta.tempo} BPM`);
  if (meta.capo && meta.capo !== "0") lines.push(`CAPO: Fret ${meta.capo}`);
  lines.push("=".repeat(40));
  lines.push("");

  for (const section of song.sections) {
    lines.push(`[${section.label.toUpperCase()}]`);
    for (const line of section.lines) {
      const { chords, lyrics } = buildSpaceAlignedLines(line);
      if (chords.trim()) {
        lines.push(chords);
      }
      lines.push(lyrics || "");
    }
    lines.push(""); // section spacer
  }

  return lines.join("\n").trim();
}

/**
 * Export to Markdown
 */
export function exportToMarkdown(song: Song): string {
  const lines: string[] = [];
  const meta = song.metadata;

  lines.push(`# ${meta.title || "Untitled"}`);
  lines.push(`**Artist:** ${meta.artist || "Unknown"}`);
  if (meta.composer) lines.push(`**Composer:** ${meta.composer}`);
  if (meta.originalKey) lines.push(`**Key:** ${meta.originalKey}`);
  if (meta.tempo) lines.push(`**Tempo:** ${meta.tempo} BPM`);
  if (meta.timeSignature) lines.push(`**Time Signature:** ${meta.timeSignature}`);
  if (meta.capo && meta.capo !== "0") lines.push(`**Capo:** Fret ${meta.capo}`);
  if (meta.comments) lines.push(`*${meta.comments}*`);
  
  lines.push("\n---\n");

  for (const section of song.sections) {
    lines.push(`### ${section.label}`);
    lines.push("```chordsheet");
    for (const line of section.lines) {
      const { chords, lyrics } = buildSpaceAlignedLines(line);
      if (chords.trim()) {
        lines.push(chords);
      }
      lines.push(lyrics || " ");
    }
    lines.push("```");
    lines.push("");
  }

  return lines.join("\n").trim();
}

/**
 * Export to Custom API Format (Embedded XML/HTML tags)
 */
export function exportToCustomApi(song: Song): string {
  const songPayload = {
    songId: song.id,
    title: song.metadata.title,
    artist: song.metadata.artist,
    key: song.metadata.originalKey,
    tempo: song.metadata.tempo,
    capo: song.metadata.capo,
    formattedLyrics: song.sections.map(section => {
      return {
        section: section.label,
        type: section.type,
        lines: section.lines.map(line => {
          let lineStr = "";
          let lastIdx = 0;
          const sortedAnchors = [...line.anchors].sort((a, b) => a.position - b.position);
          
          for (const anchor of sortedAnchors) {
            lineStr += (line.lyrics || "").substring(lastIdx, anchor.position);
            lineStr += `<chord symbol="${anchor.symbol}" />`;
            lastIdx = anchor.position;
          }
          lineStr += (line.lyrics || "").substring(lastIdx);
          return lineStr;
        })
      };
    })
  };

  return JSON.stringify(songPayload, null, 2);
}
