/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  CheckCircle2, AlertTriangle, XCircle, ChevronDown, ChevronRight, 
  Settings2, Activity, ShieldAlert, Cpu, Hash, FileText 
} from "lucide-react";
import { PipelineResult, PipelineStageLog } from "../lib/documentAnalysisPipeline";

interface PipelineAuditLogProps {
  pipeline: PipelineResult | null;
}

export default function PipelineAuditLog({ pipeline }: PipelineAuditLogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [expandedStage, setExpandedStage] = useState<number | null>(null);

  if (!pipeline) {
    return (
      <div className="p-3.5 bg-zinc-950/20 border border-[#222222] rounded text-center text-xs text-zinc-500 font-sans">
        <Activity size={16} className="mx-auto mb-1.5 text-zinc-600 animate-pulse" />
        No active PDF analysis pipeline metadata loaded for this song.
      </div>
    );
  }

  const warningsCount = pipeline.stagesCompleted.filter(s => s.status === "warning").length;
  const errorsCount = pipeline.stagesCompleted.filter(s => s.status === "error").length;

  return (
    <div className="border border-[#222222] rounded bg-[#0D0D0D] overflow-hidden font-sans shadow-lg select-none">
      {/* Header */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 bg-[#131313] hover:bg-[#1A1A1A] flex items-center justify-between text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <Cpu size={14} className="text-orange-500 animate-pulse" />
          <div>
            <h3 className="text-xs font-extrabold text-zinc-200 uppercase tracking-wider">
              Document Analysis Pipeline
            </h3>
            <p className="text-[10px] text-zinc-500 font-bold font-mono">
              HASH ID: <span className="text-orange-400">{pipeline.documentId}</span> • STAGES: {pipeline.stagesCompleted.length}/{pipeline.totalStages}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold font-mono">
            {errorsCount > 0 ? (
              <span className="bg-red-500/10 text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                <XCircle size={10} /> {errorsCount} ERR
              </span>
            ) : warningsCount > 0 ? (
              <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded flex items-center gap-1 animate-pulse">
                <AlertTriangle size={10} /> {warningsCount} WARN
              </span>
            ) : (
              <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                <CheckCircle2 size={10} /> PARSED OK
              </span>
            )}
          </div>
          {isOpen ? <ChevronDown size={14} className="text-zinc-400" /> : <ChevronRight size={14} className="text-zinc-400" />}
        </div>
      </button>

      {/* Body List of Stages */}
      {isOpen && (
        <div className="border-t border-[#1C1C1C] max-h-[350px] overflow-y-auto divide-y divide-[#181818] scrollbar-thin bg-[#0A0A0A]">
          {/* Doc Metadata Row */}
          <div className="px-4 py-2 bg-orange-950/5 flex items-center justify-between text-[10px] text-zinc-400 font-mono border-b border-[#1C1C1C]">
            <span className="flex items-center gap-1">
              <FileText size={11} className="text-zinc-500" />
              Source: <strong>{pipeline.fileName}</strong>
            </span>
            <span className="bg-[#1C1C1C] px-1.5 py-0.5 rounded text-zinc-500 font-bold uppercase">
              {pipeline.isScanned ? "Scanned OCR" : "Native text"}
            </span>
          </div>

          {pipeline.stagesCompleted.map((stage) => {
            const isStageExpanded = expandedStage === stage.stage;
            
            return (
              <div key={stage.stage} className="transition-colors hover:bg-[#111111]/40">
                <button
                  onClick={() => setExpandedStage(isStageExpanded ? null : stage.stage)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold font-mono text-zinc-600 w-4 text-right">
                      {stage.stage}
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-zinc-300">
                        {stage.name}
                      </h4>
                      <p className="text-[10px] text-zinc-500 truncate max-w-[280px]">
                        {stage.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {stage.confidence !== undefined && (
                      <span className="text-[9px] font-bold font-mono text-zinc-500 bg-[#161616] px-1 py-0.5 rounded">
                        {(stage.confidence * 100).toFixed(0)}% CONF
                      </span>
                    )}
                    {stage.status === "success" ? (
                      <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                    ) : stage.status === "warning" ? (
                      <AlertTriangle size={13} className="text-amber-500 shrink-0 animate-pulse" />
                    ) : (
                      <XCircle size={13} className="text-red-500 shrink-0" />
                    )}
                  </div>
                </button>

                {/* Expanded details */}
                {isStageExpanded && (
                  <div className="px-10 pb-3 text-[11px] text-zinc-400 font-medium font-sans leading-relaxed space-y-1.5 bg-[#0D0D0D]">
                    <div className="border-l-2 border-orange-500/20 pl-2.5 space-y-1">
                      <p className="text-zinc-300">{stage.message}</p>
                      <p className="text-[9px] font-mono text-zinc-600 font-bold uppercase">
                        Timestamp: {new Date(stage.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
