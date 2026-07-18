/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useState, useEffect, useCallback } from "react";
import { 
  FileDown, Undo2, Redo2, Eye, Layout, SplitSquareVertical, 
  HelpCircle, Sun, Moon, Sparkles, Loader, AlertCircle, Share2, Music, Layers,
  Settings, ZoomIn, ZoomOut, Maximize2, Printer, Heart, ArrowLeft, Library
} from "lucide-react";
import { Song, ParseResult, UserRole, DBPlaylist, DBActivityLog } from "./types";
import { 
  getStoredSongs, saveSong, deleteSong as deleteStoredSong, getTrashSongs, moveToTrash,
  getSongsFromDB, saveSongs, getPersonalSongsFromDB, savePersonalSongToDB, deletePersonalSongFromDB,
  getPlaylistsFromDB, savePlaylistToDB, deletePlaylistFromDB,
  getFavoritesFromDB, saveFavoriteToDB,
  getActivityLogsFromDB, saveActivityLogToDB, savePdfToCache
} from "./lib/storage";
import { 
  getSupabaseConfig, fetchSongsFromCloud, saveSongToCloud, deleteSongFromCloud,
  uploadPdfToStorage, fetchFavoritesFromCloud, saveFavoriteToCloud,
  fetchPlaylistsFromCloud, savePlaylistToCloud, deletePlaylistFromCloud,
  logAdminAction, fetchActivityLogsFromCloud, subscribeToSongs,
  signUpUser, signInUser, signOutUser, getCurrentUserSession,
  updateCurrentUserPassword, fetchUserProfiles, subscribeToProfiles
} from "./lib/supabase";
import { createBlankSong, cloneSong, generateId } from "./lib/songHelpers";
import { extractPdfLayoutBlocks } from "./lib/pdfParser";
import { parsePdfDeterministically } from "./lib/deterministicParser";
import { DocumentAnalysisPipeline } from "./lib/documentAnalysisPipeline";
import { transposeChord } from "./lib/transpose";
import { exportToPlainText } from "./lib/export";
import SongList from "./components/SongList";
import SongEditor from "./components/SongEditor";
import PdfViewer from "./components/PdfViewer";
import TranspositionControls from "./components/TranspositionControls";
import ExportDialog from "./components/ExportDialog";
import PipelineAuditLog from "./components/PipelineAuditLog";
import ImportQueueModal, { ImportQueueItem, ImportStatus } from "./components/ImportQueueModal";
import SettingsModal from "./components/SettingsModal";
import DeleteConfirmModal from "./components/DeleteConfirmModal";
import TrashBinModal from "./components/TrashBinModal";
import BulkDeleteConfirmModal from "./components/BulkDeleteConfirmModal";
import UserManagementModal from "./components/UserManagementModal";
import ForcePasswordChangeModal from "./components/ForcePasswordChangeModal";

type ActiveTab = "editor" | "pdf" | "compare";

