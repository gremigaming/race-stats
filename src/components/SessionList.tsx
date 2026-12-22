import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Flag,
  Route,
  Search,
  Timer,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { SESSION_LIST_TAB_STORAGE_KEY } from "../constants/storage";
import { useTelemetry } from "../context/TelemetryContext";
import {
  areSessionFiltersDefault,
  DEFAULT_FILTERS,
  matchesSessionFilters,
  useSessionFilters,
  type SessionTypeFilter,
} from "../hooks/useSessionFilters";
import { useGameScope } from "../hooks/useGameScope";
import { useSessionHistory } from "../hooks/useSessionList";
import type { SessionSummary } from "../types/telemetry";
import { cn } from "../utils/cn";
import {
  formatRelativeDate,
  formatSessionType,
  msToLapTime,
} from "../utils/format";
import {
  ALL_FORMULA_SCOPE_KEY,
  getSessionFormulaScopeKey,
} from "../utils/formulaScope";
import {
  isQualifyingSessionType,
  isTimeTrialSessionType,
} from "../utils/sessionTypes";
import { linkScopeKey, sessionsPath, tracksPath } from "../utils/routes";
import { readStoredString, writeStoredString } from "../utils/storage";
import {
  getTrackDisplayName,
  getTrackId,
  sortTracksByCalendar,
} from "../utils/tracks";
import { LoadingState } from "./ui/LoadingState";
import { SessionListActiveFilters } from "./SessionListActiveFilters";
import { SessionDatePicker } from "./SessionDatePicker";
import { SessionListFilterMenu } from "./SessionListFilterMenu";
import { SessionListItem } from "./SessionListItem";
import { resolveSessionMode } from "./sessionModeMeta";
import { TrackListItem, type TrackListBestLapKind } from "./TrackListItem";
import { HStack } from "./ui/Stack";
import { Tabs } from "./ui/Tabs";
import { SegmentedControl } from "./ui/SegmentedControl";

const SIDEBAR_TABS = [
  { value: "sessions", label: "Sessions", icon: CalendarDays },
  { value: "tracks", label: "Tracks", icon: Route },
] as const;

// Only Quali and Time Trial rows display a best-lap pill in the sidebar; the
// helper lets us bucket those two kinds into separate per-track bests so a
// fast Quali lap doesn't steal the purple highlight from the user's best TT.
function sessionBestLapKind(
  sessionType: string,
): TrackListBestLapKind | undefined {
  if (isTimeTrialSessionType(sessionType)) return "tt";
  if (isQualifyingSessionType(sessionType)) return "quali";
  return undefined;
}

/** Groups sessions by date for display */
function groupByDate(sessions: SessionSummary[]) {
  const groups: Record<string, SessionSummary[]> = {};
  for (const s of sessions) {
    const dateKey = s.date.split("T")[0];
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(s);
  }
  return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
}

/** Per-row mode label — null when the session has no applicable mode (e.g. offline Time Trial). */
function sessionModeLabel(s: SessionSummary): string | null {
  return resolveSessionMode(s.isOnline, s.aiDifficulty)?.label ?? null;
}

/**
 * Group-level mode label hoisted into the date header so matching rows can omit it.
 * Considers only sessions that *have* a mode — a Time Trial without AI doesn't break
 * the uniformity of a group full of AI 110 races. Rows whose own mode differs from
 * the label (e.g. an Online TT in an AI-110 group) still show their tag.
 */
function groupModeLabel(sessions: SessionSummary[]): string | null {
  const labels = new Set<string>();
  for (const s of sessions) {
    const label = sessionModeLabel(s);
    if (label != null) labels.add(label);
  }
  return labels.size === 1 ? (labels.values().next().value ?? null) : null;
}

const PAGE_SIZE = 50;
const SIDEBAR_TRACK_LIMIT = 5;
const SIDEBAR_SESSION_LIMIT = 5;

type SidebarTab = "sessions" | "tracks";

function representativeFormulaKey(
  sessions: SessionSummary[],
): string | undefined {
  return sessions[0] ? getSessionFormulaScopeKey(sessions[0]) : undefined;
}

