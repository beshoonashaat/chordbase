/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from "react";
import { 
  X, Loader, AlertCircle, CheckCircle2, XCircle, AlertTriangle, 
  Trash2, Search, FileText, Check, Ban, ShieldAlert, Layers
} from "lucide-react";
import { Song } from "../types";

export type ImportStatus = 
  | 'pending' 
  | 'extracting' 
  | 'parsing' 
  | 'success' 
  | 'failed' 
  | 'duplicate_checking' 
  | 'duplicate_detected' 
  | 'cancelled';

export interface ImportQueueItem {
  id: string;
  file: File;
  fileName: string;
  status: ImportStatus;
  progress: number;
  error?: string;
  parsedSong?: Song;
  abortController?: AbortController;
  log?: string;
}

interface ImportQueueModalProps {
  queue: ImportQueueItem[];
  isOpen: boolean;
  onClose: () => void;
  onCancelItem: (id: string) => void;
  onCancelAll: () => void;
  onClearFinished: () => void;
  onImportAnyway: (id: string, song: Song) => void;
  onSkipDuplicate: (id: string) => void;
  onImportAllDuplicates: () => void;
  autoAllowDuplicates: boolean;
  onChangeAutoAllowDuplicates: (value: boolean) => void;
}

type FilterTab = "all" | "active" | "success" | "failed" | "duplicates";

