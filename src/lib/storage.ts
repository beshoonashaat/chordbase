/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Song, SongSection } from "../types";
import { generateId } from "./songHelpers";

const STORAGE_KEY = "chord_parser_songs";

const SAMPLE_SONGS: Song[] = [
  {
    id: "sample-amazing-grace",
    metadata: {
      title: "Amazing Grace",
      artist: "John Newton",
      originalKey: "G",
      tempo: "80",
      timeSignature: "3/4",
      capo: "0",
      comments: "Classic Christian Hymn"
    },
    sections: [
      {
        id: "ag-sec-1",
        type: "verse",
        label: "Verse 1",
        lines: [
          {
            id: "ag-l-1",
            lyrics: "Amazing grace, how sweet the sound,",
            anchors: [
              { symbol: "G", position: 0 },
              { symbol: "C", position: 15 },
              { symbol: "G", position: 20 }
            ],
            pageIndex: 0,
            y: 120
          },
          {
            id: "ag-l-2",
            lyrics: "That saved a wretch like me.",
            anchors: [
              { symbol: "G", position: 0 },
              { symbol: "D7", position: 12 }
            ],
            pageIndex: 0,
            y: 150
          },
          {
            id: "ag-l-3",
            lyrics: "I once was lost, but now am found,",
            anchors: [
              { symbol: "G", position: 0 },
              { symbol: "G7", position: 12 },
              { symbol: "C", position: 16 },
              { symbol: "G", position: 20 }
            ],
            pageIndex: 0,
            y: 180
          },
          {
            id: "ag-l-4",
            lyrics: "Was blind, but now I see.",
            anchors: [
              { symbol: "Em", position: 0 },
              { symbol: "D7", position: 11 },
              { symbol: "G", position: 16 }
            ],
            pageIndex: 0,
            y: 210
          }
        ]
      },
      {
        id: "ag-sec-2",
        type: "chorus",
        label: "Chorus",
        lines: [
          {
            id: "ag-l-5",
            lyrics: "'Twas grace that taught my heart to fear,",
            anchors: [
              { symbol: "G", position: 0 },
              { symbol: "C", position: 18 },
              { symbol: "G", position: 22 }
            ],
            pageIndex: 0,
            y: 260
          },
          {
            id: "ag-l-6",
            lyrics: "And grace my fears relieved.",
            anchors: [
              { symbol: "G", position: 0 },
              { symbol: "D7", position: 15 }
            ],
            pageIndex: 0,
            y: 290
          }
        ]
      }
    ],
    createdAt: new Date().toISOString()
  },
  {
    id: "sample-arabic",
    metadata: {
      title: "زمان من قبل بدايتي",
      artist: "ترانيم عربية",
      originalKey: "C",
      tempo: "92",
      timeSignature: "4/4",
      capo: "0",
      comments: "ترنيمة عربية مشهورة للتأمل"
    },
    sections: [
      {
        id: "ar-sec-1",
        type: "intro",
        label: "مقدمة الموسيقى",
        lines: [
          {
            id: "ar-l-0",
            lyrics: "",
            anchors: [
              { symbol: "C", position: 0 },
              { symbol: "Am", position: 4 },
              { symbol: "F", position: 8 },
              { symbol: "G", position: 12 }
            ],
            pageIndex: 0,
            y: 110
          }
        ]
      },
      {
        id: "ar-sec-2",
        type: "verse",
        label: "القرار",
        lines: [
          {
            id: "ar-l-1",
            lyrics: "زمان من قبل بدايتي",
            anchors: [
              { symbol: "G", position: 0 },
              { symbol: "F", position: 10 },
              { symbol: "C", position: 15 }
            ],
            pageIndex: 0,
            y: 150
          },
          {
            id: "ar-l-2",
            lyrics: "جبلتني ورسمت طريقي في الحياة",
            anchors: [
              { symbol: "Am", position: 0 },
              { symbol: "Em", position: 8 },
              { symbol: "F", position: 14 },
              { symbol: "G", position: 22 }
            ],
            pageIndex: 0,
            y: 190
          }
        ]
      },
      {
        id: "ar-sec-3",
        type: "verse",
        label: "العدد الأول",
        lines: [
          {
            id: "ar-l-3",
            lyrics: "وعينيك شافتني وصارت ترعاني",
            anchors: [
              { symbol: "C", position: 0 },
              { symbol: "G", position: 8 },
              { symbol: "Am", position: 16 }
            ],
            pageIndex: 0,
            y: 240
          },
          {
            id: "ar-l-4",
            lyrics: "إيدك الحنونة دايماً بتسندني",
            anchors: [
              { symbol: "F", position: 0 },
              { symbol: "G", position: 12 },
              { symbol: "C", position: 20 }
            ],
            pageIndex: 0,
            y: 280
          }
        ]
      }
    ],
    createdAt: new Date().toISOString()
  }
];

