/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as pdfjs from "pdfjs-dist";
import { ParsedLayoutBlock } from "../types";

// Load worker from CDN so it compiles cleanly without Vite bundler conflicts
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

/**
 * Extracts selectable text blocks with normalized coordinates from a PDF file
 */
export async function extractPdfLayoutBlocks(
  arrayBuffer: ArrayBuffer
): Promise<{ blocks: ParsedLayoutBlock[]; isScanned: boolean; pageCount: number }> {
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const blocks: ParsedLayoutBlock[] = [];
  let totalCharacters = 0;

  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1.0 });
    const pageWidth = viewport.width;
    const pageHeight = viewport.height;

    const textContent = await page.getTextContent();
    
    for (const item of textContent.items as any[]) {
      if (!item.str || !item.str.trim()) continue;

      const tx = item.transform; // [scaleX, skewY, skewX, scaleY, x, y]
      const rawX = tx[4];
      const rawY = tx[5];
      
      // Calculate layout coordinates from top-left
      const xPercent = (rawX / pageWidth) * 100;
      const yPercent = ((pageHeight - rawY) / pageHeight) * 100;
      const widthPercent = (item.width / pageWidth) * 100;
      const heightPercent = (item.height / pageHeight) * 100;

      totalCharacters += item.str.length;

      blocks.push({
        pageIndex: i - 1,
        text: item.str,
        // Store as actual page percentages
        x: Math.round(xPercent * 10) / 10,
        y: Math.round(yPercent * 10) / 10,
        width: Math.round(widthPercent * 10) / 10,
        height: Math.round(heightPercent * 10) / 10,
        fontSize: Math.round(item.height * 10) / 10 || 10,
        fontFamily: item.fontName || "sans-serif",
        dir: item.dir === "rtl" ? "rtl" : "ltr"
      });
    }
  }

  // If a document has very few selectable characters, consider it scanned (needs OCR)
  const isScanned = totalCharacters < 50;

  return {
    blocks,
    isScanned,
    pageCount
  };
}
