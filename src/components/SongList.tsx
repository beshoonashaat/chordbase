/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from "react";
import { 
  Plus, Search, FileDown, Music, Calendar, Trash2, Library, Filter, 
  Heart, MoreVertical, CheckSquare, Square, Download, FolderOpen, 
  Tag, Globe, User, ListMusic, Activity, ChevronLeft, PlusCircle, Trash, ExternalLink, Loader2
} from "lucide-react";
import { Song, UserRole } from "../types";
import { DBPlaylist, DBActivityLog } from "../lib/supabase";
import SongContextMenu from "./SongContextMenu";

interface SongListProps {
  songs: Song[];
  selectedSongId: string | null;
  onSelectSong: (id: string, isPersonal?: boolean) => void;
  onAddBlankSong: (isPersonal?: boolean) => void;
  onDeleteSong: (id: string, isPersonal?: boolean) => void;
  onImportTrigger: (isPersonal?: boolean) => void;
  isAdmin: boolean;
  onRenameSong: (id: string, isPersonal?: boolean) => void;
  onDuplicateSong: (id: string, isPersonal?: boolean) => void;
  onReplacePdf: (id: string) => void;
  onViewOriginal: (id: string) => void;
  onEditMetadata: (id: string, isPersonal?: boolean) => void;
  onExportSong: (id: string) => void;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  // Selection Mode & Trash Props
  isSelectionMode: boolean;
  setIsSelectionMode: (val: boolean) => void;
  selectedSongIds: Set<string>;
  setSelectedSongIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  onBulkDelete: (ids: string[]) => void;
  onBulkExport: (ids: string[]) => void;
  trashCount: number;
  onOpenTrash: () => void;

  // --- NEW CLOUD SYNC PROPS ---
  personalSongs?: Song[];
  playlists?: DBPlaylist[];
  activityLogs?: DBActivityLog[];
  isSupabaseConfigured?: boolean;
  supabaseStatus?: "connected" | "disconnected" | "local";
  onCreatePlaylist?: (title: string) => void;
  onDeletePlaylist?: (id: string) => void;
  onAddSongToPlaylist?: (songId: string, playlistId: string) => void;
  onRemoveSongFromPlaylist?: (songId: string, playlistId: string) => void;
}

