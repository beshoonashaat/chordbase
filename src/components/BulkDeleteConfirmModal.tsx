/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";

interface BulkDeleteConfirmModalProps {
  isOpen: boolean;
  count: number;
  onClose: () => void;
  onConfirm: () => void;
}

export default function BulkDeleteConfirmModal({
  isOpen,
  count,
  onClose,
  onConfirm
}: BulkDeleteConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200 font-sans">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-sm flex flex-col shadow-2xl overflow-hidden text-zinc-300 font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1c1c1c] border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-500 animate-pulse" />
            <h2 className="font-bold text-zinc-100 uppercase tracking-wider text-[11px]">
              Confirm Bulk Deletion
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
        <div className="p-5 space-y-4">
          <div className="w-12 h-12 bg-red-600/10 border border-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto">
            <Trash2 size={20} />
          </div>

          <div className="space-y-2 text-center">
            <h3 className="text-sm font-bold text-zinc-100">
              Delete {count} Songs?
            </h3>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Are you sure you want to delete <strong className="text-zinc-200">{count} songs</strong>? Deleting them will move them to the Trash Bin where they can be restored or permanently emptied.
            </p>
          </div>

          <div className="p-3 bg-[#0d0d0d] border border-zinc-850 rounded text-left space-y-1.5">
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
              The following data will be removed:
            </p>
            <ul className="space-y-1 text-zinc-500 text-[10px] list-disc pl-4">
              <li>Structured song data</li>
              <li>Original PDFs</li>
              <li>Search index</li>
              <li>Cached files</li>
              <li>Metadata</li>
            </ul>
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
            Delete {count} Songs
          </button>
        </div>

      </div>
    </div>
  );
}