function isSessionTrackBest(
  session: SessionSummary,
  bestTimeByTrack: Readonly<Record<string, number>>,
): boolean {
  if (!session.bestLapTimeMs) return false;
  const kind = sessionBestLapKind(session.sessionType);
  if (!kind) return false;
  const key = `${getTrackId(session.track)}::${getSessionFormulaScopeKey(session)}::${kind}`;
  return session.bestLapTimeMs === bestTimeByTrack[key];
}

interface TrackListBestLap {
  time: string;
  kind: TrackListBestLapKind;
  sessionCount: number;
}

function getTrackListBestLap(
  sessions: readonly SessionSummary[],
  formulaKey: string | undefined,
): TrackListBestLap | null {
  const counts: Record<TrackListBestLapKind, number> = { quali: 0, tt: 0 };
  let best:
    | { session: SessionSummary; kind: TrackListBestLapKind; timeMs: number }
    | undefined;

  for (const session of sessions) {
    const kind = sessionBestLapKind(session.sessionType);
    const timeMs = session.bestLapTimeMs;
    if (
      getSessionFormulaScopeKey(session) !== formulaKey ||
      session.isSpectator === true ||
      !kind ||
      timeMs == null ||
      timeMs <= 0
    ) {
      continue;
    }

    counts[kind] += 1;
    if (!best || timeMs < best.timeMs) best = { session, kind, timeMs };
  }

  if (!best) return null;
  return {
    time: best.session.bestLapTime ?? msToLapTime(best.timeMs),
    kind: best.kind,
    sessionCount: counts[best.kind],
  };
}

/**
 * `section` pins the list to sessions or tracks and hides the tabs; the
 * league sidebar shows each one under its own folding menu item.
 */
