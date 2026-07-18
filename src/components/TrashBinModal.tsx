/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { X, Trash2, RotateCcw, AlertTriangle, Check, Square, CheckSquare } from "lucide-react";
import { Song } from "../types";
import { getTrashSongs, saveTrashSongs, saveSongs, getStoredSongs } from "../lib/storage";

interface TrashBinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTrashUpdated: () => void; // Callback to notify App to refresh its song list
}

export default function TrashBinModal({
  isOpen,
  onClose,
  onTrashUpdated
}: TrashBinModalProps) {
  const [trashSongs, setTrashSongs] = useState<Song[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [showConfirmEmpty, setShowConfirmEmpty] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTrashSongs(getTrashSongs());
      setSelectedIds(new Set());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleSelect = (id: string, index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size === trashSongs.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(trashSongs.map(s => s.id)));
    }
  };

  const handleRestoreSelected = () => {
    if (selectedIds.size === 0) return;

    const songsToRestore = trashSongs.filter(s => selectedIds.has(s.id));
    const activeSongs = getStoredSongs();
    
    // Add back to active library (prevent duplicate IDs)
    const updatedActive = [...activeSongs];
    songsToRestore.forEach(song => {
      if (!updatedActive.some(s => s.id === song.id)) {
        updatedActive.unshift(song);
      }
    });
    saveSongs(updatedActive);

    // Remove from trash
    const remainingTrash = trashSongs.filter(s => !selectedIds.has(s.id));
    saveTrashSongs(remainingTrash);

    setTrashSongs(remainingTrash);
    setSelectedIds(new Set());
    onTrashUpdated();
  };

  const handlePermanentDeleteSelected = () => {
    if (selectedIds.size === 0) return;

    const remainingTrash = trashSongs.filter(s => !selectedIds.has(s.id));
    saveTrashSongs(remainingTrash);

    setTrashSongs(remainingTrash);
    setSelectedIds(new Set());
    setShowConfirmDelete(false);
    onTrashUpdated();
  };

  const handleEmptyTrash = () => {
    saveTrashSongs([]);
    setTrashSongs([]);
    setSelectedIds(new Set());
    setShowConfirmEmpty(false);
    onTrashUpdated();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-xl flex flex-col h-[500px] shadow-2xl overflow-hidden text-zinc-300 font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1c1c1c] border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <Trash2 size={14} className="text-red-500" />
            <h2 className="font-bold text-zinc-100 uppercase tracking-wider text-[11px]">
              Trash Bin (Library Recovery)
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Toolbar */}
        {trashSongs.length > 0 && (
          <div className="px-4 py-2.5 bg-[#181818] border-b border-zinc-850 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                onClick={handleSelectAll}
                className="px-2.5 py-1 rounded bg-[#252525] hover:bg-[#303030] text-zinc-200 font-semibold border border-zinc-700/55 transition-colors cursor-pointer"
              >
                {selectedIds.size === trashSongs.length ? "Deselect All" : "Select All"}
              </button>
              <span className="text-[10px] text-zinc-500 font-mono">
                {selectedIds.size} of {trashSongs.length} selected
              </span>
            </div>

            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2 animate-in fade-in duration-150">
                <button
                  onClick={handleRestoreSelected}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/20 font-bold transition-all cursor-pointer"
                >
                  <RotateCcw size={12} />
                  Restore Selected
                </button>
                <button
                  onClick={() => setShowConfirmDelete(true)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-500/20 font-bold transition-all cursor-pointer"
                >
                  <Trash2 size={12} />
                  Permanently Delete
                </button>
              </div>
            )}

            {selectedIds.size === 0 && (
              <button
                onClick={() => setShowConfirmEmpty(true)}
                className="px-2.5 py-1 rounded bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-500/20 font-bold transition-colors ml-auto cursor-pointer"
              >
                Empty Trash Bin
              </button>
            )}
          </div>
        )}

        {/* Main content body */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#0f0f0f]">
          {trashSongs.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center h-full py-12">
              <div className="p-4 bg-zinc-900 rounded-full text-zinc-700 mb-3 border border-zinc-850">
                <Trash2 size={32} />
              </div>
              <h3 className="font-bold text-zinc-200 text-sm">Trash Bin is Empty</h3>
              <p className="text-[11px] text-zinc-500 max-w-[280px] mt-1 leading-relaxed">
                When you delete songs from your Chord Sheet Library, they will be moved here for safety.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {trashSongs.map((song, idx) => {
                const isSelected = selectedIds.has(song.id);
                return (
                  <div
                    key={song.id}
                    onClick={(e) => handleToggleSelect(song.id, idx, e)}
                    className={`flex items-center justify-between p-2.5 rounded-md border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-orange-500/5 border-orange-500/30 text-zinc-100"
                        : "bg-[#141414] border-zinc-850 hover:bg-[#1c1c1c] text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Checkbox */}
                      <button
                        onClick={(e) => handleToggleSelect(song.id, idx, e)}
                        className="text-zinc-500 hover:text-orange-500 transition-colors cursor-pointer shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare size={14} className="text-orange-500" />
                        ) : (
                          <Square size={14} className="text-zinc-600" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p className="font-bold text-xs truncate">
                          {song.metadata.title || "Untitled"}
                        </p>
                        <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                          {song.metadata.artist || "Unknown Artist"} • {song.metadata.originalKey || "N/A"}
                        </p>
                      </div>
                    </div>

                    <div className="text-[10px] text-zinc-500 font-mono pr-1">
                      {song.pdfFileName ? "PDF Source" : "Digital Sheet"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Dialog: Confirm Permanent Delete */}
        {showConfirmDelete && (
          <div className="absolute inset-0 bg-black/90 flex items-center justify-center p-4 z-50">
            <div className="bg-[#181818] border border-zinc-800 rounded-lg w-full max-w-sm p-5 space-y-4 shadow-2xl">
              <div className="flex items-center gap-2 text-red-500 font-bold uppercase tracking-wider text-[11px]">
                <AlertTriangle size={15} />
                <span>Confirm Permanent Deletion</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                You are about to permanently delete <strong className="text-zinc-200">{selectedIds.size} selected songs</strong>. This action cannot be undone. All structured sheet data, original PDF references, and cached files will be permanently purged.
              </p>
              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => setShowConfirmDelete(false)}
                  className="flex-1 py-1.5 text-center rounded bg-zinc-800 hover:bg-zinc-750 font-bold text-zinc-300 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handlePermanentDeleteSelected}
                  className="flex-1 py-1.5 text-center rounded bg-red-600 hover:bg-red-700 font-bold text-white transition-colors cursor-pointer"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dialog: Confirm Empty Trash */}
        {showConfirmEmpty && (
          <div className="absolute inset-0 bg-black/90 flex items-center justify-center p-4 z-50">
            <div className="bg-[#181818] border border-zinc-800 rounded-lg w-full max-w-sm p-5 space-y-4 shadow-2xl">
              <div className="flex items-center gap-2 text-red-500 font-bold uppercase tracking-wider text-[11px]">
                <AlertTriangle size={15} />
                <span>Confirm Empty Trash Bin</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Are you sure you want to permanently empty the trash bin? All stored songs currently in the trash bin will be permanently lost and cannot be recovered.
              </p>
              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => setShowConfirmEmpty(false)}
                  className="flex-1 py-1.5 text-center rounded bg-zinc-800 hover:bg-zinc-750 font-bold text-zinc-300 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleEmptyTrash}
                  className="flex-1 py-1.5 text-center rounded bg-red-600 hover:bg-red-700 font-bold text-white transition-colors cursor-pointer"
                >
                  Empty Trash
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
