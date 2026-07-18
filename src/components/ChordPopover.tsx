/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { Trash2, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { ChordAnchor } from "../types";

interface ChordPopoverProps {
  anchor: ChordAnchor;
  anchorIndex: number;
  lyricsLength: number;
  onUpdate: (updated: ChordAnchor) => void;
  onDelete: () => void;
  onClose: () => void;
}

export default function ChordPopover({
  anchor,
  anchorIndex,
  lyricsLength,
  onUpdate,
  onDelete,
  onClose
}: ChordPopoverProps) {
  const [symbol, setSymbol] = useState(anchor.symbol);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Close if clicked outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  const handleMoveLeft = () => {
    if (anchor.position > 0) {
      onUpdate({ ...anchor, position: anchor.position - 1 });
    }
  };

  const handleMoveRight = () => {
    if (anchor.position < lyricsLength) {
      onUpdate({ ...anchor, position: anchor.position + 1 });
    }
  };

  const handleSymbolSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (symbol.trim()) {
      onUpdate({ ...anchor, symbol: symbol.trim() });
      onClose();
    }
  };

  return (
    <div
      ref={containerRef}
      className="absolute z-50 mt-2 p-2.5 bg-[#141414] rounded shadow-xl border border-[#222222] w-52 text-zinc-200 text-xs animate-in fade-in zoom-in-95 duration-100"
      style={{ top: "100%", left: "50%", transform: "translateX(-50%)" }}
    >
      <form onSubmit={handleSymbolSubmit} className="space-y-2">
        <div>
          <label className="block text-[10px] text-zinc-500 uppercase mb-1 font-bold">
            Chord Symbol
          </label>
          <div className="flex gap-1">
            <input
              type="text"
              autoFocus
              className="flex-1 px-2 py-0.5 text-xs rounded bg-[#0b0b0b] border border-[#222222] text-zinc-200 focus:outline-none focus:border-orange-500/50 font-mono"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. C#m7"
            />
            <button
              type="submit"
              className="p-1 rounded bg-orange-600 hover:bg-orange-700 text-white transition-colors cursor-pointer"
              title="Apply"
            >
              <Check size={12} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#222222] pt-2">
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-zinc-500 mr-1.5 font-bold uppercase">Idx: {anchor.position}</span>
            <button
              type="button"
              disabled={anchor.position <= 0}
              onClick={handleMoveLeft}
              className="p-0.5 rounded bg-[#1e1e1e] hover:bg-[#252525] border border-[#2d2d2d] disabled:opacity-20 transition-colors text-zinc-300 cursor-pointer"
              title="Move Left"
            >
              <ChevronLeft size={12} />
            </button>
            <button
              type="button"
              disabled={anchor.position >= lyricsLength}
              onClick={handleMoveRight}
              className="p-0.5 rounded bg-[#1e1e1e] hover:bg-[#252525] border border-[#2d2d2d] disabled:opacity-20 transition-colors text-zinc-300 cursor-pointer"
              title="Move Right"
            >
              <ChevronRight size={12} />
            </button>
          </div>

          <button
            type="button"
            onClick={onDelete}
            className="p-1 rounded hover:bg-red-950/30 text-red-400 hover:text-red-300 transition-colors cursor-pointer"
            title="Delete Chord"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </form>
    </div>
  );
}