export function SessionList({
  section,
  showAllSessions = false,
}: {
  section?: SidebarTab;
  showAllSessions?: boolean;
} = {}) {
  const { sessions, loading, error } = useSessionHistory();
  const { scopeKey, activeFormulaKey, formulaOptions, league } = useTelemetry();
  const game = useGameScope();
  const [storedTab, setTab] = useState<SidebarTab>(() =>
    readStoredString(SESSION_LIST_TAB_STORAGE_KEY, "session") === "tracks"
      ? "tracks"
      : "sessions",
  );
  const tab = section ?? storedTab;
  const [filters, setFilters] = useSessionFilters();
  const [page, setPage] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Keep the active tab scoped to this browser tab; filters are a longer-lived
  // preference shared with the dashboard via useSessionFilters().
  useEffect(() => {
    writeStoredString(SESSION_LIST_TAB_STORAGE_KEY, storedTab, "session");
  }, [storedTab]);

  useEffect(() => {
    setPage(0);
  }, [filters.type, filters.mode, selectedDate, searchQuery]);

  const updateFilters = (next: typeof filters) => {
    setFilters(next);
    setPage(0);
  };

  if (loading) {
    return <LoadingState variant="inline" label="Loading sessions" />;
  }

  if (error) {
    return <div className="p-4 text-sm text-behind">{error}</div>;
  }

  if (sessions.length === 0) {
    return (
      <div className="p-4 text-sm text-zinc-500">
        {league ? "No sessions in this period." : "No telemetry files found."}
      </div>
    );
  }

  if (!scopeKey && formulaOptions.length > 0) {
    return (
      <div className="p-4 text-sm text-zinc-500">
        Choose a game scope to view sessions.
      </div>
    );
  }

  // Formula scope is app-wide, then the sidebar filters narrow that same set so
  // the matching/total count can make a persisted filter's impact explicit.
  // Synthetic demo entries still populate the sidebar, but their extracted row
  // components keep them static because no detail JSON exists to navigate to.
  const scopedSessions = activeFormulaKey
    ? sessions.filter((s) => getSessionFormulaScopeKey(s) === activeFormulaKey)
    : sessions;
  const filteredSessions = scopedSessions.filter((s) =>
    matchesSessionFilters(s, filters),
  );
  const availableSessionDates = [
    ...new Set(filteredSessions.map((session) => session.date.split("T")[0])),
  ].sort();
  const filtersActive = !areSessionFiltersDefault(filters) || game.isFiltered;
  const resetFilters = () => {
    updateFilters(DEFAULT_FILTERS);
    game.setGame(ALL_FORMULA_SCOPE_KEY);
  };

  const dateFilteredSessions =
    showAllSessions && tab === "sessions" && selectedDate
      ? filteredSessions.filter(
          (session) => session.date.split("T")[0] === selectedDate,
        )
      : filteredSessions;
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const searchedSessions = normalizedSearch
    ? dateFilteredSessions.filter((session) => {
        const searchableText = [
          getTrackDisplayName(session.track),
          session.track,
          formatSessionType(session.sessionType, session.formula),
          session.formula,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase();
        return searchableText.includes(normalizedSearch);
      })
    : dateFilteredSessions;
  const orderedSessions = [...searchedSessions].sort((a, b) => {
    const aDate = Date.parse(a.date);
    const bDate = Date.parse(b.date);
    return (
      (Number.isFinite(bDate) ? bDate : 0) -
      (Number.isFinite(aDate) ? aDate : 0)
    );
  });
  const pageCount = Math.ceil(orderedSessions.length / PAGE_SIZE);
  const safePage = Math.min(page, Math.max(0, pageCount - 1));
  const pagedSessions = orderedSessions.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE,
  );
  const sessionsByType = {
    all: scopedSessions.filter((session) =>
      matchesSessionFilters(session, { ...filters, type: "all" }),
    ).length,
    race: scopedSessions.filter((session) =>
      matchesSessionFilters(session, { ...filters, type: "race" }),
    ).length,
    quali: scopedSessions.filter((session) =>
      matchesSessionFilters(session, { ...filters, type: "quali" }),
    ).length,
    tt: scopedSessions.filter((session) =>
      matchesSessionFilters(session, { ...filters, type: "tt" }),
    ).length,
  };
  const archiveTypeOptions = [
    {
      value: "all" as const,
      label: "All sessions",
      mobileLabel: "All",
      icon: CalendarDays,
      meta: sessionsByType.all,
    },
    {
      value: "race" as const,
      label: "Races",
      mobileLabel: "Race",
      icon: Flag,
      meta: sessionsByType.race,
    },
    {
      value: "quali" as const,
      label: "Qualifying",
      mobileLabel: "Quali",
      icon: Timer,
      meta: sessionsByType.quali,
    },
  ];
  const pageRangeStart = orderedSessions.length ? safePage * PAGE_SIZE + 1 : 0;
  const pageRangeEnd = Math.min(
    (safePage + 1) * PAGE_SIZE,
    orderedSessions.length,
  );

  const isRecentSessionsSidebar = section === "sessions" && !showAllSessions;
  const sessionRows = isRecentSessionsSidebar
    ? orderedSessions.slice(0, SIDEBAR_SESSION_LIMIT)
    : pagedSessions;
  const grouped = groupByDate(sessionRows);
  const trackSessionsById = new Map<string, SessionSummary[]>();
  for (const session of filteredSessions) {
    const trackId = getTrackId(session.track);
    const trackSessions = trackSessionsById.get(trackId) ?? [];
    trackSessions.push(session);
    trackSessionsById.set(trackId, trackSessions);
  }
  const tracks = sortTracksByCalendar(
    [...trackSessionsById.keys()],
    activeFormulaKey,
  );
  const recentTracks = tracks
    .map((trackId, calendarOrder) => ({
      trackId,
      calendarOrder,
      latestSessionAt: Math.max(
        ...(trackSessionsById.get(trackId) ?? []).map((session) => {
          const date = Date.parse(session.date);
          return Number.isFinite(date) ? date : 0;
        }),
      ),
    }))
    .sort(
      (a, b) =>
        b.latestSessionAt - a.latestSessionAt ||
        a.calendarOrder - b.calendarOrder,
    )
    .slice(0, SIDEBAR_TRACK_LIMIT)
    .map(({ trackId }) => trackId);
  const visibleTracks = section === "tracks" ? recentTracks : tracks;

  // Best lap time per track, split by session-type group. Time Trial is its
  // own leaderboard in-game, so the user expects the fastest TT lap at a
  // track to be highlighted even when a Short Quali ran faster — and vice
  // versa. Canonical track ids keep exporter aliases in the same PB bucket;
  // race sessions don't show a best lap in the sidebar row.
  const bestTimeByTrack: Record<string, number> = {};
  for (const s of filteredSessions) {
    if (s.isSpectator || s.raceMode) continue; // fun races set no track best
    if (!s.bestLapTimeMs || s.bestLapTimeMs <= 0) continue;
    const kind = sessionBestLapKind(s.sessionType);
    if (!kind) continue;
    const key = `${getTrackId(s.track)}::${getSessionFormulaScopeKey(s)}::${kind}`;
    const prev = bestTimeByTrack[key];
    if (!prev || s.bestLapTimeMs < prev) {
      bestTimeByTrack[key] = s.bestLapTimeMs;
    }
  }

  return (
    <nav className="flex flex-col">
      <div
        className={cn(
          "sticky top-0 z-10",
          showAllSessions ? "px-3 pt-3 sm:px-4" : "bg-black/85 backdrop-blur",
        )}
      >
        {showAllSessions ? (
          <div className="relative rounded-2xl border border-white/[0.08] bg-zinc-950/85 shadow-xl shadow-black/20 backdrop-blur">
            <div className="space-y-2 p-2.5 sm:space-y-2.5 sm:p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">
                    Search sessions by track or type
                  </span>
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search track or session type"
                    className="h-9 w-full rounded-xl border border-white/[0.08] bg-black/25 pl-9 pr-10 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 hover:border-white/[0.12] focus:border-rose-300/30 focus:ring-2 focus:ring-brand-red/15"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear session search"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.07] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-red/60"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </label>

                <div className="flex shrink-0 items-center gap-2">
                  <SessionDatePicker
                    availableDates={availableSessionDates}
                    selectedDate={selectedDate}
                    onSelect={(date) => {
                      setSelectedDate(date);
                      setPage(0);
                    }}
                  />
                  <SessionListFilterMenu
                    value={filters}
                    onChange={updateFilters}
                    game={game}
                    onReset={resetFilters}
                  />
                </div>
              </div>

              <SegmentedControl<SessionTypeFilter>
                ariaLabel="Filter sessions by type"
                options={archiveTypeOptions}
                value={filters.type}
                onChange={(type) => updateFilters({ ...filters, type })}
                size="sm"
                fullWidth
                scrollable
                className="border border-white/[0.04] bg-black/20"
              />

              <div className="flex min-h-6 items-center justify-between gap-3">
                <p
                  aria-live="polite"
                  className="min-w-0 truncate text-xs text-zinc-500"
                >
                  <span className="font-mono tabular-nums text-zinc-300">
                    {pageRangeStart}–{pageRangeEnd}
                  </span>{" "}
                  of{" "}
                  <span className="font-mono tabular-nums text-zinc-300">
                    {orderedSessions.length}
                  </span>{" "}
                  {normalizedSearch ? "matches" : "sessions"}
                </p>
                {pageCount > 1 && (
                  <div className="flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.07] bg-black/20 p-0.5">
                    <button
                      type="button"
                      aria-label="Previous page of sessions"
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={safePage === 0}
                      className="flex size-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 disabled:cursor-default disabled:text-zinc-700"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                    </button>
                    <span className="px-1.5 font-mono text-2xs tabular-nums text-zinc-400">
                      {safePage + 1} / {pageCount}
                    </span>
                    <button
                      type="button"
                      aria-label="Next page of sessions"
                      onClick={() =>
                        setPage((p) => Math.min(pageCount - 1, p + 1))
                      }
                      disabled={safePage === pageCount - 1}
                      className="flex size-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 disabled:cursor-default disabled:text-zinc-700"
                    >
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
            {filtersActive && (
              <SessionListActiveFilters
                value={filters}
                gameLabel={game.isFiltered ? game.label : undefined}
                matchingCount={filteredSessions.length}
                totalCount={sessions.length}
                onReset={resetFilters}
                compact
              />
            )}
          </div>
        ) : (
          <HStack
            className="px-2 pt-2"
            justify={
              section === "tracks" || isRecentSessionsSidebar
                ? "between"
                : section
                  ? "end"
                  : undefined
            }
          >
            {isRecentSessionsSidebar && scopeKey && (
              <NavLink
                to={sessionsPath(scopeKey)}
                end
                className={({ isActive }) =>
                  cn(
                    "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-white/[0.07] text-zinc-200"
                      : "text-zinc-400 hover:bg-white/[0.045] hover:text-zinc-200",
                  )
                }
              >
                <span className="truncate">View all sessions</span>
                <ArrowRight className="size-3.5 shrink-0" />
              </NavLink>
            )}
            {section === "tracks" && scopeKey && (
              <NavLink
                to={tracksPath(scopeKey)}
                end
                className={({ isActive }) =>
                  cn(
                    "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-white/[0.07] text-zinc-200"
                      : "text-zinc-400 hover:bg-white/[0.045] hover:text-zinc-200",
                  )
                }
              >
                <span className="truncate">View all tracks</span>
                <ArrowRight className="size-3.5 shrink-0" />
              </NavLink>
            )}
            {!section && (
              <Tabs
                className="flex-1"
                options={SIDEBAR_TABS}
                value={tab}
                onChange={setTab}
                ariaLabel="Sidebar section"
              />
            )}
            <div className={cn("pl-2", section ? "pb-1" : "pb-[7px]")}>
              <SessionListFilterMenu
                value={filters}
                onChange={updateFilters}
                game={game}
                onReset={resetFilters}
              />
            </div>
          </HStack>
        )}

        {!showAllSessions && filtersActive && (
          <SessionListActiveFilters
            value={filters}
            gameLabel={game.isFiltered ? game.label : undefined}
            matchingCount={filteredSessions.length}
            totalCount={sessions.length}
            onReset={resetFilters}
          />
        )}

        {!showAllSessions &&
          tab === "sessions" &&
          !isRecentSessionsSidebar &&
          pageCount > 1 && (
            <HStack justify="between" className="mt-1 px-2 py-1">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="px-2 py-0.5 text-xs text-zinc-400 hover:text-zinc-200 disabled:text-zinc-700 disabled:cursor-default transition-colors"
              >
                ←
              </button>
              <span className="text-xs text-zinc-500 tabular-nums">
                {safePage + 1} / {pageCount}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                disabled={safePage === pageCount - 1}
                className="px-2 py-0.5 text-xs text-zinc-400 hover:text-zinc-200 disabled:text-zinc-700 disabled:cursor-default transition-colors"
              >
                →
              </button>
            </HStack>
          )}
      </div>

      <div
        className={cn(
          "p-2",
          tab === "sessions" ? "space-y-4" : "space-y-0.5",
          showAllSessions && "p-3 sm:p-4",
        )}
      >
        {tab === "tracks" &&
          section === "tracks" &&
          recentTracks.length > 0 && (
            <p className="px-2 pb-1 font-mono text-2xs font-semibold uppercase tracking-wider text-zinc-600">
              {recentTracks.length} most recent{" "}
              {recentTracks.length === 1 ? "track" : "tracks"}
            </p>
          )}
        {tab === "sessions" && orderedSessions.length === 0 && (
          <div className="mx-auto flex max-w-md flex-col items-center px-4 py-14 text-center">
            <span className="mb-3 flex size-11 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.035] text-zinc-500">
              <Search className="size-5" aria-hidden="true" />
            </span>
            <h3 className="text-sm font-semibold text-zinc-200">
              {normalizedSearch
                ? "No matching sessions"
                : "No sessions to show"}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
              {normalizedSearch
                ? `Nothing matched “${searchQuery.trim()}”. Try a different track or session type.`
                : "No sessions match the selected date and filters."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {normalizedSearch && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
                >
                  Clear search
                </button>
              )}
              {filtersActive && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-rose-300/15 bg-rose-300/[0.06] px-3 py-1.5 text-xs font-medium text-rose-100/80 transition hover:bg-rose-300/[0.1]"
                >
                  Reset filters
                </button>
              )}
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
                >
                  Clear date
                </button>
              )}
            </div>
          </div>
        )}
        {tab === "tracks" && tracks.length === 0 && (
          <div className="px-2 py-4 text-sm text-zinc-500">
            No tracks match these filters.{" "}
            <button
              type="button"
              onClick={() => updateFilters(DEFAULT_FILTERS)}
              className="font-medium text-sky-400 hover:text-sky-300"
            >
              Reset
            </button>
          </div>
        )}
        {tab === "sessions" &&
          grouped.map(([dateKey, dateSessions]) => {
            const modeLabel = groupModeLabel(dateSessions);
            const groupHeading = (
              <div
                className={cn(
                  "mb-1.5 flex min-w-0 items-center gap-2.5 px-2 pt-1",
                  showAllSessions &&
                    "mb-0 border-b border-white/[0.07] bg-white/[0.025] px-4 py-3",
                )}
              >
                <h3
                  className={cn(
                    "shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-300",
                    showAllSessions && "text-xs text-zinc-100",
                  )}
                >
                  {formatRelativeDate(dateKey + "T00:00:00")}
                </h3>
                {modeLabel && (
                  <span className="shrink-0 rounded-md border border-white/[0.06] bg-black/20 px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-zinc-400">
                    {modeLabel}
                  </span>
                )}
                <span
                  className={cn(
                    "shrink-0 text-[10px] text-zinc-500",
                    showAllSessions &&
                      "rounded-full border border-white/[0.06] bg-black/20 px-2 py-0.5 font-mono tabular-nums",
                  )}
                >
                  {dateSessions.length}{" "}
                  {dateSessions.length === 1 ? "session" : "sessions"}
                </span>
                {!showAllSessions && (
                  <span
                    aria-hidden="true"
                    className="h-px min-w-3 flex-1 bg-gradient-to-r from-white/[0.09] to-transparent"
                  />
                )}
              </div>
            );
            const sessionItems = dateSessions.map((session) => (
              <SessionListItem
                key={session.relativePath}
                session={session}
                isTrackBest={isSessionTrackBest(session, bestTimeByTrack)}
                hideMode={
                  modeLabel != null && sessionModeLabel(session) === modeLabel
                }
                isArchive={showAllSessions}
              />
            ));
            return showAllSessions ? (
              <section
                key={dateKey}
                aria-label={`${formatRelativeDate(dateKey + "T00:00:00")}, ${dateSessions.length} sessions`}
                className="overflow-hidden rounded-2xl border border-white/[0.08] bg-zinc-950/45 shadow-sm shadow-black/15"
              >
                {groupHeading}
                <div className="divide-y divide-white/[0.055]">
                  {sessionItems}
                </div>
              </section>
            ) : (
              <div key={dateKey}>
                {groupHeading}
                <div className="space-y-0.5">{sessionItems}</div>
              </div>
            );
          })}

        {tab === "tracks" &&
          visibleTracks.map((trackId) => {
            const trackSessions = trackSessionsById.get(trackId) ?? [];
            const track = trackSessions[0]?.track ?? trackId;
            const count = trackSessions.length;
            const formulaKey =
              activeFormulaKey ?? representativeFormulaKey(trackSessions);
            const bestLap = getTrackListBestLap(trackSessions, formulaKey);
            // A track whose every session is synthetic has no usable detail
            // page (the TrackPage filters those out, so navigation lands on
            // "No sessions found"). Render as a dim, non-interactive row.
            const isSyntheticOnly = trackSessions.every((s) => s.isSynthetic);
            return (
              <TrackListItem
                key={trackId}
                track={track}
                formulaKey={formulaKey && linkScopeKey(scopeKey, formulaKey)}
                totalSessionCount={count}
                bestLapTime={bestLap?.time}
                bestLapKind={bestLap?.kind}
                bestLapSessionCount={bestLap?.sessionCount}
                isSyntheticOnly={isSyntheticOnly}
              />
            );
          })}
      </div>
    </nav>
  );
}
