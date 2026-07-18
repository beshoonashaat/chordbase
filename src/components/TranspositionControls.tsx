/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Music, RefreshCw } from "lucide-react";
import { ALL_KEYS, calculateInterval } from "../lib/transpose";

interface TranspositionControlsProps {
  originalKey: string;
  currentSemitones: number;
  preferFlats: boolean;
  onChangeSemitones: (semitones: number) => void;
  onChangePreferFlats: (preferFlats: boolean) => void;
}

export default function TranspositionControls({
  originalKey,
  currentSemitones,
  preferFlats,
  onChangeSemitones,
  onChangePreferFlats
}: TranspositionControlsProps) {

  const handleKeySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const targetKey = e.target.value;
    if (!targetKey) return;
    
    if (targetKey === originalKey) {
      onChangeSemitones(0);
      return;
    }

    const interval = calculateInterval(originalKey || "C", targetKey);
    onChangeSemitones(interval);

    // Auto set flat preference if the target key prefers flats
    const keyConfig = ALL_KEYS.find(k => k.name === targetKey);
    if (keyConfig) {
      onChangePreferFlats(keyConfig.preferFlats);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 bg-[#141414] p-2 rounded border border-[#222222] text-xs">
      {/* Target Key Transpose */}
      <div className="flex items-center gap-1.5">
        <Music size={13} className="text-orange-500" />
        <span className="font-bold text-zinc-300">Transpose Key:</span>
        <select
          className="px-2 py-1 bg-[#0b0b0b] border border-[#222222] rounded text-zinc-200 focus:outline-none focus:ring-1 focus:ring-orange-500/30 text-xs cursor-pointer font-sans"
          value={originalKey ? ALL_KEYS.find(k => calculateInterval(originalKey, k.name) === currentSemitones)?.name || "" : ""}
          onChange={handleKeySelect}
        >
          <option value="">Choose Key...</option>
          {ALL_KEYS.map((key) => (
            <option key={key.name} value={key.name}>
              {key.name}
            </option>
          ))}
        </select>
      </div>

      {/* Semitones Stepper */}
      <div className="flex items-center gap-2 border-l border-[#222222] pl-3">
        <span className="text-zinc-300 font-bold">Shift Semitones:</span>
        <div className="flex items-center gap-1 bg-[#0b0b0b] rounded p-0.5 border border-[#222222]">
          <button
            onClick={() => onChangeSemitones(Math.max(-12, currentSemitones - 1))}
            disabled={currentSemitones <= -12}
            className="w-5 h-5 flex items-center justify-center rounded bg-[#1e1e1e] hover:bg-[#252525] text-zinc-300 font-bold transition-colors disabled:opacity-30 cursor-pointer"
          >
            -
          </button>
          <span className="w-8 text-center font-mono font-bold text-orange-400">
            {currentSemitones > 0 ? `+${currentSemitones}` : currentSemitones}
          </span>
          <button
            onClick={() => onChangeSemitones(Math.min(12, currentSemitones + 1))}
            disabled={currentSemitones >= 12}
            className="w-5 h-5 flex items-center justify-center rounded bg-[#1e1e1e] hover:bg-[#252525] text-zinc-300 font-bold transition-colors disabled:opacity-30 cursor-pointer"
          >
            +
          </button>
        </div>
        {currentSemitones !== 0 && (
          <button
            onClick={() => onChangeSemitones(0)}
            className="p-1 rounded hover:bg-[#222222] text-zinc-400 hover:text-orange-400 transition-colors cursor-pointer"
            title="Reset to Original"
          >
            <RefreshCw size={11} className="animate-spin-slow" />
          </button>
        )}
      </div>

      {/* Enharmonic Preference */}
      <div className="flex items-center gap-2 border-l border-[#222222] pl-3 ml-auto">
        <span className="text-zinc-500">Accidentals:</span>
        <div className="flex rounded bg-[#0b0b0b] p-0.5 border border-[#222222]">
          <button
            onClick={() => onChangePreferFlats(false)}
            className={`px-2 py-0.5 text-[10px] rounded font-bold transition-all cursor-pointer ${
              !preferFlats
                ? "bg-orange-600 text-white shadow-xs"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            Sharps ♯
          </button>
          <button
            onClick={() => onChangePreferFlats(true)}
            className={`px-2 py-0.5 text-[10px] rounded font-bold transition-all cursor-pointer ${
              preferFlats
                ? "bg-orange-600 text-white shadow-xs"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            Flats ♭
          </button>
        </div>
      </div>
    </div>
  );
}
