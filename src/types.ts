/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ChordAnchor {
  symbol: string;
  position: number; // 0-indexed character position in the lyric line
  confidence?: number; // STAGE 11 & 13: Chord detection and mapping confidence (0-1)
  flagged?: boolean; // STAGE 17: Highlighted for manual review
}

export interface LyricLine {
  id: string; // unique identifier for synchronization and keying
  lyrics: string;
  anchors: ChordAnchor[];
  y?: number; // Y position in original PDF page coordinates
  pageIndex?: number; // Page index in the PDF (0-indexed)
  confidence?: number; // STAGE 17: OCR or line-level confidence
  flagged?: boolean; // STAGE 17: Highlighted for manual review
  reason?: string; // Reason for low confidence or formatting anomaly
}

export type SectionType = 
  | 'intro'
  | 'verse'
  | 'chorus'
  | 'bridge'
  | 'outro'
  | 'instrumental'
  | 'repeat'
  | 'other';

export interface SongSection {
  id: string;
  type: SectionType;
  label: string; // Human-readable section name, e.g., "Chorus 1"
  lines: LyricLine[];
}

export interface SongMetadata {
  title: string;
  artist: string;
  composer?: string;
  originalKey?: string;
  tempo?: string;
  timeSignature?: string;
  capo?: string;
  comments?: string;
  parsedTitleFromPdf?: string; // Cache internal PDF metadata title if different from filename
}

export type UserRole = "super_admin" | "musician";

export interface UserProfile {
  id: string;
  auth_user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  disabled: boolean;
  needs_password_change: boolean;
  created_at: string;
  updated_at: string;
}

export interface Song {
  id: string;
  metadata: SongMetadata;
  sections: SongSection[];
  pdfDataUrl?: string; // base64 or stored object URL of the original PDF
  pdfFileName?: string;
  createdAt: string;
  pipeline?: any; // STAGE 1-17 audit logs and analysis metadata
  isPersonal?: boolean;
  ownerId?: string;
  inTrash?: boolean;
}

export interface DBPlaylist {
  id: string;
  user_id: string;
  title: string;
  song_ids: string[];
  created_at: string;
}

export interface DBActivityLog {
  id: string;
  admin_email: string;
  action: string;
  song_id: string;
  song_title: string;
  created_at: string;
}

export interface ParsedLayoutBlock {
  pageIndex: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  dir: 'ltr' | 'rtl';
}

export interface ParseResult {
  song: Song;
  layoutBlocks: ParsedLayoutBlock[];
  isScanned: boolean;
}