// --- INDEXEDDB SETUP & OPERATIONS ---
const DB_NAME = "SongBookDB";
const DB_VERSION = 2; // Incremented for schema upgrade
const STORE_SONGS = "songs";
const STORE_TRASH = "trash";
const STORE_FAVORITES = "favorites";
const STORE_PLAYLISTS = "playlists";
const STORE_PERSONAL_SONGS = "personal_songs";
const STORE_ACTIVITY_LOGS = "activity_logs";
const STORE_PDF_CACHE = "pdf_cache";

let dbPromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof window === "undefined" || !window.indexedDB) {
        reject(new Error("IndexedDB is not supported in this environment"));
        return;
      }
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SONGS)) {
          db.createObjectStore(STORE_SONGS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_TRASH)) {
          db.createObjectStore(STORE_TRASH, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_FAVORITES)) {
          db.createObjectStore(STORE_FAVORITES, { keyPath: "id" }); // id: song_id or custom
        }
        if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
          db.createObjectStore(STORE_PLAYLISTS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_PERSONAL_SONGS)) {
          db.createObjectStore(STORE_PERSONAL_SONGS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_ACTIVITY_LOGS)) {
          db.createObjectStore(STORE_ACTIVITY_LOGS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_PDF_CACHE)) {
          db.createObjectStore(STORE_PDF_CACHE, { keyPath: "id" }); // id is song_id, value is { id, base64 }
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

// --- NEW OFFLINE RETRIEVAL & CACHING HELPERS ---

export async function getPersonalSongsFromDB(): Promise<Song[]> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PERSONAL_SONGS, "readonly");
      const store = transaction.objectStore(STORE_PERSONAL_SONGS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to load personal songs from DB:", err);
    return [];
  }
}

export async function savePersonalSongToDB(song: Song): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PERSONAL_SONGS, "readwrite");
      const store = transaction.objectStore(STORE_PERSONAL_SONGS);
      const request = store.put(song);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to save personal song to DB:", err);
  }
}

export async function deletePersonalSongFromDB(id: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PERSONAL_SONGS, "readwrite");
      const store = transaction.objectStore(STORE_PERSONAL_SONGS);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to delete personal song from DB:", err);
  }
}

export async function getPdfFromCache(songId: string): Promise<string | null> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PDF_CACHE, "readonly");
      const store = transaction.objectStore(STORE_PDF_CACHE);
      const request = store.get(songId);
      request.onsuccess = () => resolve(request.result ? request.result.base64 : null);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to retrieve cached PDF from DB:", err);
    return null;
  }
}

export async function savePdfToCache(songId: string, base64: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PDF_CACHE, "readwrite");
      const store = transaction.objectStore(STORE_PDF_CACHE);
      const request = store.put({ id: songId, base64 });
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to cache PDF inside DB:", err);
  }
}

export async function deletePdfFromCache(songId: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PDF_CACHE, "readwrite");
      const store = transaction.objectStore(STORE_PDF_CACHE);
      const request = store.delete(songId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to delete cached PDF:", err);
  }
}

export async function getPlaylistsFromDB(): Promise<any[]> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PLAYLISTS, "readonly");
      const store = transaction.objectStore(STORE_PLAYLISTS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to load playlists from DB:", err);
    return [];
  }
}

export async function savePlaylistToDB(playlist: { id: string; title: string; song_ids: string[]; created_at: string }): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PLAYLISTS, "readwrite");
      const store = transaction.objectStore(STORE_PLAYLISTS);
      const request = store.put(playlist);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to save playlist to DB:", err);
  }
}

export async function deletePlaylistFromDB(id: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_PLAYLISTS, "readwrite");
      const store = transaction.objectStore(STORE_PLAYLISTS);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to delete playlist from DB:", err);
  }
}

export async function getFavoritesFromDB(): Promise<string[]> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, "readonly");
      const store = transaction.objectStore(STORE_FAVORITES);
      const request = store.getAll();
      request.onsuccess = () => resolve((request.result || []).map((f: any) => f.song_id || f.id));
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to load favorites from DB:", err);
    return [];
  }
}

export async function saveFavoriteToDB(songId: string, isFav: boolean): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_FAVORITES, "readwrite");
      const store = transaction.objectStore(STORE_FAVORITES);
      if (isFav) {
        store.put({ id: songId, song_id: songId });
      } else {
        store.delete(songId);
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch (err) {
    console.error("Failed to save favorite to DB:", err);
  }
}

