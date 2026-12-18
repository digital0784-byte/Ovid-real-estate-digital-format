import { useEffect, useRef, useState } from "react";

export type HardwareScannerTerminator = "Enter" | "Tab" | "Both";

export interface UseHardwareScannerOptions {
  enabled?: boolean;
  onScan: (code: string) => void;
  terminator?: HardwareScannerTerminator;
  prefixToStrip?: string;
  suffixToStrip?: string;
  maxInterKeyGapMs?: number;
  minLength?: number;
}

export interface HardwareScannerKeyEventLike {
  key: string;
  timeStamp?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    type?: string;
  } | null;
  preventDefault?: () => void;
}

export function cleanScannedCode(
  raw: string,
  prefixToStrip?: string,
  suffixToStrip?: string
): string {
  let code = raw.trim();
  if (prefixToStrip) {
    const p = prefixToStrip;
    if (p && code.startsWith(p)) {
      code = code.slice(p.length);
    }
  }
  if (suffixToStrip) {
    const s = suffixToStrip;
    if (s && code.endsWith(s)) {
      code = code.slice(0, code.length - s.length);
    }
  }
  return code.trim();
}

export function shouldIgnoreScannerTarget(
  target: HardwareScannerKeyEventLike["target"]
): boolean {
  if (!target) return false;
  const isScannerTarget =
    typeof target.getAttribute === "function" &&
    target.getAttribute("data-scanner-target") === "true";
  if (isScannerTarget) return false;

  const tag = String(target.tagName || "").toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) {
    return true;
  }
  if (tag === "INPUT") {
    const inputType = String(target.type || "text").toLowerCase();
    const nonTextTypes = new Set(["checkbox", "radio", "button", "submit", "reset", "file", "range", "color"]);
    return !nonTextTypes.has(inputType);
  }
  return false;
}

export function isMatchingTerminator(
  key: string,
  terminator: HardwareScannerTerminator = "Enter"
): boolean {
  if (terminator === "Enter") return key === "Enter";
  if (terminator === "Tab") return key === "Tab";
  return key === "Enter" || key === "Tab";
}

export interface HardwareScannerStateMachine {
  handleKey: (event: HardwareScannerKeyEventLike, nowMs?: number) => string | null;
  reset: () => void;
}

export function createHardwareScannerStateMachine(options: {
  onScan?: (code: string) => void;
  terminator?: HardwareScannerTerminator;
  prefixToStrip?: string;
  suffixToStrip?: string;
  maxInterKeyGapMs?: number;
  minLength?: number;
}): HardwareScannerStateMachine {
  const maxGap = options.maxInterKeyGapMs ?? 50;
  const minLen = options.minLength ?? 4;
  let buffer = "";
  let lastKeyAt = 0;

  const reset = () => {
    buffer = "";
    lastKeyAt = 0;
  };

  const handleKey = (
    event: HardwareScannerKeyEventLike,
    nowMs: number = typeof event.timeStamp === "number" && event.timeStamp > 0
      ? event.timeStamp
      : Date.now()
  ): string | null => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return null;
    }
    if (shouldIgnoreScannerTarget(event.target)) {
      return null;
    }

    const terminator = options.terminator ?? "Enter";

    if (isMatchingTerminator(event.key, terminator)) {
      const gapOk = lastKeyAt > 0 && nowMs - lastKeyAt < maxGap;
      const collected = buffer;
      reset();

      if (gapOk && collected.length >= minLen) {
        const cleaned = cleanScannedCode(
          collected,
          options.prefixToStrip,
          options.suffixToStrip
        );
        if (cleaned.length > 0) {
          event.preventDefault?.();
          options.onScan?.(cleaned);
          return cleaned;
        }
      }
      return null;
    }

    // Only collect single printable characters
    if (event.key.length === 1) {
      if (buffer.length === 0) {
        buffer = event.key;
      } else if (nowMs - lastKeyAt < maxGap) {
        buffer += event.key;
      } else {
        // Gap too large (slow human typing) -> discard previous buffer and start fresh
        buffer = event.key;
      }
      lastKeyAt = nowMs;
    }

    return null;
  };

  return { handleKey, reset };
}

export function useHardwareScanner(options: UseHardwareScannerOptions): {
  lastScan: string | null;
  enabled: boolean;
} {
  const {
    enabled = true,
    onScan,
    terminator = "Enter",
    prefixToStrip = "",
    suffixToStrip = "",
    maxInterKeyGapMs = 50,
    minLength = 4,
  } = options;

  const [lastScan, setLastScan] = useState<string | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    const machine = createHardwareScannerStateMachine({
      terminator,
      prefixToStrip,
      suffixToStrip,
      maxInterKeyGapMs,
      minLength,
      onScan: (code) => {
        setLastScan(code);
        onScanRef.current(code);
      },
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      const code = machine.handleKey(
        {
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          target: e.target as any,
          preventDefault: () => e.preventDefault(),
        },
        Date.now()
      );
      if (
        code &&
        e.target instanceof HTMLInputElement &&
        e.target.getAttribute("data-scanner-target") === "true"
      ) {
        e.target.value = "";
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      machine.reset();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled, terminator, prefixToStrip, suffixToStrip, maxInterKeyGapMs, minLength]);

  return { lastScan, enabled };
}
