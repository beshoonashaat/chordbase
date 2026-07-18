/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";

interface DeleteConfirmModalProps {
  isOpen: boolean;
  songTitle: string;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteConfirmModal({
  isOpen,
  songTitle,
  onClose,
  onConfirm
}: DeleteConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-sm flex flex-col shadow-2xl overflow-hidden text-zinc-300 font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1c1c1c] border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-500 animate-pulse" />
            <h2 className="font-bold text-zinc-100 uppercase tracking-wider text-[11px]">
              Confirm Deletion
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 text-center space-y-4">
          <div className="w-12 h-12 bg-red-600/10 border border-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto">
            <Trash2 size={20} />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-zinc-100">
              Delete Song?
            </h3>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Are you sure you want to delete <strong className="text-zinc-200">"{songTitle}"</strong>? This action cannot be undone and will remove the structured sheet data and original PDF reference.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 bg-[#1c1c1c] border-t border-zinc-800">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-750 text-zinc-300 hover:text-white font-bold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-3.5 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-bold transition-colors cursor-pointer"
          >
            Delete
          </button>
        </div>

      </div>
    </div>
  );
}