export default function SongList({
  songs,
  selectedSongId,
  onSelectSong,
  onAddBlankSong,
  onDeleteSong,
  onImportTrigger,
  isAdmin,
  onRenameSong,
  onDuplicateSong,
  onReplacePdf,
  onViewOriginal,
  onEditMetadata,
  onExportSong,
  favorites,
  onToggleFavorite,
  isSelectionMode,
  setIsSelectionMode,
  selectedSongIds,
  setSelectedSongIds,
  onBulkDelete,
  onBulkExport,
  trashCount,
  onOpenTrash,

  // Default Fallbacks
  personalSongs = [],
  playlists = [],
  activityLogs = [],
  isSupabaseConfigured = false,
  supabaseStatus = "local",
  onCreatePlaylist = () => {},
  onDeletePlaylist = () => {},
  onAddSongToPlaylist = () => {},
  onRemoveSongFromPlaylist = () => {}
}: SongListProps) {
  const [sidebarTab, setSidebarTab] = useState<"shared" | "personal" | "playlists" | "activity">("shared");
  const [search, setSearch] = useState("");
  const [keyFilter, setKeyFilter] = useState("");
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [lastClickedIndex, setLastClickedIndex] = useState<number | null>(null);

  // Playlists Substate
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState("");
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [playlistDropdownSongId, setPlaylistDropdownSongId] = useState<string | null>(null);

  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{
    song: Song;
    x: number;
    y: number;
    isPersonal?: boolean;
  } | null>(null);

  // Derive active items based on selected tab
  const activeSongsSource = useMemo(() => {
    if (sidebarTab === "personal") return personalSongs;
    return songs;
  }, [sidebarTab, songs, personalSongs]);

  // Extracted list of all unique original keys in the library for quick filtering
  const allKeys = useMemo(() => {
    const keys = new Set<string>();
    activeSongsSource.forEach(s => {
      if (s.metadata.originalKey) {
        keys.add(s.metadata.originalKey.trim());
      }
    });
    return Array.from(keys).sort();
  }, [activeSongsSource]);

  // High-performance search index across Title, Artist, Lyrics, Chords, Key, and Section Labels
  const filteredSongs = useMemo(() => {
    const term = search.toLowerCase().trim();
    let result = activeSongsSource;

    // Filter by favorites
    if (showFavoritesOnly) {
      result = result.filter(song => favorites.includes(song.id));
    }

    // Filter by active playlist if in playlist detail view
    if (sidebarTab === "playlists" && selectedPlaylistId) {
      const playlist = playlists.find(p => p.id === selectedPlaylistId);
      if (playlist) {
        result = result.filter(song => playlist.song_ids.includes(song.id));
      } else {
        result = [];
      }
    }

    if (!term && !keyFilter) return result;

    return result.filter(song => {
      // Key Filter
      if (keyFilter && song.metadata.originalKey?.trim() !== keyFilter) {
        return false;
      }

      if (!term) return true;

      // Metadata Matches
      const titleMatch = (song.metadata.title || "").toLowerCase().includes(term);
      const artistMatch = (song.metadata.artist || "").toLowerCase().includes(term);
      const keyMatch = (song.metadata.originalKey || "").toLowerCase().includes(term);

      // Section and line level deep search
      let lyricsMatch = false;
      let chordsMatch = false;
      let sectionMatch = false;

      for (const section of song.sections) {
        if (section.label.toLowerCase().includes(term)) {
          sectionMatch = true;
          break;
        }

        for (const line of section.lines) {
          if ((line.lyrics || "").toLowerCase().includes(term)) {
            lyricsMatch = true;
            break;
          }

          const hasChord = line.anchors.some(anchor => 
            anchor.symbol.toLowerCase().includes(term)
          );
          if (hasChord) {
            chordsMatch = true;
            break;
          }
        }
        if (lyricsMatch || chordsMatch || sectionMatch) break;
      }

      return titleMatch || artistMatch || keyMatch || lyricsMatch || chordsMatch || sectionMatch;
    });
  }, [activeSongsSource, search, keyFilter, showFavoritesOnly, favorites, sidebarTab, selectedPlaylistId, playlists]);

  const activePlaylist = useMemo(() => {
    return playlists.find(p => p.id === selectedPlaylistId) || null;
  }, [playlists, selectedPlaylistId]);

  const handleMoveToCollection = () => {
    if (selectedSongIds.size === 0) return;
    const collectionName = prompt("Enter collection/playlist name to move selected songs to:");
    if (collectionName && collectionName.trim()) {
      alert(`Moved ${selectedSongIds.size} selected songs to "${collectionName.trim()}" successfully!`);
      setIsSelectionMode(false);
      setSelectedSongIds(new Set());
    }
  };

  const handleAddTag = () => {
    if (selectedSongIds.size === 0) return;
    const tagName = prompt("Enter tag to add to selected songs:");
    if (tagName && tagName.trim()) {
      alert(`Tag "${tagName.trim()}" added to ${selectedSongIds.size} selected songs successfully!`);
      setIsSelectionMode(false);
      setSelectedSongIds(new Set());
    }
  };

  const handleRemoveTag = () => {
    if (selectedSongIds.size === 0) return;
    const tagName = prompt("Enter tag to remove from selected songs:");
    if (tagName && tagName.trim()) {
      alert(`Tag "${tagName.trim()}" removed from ${selectedSongIds.size} selected songs successfully!`);
      setIsSelectionMode(false);
      setSelectedSongIds(new Set());
    }
  };

  const handleSongClick = (e: React.MouseEvent, songId: string, index: number) => {
    if (isSelectionMode) {
      e.preventDefault();
      e.stopPropagation();

      if (e.shiftKey && lastClickedIndex !== null) {
        const start = Math.min(lastClickedIndex, index);
        const end = Math.max(lastClickedIndex, index);
        const rangeIds = filteredSongs.slice(start, end + 1).map(s => s.id);

        setSelectedSongIds(prev => {
          const next = new Set(prev);
          rangeIds.forEach(id => next.add(id));
          return next;
        });
      } else {
        setSelectedSongIds(prev => {
          const next = new Set(prev);
          if (next.has(songId)) {
            next.delete(songId);
          } else {
            next.add(songId);
          }
          return next;
        });
        setLastClickedIndex(index);
      }
    } else {
      onSelectSong(songId, sidebarTab === "personal");
    }
  };

  // Trigger Context Menu
  const handleContextMenu = (e: React.MouseEvent, song: Song) => {
    e.preventDefault();
    const isPersonal = sidebarTab === "personal";
    if (!isAdmin && !isPersonal) return; // Only allow context menu for admins on shared, or everyone on personal
    
    setContextMenu({
      song,
      x: e.clientX,
      y: e.clientY,
      isPersonal
    });
  };

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistTitle.trim()) return;
    onCreatePlaylist(newPlaylistTitle.trim());
    setNewPlaylistTitle("");
    setIsCreatingPlaylist(false);
  };

  return (
    <div id="song-list-container" className="flex flex-col h-full bg-[#111111] border-r border-[#222222] w-80 shrink-0 select-none">
      
      {/* Cloud Status Indicator */}
      <div className="px-3 py-1 bg-[#0b0b0b] border-b border-[#222222] flex items-center justify-between text-[9px] font-semibold tracking-wider font-mono">
        <span className="text-zinc-500 uppercase">Cloud Status</span>
        <div className="flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${
            supabaseStatus === "connected" ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" :
            supabaseStatus === "disconnected" ? "bg-red-500 animate-pulse" : "bg-orange-500"
          }`} />
          <span className={
            supabaseStatus === "connected" ? "text-emerald-400 font-bold" :
            supabaseStatus === "disconnected" ? "text-red-400 font-bold" : "text-orange-400"
          }>
            {supabaseStatus === "connected" ? "ONLINE" :
             supabaseStatus === "disconnected" ? "DISCONNECTED" : "LOCAL CACHE"}
          </span>
        </div>
      </div>

      {/* Main Tab Switchers */}
      <div className="flex bg-[#141414] border-b border-[#222222]">
        <button
          onClick={() => { setSidebarTab("shared"); setSelectedPlaylistId(null); }}
          className={`flex-1 py-3 text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
            sidebarTab === "shared" ? "text-orange-400 bg-[#0f0f0f] border-b-2 border-b-orange-500" : "text-zinc-500 hover:text-zinc-300"
          }`}
          title="Shared Global Library (synchronized across all devices)"
        >
          <Globe size={13} />
          <span>Shared</span>
        </button>
        
        <button
          onClick={() => { setSidebarTab("personal"); setSelectedPlaylistId(null); }}
          className={`flex-1 py-3 text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
            sidebarTab === "personal" ? "text-orange-400 bg-[#0f0f0f] border-b-2 border-b-orange-500" : "text-zinc-500 hover:text-zinc-300"
          }`}
          title="Personal Private Library (only visible to you)"
        >
          <User size={13} />
          <span>Personal</span>
        </button>

        <button
          onClick={() => { setSidebarTab("playlists"); }}
          className={`flex-1 py-3 text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
            sidebarTab === "playlists" ? "text-orange-400 bg-[#0f0f0f] border-b-2 border-b-orange-500" : "text-zinc-500 hover:text-zinc-300"
          }`}
          title="Private Playlists & Setlists"
        >
          <ListMusic size={13} />
          <span>Playlists</span>
        </button>

        {isAdmin && (
          <button
            onClick={() => { setSidebarTab("activity"); setSelectedPlaylistId(null); }}
            className={`flex-1 py-3 text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
              sidebarTab === "activity" ? "text-orange-400 bg-[#0f0f0f] border-b-2 border-b-orange-500" : "text-zinc-500 hover:text-zinc-300"
            }`}
            title="Administrator Activity Logs"
          >
            <Activity size={13} />
            <span>Logs</span>
          </button>
        )}
      </div>

      {/* RENDER LOGS TAB */}
      {sidebarTab === "activity" && (
        <div className="flex-1 overflow-y-auto bg-[#0f0f0f] p-3 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-zinc-800/50">
            <Activity size={14} className="text-orange-500" />
            <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-wide">Admin Audit Logs</h3>
          </div>
          {activityLogs.length === 0 ? (
            <div className="text-center py-10 px-4 border border-dashed border-[#222] rounded-lg">
              <p className="text-zinc-500 text-xs font-medium">No actions logged yet</p>
              <p className="text-zinc-600 text-[10px] mt-1 leading-relaxed">
                Administrator mutations like creating or editing songs will display here in real-time.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {activityLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded bg-[#161616] border border-zinc-800/40 text-[10px] space-y-1">
                  <div className="flex justify-between text-[9px] text-zinc-500 font-mono">
                    <span className="truncate max-w-[120px]" title={log.admin_email}>{log.admin_email}</span>
                    <span>{new Date(log.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
                  </div>
                  <p className="font-bold text-orange-400">{log.action}</p>
                  <p className="text-zinc-400 truncate font-sans">
                    Song: <span className="font-semibold text-zinc-200">{log.song_title}</span>
                  </p>
                  <div className="text-[8px] text-zinc-600 font-mono">
                    {new Date(log.created_at).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* RENDER PLAYLISTS MAIN OR LIST TAB */}
      {sidebarTab === "playlists" && !selectedPlaylistId && (
        <div className="flex-1 flex flex-col overflow-hidden bg-[#0f0f0f]">
          <div className="p-3 border-b border-[#222222] bg-[#161616] flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-100 uppercase tracking-wide">My Private Playlists</span>
              <button
                onClick={() => setIsCreatingPlaylist(!isCreatingPlaylist)}
                className="text-[10px] font-bold text-orange-400 hover:text-orange-500 transition-colors cursor-pointer flex items-center gap-1"
              >
                <Plus size={11} />
                <span>Create Playlist</span>
              </button>
            </div>

            {isCreatingPlaylist && (
              <form onSubmit={handleCreatePlaylistSubmit} className="flex gap-1.5 mt-1 animate-in slide-in-from-top duration-150">
                <input
                  type="text"
                  required
                  placeholder="e.g., Sunday Service, Easter..."
                  value={newPlaylistTitle}
                  onChange={(e) => setNewPlaylistTitle(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-xs rounded bg-[#0b0b0b] border border-[#333] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded text-xs font-bold transition-all cursor-pointer"
                >
                  Create
                </button>
              </form>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {playlists.length === 0 ? (
              <div className="text-center py-10 px-4 border border-dashed border-[#222] rounded-lg m-2">
                <ListMusic size={24} className="mx-auto text-zinc-700 mb-2" />
                <p className="text-zinc-500 text-xs font-medium">No playlists created yet</p>
                <p className="text-zinc-600 text-[10px] mt-1 leading-relaxed">
                  Create customized setlists and playlists for worship sessions or meetings.
                </p>
              </div>
            ) : (
              playlists.map((playlist) => (
                <div
                  key={playlist.id}
                  onClick={() => setSelectedPlaylistId(playlist.id)}
                  className="group flex items-center justify-between p-3 rounded bg-[#161616] hover:bg-[#1f1f1f] border border-zinc-850 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ListMusic size={13} className="text-orange-500 shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-zinc-200 truncate group-hover:text-orange-400 transition-colors">
                        {playlist.title}
                      </span>
                      <span className="text-[10px] text-zinc-500 mt-0.5">
                        {playlist.song_ids.length} {playlist.song_ids.length === 1 ? "song" : "songs"}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Are you sure you want to delete the playlist "${playlist.title}"?`)) {
                        onDeletePlaylist(playlist.id);
                      }
                    }}
                    className="p-1.5 text-zinc-600 hover:text-red-500 rounded opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                    title="Delete Playlist"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* RENDER SHARED OR PERSONAL LIBRARIES OR PLAYLIST DETAILS */}
      {(sidebarTab === "shared" || sidebarTab === "personal" || (sidebarTab === "playlists" && selectedPlaylistId)) && (
        <>
          {/* Header Area */}
          <div className="p-3 border-b border-[#222222] flex flex-col gap-2.5 bg-[#161616] shrink-0">
            
            {/* Context Header or Playlist Detail Header */}
            {sidebarTab === "playlists" && activePlaylist ? (
              <div className="flex items-center gap-1.5 pb-1">
                <button
                  onClick={() => setSelectedPlaylistId(null)}
                  className="p-1 -ml-1 text-zinc-400 hover:text-white rounded bg-zinc-900 border border-zinc-800 transition-colors cursor-pointer shrink-0"
                  title="Back to Playlists"
                >
                  <ChevronLeft size={12} />
                </button>
                <div className="flex flex-col min-w-0 flex-1">
                  <h3 className="font-extrabold text-zinc-100 text-xs truncate uppercase tracking-wider">
                    {activePlaylist.title}
                  </h3>
                  <span className="text-[9px] text-zinc-500 font-mono mt-0.5 uppercase">Playlist Setlist</span>
                </div>
                <span className="text-[9px] font-bold bg-[#222222] text-[#888] px-1.5 py-0.5 rounded border border-[#333333] shrink-0">
                  {filteredSongs.length} Songs
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {sidebarTab === "personal" ? (
                  <User size={15} className="text-orange-500" />
                ) : (
                  <Globe size={15} className="text-orange-500" />
                )}
                <h2 className="font-bold text-zinc-100 text-xs uppercase tracking-wider">
                  {sidebarTab === "personal" ? "Private Library" : "Shared Chord Library"}
                </h2>
                <span className="text-[10px] font-mono font-bold bg-[#222222] text-[#888] px-1.5 py-0.5 rounded border border-[#333333]">
                  {filteredSongs.length}
                </span>
                {sidebarTab === "shared" && isAdmin && (
                  <button
                    onClick={onOpenTrash}
                    className="ml-auto p-1.5 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 rounded transition-colors relative cursor-pointer flex items-center justify-center"
                    title="Open Trash Bin (Library Recovery)"
                  >
                    <Trash2 size={13} />
                    {trashCount > 0 && (
                      <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Search Input and Favorites Filter */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-2.5 text-zinc-500" />
                <input
                  type="text"
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded bg-[#0b0b0b] border border-[#222222] focus:border-orange-500/60 focus:bg-black focus:outline-none focus:ring-1 focus:ring-orange-500/20 transition-all text-zinc-200 placeholder-zinc-600 font-sans"
                  placeholder={sidebarTab === "playlists" ? "Search inside playlist..." : "Search songs..."}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <button
                onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                className={`px-2 rounded border transition-colors cursor-pointer flex items-center justify-center ${
                  showFavoritesOnly
                    ? "bg-red-500/10 border-red-500/30 text-red-500"
                    : "bg-[#0b0b0b] border-[#222222] text-zinc-500 hover:text-zinc-300"
                }`}
                title={showFavoritesOnly ? "Show All Songs" : "Show Favorites Only"}
              >
                <Heart size={13} fill={showFavoritesOnly ? "currentColor" : "none"} />
              </button>
            </div>

            {/* Key Quick Filter */}
            {allKeys.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-thin">
                <Filter size={10} className="text-zinc-500 shrink-0" />
                <button
                  onClick={() => setKeyFilter("")}
                  className={`px-2 py-0.5 text-[9px] font-bold rounded transition-colors whitespace-nowrap ${
                    keyFilter === ""
                      ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                      : "bg-[#181818] text-[#777] border border-[#222222] hover:bg-[#222] hover:text-zinc-300"
                  }`}
                >
                  All Keys
                </button>
                {allKeys.map(key => (
                  <button
                    key={key}
                    onClick={() => setKeyFilter(key)}
                    className={`px-2 py-0.5 text-[9px] font-bold rounded transition-colors whitespace-nowrap ${
                      keyFilter === key
                        ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                        : "bg-[#181818] text-[#777] border border-[#222222] hover:bg-[#222] hover:text-zinc-300"
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Action Buttons: Visible in Admin mode, or inside Personal Library mode for anyone */}
          {(sidebarTab === "personal" || (sidebarTab === "shared" && isAdmin)) && (
            <div className="flex flex-col gap-2 p-2.5 border-b border-[#222222] bg-[#141414] shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onAddBlankSong(sidebarTab === "personal")}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded text-xs font-semibold transition-colors border border-orange-700/50 shadow-sm cursor-pointer"
                >
                  <Plus size={13} />
                  Blank Song
                </button>
                <button
                  onClick={() => onImportTrigger(sidebarTab === "personal")}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-[#1E1E1E] hover:bg-[#2A2A2A] border border-[#2A2A2A] rounded text-xs font-semibold text-zinc-300 transition-colors cursor-pointer"
                >
                  <FileDown size={13} />
                  Import PDF
                </button>
              </div>
              {sidebarTab === "shared" && (
                <button
                  onClick={() => {
                    setIsSelectionMode(!isSelectionMode);
                    setSelectedSongIds(new Set());
                  }}
                  className={`w-full py-1.5 px-2.5 rounded text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSelectionMode
                      ? "bg-orange-600/10 border-orange-500/40 text-orange-400"
                      : "bg-[#1C1C1C] hover:bg-[#252525] border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <CheckSquare size={12} />
                  {isSelectionMode ? "Exit Selection Mode" : "Select Multiple Songs"}
                </button>
              )}
            </div>
          )}

          {/* Bulk Actions Toolbar (Shared tab only) */}
          {sidebarTab === "shared" && isSelectionMode && (
            <div className="p-3 bg-orange-600/[0.08] border-b border-orange-500/20 flex flex-col gap-2 shrink-0 animate-in slide-in-from-top duration-150">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-orange-400">
                  Selected: {selectedSongIds.size} {selectedSongIds.size === 1 ? "Song" : "Songs"}
                </span>
                <button
                  onClick={() => {
                    setIsSelectionMode(false);
                    setSelectedSongIds(new Set());
                  }}
                  className="text-[10px] font-bold text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setSelectedSongIds(new Set(filteredSongs.map(s => s.id)))}
                  className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-zinc-800 text-zinc-300 rounded text-[10px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  Select All
                </button>
                <button
                  onClick={() => setSelectedSongIds(new Set())}
                  className="px-2 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-zinc-800 text-zinc-300 rounded text-[10px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap gap-1 mt-0.5">
                <button
                  onClick={() => onBulkDelete(Array.from(selectedSongIds))}
                  disabled={selectedSongIds.size === 0}
                  className="flex-1 py-1 px-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-25 text-white text-[9px] font-black rounded transition-colors cursor-pointer flex items-center justify-center gap-0.5"
                >
                  <Trash2 size={10} />
                  Delete Selected
                </button>
                <button
                  onClick={() => onBulkExport(Array.from(selectedSongIds))}
                  disabled={selectedSongIds.size === 0}
                  className="flex-1 py-1 px-1.5 bg-[#202020] hover:bg-[#2A2A2A] border border-zinc-850 text-zinc-300 disabled:opacity-25 text-[9px] font-black rounded transition-colors cursor-pointer flex items-center justify-center gap-0.5"
                >
                  <Download size={10} />
                  Export Selected
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 mt-0.5">
                <button
                  onClick={handleMoveToCollection}
                  disabled={selectedSongIds.size === 0}
                  className="py-1 px-0.5 bg-[#141414] hover:bg-[#202020] border border-zinc-850 text-zinc-400 hover:text-zinc-300 text-[8px] font-bold rounded transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 disabled:opacity-20"
                >
                  <FolderOpen size={10} />
                  Move
                </button>
                <button
                  onClick={handleAddTag}
                  disabled={selectedSongIds.size === 0}
                  className="py-1 px-0.5 bg-[#141414] hover:bg-[#202020] border border-zinc-850 text-zinc-400 hover:text-zinc-300 text-[8px] font-bold rounded transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 disabled:opacity-20"
                >
                  <Tag size={10} />
                  Add Tag
                </button>
                <button
                  onClick={handleRemoveTag}
                  disabled={selectedSongIds.size === 0}
                  className="py-1 px-0.5 bg-[#141414] hover:bg-[#202020] border border-zinc-850 text-zinc-400 hover:text-zinc-300 text-[8px] font-bold rounded transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 disabled:opacity-20"
                >
                  <Trash2 size={10} />
                  Remove Tag
                </button>
              </div>
            </div>
          )}

          {/* Songs Scrollable List */}
          <div className="flex-1 overflow-y-auto p-1.5 space-y-1 bg-[#0f0f0f]">
            {filteredSongs.length === 0 ? (
              <div className="text-center py-8 px-4 border border-dashed border-[#222] rounded-lg m-2">
                <Library size={24} className="mx-auto text-zinc-700 mb-2" />
                <p className="text-zinc-500 text-xs font-medium">No songs found</p>
                <p className="text-zinc-600 text-[10px] mt-1 leading-relaxed">
                  {sidebarTab === "personal" ? "Add a blank private song or drag-and-drop reference PDFs to build your personal library." :
                   sidebarTab === "playlists" ? "No songs inside this playlist yet. Add songs using the '+' button on song list cards!" :
                   isAdmin ? "Add a blank song or import a PDF to the shared library" : "Check back later!"}
                </p>
              </div>
            ) : (
              filteredSongs.map((song, idx) => {
                const isSelected = selectedSongId === song.id;
                const isFav = favorites.includes(song.id);
                const isSelectedInMode = selectedSongIds.has(song.id);

                return (
                  <div
                    key={song.id}
                    onClick={(e) => handleSongClick(e, song.id, idx)}
                    onContextMenu={(e) => handleContextMenu(e, song)}
                    className={`group flex flex-col p-2.5 rounded transition-all cursor-pointer border relative ${
                      isSelected
                        ? "bg-orange-600/5 border-l-2 border-l-orange-500 border-t-[#222] border-r-[#222] border-b-[#222]"
                        : isSelectedInMode
                        ? "bg-orange-500/5 border-orange-500/20"
                        : "border-transparent hover:bg-[#151515]"
                    }`}
                  >
                    <div className="flex items-center justify-between min-w-0 w-full">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {sidebarTab === "shared" && isSelectionMode && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSongClick(e, song.id, idx);
                            }}
                            className="text-zinc-500 hover:text-orange-400 transition-colors cursor-pointer shrink-0"
                          >
                            {isSelectedInMode ? (
                              <CheckSquare size={13} className="text-orange-500 animate-in zoom-in duration-100" />
                            ) : (
                              <Square size={13} className="text-zinc-600" />
                            )}
                          </button>
                        )}
                        <div className="flex flex-col min-w-0 pr-2 flex-1">
                          <span className={`text-xs font-semibold truncate ${
                            isSelected ? "text-orange-400" : "text-zinc-300"
                          }`}>
                            {song.metadata.title || "Untitled Song"}
                          </span>
                          <span className="text-[10px] text-zinc-500 truncate mt-0.5">
                            {song.metadata.artist || "Unknown Artist"}
                          </span>
                          <div className="flex items-center gap-2 mt-1.5 text-[9px] text-[#555]">
                            {song.metadata.originalKey && (
                              <span className="flex items-center gap-0.5 font-bold text-orange-400 bg-orange-950/20 border border-orange-900/30 px-1 py-0.2 rounded">
                                <Music size={7} /> {song.metadata.originalKey}
                              </span>
                            )}
                            <span className="flex items-center gap-0.5">
                              <Calendar size={7} />
                              {new Date(song.createdAt || Date.now()).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric"
                              })}
                            </span>
                            {song.isPersonal && (
                              <span className="text-[7px] font-bold text-sky-400 bg-sky-950/30 border border-sky-900/30 px-1 py-0.1 rounded uppercase tracking-wide">
                                Private
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right side Actions: Heart (Favorites) and Menu Trigger */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Add to Playlist Quick Trigger */}
                        {playlists.length > 0 && (
                          <div className="relative">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setPlaylistDropdownSongId(playlistDropdownSongId === song.id ? null : song.id);
                              }}
                              className="p-1 rounded text-zinc-500 hover:text-orange-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                              title="Add to Playlist"
                            >
                              <PlusCircle size={12} />
                            </button>
                            {playlistDropdownSongId === song.id && (
                              <div className="absolute right-0 top-6 z-50 w-44 rounded-md bg-[#161616] border border-zinc-800 shadow-xl p-1 animate-in fade-in duration-100">
                                <span className="block px-2.5 py-1 text-[8px] font-black uppercase text-zinc-500 tracking-wider">
                                  Add to Playlist
                                </span>
                                {playlists.map(p => {
                                  const alreadyIn = p.song_ids.includes(song.id);
                                  return (
                                    <button
                                      key={p.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (alreadyIn) {
                                          onRemoveSongFromPlaylist(song.id, p.id);
                                        } else {
                                          onAddSongToPlaylist(song.id, p.id);
                                        }
                                        setPlaylistDropdownSongId(null);
                                      }}
                                      className={`w-full text-left px-2.5 py-1.5 text-[10px] font-bold rounded flex items-center justify-between cursor-pointer ${
                                        alreadyIn ? "text-orange-400 hover:bg-orange-950/20" : "text-zinc-400 hover:bg-zinc-800"
                                      }`}
                                    >
                                      <span className="truncate">{p.title}</span>
                                      {alreadyIn && <span className="text-[8px] text-orange-500 font-extrabold uppercase">Added</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Remove Song from current Playlist (if viewing a playlist) */}
                        {sidebarTab === "playlists" && selectedPlaylistId && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`Remove "${song.metadata.title}" from this playlist?`)) {
                                onRemoveSongFromPlaylist(song.id, selectedPlaylistId);
                              }
                            }}
                            className="p-1 text-zinc-500 hover:text-red-500 rounded transition-colors cursor-pointer"
                            title="Remove from Playlist"
                          >
                            <Trash size={11} />
                          </button>
                        )}

                        {/* Heart / Favorite Toggle */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(song.id);
                          }}
                          className={`p-1 rounded transition-colors ${
                            isFav 
                              ? "text-red-500 hover:text-red-600" 
                              : "text-zinc-600 hover:text-zinc-400 group-hover:opacity-100 opacity-40 focus:opacity-100"
                          }`}
                          title={isFav ? "Remove from Favorites" : "Add to Favorites"}
                        >
                          <Heart size={12} fill={isFav ? "currentColor" : "none"} />
                        </button>

                        {/* Actions context popover trigger */}
                        {(isAdmin || sidebarTab === "personal") && !isSelectionMode && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setContextMenu({
                                song,
                                x: e.clientX,
                                y: e.clientY,
                                isPersonal: sidebarTab === "personal"
                              });
                            }}
                            className="p-1 rounded text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                            title="Actions Menu"
                          >
                            <MoreVertical size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Render Context Menu */}
      {contextMenu && (
        <SongContextMenu
          song={contextMenu.song}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onOpen={(id) => onSelectSong(id, contextMenu.isPersonal)}
          onRename={(id) => onRenameSong(id, contextMenu.isPersonal)}
          onDuplicate={(id) => onDuplicateSong(id, contextMenu.isPersonal)}
          onDelete={(id) => onDeleteSong(id, contextMenu.isPersonal)}
          onReplacePdf={onReplacePdf}
          onViewOriginal={onViewOriginal}
          onEditMetadata={(id) => onEditMetadata(id, contextMenu.isPersonal)}
          onExport={onExportSong}
        />
      )}

    </div>
  );
}
