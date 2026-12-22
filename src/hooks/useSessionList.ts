import { useTelemetry } from "../context/TelemetryContext";

export function useSessionList() {
  const {
    sessions,
    sessionsLoading: loading,
    sessionsError: error,
  } = useTelemetry();
  return { sessions, loading, error };
}

/** The session history: every session of useSessionList plus the Christmas (fun) ones, which no stats may use. */
export function useSessionHistory() {
  const {
    historySessions: sessions,
    sessionsLoading: loading,
    sessionsError: error,
  } = useTelemetry();
  return { sessions, loading, error };
}