export async function getActivityLogsFromDB(): Promise<any[]> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_ACTIVITY_LOGS, "readonly");
      const store = transaction.objectStore(STORE_ACTIVITY_LOGS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to load activity logs from DB:", err);
    return [];
  }
}

export async function saveActivityLogToDB(log: any): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_ACTIVITY_LOGS, "readwrite");
      const store = transaction.objectStore(STORE_ACTIVITY_LOGS);
      const request = store.put(log);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to save activity log to DB:", err);
  }
}

export async function getSongsFromDB(): Promise<Song[]> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_SONGS, "readonly");
      const store = transaction.objectStore(STORE_SONGS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to load songs from IndexedDB:", err);
    return [];
  }
}

export async function saveSongToDB(song: Song): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_SONGS, "readwrite");
      const store = transaction.objectStore(STORE_SONGS);
      const request = store.put(song);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to save song to IndexedDB:", err);
  }
}

export async function deleteSongFromDB(id: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_SONGS, "readwrite");
      const store = transaction.objectStore(STORE_SONGS);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to delete song from IndexedDB:", err);
  }
}

export async function getTrashSongsFromDB(): Promise<Song[]> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_TRASH, "readonly");
      const store = transaction.objectStore(STORE_TRASH);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to load trash songs from IndexedDB:", err);
    return [];
  }
}

export async function saveTrashToDB(song: Song): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_TRASH, "readwrite");
      const store = transaction.objectStore(STORE_TRASH);
      const request = store.put(song);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to save trash song to IndexedDB:", err);
  }
}

export async function deleteTrashFromDB(id: string): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_TRASH, "readwrite");
      const store = transaction.objectStore(STORE_TRASH);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to delete trash song from IndexedDB:", err);
  }
}

export async function clearTrashInDB(): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_TRASH, "readwrite");
      const store = transaction.objectStore(STORE_TRASH);
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.error("Failed to clear trash in IndexedDB:", err);
  }
}

// --- HYBRID CACHE HELPERS ---

function slimSongs(songsList: Song[]): Song[] {
  return songsList.map(song => {
    if (song.pdfDataUrl && song.pdfDataUrl.length > 500) {
      return {
        ...song,
        pdfDataUrl: "[IDB_CACHED]"
      };
    }
    return song;
  });
}

function safeLocalStorageSet(key: string, data: any): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (error) {
    console.warn("LocalStorage Quota exceeded, slimming PDF data URL and retrying...", error);
    try {
      if (Array.isArray(data)) {
        const slimmed = slimSongs(data);
        localStorage.setItem(key, JSON.stringify(slimmed));
      }
    } catch (innerError) {
      console.error("Failed to save even slimmed data to LocalStorage:", innerError);
    }
  }
}

// --- SYNCHRONOUS FALLBACK & IMMEDIATE UI API ---

export function getStoredSongs(): Song[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_SONGS));
      return SAMPLE_SONGS;
    }
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SAMPLE_SONGS;
    }
    return parsed;
  } catch (error) {
    console.error("Failed to read stored songs", error);
    return SAMPLE_SONGS;
  }
}

export function saveSongs(songs: Song[]): void {
  // 1. Sync immediately to local storage
  safeLocalStorageSet(STORAGE_KEY, songs);
  
  // 2. Sync to IndexedDB asynchronously
  songs.forEach(song => {
    saveSongToDB(song);
  });
}

export function saveSong(song: Song): void {
  const songs = getStoredSongs();
  const index = songs.findIndex(s => s.id === song.id);
  if (index !== -1) {
    songs[index] = song;
  } else {
    songs.push(song);
  }
  
  // Save both
  safeLocalStorageSet(STORAGE_KEY, songs);
  saveSongToDB(song);
}

export function deleteSong(id: string): void {
  const songs = getStoredSongs();
  const filtered = songs.filter(s => s.id !== id);
  
  // Save both
  safeLocalStorageSet(STORAGE_KEY, filtered);
  deleteSongFromDB(id);
}

const TRASH_KEY = "chord_parser_trash";

export function getTrashSongs(): Song[] {
  try {
    const data = localStorage.getItem(TRASH_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error("Failed to read trash songs", error);
    return [];
  }
}

export function saveTrashSongs(songs: Song[]): void {
  // Sync immediate
  safeLocalStorageSet(TRASH_KEY, songs);
  
  // Sync to IndexedDB
  clearTrashInDB().then(() => {
    songs.forEach(song => {
      saveTrashToDB(song);
    });
  });
}

export function moveToTrash(song: Song): void {
  const trash = getTrashSongs();
  if (!trash.some(s => s.id === song.id)) {
    trash.push(song);
    safeLocalStorageSet(TRASH_KEY, trash);
    saveTrashToDB(song);
  }
}