export default function App() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [personalSongs, setPersonalSongs] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<DBPlaylist[]>([]);
  const [activityLogs, setActivityLogs] = useState<DBActivityLog[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<any>(null);
  const [userProfiles, setUserProfiles] = useState<any[]>([]);
  const [supabaseStatus, setSupabaseStatus] = useState<"connected" | "disconnected" | "local">("local");

  const isSupabaseConfigured = getSupabaseConfig().isConfigured;

  const [activeSongId, setActiveSongId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("editor");
  
  // High-fidelity active line highlight synchronization state
  const [activeLineId, setActiveLineId] = useState<string | null>(null);

  // Transposition offset states
  const [semitones, setSemitones] = useState(0);
  const [preferFlats, setPreferFlats] = useState(false);

  // Modal and Dialog States
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  // Ingestion parsing states
  const [parsing, setParsing] = useState(false);
  const [parseStep, setParseStep] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);

  // Multiple PDF Import queue states
  const [importQueue, setImportQueue] = useState<ImportQueueItem[]>([]);
  const [isImportQueueOpen, setIsImportQueueOpen] = useState(false);
  const [autoAllowDuplicates, setAutoAllowDuplicates] = useState(false);

  // --- NEW ROLE-BASED & MUSICIAN STATES ---
  const [userRole, setUserRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem("user_role");
    if (saved === "admin") return "super_admin";
    return (saved as UserRole) || "musician";
  });
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("chord_parser_favorites");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [songToDeleteId, setSongToDeleteId] = useState<string | null>(null);
  const [songToDeleteIsPersonal, setSongToDeleteIsPersonal] = useState<boolean>(false);
  const [zoomMultiplier, setZoomMultiplier] = useState(1.0);
  const [isPresentation, setIsPresentation] = useState(false);

  // --- NEW SELECTION, TRASH BIN, AND RESPONSIVE SIDEBAR STATES ---
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedSongIds, setSelectedSongIds] = useState<Set<string>>(new Set());
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [trashCount, setTrashCount] = useState(0);
  const [songsToBulkDelete, setSongsToBulkDelete] = useState<string[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // --- PWA SPECIFIC STATES & EFFECTS ---
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);

  // Track the installation prompt availability
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // If app is already installed/running in standalone display mode
    if (window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone) {
      setIsInstallable(false);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`PWA installation prompt user decision: ${outcome}`);
    setDeferredPrompt(null);
    setIsInstallable(false);
  };

  // Screen Wake Lock support for Presentation Mode
  useEffect(() => {
    let wakeLock: any = null;

    const requestWakeLock = async () => {
      if ("wakeLock" in navigator) {
        try {
          wakeLock = await (navigator as any).wakeLock.request("screen");
          console.log("PWA: Screen Wake Lock acquired");
        } catch (err) {
          console.warn("PWA: Failed to acquire Screen Wake Lock:", err);
        }
      }
    };

    const releaseWakeLock = async () => {
      if (wakeLock) {
        try {
          await wakeLock.release();
          wakeLock = null;
          console.log("PWA: Screen Wake Lock released");
        } catch (err) {
          console.error("PWA: Failed to release Screen Wake Lock:", err);
        }
      }
    };

    if (isPresentation) {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }

    // Re-acquire wake lock if returning to app tab when active
    const handleVisibilityChange = async () => {
      if (isPresentation && document.visibilityState === "visible") {
        await requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      releaseWakeLock();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isPresentation]);

  // Touch gesture pinch-to-zoom mechanics
  const touchStartDistRef = React.useRef<number | null>(null);
  const startZoomRef = React.useRef<number>(1.0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      touchStartDistRef.current = dist;
      startZoomRef.current = zoomMultiplier;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchStartDistRef.current !== null) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const factor = dist / touchStartDistRef.current;
      const targetZoom = Math.min(2.5, Math.max(0.5, startZoomRef.current * factor));
      setZoomMultiplier(Math.round(targetZoom * 20) / 20); // 5% stepping increments
    }
  };

  const handleTouchEnd = () => {
    touchStartDistRef.current = null;
  };

  const isAdmin = userRole === "super_admin";

  // References to keep async handlers up to date and prevent stale closures
  const songsRef = React.useRef(songs);
  useEffect(() => {
    songsRef.current = songs;
  }, [songs]);

  const autoAllowDuplicatesRef = React.useRef(autoAllowDuplicates);
  useEffect(() => {
    autoAllowDuplicatesRef.current = autoAllowDuplicates;
  }, [autoAllowDuplicates]);

  // Custom Undo/Redo history stack
  const [history, setHistory] = useState<Record<string, { past: Song[]; future: Song[] }>>({});

  // Initialize Library & Supabase Sync Engine
  useEffect(() => {
    // 1. Instantly render local cached songs for rapid offline loading
    const loaded = getStoredSongs();
    setSongs(loaded);
    if (loaded.length > 0) {
      setActiveSongId(loaded[0].id);
    }
    setTrashCount(getTrashSongs().length);

    // 2. Load other local datasets asynchronously from IndexedDB
    getPersonalSongsFromDB().then((dbPersonal) => {
      setPersonalSongs(dbPersonal || []);
    });
    getFavoritesFromDB().then((dbFavs) => {
      if (dbFavs && dbFavs.length > 0) {
        setFavorites(dbFavs);
      }
    });
    getPlaylistsFromDB().then((dbPlaylists) => {
      setPlaylists(dbPlaylists || []);
    });
    getActivityLogsFromDB().then((dbLogs) => {
      setActivityLogs(dbLogs || []);
    });

    // 3. Authenticate user & sync cloud data if Supabase is active
    if (isSupabaseConfigured) {
      setSupabaseStatus("disconnected");
      getCurrentUserSession().then(async ({ user, role, profile }) => {
        if (user) {
          setCurrentUser(user);
          setUserRole(role);
          setCurrentUserProfile(profile);
          localStorage.setItem("user_role", role);
          setSupabaseStatus("connected");

          // Load user profiles if administrator
          if (role === "super_admin") {
            fetchUserProfiles().then(setUserProfiles);
          }

          try {
            // Fetch fresh cloud shared and personal songs
            const { songs: cloudSongs } = await fetchSongsFromCloud();
            if (cloudSongs && cloudSongs.length > 0) {
              const shared = cloudSongs.filter(s => !s.isPersonal && !s.inTrash);
              const personal = cloudSongs.filter(s => s.isPersonal && s.ownerId === user.id && !s.inTrash);
              
              setSongs(shared);
              saveSongs(shared);

              setPersonalSongs(personal);
              personal.forEach(p => savePersonalSongToDB(p));

              // Auto-activate first song
              if (shared.length > 0) {
                setActiveSongId(shared[0].id);
              } else if (personal.length > 0) {
                setActiveSongId(personal[0].id);
              }
            }

            // Sync favorites
            const cloudFavs = await fetchFavoritesFromCloud();
            if (cloudFavs) {
              setFavorites(cloudFavs);
              cloudFavs.forEach(fid => saveFavoriteToDB(fid, true));
            }

            // Sync playlists
            const cloudPlaylists = await fetchPlaylistsFromCloud();
            if (cloudPlaylists) {
              const formattedPlaylists = cloudPlaylists.map(cp => ({
                id: cp.id,
                title: cp.title,
                song_ids: cp.song_ids || [],
                created_at: cp.created_at
              }));
              setPlaylists(formattedPlaylists);
              formattedPlaylists.forEach(cp => savePlaylistToDB(cp));
            }

            // Sync activity logs (Admins only)
            if (role === "super_admin") {
              const cloudLogs = await fetchActivityLogsFromCloud();
              if (cloudLogs) {
                setActivityLogs(cloudLogs);
                cloudLogs.forEach(cl => saveActivityLogToDB(cl));
              }
            }
          } catch (cloudErr) {
            console.warn("Could not synchronize with cloud Supabase endpoint (working offline):", cloudErr);
            setSupabaseStatus("disconnected");
          }
        } else {
          setSupabaseStatus("disconnected");
        }
      });

      // 4. Subscribe to Realtime song table broadcasts for cross-device sync
      const unsubscribe = subscribeToSongs(
        // On Insert/Update
        (song) => {
          if (song.isPersonal) {
            getCurrentUserSession().then(({ user }) => {
              if (user && song.ownerId === user.id) {
                setPersonalSongs(prev => {
                  const exists = prev.some(s => s.id === song.id);
                  const updated = exists ? prev.map(s => s.id === song.id ? song : s) : [song, ...prev];
                  return updated;
                });
                savePersonalSongToDB(song);
              }
            });
          } else {
            setSongs(prev => {
              const exists = prev.some(s => s.id === song.id);
              const updated = exists ? prev.map(s => s.id === song.id ? song : s) : [song, ...prev];
              saveSongs(updated);
              return updated;
            });
          }
        },
        // On Delete
        (id) => {
          setSongs(prev => {
            const filtered = prev.filter(s => s.id !== id);
            saveSongs(filtered);
            return filtered;
          });
          setPersonalSongs(prev => {
            const filtered = prev.filter(s => s.id !== id);
            deletePersonalSongFromDB(id);
            return filtered;
          });
        }
      );

      // 5. Subscribe to Realtime profiles broadcasts for instant updates
      const unsubscribeProfiles = subscribeToProfiles(
        (updatedProfile) => {
          getCurrentUserSession().then(({ user, role, profile }) => {
            if (!user) {
              setCurrentUser(null);
              setCurrentUserProfile(null);
              setSupabaseStatus("disconnected");
            } else if (user.id === updatedProfile.auth_user_id) {
              setCurrentUserProfile(updatedProfile);
              setUserRole(updatedProfile.role);
              localStorage.setItem("user_role", updatedProfile.role);
            }
          });

          setUserProfiles(prev => {
            const exists = prev.some(p => p.id === updatedProfile.id);
            return exists ? prev.map(p => p.id === updatedProfile.id ? updatedProfile : p) : [...prev, updatedProfile];
          });
        },
        (deletedId) => {
          setUserProfiles(prev => prev.filter(p => p.id !== deletedId));
          if (currentUserProfile && currentUserProfile.id === deletedId) {
            signOutUser().then(() => {
              setCurrentUser(null);
              setCurrentUserProfile(null);
              setSupabaseStatus("disconnected");
            });
          }
        }
      );

      return () => {
        if (unsubscribe) unsubscribe();
        if (unsubscribeProfiles) unsubscribeProfiles();
      };
    } else {
      setSupabaseStatus("local");
    }
  }, [isSupabaseConfigured]);

  // Theme Sync
  useEffect(() => {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
  }, [theme]);

  // Handle ESC key to exit presentation mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isPresentation) {
        setIsPresentation(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPresentation]);

  // Force Digital Sheet tab when switching to Musician Mode
  useEffect(() => {
    if (!isAdmin) {
      setActiveTab("editor");
    }
  }, [isAdmin]);

  // Retrieve active song (searches both shared public and private personal libraries)
  const activeSong = songs.find(s => s.id === activeSongId) || personalSongs.find(s => s.id === activeSongId) || null;

  // Track and push state changes into the history stack
  const updateActiveSongState = useCallback(async (updatedSong: Song, pushToHistory = true) => {
    if (!activeSongId) return;

    if (pushToHistory && activeSong) {
      setHistory(prev => {
        const songHistory = prev[activeSongId] || { past: [], future: [] };
        return {
          ...prev,
          [activeSongId]: {
            past: [...songHistory.past, cloneSong(activeSong)],
            future: [] // clear redo stack on new change
          }
        };
      });
    }

    if (updatedSong.isPersonal) {
      setPersonalSongs(prev => prev.map(s => s.id === activeSongId ? updatedSong : s));
      await savePersonalSongToDB(updatedSong);
      if (supabaseStatus === "connected") {
        await saveSongToCloud(updatedSong);
      }
    } else {
      setSongs(prev => prev.map(s => s.id === activeSongId ? updatedSong : s));
      saveSong(updatedSong);
      if (supabaseStatus === "connected") {
        await saveSongToCloud(updatedSong);
        await logAdminAction(currentUser?.email || "Admin", "Edited Song Details", updatedSong.id, updatedSong.metadata.title);
        fetchActivityLogsFromCloud().then(setActivityLogs);
      }
    }
  }, [activeSongId, activeSong, supabaseStatus, currentUser]);

  // Undo operation
  const handleUndo = useCallback(() => {
    if (!activeSongId || !activeSong) return;
    const songHistory = history[activeSongId];
    if (!songHistory || songHistory.past.length === 0) return;

    const previous = songHistory.past[songHistory.past.length - 1];
    const newPast = songHistory.past.slice(0, -1);
    
    setHistory(prev => ({
      ...prev,
      [activeSongId]: {
        past: newPast,
        future: [cloneSong(activeSong), ...songHistory.future]
      }
    }));

    updateActiveSongState(previous, false);
  }, [activeSongId, activeSong, history, updateActiveSongState]);

  // Redo operation
  const handleRedo = useCallback(() => {
    if (!activeSongId || !activeSong) return;
    const songHistory = history[activeSongId];
    if (!songHistory || songHistory.future.length === 0) return;

    const next = songHistory.future[0];
    const newFuture = songHistory.future.slice(1);

    setHistory(prev => ({
      ...prev,
      [activeSongId]: {
        past: [...songHistory.past, cloneSong(activeSong)],
        future: newFuture
      }
    }));

    updateActiveSongState(next, false);
  }, [activeSongId, activeSong, history, updateActiveSongState]);

  // Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+E for Export, Esc for Presentation)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (isAdmin) handleUndo();
        } else if (e.key.toLowerCase() === "y") {
          e.preventDefault();
          if (isAdmin) handleRedo();
        } else if (e.key.toLowerCase() === "e") {
          e.preventDefault();
          if (isAdmin) setIsExportOpen(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo, isAdmin]);

  // Transposed view of the active song (dynamically applied on-render, keeping database structured state unchanged)
  const transposedActiveSong = React.useMemo(() => {
    if (!activeSong) return null;
    if (semitones === 0) return activeSong;

    const transposed = cloneSong(activeSong);
    transposed.sections = transposed.sections.map(section => ({
      ...section,
      lines: section.lines.map(line => ({
        ...line,
        anchors: line.anchors.map(anchor => ({
          ...anchor,
          symbol: transposeChord(anchor.symbol, semitones, preferFlats)
        }))
      }))
    }));

    if (transposed.metadata.originalKey) {
      transposed.metadata.originalKey = transposeChord(transposed.metadata.originalKey, semitones, preferFlats);
    }
    return transposed;
  }, [activeSong, semitones, preferFlats]);

  // Add Blank Song Sheet template (supports both shared public and private personal libraries)
  const handleAddBlankSong = async (isPersonal = false) => {
    const newSong = createBlankSong();
    if (isPersonal) {
      newSong.isPersonal = true;
      newSong.ownerId = currentUser?.id;
      setPersonalSongs(prev => [newSong, ...prev]);
      setActiveSongId(newSong.id);
      await savePersonalSongToDB(newSong);
      if (supabaseStatus === "connected") {
        await saveSongToCloud(newSong);
      }
    } else {
      if (!isAdmin) return;
      setSongs(prev => [newSong, ...prev]);
      setActiveSongId(newSong.id);
      saveSong(newSong);
      if (supabaseStatus === "connected") {
        await saveSongToCloud(newSong);
        await logAdminAction(currentUser?.email || "Admin", "Created Blank Song", newSong.id, newSong.metadata.title);
        fetchActivityLogsFromCloud().then(setActivityLogs);
      }
    }
    setSemitones(0);
    setActiveTab("editor");
  };

  // Delete Song Sheet (supports both shared public and private personal libraries)
  const handleDeleteSong = async (id: string, isPersonal = false) => {
    if (isPersonal) {
      setPersonalSongs(prev => prev.filter(s => s.id !== id));
      await deletePersonalSongFromDB(id);
      if (supabaseStatus === "connected") {
        await deleteSongFromCloud(id);
      }
      if (activeSongId === id) {
        setActiveSongId(null);
      }
    } else {
      if (!isAdmin) return;
      const songToDelete = songs.find(s => s.id === id);
      if (songToDelete) {
        moveToTrash(songToDelete);
        setTrashCount(getTrashSongs().length);
        if (supabaseStatus === "connected") {
          await saveSongToCloud({ ...songToDelete, inTrash: true });
          await logAdminAction(currentUser?.email || "Admin", "Moved Song to Trash", id, songToDelete.metadata.title);
          fetchActivityLogsFromCloud().then(setActivityLogs);
        }
      }
      deleteStoredSong(id);
      const updated = songs.filter(s => s.id !== id);
      setSongs(updated);
      if (activeSongId === id) {
        setActiveSongId(updated.length > 0 ? updated[0].id : null);
      }
    }
    setSemitones(0);

    // Remove from favorites if it was favorited
    setFavorites(prev => {
      const filtered = prev.filter(fid => fid !== id);
      localStorage.setItem("chord_parser_favorites", JSON.stringify(filtered));
      saveFavoriteToDB(id, false);
      if (supabaseStatus === "connected") {
        saveFavoriteToCloud(id, false);
      }
      return filtered;
    });
  };

  // Toggle Favorite Status
  const handleToggleFavorite = async (songId: string) => {
    let isFav = false;
    setFavorites(prev => {
      const exists = prev.includes(songId);
      isFav = !exists;
      const filtered = exists ? prev.filter(fid => fid !== songId) : [...prev, songId];
      localStorage.setItem("chord_parser_favorites", JSON.stringify(filtered));
      saveFavoriteToDB(songId, isFav);
      return filtered;
    });

    if (supabaseStatus === "connected") {
      await saveFavoriteToCloud(songId, isFav);
    }
  };

  // --- PLAYLIST MUTATION METHODS ---
  const handleCreatePlaylist = async (title: string) => {
    const newPlaylist: DBPlaylist = {
      id: generateId(),
      user_id: currentUser?.id || "local",
      title,
      song_ids: [],
      created_at: new Date().toISOString()
    };
    setPlaylists(prev => [newPlaylist, ...prev]);
    await savePlaylistToDB(newPlaylist);
    if (supabaseStatus === "connected") {
      await savePlaylistToCloud(newPlaylist.id, newPlaylist.title, newPlaylist.song_ids);
    }
  };

  const handleDeletePlaylist = async (id: string) => {
    setPlaylists(prev => prev.filter(p => p.id !== id));
    await deletePlaylistFromDB(id);
    if (supabaseStatus === "connected") {
      await deletePlaylistFromCloud(id);
    }
  };

  const handleAddSongToPlaylist = async (songId: string, playlistId: string) => {
    const playlist = playlists.find(p => p.id === playlistId);
    if (!playlist) return;
    if (playlist.song_ids.includes(songId)) return;

    const updated = {
      ...playlist,
      song_ids: [...playlist.song_ids, songId]
    };
    setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));
    await savePlaylistToDB(updated);
    if (supabaseStatus === "connected") {
      await savePlaylistToCloud(updated.id, updated.title, updated.song_ids);
    }
  };

  const handleRemoveSongFromPlaylist = async (songId: string, playlistId: string) => {
    const playlist = playlists.find(p => p.id === playlistId);
    if (!playlist) return;

    const updated = {
      ...playlist,
      song_ids: playlist.song_ids.filter((id: string) => id !== songId)
    };
    setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));
    await savePlaylistToDB(updated);
    if (supabaseStatus === "connected") {
      await savePlaylistToCloud(updated.id, updated.title, updated.song_ids);
    }
  };

  // Bulk deletion triggers and handlers
  const handleBulkDeleteTrigger = useCallback((ids: string[]) => {
    setSongsToBulkDelete(ids);
  }, []);

  const handleConfirmBulkDelete = useCallback(() => {
    if (songsToBulkDelete.length === 0) return;

    songsToBulkDelete.forEach(id => {
      const songToDelete = songs.find(s => s.id === id);
      if (songToDelete) {
        moveToTrash(songToDelete);
      }
      deleteStoredSong(id);
    });

    const remainingSongs = songs.filter(s => !songsToBulkDelete.includes(s.id));
    setSongs(remainingSongs);

    if (activeSongId && songsToBulkDelete.includes(activeSongId)) {
      setActiveSongId(remainingSongs.length > 0 ? remainingSongs[0].id : null);
    }

    setFavorites(prev => {
      const filtered = prev.filter(fid => !songsToBulkDelete.includes(fid));
      localStorage.setItem("chord_parser_favorites", JSON.stringify(filtered));
      return filtered;
    });

    setTrashCount(getTrashSongs().length);
    setIsSelectionMode(false);
    setSelectedSongIds(new Set());
    setSongsToBulkDelete([]);
  }, [songs, songsToBulkDelete, activeSongId]);

  // Bulk exporting handler
  const handleBulkExportAction = useCallback((ids: string[]) => {
    const selectedSongs = songs.filter(s => ids.includes(s.id));
    if (selectedSongs.length === 0) return;

    const formatPref = prompt(
      `Export ${selectedSongs.length} songs. Choose format:\nType 'JSON' for combined JSON file\nType 'TXT' for combined plain text file`
    );
    if (!formatPref) return;

    const normalized = formatPref.trim().toUpperCase();
    if (normalized === "JSON") {
      const dataStr = JSON.stringify(selectedSongs, null, 2);
      const blob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bulk_export_${selectedSongs.length}_songs.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else if (normalized === "TXT" || normalized === "TEXT") {
      const txtContent = selectedSongs
        .map(song => {
          return `=========================================\nSONG: ${
            song.metadata.title || "Untitled"
          }\nARTIST: ${song.metadata.artist || "Unknown"}\nKEY: ${
            song.metadata.originalKey || "N/A"
          }\n=========================================\n\n${exportToPlainText(song)}`;
        })
        .join("\n\n\n");

      const blob = new Blob([txtContent], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bulk_export_${selectedSongs.length}_songs.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      alert("Invalid format! Please type 'JSON' or 'TXT'.");
    }
  }, [songs]);

  // Helper to update individual items in the import queue
  const updateQueueItem = useCallback((id: string, updates: Partial<ImportQueueItem>) => {
    setImportQueue(prev => prev.map(item => item.id === id ? { ...item, ...updates } : item));
  }, []);

  // Save parsed song to library and state (supports personal libraries)
  const finalizeImportedSong = useCallback(async (newSong: Song) => {
    const isPersonal = userRole === "musician";
    if (isPersonal) {
      newSong.isPersonal = true;
      newSong.ownerId = currentUser?.id;
      setPersonalSongs(prev => [newSong, ...prev]);
      await savePersonalSongToDB(newSong);
      if (supabaseStatus === "connected") {
        await saveSongToCloud(newSong);
      }
    } else {
      setSongs(prev => {
        const updated = [newSong, ...prev];
        saveSongs(updated);
        return updated;
      });
      if (supabaseStatus === "connected") {
        await saveSongToCloud(newSong);
        await logAdminAction(currentUser?.email || "Admin", "Imported PDF Song", newSong.id, newSong.metadata.title);
        fetchActivityLogsFromCloud().then(setActivityLogs);
      }
    }
    setActiveSongId(currentId => currentId ? currentId : newSong.id);
  }, [userRole, currentUser, supabaseStatus]);

  // Ingest tasks running asynchronously
  const runIngestionTask = async (id: string, file: File, abortController: AbortController) => {
    try {
      updateQueueItem(id, { progress: 20, log: "Extracting PDF layout blocks..." });
      const arrayBuffer = await file.arrayBuffer();
      
      if (abortController.signal.aborted) {
        updateQueueItem(id, { status: 'cancelled', progress: 0, log: "Cancelled" });
        return;
      }

      const { blocks, isScanned } = await extractPdfLayoutBlocks(arrayBuffer);

      if (abortController.signal.aborted) {
        updateQueueItem(id, { status: 'cancelled', progress: 0, log: "Cancelled" });
        return;
      }

      updateQueueItem(id, { progress: 40, log: "Encoding file contents..." });
      
      const base64DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      if (abortController.signal.aborted) {
        updateQueueItem(id, { status: 'cancelled', progress: 0, log: "Cancelled" });
        return;
      }

      updateQueueItem(id, { 
        status: 'parsing', 
        progress: 60, 
        log: isScanned ? "Processing scanned PDF schema..." : "Interpreting chord alignment client-side..." 
      });

      let parsedSongResult: any = null;

      if (!isScanned) {
        // Run mathematical client-side layout reconstruction parser
        const result = parsePdfDeterministically(blocks, file.name);

        const tempSong = {
          id: result.id,
          metadata: result.metadata,
          sections: result.sections,
          pdfDataUrl: "",
          pdfFileName: file.name,
          createdAt: result.createdAt
        };

        const pipeline = new DocumentAnalysisPipeline();
        const pipelineResult = pipeline.run(tempSong as any, false, blocks, file.name);

        parsedSongResult = {
          ...result,
          pipeline: pipelineResult
        };
      } else {
        // Scanned layout client-side fallback builder
        const result = {
          id: `song_scanned_${Math.random().toString(36).substring(2, 9)}`,
          metadata: {
            title: file.name.replace(/\.[^/.]+$/, "").trim() || "Scanned PDF Chord Sheet",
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
        const pipelineResult = pipeline.run(result as any, true, [], file.name);

        pipelineResult.stagesCompleted.push({
          stage: 6,
          name: "OCR Fallback",
          status: "warning",
          message: "Scanned document detected. AI-based visual OCR has been disabled for safety and security. Parsing empty text layer returned 0 blocks.",
          timestamp: new Date().toISOString(),
          confidence: 0.1
        });

        parsedSongResult = {
          ...result,
          pipeline: pipelineResult
        };
      }

      if (abortController.signal.aborted) {
        updateQueueItem(id, { status: 'cancelled', progress: 0, log: "Cancelled" });
        return;
      }

      updateQueueItem(id, { progress: 80, log: "Finalizing song structure..." });

      const finalSong = parsedSongResult.pipeline?.song || parsedSongResult;
      
      // Automatic filename title naming (stripping .pdf, trimming spaces)
      const filenameTitle = file.name.replace(/\.[^/.]+$/, "").trim();
      const internalMetadataTitle = finalSong.metadata?.title || finalSong.title;

      const newSong: Song = {
        id: generateId(),
        metadata: {
          title: filenameTitle, // taken from filename
          artist: finalSong.metadata?.artist || finalSong.artist || "Unknown Artist",
          composer: finalSong.metadata?.composer || finalSong.composer || "",
          originalKey: finalSong.metadata?.originalKey || finalSong.originalKey || "C",
          tempo: finalSong.metadata?.tempo || finalSong.tempo || "120",
          timeSignature: finalSong.metadata?.timeSignature || finalSong.timeSignature || "4/4",
          capo: finalSong.metadata?.capo || finalSong.capo || "0",
          comments: finalSong.metadata?.comments || finalSong.comments || "",
          parsedTitleFromPdf: internalMetadataTitle && internalMetadataTitle.trim() !== filenameTitle ? internalMetadataTitle.trim() : undefined
        },
        sections: (finalSong.sections || []).map((sec: any) => ({
          id: generateId(),
          type: sec.type || "verse",
          label: sec.label || "Verse",
          lines: (sec.lines || []).map((l: any) => ({
            id: generateId(),
            lyrics: l.lyrics || "",
            anchors: (l.anchors || []).map((a: any) => ({
              symbol: a.symbol,
              position: a.position,
              confidence: a.confidence,
              flagged: a.flagged
            })),
            y: l.y,
            pageIndex: l.pageIndex,
            confidence: l.confidence,
            flagged: l.flagged,
            reason: l.reason
          }))
        })),
        pdfDataUrl: base64DataUrl,
        pdfFileName: file.name,
        createdAt: new Date().toISOString(),
        pipeline: parsedSongResult.pipeline
      };

      if (abortController.signal.aborted) {
        updateQueueItem(id, { status: 'cancelled', progress: 0, log: "Cancelled" });
        return;
      }

      updateQueueItem(id, { status: 'duplicate_checking', progress: 90, log: "Checking library duplicates..." });

      // Duplicate check (checks both public and personal libraries)
      const isDuplicate = songsRef.current.some(existing => 
        (existing.pdfFileName && existing.pdfFileName.toLowerCase() === file.name.toLowerCase()) ||
        (existing.metadata.title.toLowerCase().trim() === newSong.metadata.title.toLowerCase().trim() &&
         existing.metadata.artist.toLowerCase().trim() === newSong.metadata.artist.toLowerCase().trim())
      ) || personalSongs.some(existing =>
        (existing.pdfFileName && existing.pdfFileName.toLowerCase() === file.name.toLowerCase()) ||
        (existing.metadata.title.toLowerCase().trim() === newSong.metadata.title.toLowerCase().trim() &&
         existing.metadata.artist.toLowerCase().trim() === newSong.metadata.artist.toLowerCase().trim())
      );

      const isAuto = autoAllowDuplicatesRef.current;

      if (isDuplicate && !isAuto) {
        updateQueueItem(id, { 
          status: 'duplicate_detected', 
          progress: 90, 
          parsedSong: newSong,
          log: `Duplicate found: "${newSong.metadata.title}"` 
        });
      } else {
        // Upload PDF to Supabase Storage if online
        if (supabaseStatus === "connected" && base64DataUrl.startsWith("data:")) {
          try {
            updateQueueItem(id, { progress: 95, log: "Uploading PDF to cloud storage..." });
            const { url, error } = await uploadPdfToStorage(newSong.id, file.name, base64DataUrl);
            if (error) {
              console.warn("Storage upload failed, fallback to local URL:", error);
            } else if (url) {
              newSong.pdfDataUrl = url;
            }
          } catch (storageErr) {
            console.warn("Exception during PDF storage upload:", storageErr);
          }
        }
        
        // Cache locally in IndexedDB as well for offline use!
        await savePdfToCache(newSong.id, base64DataUrl);

        finalizeImportedSong(newSong);
        updateQueueItem(id, { status: 'success', progress: 100, log: "Imported successfully!" });
      }

    } catch (err: any) {
      console.error(err);
      if (abortController.signal.aborted) {
        updateQueueItem(id, { status: 'cancelled', progress: 0, log: "Cancelled" });
      } else {
        updateQueueItem(id, { 
          status: 'failed', 
          progress: 100, 
          error: err.message || "Failed parsing", 
          log: err.message || "Failed" 
        });
      }
    }
  };

  // Entry point for multi-pdf ingestion
  const handlePdfMultipleIngestion = useCallback((files: File[]) => {
    const newItems: ImportQueueItem[] = files.map(file => ({
      id: generateId(),
      file,
      fileName: file.name,
      status: 'pending',
      progress: 0,
      log: 'Queued'
    }));

    setImportQueue(prev => [...prev, ...newItems]);
    setIsImportQueueOpen(true);
  }, []);

  // Individual item cancel
  const handleCancelItem = useCallback((id: string) => {
    setImportQueue(prev => prev.map(item => {
      if (item.id === id) {
        if (item.abortController) {
          item.abortController.abort();
        }
        return { ...item, status: 'cancelled', progress: 0, log: "Cancelled by user" };
      }
      return item;
    }));
  }, []);

  // Cancel all ongoing and pending
  const handleCancelAll = useCallback(() => {
    setImportQueue(prev => prev.map(item => {
      const isPendingOrActive = item.status === 'pending' || item.status === 'extracting' || item.status === 'parsing' || item.status === 'duplicate_checking';
      if (isPendingOrActive) {
        if (item.abortController) {
          item.abortController.abort();
        }
        return { ...item, status: 'cancelled', progress: 0, log: "Cancelled by user" };
      }
      return item;
    }));
  }, []);

  // Clear completed and cancelled logs
  const handleClearFinished = useCallback(() => {
    setImportQueue(prev => prev.filter(item => {
      const isActiveOrDetected = item.status === 'pending' || item.status === 'extracting' || item.status === 'parsing' || item.status === 'duplicate_checking' || item.status === 'duplicate_detected';
      return isActiveOrDetected;
    }));
  }, []);

  // Override duplicate detection for a single file
  const handleImportAnyway = useCallback((id: string, parsedSong: Song) => {
    finalizeImportedSong(parsedSong);
    updateQueueItem(id, { status: 'success', progress: 100, log: "Imported (duplicate allowed)" });
  }, [finalizeImportedSong, updateQueueItem]);

  // Skip / skip file duplicate
  const handleSkipDuplicate = useCallback((id: string) => {
    updateQueueItem(id, { status: 'cancelled', progress: 100, log: "Skipped duplicate" });
  }, [updateQueueItem]);

  // Import all duplicates
  const handleImportAllDuplicates = useCallback(() => {
    setImportQueue(prev => prev.map(item => {
      if (item.status === 'duplicate_detected' && item.parsedSong) {
        finalizeImportedSong(item.parsedSong);
        return { ...item, status: 'success', progress: 100, log: "Imported (duplicate allowed)" };
      }
      return item;
    }));
  }, [finalizeImportedSong]);

  // Scheduler to process pending items with a concurrency of 3
  useEffect(() => {
    const activeCount = importQueue.filter(item => 
      item.status === 'extracting' || item.status === 'parsing' || item.status === 'duplicate_checking'
    ).length;

    if (activeCount >= 3) return;

    const nextPending = importQueue.find(item => item.status === 'pending');
    if (!nextPending) return;

    const targetId = nextPending.id;
    const abortController = new AbortController();
    
    setImportQueue(prev => prev.map(item => 
      item.id === targetId 
        ? { ...item, status: 'extracting', progress: 10, abortController, log: "Extracting layout..." } 
        : item
    ));

    runIngestionTask(targetId, nextPending.file, abortController);
  }, [importQueue]);

  // Keep compatibility for drag over
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  // Support drag-and-drop of multiple files (only in Admin Mode)
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const files = Array.from(e.dataTransfer.files).filter((f: any) => f.type === "application/pdf") as File[];
    if (files.length > 0) {
      handlePdfMultipleIngestion(files);
    } else {
      alert("Please upload PDF files.");
    }
  };

  // --- END OF DRAG AND DROP HANDLERS ---

  const handleReplacePdf = useCallback((id: string) => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".pdf";
    fileInput.onchange = async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files && files.length > 0) {
        const file = files[0];
        const base64DataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        setSongs(prev => prev.map(s => {
          if (s.id === id) {
            const updated = {
              ...s,
              pdfDataUrl: base64DataUrl,
              pdfFileName: file.name
            };
            saveSong(updated);
            return updated;
          }
          return s;
        }));
      }
    };
    fileInput.click();
  }, []);

  const handleViewOriginalPdf = useCallback((id: string) => {
    setActiveSongId(id);
    setActiveTab("pdf");
  }, []);

  const handleEditMetadataAction = useCallback((id: string) => {
    setActiveSongId(id);
    setActiveTab("editor");
  }, []);

  const handleExportSongAction = useCallback((id: string) => {
    setActiveSongId(id);
    setIsExportOpen(true);
  }, []);

  const handleZoomIn = () => {
    setZoomMultiplier(prev => Math.min(2.0, prev + 0.1));
  };

  const handleZoomOut = () => {
    setZoomMultiplier(prev => Math.max(0.7, prev - 0.1));
  };

  const handleFitWidth = () => {
    const workspace = document.getElementById("digital-song-sheet")?.parentElement;
    if (workspace) {
      const viewportWidth = workspace.clientWidth - 48; // padding
      const targetWidth = 800; // default sheet max width
      const ratio = viewportWidth / targetWidth;
      setZoomMultiplier(Math.max(0.7, Math.min(2.0, Math.round(ratio * 10) / 10)));
    } else {
      setZoomMultiplier(1.0);
    }
  };

  const handleFitHeight = () => {
    const workspace = document.getElementById("digital-song-sheet")?.parentElement;
    if (workspace) {
      const viewportHeight = workspace.clientHeight - 48; // padding
      const targetHeight = 1050; // default sheet height estimate
      const ratio = viewportHeight / targetHeight;
      setZoomMultiplier(Math.max(0.7, Math.min(2.0, Math.round(ratio * 10) / 10)));
    } else {
      setZoomMultiplier(0.8);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#0A0A0A] text-zinc-200 transition-colors font-sans">
      
      {/* Sidebar List (hidden in presentation mode) */}
      {!isPresentation && (
        <div className={`
          fixed inset-y-0 left-0 z-40 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 md:z-10
          ${isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}>
          <SongList
            songs={songs}
            personalSongs={personalSongs}
            playlists={playlists}
            activityLogs={activityLogs}
            isSupabaseConfigured={isSupabaseConfigured}
            supabaseStatus={supabaseStatus}
            selectedSongId={activeSongId}
            onSelectSong={(id, isPersonal) => {
              setActiveSongId(id);
              setSemitones(0); // Reset transpose on song change
              setIsSidebarOpen(false); // Close mobile sidebar on selection
            }}
            onAddBlankSong={(isPersonal) => handleAddBlankSong(isPersonal)}
            onDeleteSong={(id, isPersonal) => {
              setSongToDeleteId(id);
              setSongToDeleteIsPersonal(isPersonal || false);
            }}
            onImportTrigger={(isPersonal) => {
              const input = document.createElement("input");
              input.type = "file";
              input.multiple = true;
              input.accept = ".pdf";
              input.onchange = (e) => {
                const files = (e.target as HTMLInputElement).files;
                if (files && files.length > 0) handlePdfMultipleIngestion(Array.from(files));
              };
              input.click();
            }}
            isAdmin={isAdmin}
            onRenameSong={(id, isPersonal) => {
              const targetList = isPersonal ? personalSongs : songs;
              const songToRename = targetList.find(s => s.id === id);
              if (!songToRename) return;
              const newTitle = prompt("Rename Song:", songToRename.metadata.title);
              if (newTitle && newTitle.trim()) {
                const updated = {
                  ...songToRename,
                  metadata: { ...songToRename.metadata, title: newTitle.trim() }
                };
                if (isPersonal) {
                  setPersonalSongs(prev => prev.map(s => s.id === id ? updated : s));
                  savePersonalSongToDB(updated);
                  if (supabaseStatus === "connected") {
                    saveSongToCloud(updated);
                  }
                } else {
                  setSongs(prev => prev.map(s => s.id === id ? updated : s));
                  saveSong(updated);
                  if (supabaseStatus === "connected") {
                    saveSongToCloud(updated);
                    logAdminAction(currentUser?.email || "Admin", "Renamed Song", id, newTitle.trim());
                  }
                }
              }
            }}
            onDuplicateSong={(id, isPersonal) => {
              const targetList = isPersonal ? personalSongs : songs;
              const songToDup = targetList.find(s => s.id === id);
              if (!songToDup) return;
              const duplicated: Song = {
                ...cloneSong(songToDup),
                id: generateId(),
                metadata: {
                  ...songToDup.metadata,
                  title: `${songToDup.metadata.title} (Copy)`
                },
                createdAt: new Date().toISOString()
              };
              if (isPersonal) {
                setPersonalSongs(prev => [duplicated, ...prev]);
                savePersonalSongToDB(duplicated);
                if (supabaseStatus === "connected") {
                  saveSongToCloud(duplicated);
                }
              } else {
                setSongs(prev => [duplicated, ...prev]);
                saveSong(duplicated);
                if (supabaseStatus === "connected") {
                  saveSongToCloud(duplicated);
                  logAdminAction(currentUser?.email || "Admin", "Duplicated Song", duplicated.id, duplicated.metadata.title);
                }
              }
              setActiveSongId(duplicated.id);
            }}
            onReplacePdf={handleReplacePdf}
            onViewOriginal={handleViewOriginalPdf}
            onEditMetadata={handleEditMetadataAction}
            onExportSong={handleExportSongAction}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            isSelectionMode={isSelectionMode}
            setIsSelectionMode={setIsSelectionMode}
            selectedSongIds={selectedSongIds}
            setSelectedSongIds={setSelectedSongIds}
            onBulkDelete={handleBulkDeleteTrigger}
            onBulkExport={handleBulkExportAction}
            trashCount={trashCount}
            onOpenTrash={() => setIsTrashOpen(true)}
            onCreatePlaylist={handleCreatePlaylist}
            onDeletePlaylist={handleDeletePlaylist}
            onAddSongToPlaylist={handleAddSongToPlaylist}
            onRemoveSongFromPlaylist={handleRemoveSongFromPlaylist}
          />
        </div>
      )}

      {/* Backdrop for mobile sidebar */}
      {!isPresentation && isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-30 md:hidden animate-in fade-in duration-200"
        />
      )}

      {/* Main Dashboard Area */}
      <div 
        className="flex-1 flex flex-col h-full overflow-hidden bg-[#0A0A0A]"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        
        {/* Top Control Bar (hidden in presentation mode) */}
        {!isPresentation && (
          <header id="top-header-container" className="flex items-center justify-between px-4 py-2 bg-[#141414] border-b border-[#222222] select-none shrink-0 z-20 font-sans">
            <div className="flex items-center gap-3">
              
              {/* Mobile Sidebar Toggle Button */}
              <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="p-1.5 rounded bg-[#1C1C1C] text-zinc-300 hover:text-white border border-[#2D2D2D] md:hidden cursor-pointer flex items-center justify-center shrink-0"
                title="Toggle Library"
              >
                <Library size={13} />
              </button>

              {/* Logo / Title Accent */}
              <div className="flex items-center gap-1.5 pr-2 border-r border-[#222222]">
                <span className="text-[10px] uppercase font-black italic tracking-widest bg-orange-600 text-white px-1.5 py-0.5 rounded font-sans">
                  {isAdmin ? "ADMIN" : "MUSICIAN"}
                </span>
                <span className="hidden md:inline text-xs font-bold text-zinc-100 tracking-tight font-sans">
                  Chord Parser
                </span>
              </div>

              {/* View Tab Selectors: ONLY available in Admin Mode */}
              {isAdmin ? (
                <div className="flex items-center rounded bg-[#0B0B0B] p-0.5 border border-[#222222]">
                  <button
                    onClick={() => setActiveTab("editor")}
                    className={`flex items-center gap-1 px-3 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                      activeTab === "editor"
                        ? "bg-[#1C1C1C] text-orange-400 shadow-xs border border-[#2D2D2D]"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    <Layout size={11} />
                    Digital Sheet
                  </button>
                  <button
                    onClick={() => setActiveTab("compare")}
                    className={`flex items-center gap-1 px-3 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                      activeTab === "compare"
                        ? "bg-[#1C1C1C] text-orange-400 shadow-xs border border-[#2D2D2D]"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    <SplitSquareVertical size={11} />
                    Compare Mode
                  </button>
                  <button
                    onClick={() => setActiveTab("pdf")}
                    className={`flex items-center gap-1 px-3 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                      activeTab === "pdf"
                        ? "bg-[#1C1C1C] text-orange-400 shadow-xs border border-[#2D2D2D]"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    <Eye size={11} />
                    Original PDF
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-bold text-orange-400 px-3 py-1 bg-orange-950/20 border border-orange-900/30 rounded">
                  Live Performance Sheet
                </span>
              )}

              {/* Undo / Redo: ONLY available in Admin Mode */}
              {isAdmin && (
                <div className="flex items-center gap-0.5 bg-[#0B0B0B] rounded p-0.5 border border-[#222222]">
                  <button
                    onClick={handleUndo}
                    disabled={!activeSongId || !history[activeSongId] || history[activeSongId].past.length === 0}
                    className="p-1 rounded hover:bg-[#1A1A1A] disabled:opacity-20 transition-all text-zinc-400 hover:text-white cursor-pointer"
                    title="Undo (Ctrl+Z)"
                  >
                    <Undo2 size={11} />
                  </button>
                  <button
                    onClick={handleRedo}
                    disabled={!activeSongId || !history[activeSongId] || history[activeSongId].future.length === 0}
                    className="p-1 rounded hover:bg-[#1A1A1A] disabled:opacity-20 transition-all text-zinc-400 hover:text-white cursor-pointer"
                    title="Redo (Ctrl+Y)"
                  >
                    <Redo2 size={11} />
                  </button>
                </div>
              )}
            </div>

            {/* Right Header controls */}
            <div className="flex items-center gap-2">
              
              {/* Universal sheet header buttons: Zoom, Print, Presentation */}
              {activeSong && (
                <div className="flex items-center gap-1 border-r border-[#222222] pr-2 mr-1">
                  {/* Zoom Controls */}
                  <div className="flex items-center bg-[#0B0B0B] rounded p-0.5 border border-[#222222] gap-0.5">
                    <button
                      onClick={handleZoomOut}
                      className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut size={12} />
                    </button>
                    <span className="text-[10px] px-1 font-bold font-mono text-zinc-400 min-w-[32px] text-center">
                      {Math.round(zoomMultiplier * 100)}%
                    </span>
                    <button
                      onClick={handleZoomIn}
                      className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn size={12} />
                    </button>

                    <span className="h-3 w-[1px] bg-zinc-800 mx-1" />

                    {/* Fit to Width */}
                    <button
                      onClick={handleFitWidth}
                      className="p-1 text-[9px] font-extrabold uppercase tracking-tight text-zinc-400 hover:text-white hover:bg-zinc-800 rounded border border-[#222222] cursor-pointer"
                      title="Fit to Width"
                    >
                      Fit W
                    </button>

                    {/* Fit to Height */}
                    <button
                      onClick={handleFitHeight}
                      className="p-1 text-[9px] font-extrabold uppercase tracking-tight text-zinc-400 hover:text-white hover:bg-zinc-800 rounded border border-[#222222] cursor-pointer"
                      title="Fit to Height"
                    >
                      Fit H
                    </button>
                  </div>

                  {/* Print Button */}
                  <button
                    onClick={handlePrint}
                    className="p-1.5 rounded bg-[#1C1C1C] border border-[#2D2D2D] text-zinc-400 hover:text-white hover:bg-[#252525] transition-colors cursor-pointer"
                    title="Print Sheet"
                  >
                    <Printer size={12} />
                  </button>

                  {/* Presentation Mode Button */}
                  <button
                    onClick={() => setIsPresentation(true)}
                    className="p-1.5 rounded bg-[#1C1C1C] border border-[#2D2D2D] text-zinc-400 hover:text-white hover:bg-[#252525] transition-colors cursor-pointer"
                    title="Start Presentation Mode (ESC to exit)"
                  >
                    <Maximize2 size={12} />
                  </button>
                </div>
              )}

              {/* Batch Import Status / Progress Trigger: ONLY visible in Admin Mode */}
              {isAdmin && importQueue.length > 0 && (
                <button
                  onClick={() => setIsImportQueueOpen(true)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold rounded border transition-all cursor-pointer ${
                    importQueue.some(item => item.status === 'extracting' || item.status === 'parsing' || item.status === 'duplicate_checking')
                      ? "bg-orange-600/10 border-orange-500/30 text-orange-400 animate-pulse"
                      : "bg-[#1C1C1C] border-[#2D2D2D] text-zinc-400 hover:text-white"
                  }`}
                  title="View import queue dashboard"
                >
                  <Layers size={11} />
                  <span>Import Queue ({importQueue.length})</span>
                </button>
              )}

              {/* PWA Install Trigger Button */}
              {isInstallable && (
                <button
                  onClick={handleInstallApp}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded text-xs font-bold shadow-md transition-all cursor-pointer animate-pulse shrink-0 font-sans"
                  title="Install app on your device for full offline access"
                >
                  <FileDown size={12} />
                  <span>Install App</span>
                </button>
              )}

              {/* Settings Trigger: Available to everyone for toggling user roles */}
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="p-1.5 rounded bg-[#1C1C1C] border border-[#2D2D2D] text-zinc-400 hover:text-zinc-100 hover:bg-[#252525] transition-colors cursor-pointer"
                title="Open Role & App Settings"
              >
                <Settings size={12} />
              </button>

              {/* Theme Toggle */}
              <button
                onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                className="p-1.5 rounded bg-[#1C1C1C] border border-[#2D2D2D] text-zinc-400 hover:text-zinc-100 hover:bg-[#252525] transition-colors cursor-pointer"
                title="Toggle Theme"
              >
                {theme === "light" ? <Moon size={12} /> : <Sun size={12} />}
              </button>

              {/* Export Sheet: ONLY visible in Admin Mode */}
              {isAdmin && (
                <button
                  onClick={() => setIsExportOpen(true)}
                  disabled={!activeSong}
                  className="flex items-center gap-1 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded text-xs font-semibold shadow-sm transition-colors border border-orange-700/50 disabled:opacity-30 cursor-pointer font-sans"
                >
                  <Share2 size={12} />
                  Export Options
                </button>
              )}
            </div>
          </header>
        )}

        {/* Floating Close Presentation button in Presentation Mode */}
        {isPresentation && (
          <div className="absolute top-4 left-4 z-50 flex items-center gap-2">
            <button
              onClick={() => setIsPresentation(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white rounded-lg text-xs font-bold shadow-lg transition-colors cursor-pointer font-sans"
            >
              <ArrowLeft size={13} /> Exit Presentation
            </button>
            <span className="text-[10px] text-zinc-500 font-mono select-none px-2 py-1 bg-zinc-900/60 rounded border border-zinc-800">
              ESC to exit | Zoom: {Math.round(zoomMultiplier * 100)}%
            </span>
          </div>
        )}

        {/* Dynamic Sheet Workspaces */}
        <div className="flex-1 overflow-hidden relative font-sans">
          
          {/* Main Workspace Router (Pinch-to-zoom enabled on touch devices) */}
          {activeSong ? (
            <div 
              className="h-full flex overflow-hidden"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              {activeTab === "editor" && (
                <div className="flex-1 h-full overflow-hidden flex flex-col">
                  {/* Transposition and helper Controls */}
                  <div id="controls-container" className="px-6 pt-4 shrink-0 space-y-3">
                    <TranspositionControls
                      originalKey={activeSong.metadata.originalKey || "C"}
                      currentSemitones={semitones}
                      preferFlats={preferFlats}
                      onChangeSemitones={setSemitones}
                      onChangePreferFlats={setPreferFlats}
                    />
                    {isAdmin && <PipelineAuditLog pipeline={activeSong.pipeline} />}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <SongEditor
                      song={transposedActiveSong || activeSong}
                      activeLineId={activeLineId}
                      onSelectLine={setActiveLineId}
                      onUpdateSong={updateActiveSongState}
                      currentSemitones={semitones}
                      preferFlats={preferFlats}
                      isAdmin={isAdmin}
                      zoomMultiplier={zoomMultiplier}
                      isPresentation={isPresentation}
                      onChangeZoomMultiplier={setZoomMultiplier}
                    />
                  </div>
                </div>
              )}

              {isAdmin && activeTab === "compare" && (
                <div className="flex-1 h-full flex divide-x divide-zinc-200 dark:divide-zinc-900 overflow-hidden">
                  {/* Left Side: Original Reference PDF */}
                  <div className="w-1/2 h-full overflow-hidden">
                    <PdfViewer
                      song={activeSong}
                      activeLineId={activeLineId}
                      onLineClick={setActiveLineId}
                      isCompareMode={true}
                    />
                  </div>
                  {/* Right Side: Digital Editor */}
                  <div className="w-1/2 h-full flex flex-col overflow-hidden">
                    <div className="px-5 pt-4 shrink-0 space-y-3">
                      <TranspositionControls
                        originalKey={activeSong.metadata.originalKey || "C"}
                        currentSemitones={semitones}
                        preferFlats={preferFlats}
                        onChangeSemitones={setSemitones}
                        onChangePreferFlats={setPreferFlats}
                      />
                      <PipelineAuditLog pipeline={activeSong.pipeline} />
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <SongEditor
                        song={transposedActiveSong || activeSong}
                        activeLineId={activeLineId}
                        onSelectLine={setActiveLineId}
                        onUpdateSong={updateActiveSongState}
                        currentSemitones={semitones}
                        preferFlats={preferFlats}
                        isAdmin={isAdmin}
                        zoomMultiplier={zoomMultiplier}
                        isPresentation={false}
                        onChangeZoomMultiplier={setZoomMultiplier}
                      />
                    </div>
                  </div>
                </div>
              )}

              {isAdmin && activeTab === "pdf" && (
                <div className="flex-1 h-full overflow-hidden">
                  <PdfViewer
                    song={activeSong}
                    activeLineId={activeLineId}
                    onLineClick={setActiveLineId}
                    isCompareMode={false}
                  />
                </div>
              )}
            </div>
          ) : (
            /* Blank catalog landing page */
            <div className="h-full flex flex-col items-center justify-center text-center p-8 font-sans">
              <div className="p-4 bg-zinc-100 dark:bg-zinc-900 rounded-full text-zinc-300 dark:text-zinc-700 mb-4 animate-pulse">
                <Music size={40} />
              </div>
              <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-sans">Your Songbook is Empty</h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-500 mt-2 max-w-sm leading-relaxed">
                {isAdmin 
                  ? "Import an existing PDF chord sheet, or start by creating a blank digital song sheet from scratch!"
                  : "Switch to Administrator mode in settings to import PDFs and populate your song book library."}
              </p>
              {isAdmin && (
                <div className="mt-6 flex items-center gap-3">
                  <button
                    onClick={handleAddBlankSong}
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-semibold shadow-md transition-colors cursor-pointer font-sans"
                  >
                    Create Blank Sheet
                  </button>
                  <button
                    onClick={() => {
                      const input = document.createElement("input");
                      input.type = "file";
                      input.multiple = true;
                      input.accept = ".pdf";
                      input.onchange = (e) => {
                        const files = (e.target as HTMLInputElement).files;
                        if (files && files.length > 0) handlePdfMultipleIngestion(Array.from(files));
                      };
                      input.click();
                    }}
                    className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-850 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer font-sans"
                  >
                    Import PDF Sheet
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Import Queue Dashboard */}
      <ImportQueueModal
        queue={importQueue}
        isOpen={isImportQueueOpen}
        onClose={() => setIsImportQueueOpen(false)}
        onCancelItem={handleCancelItem}
        onCancelAll={handleCancelAll}
        onClearFinished={handleClearFinished}
        onImportAnyway={handleImportAnyway}
        onSkipDuplicate={handleSkipDuplicate}
        onImportAllDuplicates={handleImportAllDuplicates}
        autoAllowDuplicates={autoAllowDuplicates}
        onChangeAutoAllowDuplicates={setAutoAllowDuplicates}
      />

      {/* Export Dialog Popup */}
      {isExportOpen && activeSong && isAdmin && (
        <ExportDialog
          song={transposedActiveSong || activeSong}
          onClose={() => setIsExportOpen(false)}
        />
      )}

      {/* Role / Settings Modal (PWA Installation Aware) */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        userRole={userRole}
        onChangeUserRole={(role) => {
          setUserRole(role);
          localStorage.setItem("user_role", role);
          if (role === "musician") {
            setActiveTab("editor");
          }
        }}
        autoAllowDuplicates={autoAllowDuplicates}
        onChangeAutoAllowDuplicates={setAutoAllowDuplicates}
        isInstallable={isInstallable}
        onInstallApp={handleInstallApp}
        onOpenUserManagement={() => setIsUserManagementOpen(true)}

        // --- SUPABASE CONNECTIVITY ---
        currentUser={currentUser}
        isSupabaseConfigured={isSupabaseConfigured}
        onSignIn={async (email, password) => {
          const { error } = await signInUser(email, password);
          if (error) return error;
          
          const { user, role, profile } = await getCurrentUserSession();
          if (user) {
            setCurrentUser(user);
            setUserRole(role);
            setCurrentUserProfile(profile);
            localStorage.setItem("user_role", role);
            setSupabaseStatus("connected");

            if (role === "super_admin") {
              fetchUserProfiles().then(setUserProfiles);
            }

            // Fetch fresh cloud shared and personal songs
            const { songs: cloudSongs } = await fetchSongsFromCloud();
            if (cloudSongs && cloudSongs.length > 0) {
              const shared = cloudSongs.filter(s => !s.isPersonal && !s.inTrash);
              const personal = cloudSongs.filter(s => s.isPersonal && s.ownerId === user.id && !s.inTrash);
              setSongs(shared);
              saveSongs(shared);
              setPersonalSongs(personal);
              personal.forEach(p => savePersonalSongToDB(p));
            }
            const cloudFavs = await fetchFavoritesFromCloud();
            if (cloudFavs) setFavorites(cloudFavs);
            const cloudPlaylists = await fetchPlaylistsFromCloud();
            if (cloudPlaylists) {
              const formattedPlaylists = cloudPlaylists.map(cp => ({
                id: cp.id,
                title: cp.title,
                song_ids: cp.song_ids || [],
                created_at: cp.created_at
              }));
              setPlaylists(formattedPlaylists);
              formattedPlaylists.forEach(cp => savePlaylistToDB(cp));
            }
            if (role === "super_admin") {
              const cloudLogs = await fetchActivityLogsFromCloud();
              if (cloudLogs) setActivityLogs(cloudLogs);
            }
          }
          return null;
        }}
        onSignUp={async (email, password, role) => {
          const { error } = await signUpUser(email, password, role);
          if (error) return error;

          // Auto sign in
          const { error: signInErr } = await signInUser(email, password);
          if (signInErr) return signInErr;

          const { user, role: userRoleVal, profile } = await getCurrentUserSession();
          if (user) {
            setCurrentUser(user);
            setUserRole(userRoleVal);
            setCurrentUserProfile(profile);
            localStorage.setItem("user_role", userRoleVal);
            setSupabaseStatus("connected");

            if (userRoleVal === "super_admin") {
              fetchUserProfiles().then(setUserProfiles);
            }
          }
          return null;
        }}
        onSignOut={async () => {
          await signOutUser();
          setCurrentUser(null);
          setCurrentUserProfile(null);
          setSupabaseStatus("disconnected");
          setPersonalSongs([]);
          getSongsFromDB().then(setSongs);
          getPlaylistsFromDB().then(setPlaylists);
          getFavoritesFromDB().then(setFavorites);
        }}
      />

      {currentUserProfile?.needs_password_change && (
        <ForcePasswordChangeModal
          onPasswordChanged={async (newPassword) => {
            const { error } = await updateCurrentUserPassword(newPassword);
            if (error) return error;
            
            // Re-fetch current user session to update needs_password_change state
            const { profile } = await getCurrentUserSession();
            setCurrentUserProfile(profile);
            return null;
          }}
        />
      )}

      {isUserManagementOpen && (
        <UserManagementModal
          isOpen={true}
          onClose={() => setIsUserManagementOpen(false)}
          currentUser={currentUser}
        />
      )}

      {/* Beautiful Custom Delete Confirmation Modal */}
      {songToDeleteId && (
        <DeleteConfirmModal
          isOpen={true}
          songTitle={(songs.find(s => s.id === songToDeleteId) || personalSongs.find(s => s.id === songToDeleteId))?.metadata.title || "Selected Song"}
          onClose={() => setSongToDeleteId(null)}
          onConfirm={() => {
            handleDeleteSong(songToDeleteId, songToDeleteIsPersonal);
            setSongToDeleteId(null);
          }}
        />
      )}

      {/* Trash Bin Modal */}
      {isTrashOpen && isAdmin && (
        <TrashBinModal
          isOpen={true}
          onClose={() => setIsTrashOpen(false)}
          onTrashUpdated={() => {
            setTrashCount(getTrashSongs().length);
            // Refresh list of songs
            setSongs(getStoredSongs());
          }}
        />
      )}

      {/* Bulk Delete Confirm Modal */}
      {songsToBulkDelete.length > 0 && isAdmin && (
        <BulkDeleteConfirmModal
          isOpen={true}
          count={songsToBulkDelete.length}
          onClose={() => setSongsToBulkDelete([])}
          onConfirm={handleConfirmBulkDelete}
        />
      )}

    </div>
  );
}
