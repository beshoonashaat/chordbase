/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight, AlertTriangle, Eye } from "lucide-react";
import * as pdfjs from "pdfjs-dist";
import { Song, LyricLine } from "../types";

// Setup PDFjs CDN worker
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface PdfViewerProps {
  song: Song;
  activeLineId?: string | null;
  onLineClick?: (lineId: string) => void;
  isCompareMode?: boolean;
}

export default function PdfViewer({
  song,
  activeLineId,
  onLineClick,
  isCompareMode = false
}: PdfViewerProps) {
  const [pdf, setPdf] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1.0);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Reset states when song changes
  useEffect(() => {
    setPdf(null);
    setError(null);
    setCurrentPage(1);

    if (!song.pdfDataUrl) return;

    setLoading(true);
    let active = true;

    async function loadPdf() {
      try {
        let pdfSource: any = song.pdfDataUrl!;
        
        // 1. Try to fetch from IndexedDB cache first
        try {
          const { getPdfFromCache, savePdfToCache } = await import("../lib/storage");
          const cached = await getPdfFromCache(song.id);
          if (cached && active) {
            pdfSource = cached;
            console.log("PdfViewer: Loaded PDF from local IndexedDB Cache", song.id);
          } else if (song.pdfDataUrl.startsWith("http")) {
            // Download and cache original PDF for offline fallback
            fetch(song.pdfDataUrl)
              .then(res => res.blob())
              .then(blob => {
                const reader = new FileReader();
                reader.onloadend = () => {
                  if (reader.result && typeof reader.result === "string") {
                    savePdfToCache(song.id, reader.result);
                    console.log("PdfViewer: Cached downloaded PDF into IndexedDB for offline usage");
                  }
                };
                reader.readAsDataURL(blob);
              })
              .catch(err => console.warn("PdfViewer: Failed to cache remote PDF background fetch", err));
          } else if (song.pdfDataUrl.startsWith("data:application/pdf;base64,")) {
            savePdfToCache(song.id, song.pdfDataUrl);
          }
        } catch (cacheErr) {
          console.warn("PdfViewer: Cache loading exception:", cacheErr);
        }

        // 2. Load the PDF document
        const loadingTask = pdfjs.getDocument({ url: pdfSource });
        const loadedPdf = await loadingTask.promise;
        if (!active) return;
        setPdf(loadedPdf);
        setNumPages(loadedPdf.numPages);
        setLoading(false);
      } catch (err: any) {
        console.error("Failed to load PDF:", err);
        if (active) {
          setError(err.message || "Failed to parse PDF document.");
          setLoading(false);
        }
      }
    }

    loadPdf();

    return () => {
      active = false;
    };
  }, [song.pdfDataUrl]);

  // Synchronize: Scroll PDF page to focused line position
  useEffect(() => {
    if (!activeLineId || !song.sections) return;

    // Find the line's coordinates
    let targetLine: LyricLine | null = null;
    for (const sec of song.sections) {
      const found = sec.lines.find(l => l.id === activeLineId);
      if (found && found.pageIndex !== undefined && found.y !== undefined) {
        targetLine = found;
        break;
      }
    }

    if (targetLine && targetLine.pageIndex !== undefined) {
      const pageNum = targetLine.pageIndex + 1;
      setCurrentPage(pageNum);

      // Scroll to the page element
      const pageEl = pageRefs.current[pageNum];
      const scrollContainer = containerRef.current;
      if (pageEl && scrollContainer && targetLine.y !== undefined) {
        // Calculate the absolute position within the container
        const pageTop = pageEl.offsetTop;
        const pageHeight = pageEl.clientHeight;
        const lineOffsetTop = (targetLine.y / 100) * pageHeight;
        
        scrollContainer.scrollTo({
          top: pageTop + lineOffsetTop - scrollContainer.clientHeight / 3,
          behavior: "smooth"
        });
      }
    }
  }, [activeLineId, song]);

  // Zoom handlers
  const handleZoomIn = () => setScale(prev => Math.min(2.5, prev + 0.15));
  const handleZoomOut = () => setScale(prev => Math.max(0.5, prev - 0.15));

  // Extract all lines in flat sequence for rendering layout coordinate highlights
  const allSongLines = React.useMemo(() => {
    const list: (LyricLine & { sectionId: string })[] = [];
    song.sections.forEach(sec => {
      sec.lines.forEach(line => {
        list.push({ ...line, sectionId: sec.id });
      });
    });
    return list;
  }, [song]);

  if (!song.pdfDataUrl) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6 bg-[#111111] border border-dashed border-[#222222] rounded m-3">
        <div className="p-2.5 bg-[#1C1C1C] rounded-full mb-2 text-zinc-500">
          <Eye size={20} />
        </div>
        <h3 className="font-bold text-xs text-zinc-200">No original PDF loaded</h3>
        <p className="text-zinc-500 text-[11px] mt-1 max-w-sm">
          There is no PDF source file linked as a reference for this sheet. Import a PDF file via the sidebar to enable Compare Mode and PDF synchronization.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-12 bg-[#0A0A0A]">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500"></div>
        <p className="text-[11px] text-zinc-500 mt-3 font-bold uppercase tracking-wider">Rendering PDF pages...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center bg-red-950/20 text-red-400 border border-red-900/30 m-3 rounded">
        <AlertTriangle className="mb-1.5" size={24} />
        <p className="font-bold text-xs">Failed to open reference PDF</p>
        <p className="text-[11px] mt-1 max-w-md opacity-85">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] overflow-hidden relative">
      
      {/* Controls Bar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#222222] bg-[#141414] z-10 select-none">
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-bold text-zinc-400 bg-[#0B0B0B] border border-[#222222] px-2 py-0.5 rounded">
            Page {currentPage} of {numPages}
          </span>
          <button
            onClick={() => {
              const prev = Math.max(1, currentPage - 1);
              setCurrentPage(prev);
              pageRefs.current[prev]?.scrollIntoView({ behavior: "smooth" });
            }}
            disabled={currentPage <= 1}
            className="p-1 rounded hover:bg-[#1C1C1C] text-zinc-400 hover:text-white disabled:opacity-20 cursor-pointer"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={() => {
              const next = Math.min(numPages, currentPage + 1);
              setCurrentPage(next);
              pageRefs.current[next]?.scrollIntoView({ behavior: "smooth" });
            }}
            disabled={currentPage >= numPages}
            className="p-1 rounded hover:bg-[#1C1C1C] text-zinc-400 hover:text-white disabled:opacity-20 cursor-pointer"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        {/* Zoom */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleZoomOut}
            disabled={scale <= 0.5}
            className="p-1 rounded hover:bg-[#1C1C1C] text-zinc-400 hover:text-white disabled:opacity-20 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-[10px] font-bold font-mono w-10 text-center text-orange-400">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={handleZoomIn}
            disabled={scale >= 2.5}
            className="p-1 rounded hover:bg-[#1C1C1C] text-zinc-400 hover:text-white disabled:opacity-20 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      {/* Pages Container */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-3 space-y-3 focus:outline-none scrollbar-thin flex flex-col items-center bg-[#0F0F0F]"
      >
        {Array.from({ length: numPages }, (_, index) => {
          const pageNum = index + 1;
          return (
            <PdfPageRenderer
              key={pageNum}
              pdf={pdf}
              pageNumber={pageNum}
              scale={scale}
              containerRef={(el) => { pageRefs.current[pageNum] = el; }}
              lines={allSongLines.filter(l => l.pageIndex === index)}
              activeLineId={activeLineId}
              onLineClick={onLineClick}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * Individual Page Render Element
 */
interface PdfPageRendererProps {
  key?: React.Key;
  pdf: any;
  pageNumber: number;
  scale: number;
  containerRef: (el: HTMLDivElement | null) => void;
  lines: (LyricLine & { sectionId: string })[];
  activeLineId?: string | null;
  onLineClick?: (lineId: string) => void;
}

function PdfPageRenderer({
  pdf,
  pageNumber,
  scale,
  containerRef,
  lines,
  activeLineId,
  onLineClick
}: PdfPageRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [pageRendered, setPageRendered] = useState(false);

  useEffect(() => {
    let active = true;
    
    async function renderPage() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (!active) return;
        
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        setDimensions({ width: viewport.width, height: viewport.height });

        const renderContext = {
          canvasContext: context,
          viewport: viewport
        };
        
        await page.render(renderContext).promise;
        if (active) {
          setPageRendered(true);
        }
      } catch (err) {
        console.error("Page render error:", err);
      }
    }

    renderPage();

    return () => {
      active = false;
    };
  }, [pdf, pageNumber, scale]);

  return (
    <div
      ref={containerRef}
      className="relative shadow bg-zinc-900 border border-[#222222] transition-all select-none"
      style={{ width: dimensions.width || "auto", height: dimensions.height || "auto" }}
    >
      <canvas ref={canvasRef} className="block opacity-90 invert dark:invert-0" />
      
      {/* Absolute clickable/highlight overlay map */}
      {pageRendered && dimensions.width > 0 && (
        <div className="absolute inset-0 z-5 pointer-events-none">
          {lines.map((line) => {
            // y is a vertical percentage offset
            if (line.y === undefined) return null;
            const isHighlighted = activeLineId === line.id;
            
            return (
              <button
                key={line.id}
                onClick={() => onLineClick?.(line.id)}
                className={`absolute left-0 w-full hover:bg-orange-500/10 pointer-events-auto cursor-pointer transition-all ${
                  isHighlighted ? "bg-orange-600/15 border-y border-orange-500/35" : ""
                }`}
                style={{
                  top: `${line.y}%`,
                  height: "4%", // estimate standard row line height (roughly 4% of total height)
                  transform: "translateY(-50%)"
                }}
                title={line.lyrics || "Click to jump to line"}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
