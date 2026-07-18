/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { X, Copy, Check, Download, FileJson, FileText, Code } from "lucide-react";
import { Song } from "../types";
import {
  exportToChordPro,
  exportToPlainText,
  exportToMarkdown,
  exportToCustomApi
} from "../lib/export";

interface ExportDialogProps {
  song: Song;
  onClose: () => void;
}

type ExportFormat = "json" | "chordpro" | "markdown" | "txt" | "custom_api";

export default function ExportDialog({ song, onClose }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>("chordpro");
  const [content, setContent] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let result = "";
    switch (format) {
      case "json":
        result = JSON.stringify(song, null, 2);
        break;
      case "chordpro":
        result = exportToChordPro(song);
        break;
      case "markdown":
        result = exportToMarkdown(song);
        break;
      case "txt":
        result = exportToPlainText(song);
        break;
      case "custom_api":
        result = exportToCustomApi(song);
        break;
    }
    setContent(result);
  }, [format, song]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const extensions: Record<ExportFormat, string> = {
      json: "json",
      chordpro: "pro",
      markdown: "md",
      txt: "txt",
      custom_api: "json"
    };
    const mimeTypes: Record<ExportFormat, string> = {
      json: "application/json",
      chordpro: "text/plain",
      markdown: "text/markdown",
      txt: "text/plain",
      custom_api: "application/json"
    };

    const blob = new Blob([content], { type: mimeTypes[format] });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeTitle = (song.metadata.title || "untitled")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    
    a.href = url;
    a.download = `${safeTitle}_export.${extensions[format]}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs animate-in fade-in duration-200">
      <div className="bg-[#141414] border border-[#222222] rounded w-full max-w-2xl flex flex-col h-[70vh] shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#222222] bg-[#181818]">
          <div>
            <h3 className="font-bold text-sm text-zinc-100">Export Song Sheet</h3>
            <p className="text-[11px] text-zinc-500">Export the structured database model to standard music sheet formats</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded bg-[#222222] text-zinc-400 hover:text-white hover:bg-[#2d2d2d] transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-[#222222] bg-[#0E0E0E] p-1 gap-1 overflow-x-auto">
          {[
            { id: "chordpro", label: "ChordPro", icon: FileText },
            { id: "txt", label: "Plain Text", icon: FileText },
            { id: "markdown", label: "Markdown", icon: FileText },
            { id: "json", label: "JSON Model", icon: FileJson },
            { id: "custom_api", label: "Custom API", icon: Code }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setFormat(item.id as ExportFormat)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded font-bold transition-all whitespace-nowrap cursor-pointer ${
                  format === item.id
                    ? "bg-[#252525] text-orange-400 border border-[#3A3A3A]"
                    : "text-zinc-500 hover:text-zinc-300 hover:bg-[#1A1A1A]"
                }`}
              >
                <Icon size={12} />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Live Preview Area */}
        <div className="flex-1 overflow-auto p-4 bg-[#0A0A0A] text-zinc-300 font-mono text-[11px] relative group border-b border-[#222222]">
          <pre className="whitespace-pre-wrap select-all pr-12">{content}</pre>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#141414]">
          <span className="text-[11px] text-zinc-400 font-bold uppercase">
            Format: <span className="text-orange-500 font-black">{format}</span>
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1C1C1C] hover:bg-[#252525] border border-[#2D2D2D] text-zinc-300 hover:text-white rounded text-xs font-bold transition-all cursor-pointer"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              {copied ? "Copied!" : "Copy to Clipboard"}
            </button>
            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white border border-orange-700/50 rounded text-xs font-bold transition-all cursor-pointer"
            >
              <Download size={14} />
              Download File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