export default function ImportQueueModal({
  queue,
  isOpen,
  onClose,
  onCancelItem,
  onCancelAll,
  onClearFinished,
  onImportAnyway,
  onSkipDuplicate,
  onImportAllDuplicates,
  autoAllowDuplicates,
  onChangeAutoAllowDuplicates
}: ImportQueueModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  // Calculate statistics
  const stats = useMemo(() => {
    const total = queue.length;
    const pending = queue.filter(item => item.status === "pending").length;
    const active = queue.filter(item => 
      item.status === "extracting" || item.status === "parsing" || item.status === "duplicate_checking"
    ).length;
    const success = queue.filter(item => item.status === "success").length;
    const failed = queue.filter(item => item.status === "failed").length;
    const duplicates = queue.filter(item => item.status === "duplicate_detected").length;
    const cancelled = queue.filter(item => item.status === "cancelled").length;

    // Overall progress of non-pending, non-cancelled items
    const finishedAndActive = queue.filter(item => item.status !== "pending" && item.status !== "cancelled");
    const totalProgress = finishedAndActive.reduce((sum, item) => sum + item.progress, 0);
    const overallProgress = finishedAndActive.length > 0 ? Math.round(totalProgress / finishedAndActive.length) : 0;

    return { total, pending, active, success, failed, duplicates, cancelled, overallProgress };
  }, [queue]);

  // Filter items
  const filteredItems = useMemo(() => {
    return queue.filter(item => {
      // Tab filter
      if (activeTab === "active" && !(item.status === "pending" || item.status === "extracting" || item.status === "parsing" || item.status === "duplicate_checking")) {
        return false;
      }
      if (activeTab === "success" && item.status !== "success") {
        return false;
      }
      if (activeTab === "failed" && item.status !== "failed" && item.status !== "cancelled") {
        return false;
      }
      if (activeTab === "duplicates" && item.status !== "duplicate_detected") {
        return false;
      }

      // Search filter
      if (searchQuery.trim() !== "") {
        return item.fileName.toLowerCase().includes(searchQuery.toLowerCase());
      }

      return true;
    });
  }, [queue, activeTab, searchQuery]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-zinc-800 rounded-lg w-full max-w-3xl flex flex-col h-[80vh] shadow-2xl overflow-hidden text-zinc-300">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 bg-[#181818]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-orange-600/10 border border-orange-500/20 rounded-md text-orange-500">
              <Layers size={16} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-zinc-100 flex items-center gap-2">
                Batch PDF Import Dashboard
                <span className="text-[10px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded font-mono font-bold">
                  {stats.total} files
                </span>
              </h3>
              <p className="text-[11px] text-zinc-500">Asynchronously process multiple PDF music sheets using visual OCR and selectable text models</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800 transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Global Progress Bar Section */}
        {queue.some(item => item.status !== 'success' && item.status !== 'failed' && item.status !== 'cancelled') && (
          <div className="px-5 py-3.5 bg-zinc-950/40 border-b border-zinc-850">
            <div className="flex justify-between items-center mb-1.5 font-bold text-[10px] uppercase tracking-wider text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Loader size={10} className="animate-spin text-orange-500" />
                Processing Batch Queue...
              </span>
              <span>{stats.overallProgress}% Complete</span>
            </div>
            <div className="w-full bg-zinc-900 rounded-full h-2 overflow-hidden border border-zinc-800">
              <div 
                className="bg-gradient-to-r from-orange-500 to-orange-600 h-full transition-all duration-300"
                style={{ width: `${stats.overallProgress}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-zinc-500 mt-1.5 font-mono">
              <span>Pending: {stats.pending} | Active: {stats.active}</span>
              <span>Success: {stats.success} | Failures/Skips: {stats.failed + stats.cancelled}</span>
            </div>
          </div>
        )}

        {/* Preferences and Controls Panel */}
        <div className="px-5 py-3 border-b border-zinc-850 bg-[#161616]/60 flex flex-wrap items-center justify-between gap-3">
          {/* Duplicate protection preference toggle */}
          <label className="flex items-center gap-2.5 cursor-pointer group text-zinc-400 hover:text-zinc-200">
            <input 
              type="checkbox"
              checked={autoAllowDuplicates}
              onChange={(e) => onChangeAutoAllowDuplicates(e.target.checked)}
              className="accent-orange-500 rounded border-zinc-800 text-orange-600 bg-zinc-900 focus:ring-0 focus:ring-offset-0"
            />
            <div className="space-y-0.5">
              <span className="font-bold text-[11px]">Auto-allow duplicate songs</span>
              <p className="text-[9px] text-zinc-500">Allow duplicate title/artist imports without confirmation prompting</p>
            </div>
          </label>

          {/* Quick Bulk actions */}
          <div className="flex gap-2">
            {stats.duplicates > 0 && (
              <button
                onClick={onImportAllDuplicates}
                className="px-2.5 py-1 text-[10px] font-bold bg-orange-600 hover:bg-orange-700 text-white rounded transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Check size={11} /> Allow All Duplicates ({stats.duplicates})
              </button>
            )}
            {stats.active + stats.pending > 0 && (
              <button
                onClick={onCancelAll}
                className="px-2.5 py-1 text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-red-400 hover:text-red-300 rounded transition-colors flex items-center gap-1 cursor-pointer"
                title="Abort all ongoing and pending parsing tasks"
              >
                <Ban size={11} /> Cancel Remaining
              </button>
            )}
            {(stats.success > 0 || stats.failed > 0 || stats.cancelled > 0) && (
              <button
                onClick={onClearFinished}
                className="px-2.5 py-1 text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-300 rounded transition-colors flex items-center gap-1 cursor-pointer"
                title="Clear finished and cancelled logs from display"
              >
                <Trash2 size={11} /> Clear Finished
              </button>
            )}
          </div>
        </div>

        {/* Filters and Search Bar Row */}
        <div className="px-5 py-2.5 border-b border-zinc-850 bg-zinc-950/20 flex flex-wrap items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex bg-[#0E0E0E] p-0.5 rounded border border-zinc-800">
            {[
              { id: "all", label: "All", count: stats.total },
              { id: "active", label: "Processing", count: stats.active + stats.pending },
              { id: "success", label: "Success", count: stats.success },
              { id: "failed", label: "Failures", count: stats.failed + stats.cancelled },
              { id: "duplicates", label: "Duplicates", count: stats.duplicates }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as FilterTab)}
                className={`px-3 py-1 text-[10px] font-bold rounded transition-colors flex items-center gap-1 cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#252525] text-orange-400 border border-zinc-850"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {tab.label}
                <span className={`text-[9px] px-1 rounded-full ${
                  activeTab === tab.id ? "bg-orange-500/20 text-orange-400" : "bg-zinc-900 text-zinc-600"
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search box inside queue list */}
          <div className="relative w-full max-w-xs">
            <Search size={12} className="absolute left-2 top-2.5 text-zinc-600" />
            <input
              type="text"
              placeholder="Search file name..."
              className="w-full bg-[#0E0E0E] text-zinc-300 border border-zinc-800 pl-7 pr-3 py-1.5 rounded-md focus:outline-none focus:border-orange-500/50 text-[10px] placeholder-zinc-600"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Queue Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-[#0C0C0C]">
          {filteredItems.length === 0 ? (
            <div className="text-center py-16 px-4 border border-dashed border-zinc-850 rounded-lg max-w-sm mx-auto my-6">
              <FileText size={28} className="mx-auto text-zinc-700 mb-3" />
              <p className="text-zinc-400 font-bold text-xs">No files match filters</p>
              <p className="text-zinc-600 text-[10px] mt-1.5">Change tabs, refine search, or drag-and-drop new PDF files to start.</p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isProcessing = item.status === "extracting" || item.status === "parsing" || item.status === "duplicate_checking";
              
              return (
                <div 
                  key={item.id}
                  className={`p-3.5 rounded-lg border bg-[#111111] transition-all flex flex-col md:flex-row md:items-center justify-between gap-3.5 relative ${
                    item.status === 'success' 
                      ? 'border-emerald-950/40 bg-emerald-950/[0.04]' 
                      : item.status === 'failed' 
                        ? 'border-red-950/40 bg-red-950/[0.04]' 
                        : item.status === 'cancelled'
                          ? 'border-zinc-850 bg-zinc-900/10'
                          : item.status === 'duplicate_detected'
                            ? 'border-amber-950/50 bg-amber-950/[0.05]'
                            : 'border-zinc-850 hover:border-zinc-800'
                  }`}
                >
                  {/* File Metadata */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className={`p-2 rounded mt-0.5 shrink-0 ${
                      item.status === 'success' ? 'bg-emerald-500/10 text-emerald-400' :
                      item.status === 'failed' ? 'bg-red-500/10 text-red-400' :
                      item.status === 'cancelled' ? 'bg-zinc-800 text-zinc-500' :
                      item.status === 'duplicate_detected' ? 'bg-amber-500/10 text-amber-400 animate-pulse' :
                      'bg-orange-500/10 text-orange-400'
                    }`}>
                      <FileText size={16} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-zinc-200 truncate block text-[11px] max-w-sm" title={item.fileName}>
                          {item.fileName}
                        </span>
                        {/* Progress percentage label */}
                        <span className="font-mono text-[10px] text-zinc-500 shrink-0 font-bold">
                          ({item.progress}%)
                        </span>
                      </div>

                      {/* Status / Log text */}
                      <p className="text-[10px] text-zinc-500 flex items-center gap-1.5 font-mono font-medium">
                        {isProcessing && <Loader size={9} className="animate-spin text-orange-500" />}
                        {item.status === 'success' && <CheckCircle2 size={10} className="text-emerald-400" />}
                        {item.status === 'failed' && <XCircle size={10} className="text-red-400" />}
                        {item.status === 'cancelled' && <XCircle size={10} className="text-zinc-600" />}
                        {item.status === 'duplicate_detected' && <AlertTriangle size={10} className="text-amber-400" />}
                        
                        <span className={
                          item.status === 'success' ? 'text-emerald-400/80 font-bold' :
                          item.status === 'failed' ? 'text-red-400/80' :
                          item.status === 'cancelled' ? 'text-zinc-500' :
                          item.status === 'duplicate_detected' ? 'text-amber-400 font-bold' :
                          'text-zinc-400'
                        }>
                          {item.log || "Queued"}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Inline interactive state progress bar */}
                  {isProcessing && (
                    <div className="w-full md:w-28 bg-zinc-900 rounded-full h-1 overflow-hidden border border-zinc-850 self-center shrink-0">
                      <div 
                        className="bg-orange-500 h-full transition-all duration-300"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}

                  {/* Context Actions per file */}
                  <div className="flex items-center gap-2 shrink-0 md:justify-end self-center">
                    
                    {/* Duplicate prompts */}
                    {item.status === "duplicate_detected" && item.parsedSong && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onImportAnyway(item.id, item.parsedSong!)}
                          className="px-2 py-1 rounded bg-orange-600/20 text-orange-400 hover:bg-orange-600 hover:text-white font-bold transition-all border border-orange-500/30 cursor-pointer text-[10px]"
                        >
                          Import Anyway
                        </button>
                        <button
                          onClick={() => onSkipDuplicate(item.id)}
                          className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-850 transition-all cursor-pointer text-[10px]"
                        >
                          Skip / Skip File
                        </button>
                      </div>
                    )}

                    {/* Pending/Processing Cancellations */}
                    {(item.status === "pending" || isProcessing) && (
                      <button
                        onClick={() => onCancelItem(item.id)}
                        className="px-2 py-1 rounded bg-zinc-900 hover:bg-red-950/20 text-zinc-500 hover:text-red-400 border border-zinc-850 transition-colors flex items-center gap-1 cursor-pointer text-[10px]"
                        title="Cancel this file upload"
                      >
                        <Ban size={10} /> Cancel
                      </button>
                    )}

                    {/* Success Tag */}
                    {item.status === "success" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-1 select-none">
                        <Check size={11} /> Success
                      </span>
                    )}

                    {/* Failed Alert Tag */}
                    {item.status === "failed" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold text-red-400 bg-red-500/10 border border-red-500/20 flex items-center gap-1 select-none" title={item.error}>
                        Failed
                      </span>
                    )}

                    {/* Cancelled Alert Tag */}
                    {item.status === "cancelled" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold text-zinc-500 bg-zinc-900 border border-zinc-800 flex items-center gap-1 select-none">
                        Cancelled
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-800 bg-[#181818] flex items-center justify-between">
          <div className="text-[10px] text-zinc-500 flex items-center gap-1.5 font-sans">
            <ShieldAlert size={12} className="text-zinc-600" />
            Remaining items continue processing automatically.
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded text-xs font-semibold shadow transition-colors cursor-pointer"
          >
            Close Dashboard
          </button>
        </div>

      </div>
    </div>
  );
}
