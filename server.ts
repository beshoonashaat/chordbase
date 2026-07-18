/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

import { DocumentAnalysisPipeline } from "./src/lib/documentAnalysisPipeline";
import { parsePdfDeterministically } from "./src/lib/deterministicParser";

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

// Increase limits to handle large PDF base64 uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Lazy-loaded Gemini Client
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined. Please add your Gemini API Key in the Secrets panel in AI Studio.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Structured JSON Schema for Song Output
const songSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "Title of the song" },
    artist: { type: Type.STRING, description: "Artist or band name" },
    composer: { type: Type.STRING, description: "Composer of the song (optional)" },
    originalKey: { type: Type.STRING, description: "Original musical key, e.g., C, Am, G#m, F#" },
    tempo: { type: Type.STRING, description: "Tempo / BPM, e.g., 120, 85" },
    timeSignature: { type: Type.STRING, description: "Time signature, e.g., 4/4, 3/4, 6/8" },
    capo: { type: Type.STRING, description: "Capo fret number, e.g., 0, 2" },
    comments: { type: Type.STRING, description: "General comments or capo notes" },
    isScanned: { type: Type.BOOLEAN, description: "True if the parsed document was scanned/image-only" },
    sections: {
      type: Type.ARRAY,
      description: "List of sections (Intro, Verse, Chorus, etc.)",
      items: {
        type: Type.OBJECT,
        properties: {
          type: { 
            type: Type.STRING, 
            description: "Section type: 'intro', 'verse', 'chorus', 'bridge', 'outro', 'instrumental', 'repeat', or 'other'"
          },
          label: { type: Type.STRING, description: "Human-readable label, e.g., 'Verse 1', 'Chorus 2', 'Bridge'" },
          lines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lyrics: { type: Type.STRING, description: "The lyrics string for this line. If chords-only, make this empty \"\"" },
                anchors: {
                  type: Type.ARRAY,
                  description: "Chord symbols anchored to specific character offsets in the lyrics line",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      symbol: { type: Type.STRING, description: "Chord symbol, e.g., C, G/B, Am7" },
                      position: { type: Type.INTEGER, description: "0-indexed character index inside the lyrics string where this chord aligns. If lyrics is empty, use sequential positions like 0, 4, 8..." }
                    },
                    required: ["symbol", "position"]
                  }
                },
                y: { type: Type.NUMBER, description: "Y position coordinates of this line on the original PDF page" },
                pageIndex: { type: Type.INTEGER, description: "0-indexed page number of this line in the PDF" }
              },
              required: ["lyrics", "anchors"]
            }
          }
        },
        required: ["type", "label", "lines"]
      }
    }
  },
  required: ["title", "artist", "sections", "isScanned"]
};

// API Endpoint 1: Parse layout blocks from client-side pdfjs-dist (Text-Selectable PDFs)
app.post("/api/parse-layout", async (req, res) => {
  try {
    const { blocks } = req.body;
    if (!blocks || !Array.isArray(blocks)) {
      res.status(400).json({ error: "Missing or invalid blocks array" });
      return;
    }

    // 100% Deterministic and Mathematical Layout Construction (NO LLM CALLS!)
    const result = parsePdfDeterministically(blocks, "SelectableTextDocument");

    // Construct Song object for pipeline validation
    const tempSong = {
      id: result.id,
      metadata: result.metadata,
      sections: result.sections,
      pdfDataUrl: "",
      pdfFileName: "Native PDF",
      createdAt: result.createdAt
    };

    const pipeline = new DocumentAnalysisPipeline();
    const pipelineResult = pipeline.run(tempSong as any, false, blocks, "SelectableTextDocument");

    res.json({
      ...result,
      pipeline: pipelineResult
    });
  } catch (error: any) {
    console.error("Error in /api/parse-layout:", error);
    res.status(500).json({ error: error.message || "Failed to parse layout" });
  }
});

// API Endpoint 2: Multimodal PDF binary parse (Scanned / Image-based PDFs)
app.post("/api/parse-pdf", async (req, res) => {
  try {
    const { pdfBase64 } = req.body;
    if (!pdfBase64) {
      res.status(400).json({ error: "Missing pdfBase64 string" });
      return;
    }

    // AI model parsing is strictly prohibited for raw PDF/visual documents to maintain absolute determinism and security.
    // Instead, we construct a blank song model deterministically with a pipeline notice alerting the user.
    const result = {
      id: `song_scanned_${Math.random().toString(36).substring(2, 9)}`,
      metadata: {
        title: "Scanned PDF Chord Sheet",
        artist: "Manual Editor",
        originalKey: "C",
        tempo: "120",
        timeSignature: "4/4",
        capo: "0",
        comments: "OCR fallback warning activated."
      },
      sections: [
        {
          id: "sec_1",
          type: "verse" as any,
          label: "Verse 1",
          lines: [
            {
              id: "line_1",
              lyrics: "Scanned document detected. Digital text layer is empty.",
              anchors: [],
              y: 50,
              pageIndex: 0
            },
            {
              id: "line_2",
              lyrics: "Please use our digital chord sheet builder or upload a selectable-text PDF.",
              anchors: [],
              y: 100,
              pageIndex: 0
            }
          ]
        }
      ],
      createdAt: new Date().toISOString()
    };

    const pipeline = new DocumentAnalysisPipeline();
    const pipelineResult = pipeline.run(result as any, true, [], "ScannedDocument");

    // Add explicit pipeline warning to indicate OCR fallback behavior
    pipelineResult.stagesCompleted.push({
      stage: 6,
      name: "OCR Fallback",
      status: "warning",
      message: "Scanned document detected. AI-based visual OCR has been disabled for safety and security. Parsing empty text layer returned 0 blocks.",
      timestamp: new Date().toISOString(),
      confidence: 0.1
    });

    res.json({
      ...result,
      pipeline: pipelineResult
    });
  } catch (error: any) {
    console.error("Error in /api/parse-pdf:", error);
    res.status(500).json({ error: error.message || "Failed to parse PDF binary" });
  }
});

// Vite server integrations
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
