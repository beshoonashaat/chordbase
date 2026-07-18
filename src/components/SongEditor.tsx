/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  Plus, Trash2, ArrowUp, ArrowDown, Scissors, Merge, 
  Check, Edit3, PlusCircle, HelpCircle, ZoomIn, ZoomOut, Maximize2 
} from "lucide-react";
import { Song, SongSection, LyricLine, SectionType, ChordAnchor } from "../types";
import { 
  generateId,
  upsertChordAnchor, 
  deleteChordAnchor 
} from "../lib/songHelpers";
import ChordPopover from "./ChordPopover";

interface SongEditorProps {
  song: Song;
  activeLineId: string | null;
  onSelectLine: (lineId: string | null) => void;
  onUpdateSong: (updated: Song) => void;
  currentSemitones: number;
  preferFlats: boolean;
  isAdmin: boolean;
  zoomMultiplier?: number;
  isPresentation?: boolean;
  onChangeZoomMultiplier?: (multiplier: number) => void;
}

export default function SongEditor({
  song,
  activeLineId,
  onSelectLine,
  onUpdateSong,
  currentSemitones,
  preferFlats,
  isAdmin,
  zoomMultiplier = 1.0,
  isPresentation = false,
  onChangeZoomMultiplier
}: SongEditorProps) {
  const [editingMetadata, setEditingMetadata] = useState(false);
  const [activeChordEditor, setActiveChordEditor] = useState<{
    lineId: string;
    sectionId: string;
    anchorIndex: number;
  } | null>(null);

  const handleMetadataChange = (field: keyof Song["metadata"], value: string) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      metadata: {
        ...song.metadata,
        [field]: value
      }
    };
    onUpdateSong(updated);
  };

  const handleSectionTypeChange = (sectionId: string, type: SectionType) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          const label = type.charAt(0).toUpperCase() + type.slice(1);
          return { ...sec, type, label };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleSectionLabelChange = (sectionId: string, label: string) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => (sec.id === sectionId ? { ...sec, label } : sec))
    };
    onUpdateSong(updated);
  };

  const handleDeleteSection = (sectionId: string) => {
    if (!isAdmin) return;
    const updatedSections = song.sections.filter(sec => sec.id !== sectionId);
    onUpdateSong({ ...song, sections: updatedSections });
  };

  const handleMoveSection = (index: number, direction: "up" | "down") => {
    if (!isAdmin) return;
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= song.sections.length) return;
    const nextSections = [...song.sections];
    const temp = nextSections[index];
    nextSections[index] = nextSections[targetIdx];
    nextSections[targetIdx] = temp;
    onUpdateSong({ ...song, sections: nextSections });
  };

  const handleAddSection = () => {
    if (!isAdmin) return;
    const newSection: SongSection = {
      id: generateId(),
      type: "verse",
      label: `Verse ${song.sections.filter(s => s.type === "verse").length + 1}`,
      lines: [
        {
          id: generateId(),
          lyrics: "",
          anchors: []
        }
      ]
    };
    onUpdateSong({ ...song, sections: [...song.sections, newSection] });
  };

  const handleAddLine = (sectionId: string, lineId?: string) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          const newLine: LyricLine = {
            id: generateId(),
            lyrics: "",
            anchors: []
          };
          if (!lineId) {
            return { ...sec, lines: [...sec.lines, newLine] };
          }
          const idx = sec.lines.findIndex(l => l.id === lineId);
          const nextLines = [...sec.lines];
          nextLines.splice(idx + 1, 0, newLine);
          return { ...sec, lines: nextLines };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleDeleteLine = (sectionId: string, lineId: string) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          const nextLines = sec.lines.filter(l => l.id !== lineId);
          return {
            ...sec,
            lines: nextLines.length > 0 ? nextLines : [{ id: generateId(), lyrics: "", anchors: [] }]
          };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleMoveLine = (sectionId: string, lineIndex: number, direction: "up" | "down") => {
    if (!isAdmin) return;
    const targetIdx = direction === "up" ? lineIndex - 1 : lineIndex + 1;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          if (targetIdx < 0 || targetIdx >= sec.lines.length) return sec;
          const nextLines = [...sec.lines];
          const temp = nextLines[lineIndex];
          nextLines[lineIndex] = nextLines[targetIdx];
          nextLines[targetIdx] = temp;
          return { ...sec, lines: nextLines };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleLyricsChange = (sectionId: string, lineId: string, value: string) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          return {
            ...sec,
            lines: sec.lines.map(line => {
              if (line.id === lineId) {
                const adjustedAnchors = line.anchors.map(anchor => {
                  if (anchor.position > value.length) {
                    return { ...anchor, position: Math.max(0, value.length) };
                  }
                  return anchor;
                });
                return { ...line, lyrics: value, anchors: adjustedAnchors };
              }
              return line;
            })
          };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleSplitLine = (sectionId: string, lineId: string, splitIndex: number) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          const idx = sec.lines.findIndex(l => l.id === lineId);
          if (idx === -1) return sec;

          const currentLine = sec.lines[idx];
          const lyrics1 = currentLine.lyrics.substring(0, splitIndex);
          const lyrics2 = currentLine.lyrics.substring(splitIndex);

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

          const line1 = { ...currentLine, lyrics: lyrics1, anchors: anchors1 };
          const line2 = {
            id: generateId(),
            lyrics: lyrics2,
            anchors: anchors2,
            pageIndex: currentLine.pageIndex,
            y: currentLine.y ? currentLine.y + 15 : undefined
          };

          const nextLines = [...sec.lines];
          nextLines.splice(idx, 1, line1, line2);
          return { ...sec, lines: nextLines };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleMergeLine = (sectionId: string, lineId: string) => {
    if (!isAdmin) return;
    const updated = {
      ...song,
      sections: song.sections.map(sec => {
        if (sec.id === sectionId) {
          const idx = sec.lines.findIndex(l => l.id === lineId);
          if (idx === -1 || idx === sec.lines.length - 1) return sec;

          const currentLine = sec.lines[idx];
          const nextLine = sec.lines[idx + 1];

          const mergedLyrics = currentLine.lyrics + (nextLine.lyrics ? " " + nextLine.lyrics : "");
          const offset = currentLine.lyrics.length + (nextLine.lyrics ? 1 : 0);

          const adjustedNextAnchors = nextLine.anchors.map(anchor => ({
            symbol: anchor.symbol,
            position: anchor.position + offset
          }));

          const mergedLine = {
            ...currentLine,
            lyrics: mergedLyrics,
            anchors: [...currentLine.anchors, ...adjustedNextAnchors].sort((a, b) => a.position - b.position)
          };

          const nextLines = [...sec.lines];
          nextLines.splice(idx, 2, mergedLine);
          return { ...sec, lines: nextLines };
        }
        return sec;
      })
    };
    onUpdateSong(updated);
  };

  const handleInsertChordAtChar = (sectionId: string, lineId: string, charIndex: number) => {
    if (!isAdmin) return;
    const symbol = prompt("Enter chord symbol (e.g. C, D/F#):");
    if (!symbol || !symbol.trim()) return;

    const newAnchor: ChordAnchor = {
      symbol: symbol.trim(),
      position: charIndex
    };

    const nextSong = upsertChordAnchor(song, sectionId, lineId, newAnchor);
    onUpdateSong(nextSong);
  };

  const touchStartRef = React.useRef<{ distance: number; zoom: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && onChangeZoomMultiplier) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      touchStartRef.current = {
        distance: dist,
        zoom: zoomMultiplier,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchStartRef.current && onChangeZoomMultiplier) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const factor = dist / touchStartRef.current.distance;
      const newZoom = Math.max(0.7, Math.min(2.0, touchStartRef.current.zoom * factor));
      onChangeZoomMultiplier(Math.round(newZoom * 100) / 100);
    }
  };

  const handleTouchEnd = () => {
    touchStartRef.current = null;
  };

  // Compute scaled size classes or inline styles
  const textStyle = {
    fontSize: `${14 * zoomMultiplier}px`,
    lineHeight: `${1.8 * zoomMultiplier}`
  };

  const chordStyle = {
    fontSize: `${11 * zoomMultiplier}px`,
  };

  const chordLayerStyle = {
    ...textStyle,
    whiteSpace: "nowrap" as const,
    minHeight: `${28 * zoomMultiplier}px`,
  };

  const lyricLayerStyle = {
    ...textStyle,
    whiteSpace: "nowrap" as const,
    minHeight: `${20 * zoomMultiplier}px`,
  };

  return (
    <div className={`flex flex-col h-full overflow-y-auto p-4 sm:p-6 md:p-8 scrollbar-thin items-center ${
      isPresentation ? "bg-[#050505] w-full" : "bg-zinc-100 dark:bg-[#0A0A0A]"
    }`}>
      
      {/* Centered A4 Printed Music Sheet Container */}
      <div 
        id="digital-song-sheet" 
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`w-full bg-white dark:bg-[#121212] transition-all text-zinc-900 dark:text-zinc-100 font-sans ${
          isPresentation 
            ? "max-w-[1000px] border-0 shadow-none min-h-screen p-4 sm:p-8" 
            : "max-w-[800px] border border-zinc-200 dark:border-zinc-850 shadow-md dark:shadow-2xl rounded-sm p-6 sm:p-12 min-h-[1050px]"
        } flex flex-col`}
      >
        
        {/* Song Metadata Banner */}
        <div className="mb-6 p-5 bg-zinc-50 dark:bg-[#181818] rounded border border-zinc-200 dark:border-zinc-800/80 relative group animate-in slide-in-from-top-4 duration-200">
          <div className="flex flex-col items-center text-center">
            {!editingMetadata ? (
              <div className="space-y-2 w-full">
                <h1 className="text-2xl sm:text-3xl font-black text-zinc-800 dark:text-zinc-100 tracking-tight font-sans">
                  {song.metadata.title || "Untitled Song"}
                </h1>
                <p className="text-sm font-bold text-zinc-500 dark:text-zinc-400">
                  by {song.metadata.artist || "Unknown Artist"}
                </p>
                
                {/* Details Row */}
                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 mt-4 text-[10px] text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider font-sans border-t border-b border-zinc-200/50 dark:border-zinc-800/40 py-2.5">
                  {song.metadata.composer && (
                    <span>Composer: <strong className="text-orange-600 dark:text-orange-400 font-mono">{song.metadata.composer}</strong></span>
                  )}
                  {song.metadata.originalKey && (
                    <span>Original Key: <strong className="text-orange-600 dark:text-orange-400 font-mono">{song.metadata.originalKey}</strong></span>
                  )}
                  {song.metadata.tempo && (
                    <span>Tempo: <strong className="text-orange-600 dark:text-orange-400 font-mono">{song.metadata.tempo} BPM</strong></span>
                  )}
                  {song.metadata.timeSignature && (
                    <span>Time: <strong className="text-orange-600 dark:text-orange-400 font-mono">{song.metadata.timeSignature}</strong></span>
                  )}
                  {song.metadata.capo && song.metadata.capo !== "0" && (
                    <span>Capo: <strong className="text-orange-600 dark:text-orange-400 font-mono">Fret {song.metadata.capo}</strong></span>
                  )}
                </div>
                {song.metadata.comments && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 italic mt-3 max-w-lg mx-auto leading-relaxed">
                    {song.metadata.comments}
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 w-full text-left">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Song Title</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.title}
                    onChange={(e) => handleMetadataChange("title", e.target.value)}
                  />
                  {song.metadata.parsedTitleFromPdf && song.metadata.parsedTitleFromPdf !== song.metadata.title && (
                    <button
                      type="button"
                      onClick={() => handleMetadataChange("title", song.metadata.parsedTitleFromPdf!)}
                      className="mt-1 text-[9px] font-bold text-orange-500 hover:text-orange-400 bg-orange-500/5 px-1.5 py-0.5 rounded border border-orange-500/10 cursor-pointer block text-left w-full truncate"
                      title={`Change Title to Internal Metadata: "${song.metadata.parsedTitleFromPdf}"`}
                    >
                      Use Internal Title: "{song.metadata.parsedTitleFromPdf}"
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Artist</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.artist}
                    onChange={(e) => handleMetadataChange("artist", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Composer</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.composer || ""}
                    onChange={(e) => handleMetadataChange("composer", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Original Key</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.originalKey || ""}
                    onChange={(e) => handleMetadataChange("originalKey", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Tempo (BPM)</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.tempo || ""}
                    onChange={(e) => handleMetadataChange("tempo", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Time Signature</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.timeSignature || ""}
                    onChange={(e) => handleMetadataChange("timeSignature", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Capo Fret</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.capo || "0"}
                    onChange={(e) => handleMetadataChange("capo", e.target.value)}
                  />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-[10px] font-bold text-zinc-500 uppercase">Comments / Capo Notes</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 rounded text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-orange-500/50"
                    value={song.metadata.comments || ""}
                    onChange={(e) => handleMetadataChange("comments", e.target.value)}
                  />
                </div>
              </div>
            )}

            {/* ONLY Admins can edit metadata */}
            {isAdmin && (
              <button
                onClick={() => setEditingMetadata(!editingMetadata)}
                className="mt-4 flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded border border-zinc-200 dark:border-[#2D2D2D] bg-white dark:bg-[#1E1E1E] hover:bg-zinc-50 dark:hover:bg-[#252525] text-zinc-700 dark:text-zinc-300 shadow-xs transition-all cursor-pointer font-sans"
              >
                {editingMetadata ? (
                  <>
                    <Check size={12} className="text-emerald-500" /> Done
                  </>
                ) : (
                  <>
                    <Edit3 size={12} /> Edit Info
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Interactive Sheet Content */}
        <div className="space-y-6 select-none flex-1">
          {song.sections.map((section, sectionIdx) => (
            <div
              key={section.id}
              className="group/sec py-3 border-b border-zinc-100 dark:border-zinc-800/40 last:border-0 relative"
            >
              
              {/* Section Header Controls */}
              <div className="flex items-center justify-between mb-4 pb-1 border-b border-zinc-100 dark:border-zinc-800/20">
                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <>
                      <select
                        value={section.type}
                        onChange={(e) => handleSectionTypeChange(section.id, e.target.value as SectionType)}
                        className="text-[10px] font-bold uppercase tracking-wider bg-zinc-50 dark:bg-[#0b0b0b] text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 focus:outline-none focus:border-orange-500/50 cursor-pointer font-sans"
                      >
                        <option value="intro">Intro</option>
                        <option value="verse">Verse</option>
                        <option value="chorus">Chorus</option>
                        <option value="bridge">Bridge</option>
                        <option value="instrumental">Instrumental</option>
                        <option value="outro">Outro</option>
                        <option value="repeat">Repeat</option>
                        <option value="other">Other</option>
                      </select>

                      <input
                        type="text"
                        value={section.label}
                        onChange={(e) => handleSectionLabelChange(section.id, e.target.value)}
                        className="font-bold text-zinc-700 dark:text-zinc-200 border-b border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 focus:border-orange-500 focus:outline-none px-1 text-xs bg-transparent font-sans"
                      />
                    </>
                  ) : (
                    <span className="font-bold text-xs uppercase tracking-wider text-orange-600 dark:text-orange-400 bg-orange-500/5 px-2 py-0.5 rounded border border-orange-500/10 font-sans">
                      {section.label}
                    </span>
                  )}
                </div>

                {/* Action Buttons for Section (Admins only) */}
                {isAdmin && (
                  <div className="flex items-center gap-0.5 opacity-0 group-hover/sec:opacity-100 transition-opacity">
                    <button
                      onClick={() => handleMoveSection(sectionIdx, "up")}
                      disabled={sectionIdx === 0}
                      className="p-1 rounded hover:bg-zinc-50 dark:hover:bg-[#1a1a1a] disabled:opacity-25 text-zinc-400 hover:text-orange-500 cursor-pointer"
                      title="Move Section Up"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      onClick={() => handleMoveSection(sectionIdx, "down")}
                      disabled={sectionIdx === song.sections.length - 1}
                      className="p-1 rounded hover:bg-zinc-50 dark:hover:bg-[#1a1a1a] disabled:opacity-25 text-zinc-400 hover:text-orange-500 cursor-pointer"
                      title="Move Section Down"
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      onClick={() => handleDeleteSection(section.id)}
                      className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/20 text-zinc-400 hover:text-red-500 cursor-pointer"
                      title="Delete Section"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                )}
              </div>

              {/* Lyric and Chord Lines list */}
              <div className="space-y-6">
                {section.lines.map((line, lineIdx) => {
                  const isLineActive = activeLineId === line.id;

                  return (
                    <div
                      key={line.id}
                      onFocus={() => isAdmin && onSelectLine(line.id)}
                      onClick={() => !isAdmin && onSelectLine(line.id)}
                      className={`group/line p-3 rounded-md border transition-all relative w-full ${
                        isLineActive 
                          ? "bg-orange-500/[0.03] border-orange-500/15" 
                          : "border-transparent hover:bg-zinc-50 dark:hover:bg-[#161616]"
                      }`}
                    >
                      {/* Aligned Chords & Lyrics visual rendering block */}
                      <div className="w-full overflow-x-auto overflow-y-visible select-none scrollbar-none py-1 text-center">
                        <div 
                          style={{
                            display: "inline-block",
                            width: "max-content",
                            marginLeft: "auto",
                            marginRight: "auto",
                          }}
                          className="MusicalLine flex flex-col overflow-visible relative text-left"
                        >
                          
                          {/* ChordLayer */}
                          <div 
                            style={chordLayerStyle}
                            className="ChordLayer flex flex-nowrap justify-start items-end font-sans select-none relative w-full overflow-visible mb-1 pb-0.5"
                          >
                            {line.lyrics.length > 0 ? (
                              <>
                                {line.lyrics.split("").map((char, charIdx) => {
                                  const isSpace = char === " ";
                                  const matchingAnchorIndex = line.anchors.findIndex(a => a.position === charIdx);
                                  const anchor = matchingAnchorIndex !== -1 ? line.anchors[matchingAnchorIndex] : null;

                                  return (
                                    <span
                                      key={`chord-slot-${charIdx}`}
                                      onClick={() => isAdmin && handleInsertChordAtChar(section.id, line.id, charIdx)}
                                      className={`relative inline text-transparent select-none ${
                                        isAdmin ? "cursor-pointer hover:bg-orange-500/5" : ""
                                      }`}
                                    >
                                      {isSpace ? "\u00A0" : char}
                                      {anchor && (
                                        <div 
                                          className="absolute bottom-0 left-1/2 -translate-x-1/2 mb-0.5 z-10 pointer-events-auto"
                                          onClick={(e) => e.stopPropagation()} 
                                        >
                                          {isAdmin ? (
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setActiveChordEditor({
                                                  lineId: line.id,
                                                  sectionId: section.id,
                                                  anchorIndex: matchingAnchorIndex
                                                });
                                              }}
                                              style={chordStyle}
                                              className="px-1.5 py-0.5 rounded font-black font-mono transition-all cursor-pointer border shadow-xs text-orange-600 dark:text-orange-400 bg-orange-500/[0.08] dark:bg-orange-950/40 border-orange-500/20 dark:border-orange-500/30 hover:bg-orange-500/20 dark:hover:bg-orange-950/60 whitespace-nowrap text-xs"
                                            >
                                              {anchor.symbol}
                                            </button>
                                          ) : (
                                            <span
                                              style={chordStyle}
                                              className="chord-badge px-1.5 py-0.5 rounded font-black font-mono border text-orange-600 dark:text-orange-400 bg-orange-500/[0.08] dark:bg-orange-950/40 border-orange-500/20 dark:border-orange-500/30 whitespace-nowrap text-xs"
                                            >
                                              {anchor.symbol}
                                            </span>
                                          )}
                                          
                                          {isAdmin && activeChordEditor?.lineId === line.id && 
                                           activeChordEditor?.anchorIndex === matchingAnchorIndex && (
                                            <ChordPopover
                                              anchor={anchor}
                                              anchorIndex={matchingAnchorIndex}
                                              lyricsLength={line.lyrics.length}
                                              onUpdate={(updatedAnchor) => {
                                                const nextSong = upsertChordAnchor(
                                                  song,
                                                  section.id,
                                                  line.id,
                                                  updatedAnchor,
                                                  matchingAnchorIndex
                                                );
                                                onUpdateSong(nextSong);
                                              }}
                                              onDelete={() => {
                                                const nextSong = deleteChordAnchor(
                                                  song,
                                                  section.id,
                                                  line.id,
                                                  matchingAnchorIndex
                                                );
                                                onUpdateSong(nextSong);
                                                setActiveChordEditor(null);
                                              }}
                                              onClose={() => setActiveChordEditor(null)}
                                            />
                                          )}
                                        </div>
                                      )}
                                    </span>
                                  );
                                })}

                                {/* Quick helper + Chord button at the end */}
                                {isAdmin && (
                                  <button
                                    onClick={() => handleInsertChordAtChar(section.id, line.id, 0)}
                                    className="ml-2 px-1.5 py-0.5 text-[9px] font-bold text-zinc-400 dark:text-zinc-500 hover:text-orange-500 hover:border-orange-500/30 rounded border border-dashed border-zinc-200 dark:border-[#2D2D2D] transition-all flex items-center gap-0.5 cursor-pointer whitespace-nowrap self-center bg-white dark:bg-[#111111] font-sans h-[18px] align-middle pointer-events-auto"
                                    title="Anchor a Chord symbol"
                                  >
                                    <Plus size={10} /> Chord
                                  </button>
                                )}
                              </>
                            ) : (
                              /* Empty lyrics but has chord anchors (fallback) */
                              <div className="flex flex-nowrap justify-start items-center gap-4 py-1 w-full overflow-visible">
                                {line.anchors.map((anchor, anchorIdx) => {
                                  const isActiveChord = 
                                    activeChordEditor?.lineId === line.id && 
                                    activeChordEditor?.anchorIndex === anchorIdx;
                                  
                                  return (
                                    <div key={anchorIdx} className="relative inline-block overflow-visible">
                                      {isAdmin ? (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setActiveChordEditor({
                                              lineId: line.id,
                                              sectionId: section.id,
                                              anchorIndex: anchorIdx
                                            });
                                          }}
                                          style={chordStyle}
                                          className="px-2 py-1 rounded font-black font-mono transition-all cursor-pointer border shadow-sm text-orange-600 dark:text-orange-400 bg-orange-500/[0.08] dark:bg-orange-950/40 border-orange-500/20 dark:border-orange-500/30 hover:bg-orange-500/20 dark:hover:bg-orange-950/60 whitespace-nowrap"
                                        >
                                          {anchor.symbol}
                                        </button>
                                      ) : (
                                        <span
                                          style={chordStyle}
                                          className="chord-badge px-2 py-1 rounded font-black font-mono border text-orange-600 dark:text-orange-400 bg-orange-500/[0.08] dark:bg-orange-950/40 border-orange-500/20 dark:border-orange-500/30 whitespace-nowrap"
                                        >
                                          {anchor.symbol}
                                        </span>
                                      )}
                                      
                                      {isAdmin && isActiveChord && (
                                        <ChordPopover
                                          anchor={anchor}
                                          anchorIndex={anchorIdx}
                                          lyricsLength={0}
                                          onUpdate={(updatedAnchor) => {
                                            const nextSong = upsertChordAnchor(
                                              song,
                                              section.id,
                                              line.id,
                                              updatedAnchor,
                                              anchorIdx
                                            );
                                            onUpdateSong(nextSong);
                                          }}
                                          onDelete={() => {
                                            const nextSong = deleteChordAnchor(
                                              song,
                                              section.id,
                                              line.id,
                                              anchorIdx
                                            );
                                            onUpdateSong(nextSong);
                                            setActiveChordEditor(null);
                                          }}
                                          onClose={() => setActiveChordEditor(null)}
                                        />
                                      )}
                                    </div>
                                  );
                                })}

                                {isAdmin && (
                                  <button
                                    onClick={() => handleInsertChordAtChar(section.id, line.id, 0)}
                                    className="px-2.5 py-1 border border-dashed border-zinc-200 dark:border-zinc-800 hover:border-orange-500 text-[11px] font-bold text-zinc-400 hover:text-orange-500 rounded transition-all cursor-pointer flex items-center gap-1 bg-zinc-50/50 dark:bg-[#1a1a1a]/50 font-sans"
                                  >
                                    <Plus size={11} /> Add Chord
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* LyricLayer */}
                          <div 
                            style={lyricLayerStyle}
                            className="LyricLayer flex flex-nowrap justify-start items-center font-sans relative w-full overflow-visible"
                          >
                            {line.lyrics.length > 0 ? (
                              line.lyrics.split("").map((char, charIdx) => {
                                const isSpace = char === " ";
                                return (
                                  <span
                                    key={`lyric-char-${charIdx}`}
                                    onClick={() => isAdmin && handleInsertChordAtChar(section.id, line.id, charIdx)}
                                    className={`relative inline text-zinc-700 dark:text-zinc-200 shrink-0 select-text ${
                                      isAdmin ? "hover:bg-orange-500/10 cursor-pointer hover:text-orange-500 transition-colors" : ""
                                    }`}
                                  >
                                    {isSpace ? "\u00A0" : char}

                                    {/* Admin hover helper (+) */}
                                    {isAdmin && (
                                      <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-0.5 bg-orange-600 text-white rounded text-[8px] px-1 font-bold opacity-0 group-hover/char:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-20 font-sans">
                                        +
                                      </span>
                                    )}
                                  </span>
                                );
                              })
                            ) : (
                              isAdmin ? (
                                <span className="text-zinc-400 dark:text-zinc-600 text-xs italic pl-1 font-sans">
                                  [Blank Line]
                                </span>
                              ) : (
                                <div className="h-[20px]" />
                              )
                            )}
                          </div>

                        </div>
                      </div>

                      {/* Inline Lyric Input Editor (Admins only) */}
                      {isAdmin && (
                        <div className="mt-3 opacity-0 group-hover/line:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-2 max-w-xl mx-auto">
                          <input
                            type="text"
                            className="flex-1 text-xs px-2.5 py-1 rounded bg-white dark:bg-[#0b0b0b] border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-orange-500/50 text-zinc-800 dark:text-zinc-200 font-sans"
                            value={line.lyrics}
                            onChange={(e) => handleLyricsChange(section.id, line.id, e.target.value)}
                            placeholder="Type lyrics..."
                          />

                          {/* Line Operations */}
                          <div className="flex items-center gap-0.5 shrink-0 bg-zinc-50 dark:bg-[#181818] p-0.5 rounded border border-zinc-200 dark:border-[#222222]">
                            <button
                              onClick={() => {
                                const splitIdx = Math.floor(line.lyrics.length / 2);
                                handleSplitLine(section.id, line.id, splitIdx);
                              }}
                              className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-[#252525] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100 cursor-pointer"
                              title="Split line at midpoint"
                            >
                              <Scissors size={11} />
                            </button>
                            {lineIdx < section.lines.length - 1 && (
                              <button
                                onClick={() => handleMergeLine(section.id, line.id)}
                                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-[#252525] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100 cursor-pointer"
                                title="Merge with line below"
                              >
                                <Merge size={11} />
                              </button>
                            )}
                            <button
                              onClick={() => handleMoveLine(section.id, lineIdx, "up")}
                              disabled={lineIdx === 0}
                              className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-[#252525] disabled:opacity-20 text-zinc-400 cursor-pointer"
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              onClick={() => handleMoveLine(section.id, lineIdx, "down")}
                              disabled={lineIdx === section.lines.length - 1}
                              className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-[#252525] disabled:opacity-20 text-zinc-400 cursor-pointer"
                            >
                              <ArrowDown size={11} />
                            </button>
                            <button
                              onClick={() => handleDeleteLine(section.id, line.id)}
                              className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/30 text-zinc-400 hover:text-red-500 cursor-pointer"
                              title="Delete Line"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add Line inside Section button (Admins only) */}
              {isAdmin && (
                <button
                  onClick={() => handleAddLine(section.id)}
                  className="mt-4 mx-auto flex items-center gap-1 px-3 py-1 border border-dashed border-zinc-200 dark:border-[#2d2d2d] hover:bg-zinc-50 dark:hover:bg-[#141414] rounded text-[11px] font-bold text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer font-sans"
                >
                  <PlusCircle size={12} /> Add Line
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add Section actions (Admins only) */}
        {isAdmin && (
          <div className="mt-8 flex items-center justify-center border-t border-zinc-100 dark:border-[#222222] pt-6 gap-3 shrink-0">
            <button
              onClick={handleAddSection}
              className="flex items-center gap-1 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded text-xs font-bold transition-all border border-orange-700/50 shadow-sm hover:shadow cursor-pointer font-sans"
            >
              <Plus size={13} /> Add Song Section
            </button>
          </div>
        )}
        
        {/* Help tips description */}
        {!isPresentation && (
          <div className="mt-12 p-4 bg-orange-50/50 dark:bg-orange-950/5 border border-orange-200/50 dark:border-orange-900/10 rounded-sm text-[11px] text-zinc-500 dark:text-zinc-400 flex items-start gap-2.5 shrink-0">
            <HelpCircle size={14} className="text-orange-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-zinc-700 dark:text-zinc-300">Quick Tips:</p>
              {isAdmin ? (
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Click directly on any character inside a lyrics word to anchor a chord above it.</li>
                  <li>Click an existing chord bubble to rename it, adjust its fine alignment index, or delete it.</li>
                  <li>Use the action tools that hover on the right to merge lines, split lines, reorder, or delete lines.</li>
                  <li>Transposition is scale-independent and live-rendered. Your chord alignments are permanently safe!</li>
                </ul>
              ) : (
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Use the transposition controls above to shift the key of the entire sheet dynamically.</li>
                  <li>Adjust zoom level in settings or the top header to increase readability for live performances.</li>
                  <li>Activate Presentation Mode or trigger the Print sheet command for standard paper distribution.</li>
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
