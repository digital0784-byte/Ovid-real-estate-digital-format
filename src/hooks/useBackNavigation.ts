import { useEffect, useRef, useState } from "react";

export const EXIT_WINDOW_MS = 2000;

export interface UseBackNavigationOptions {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  enabled: boolean;
  onBack?: () => void;
}

export interface UseBackNavigationResult {
  exitHint: boolean;
}

export function useBackNavigation({
  activeTab,
  setActiveTab,
  enabled,
  onBack,
}: UseBackNavigationOptions): UseBackNavigationResult {
  const [exitHint, setExitHint] = useState(false);

  const initializedRef = useRef(false);
  const fromPopTabRef = useRef<string | null>(null);
  const lastRootBackAtRef = useRef<number>(0);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const setActiveTabRef = useRef(setActiveTab);
  setActiveTabRef.current = setActiveTab;

  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  // Initialize root + initial tab history entries once when enabled becomes true,
  // and push new history entries on non-popstate tab changes.
  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      initializedRef.current = false;
      fromPopTabRef.current = null;
      lastRootBackAtRef.current = 0;
      if (exitTimerRef.current !== null) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setExitHint(false);
      return;
    }

    if (!initializedRef.current) {
      initializedRef.current = true;
      fromPopTabRef.current = null;
      try {
        window.history.replaceState({ ovidRoot: true }, "", window.location.href);
      } catch {
        // Ignore history restrictions in constrained environments
      }
      try {
        window.history.pushState({ ovidTab: activeTab }, "", window.location.href);
      } catch {
        // Ignore history restrictions in constrained environments
      }
      return;
    }

    if (fromPopTabRef.current !== null) {
      const poppedTab = fromPopTabRef.current;
      fromPopTabRef.current = null;
      if (activeTab === poppedTab) {
        return;
      }
    }

    try {
      if (window.history.state?.ovidTab !== activeTab) {
        window.history.pushState({ ovidTab: activeTab }, "", window.location.href);
      }
    } catch {
      // Ignore history restrictions in constrained environments
    }
  }, [activeTab, enabled]);

  // Listen for browser / hardware BACK button (popstate) while enabled
  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as { ovidTab?: unknown; ovidRoot?: unknown } | null | undefined;
      if (!state) return;

      if (typeof state.ovidTab === "string") {
        if (state.ovidTab !== activeTabRef.current) {
          fromPopTabRef.current = state.ovidTab;
          setActiveTabRef.current(state.ovidTab);
        }
        onBackRef.current?.();
        return;
      }

      if (state.ovidRoot) {
        const now = Date.now();
        if (lastRootBackAtRef.current > 0 && now - lastRootBackAtRef.current < EXIT_WINDOW_MS) {
          lastRootBackAtRef.current = 0;
          if (exitTimerRef.current !== null) {
            clearTimeout(exitTimerRef.current);
            exitTimerRef.current = null;
          }
          setExitHint(false);
          try {
            window.history.back();
          } catch {
            // Ignore history restrictions in constrained environments
          }
          return;
        }

        lastRootBackAtRef.current = now;
        try {
          window.history.pushState({ ovidTab: activeTabRef.current }, "", window.location.href);
        } catch {
          // Ignore history restrictions in constrained environments
        }
        setExitHint(true);
        if (exitTimerRef.current !== null) {
          clearTimeout(exitTimerRef.current);
        }
        exitTimerRef.current = setTimeout(() => {
          setExitHint(false);
          exitTimerRef.current = null;
        }, EXIT_WINDOW_MS);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (exitTimerRef.current !== null) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [enabled]);

  return { exitHint };
}
