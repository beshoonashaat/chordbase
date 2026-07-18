/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useEffect, useRef } from "react";
import { 
  FolderOpen, Edit3, Copy, Trash2, FileUp, FileText, Settings, Share2 
} from "lucide-react";
import { Song } from "../types";

interface SongContextMenuProps {
  song: Song;
  x: number;
  y: number;
  onClose: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onReplacePdf: (id: string) => void;
  onViewOriginal: (id: string) => void;
  onEditMetadata: (id: string) => void;
  onExport: (id: string) => void;
}

export default function SongContextMenu({
  song,
  x,
  y,
  onClose,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onReplacePdf,
  onViewOriginal,
  onEditMetadata,
  onExport
}: SongContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  // Adjust menu position to fit screen bounds
  const adjustedX = Math.min(x, window.innerWidth - 180);
  const adjustedY = Math.min(y, window.innerHeight - 320);

  return (
    <div
      ref={menuRef}
      style={{ top: `${adjustedY}px`, left: `${adjustedX}px` }}
      className="fixed z-50 w-44 bg-[#141414] border border-zinc-800 rounded shadow-xl py-1 text-xs text-zinc-300 font-sans select-none"
    >
      <div className="px-3 py-1.5 border-b border-zinc-800 text-[10px] uppercase font-bold text-zinc-500 tracking-wider truncate">
        {song.metadata.title || "Song Options"}
      </div>

      <button
        onClick={() => {
          onOpen(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <FolderOpen size={13} className="text-zinc-400" />
        Open
      </button>

      <button
        onClick={() => {
          onRename(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <Edit3 size={13} className="text-zinc-400" />
        Rename
      </button>

      <button
        onClick={() => {
          onDuplicate(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <Copy size={13} className="text-zinc-400" />
        Duplicate
      </button>

      <button
        onClick={() => {
          onReplacePdf(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <FileUp size={13} className="text-zinc-400" />
        Replace PDF
      </button>

      <button
        onClick={() => {
          onViewOriginal(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <FileText size={13} className="text-zinc-400" />
        View Original PDF
      </button>

      <button
        onClick={() => {
          onEditMetadata(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <Settings size={13} className="text-zinc-400" />
        Edit Metadata
      </button>

      <button
        onClick={() => {
          onExport(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-zinc-800 hover:text-white flex items-center gap-2 cursor-pointer transition-colors"
      >
        <Share2 size={13} className="text-zinc-400" />
        Export Options
      </button>

      <div className="border-t border-zinc-800 my-1"></div>

      <button
        onClick={() => {
          onDelete(song.id);
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-red-950/40 text-red-400 flex items-center gap-2 cursor-pointer transition-colors font-semibold"
      >
        <Trash2 size={13} />
        Delete Song
      </button>
    </div>
  );
}
