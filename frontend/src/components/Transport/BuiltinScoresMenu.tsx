import { useEffect, useRef, useState } from "react";

/**
 * Built-in score library: lists .mxl/.musicxml/.xml files served by the backend
 * (GET /api/builtin/scores) and imports one on click. Reuses the normal
 * MusicXML import path: the file is fetched as a blob, wrapped in a File,
 * and handed to the caller's onSelectFile (the same handler used for the
 * Import button / drag & drop).
 */

interface BuiltinScore {
  filename: string;
  title: string;
  sizeBytes: number;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function BuiltinScoresMenu({
  onSelectFile,
  label,
}: {
  onSelectFile: (file: File) => void;
  /** Optional text label - renders a wider text button (used in the empty state). */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ bottom: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [scores, setScores] = useState<BuiltinScore[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyName, setBusyName] = useState<string | null>(null);

  const toggle = () => {
    if (!open && containerRef.current) {
      const r = containerRef.current.getBoundingClientRect();
      setRect({ bottom: window.innerHeight - r.top + 8, left: r.left });
    }
    setOpen((v) => !v);
  };

  // Close on outside click (same pattern as the export dropdown).
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Fetch the listing every time the menu opens so newly dropped host files
  // show up without a page reload.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setScores(null);
    setError(null);
    fetch("/api/builtin/scores")
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { scores?: BuiltinScore[] };
        if (!cancelled) setScores(data.scores ?? []);
      })
      .catch((e) => {
        if (!cancelled) {
          setScores([]);
          setError(String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const openScore = async (s: BuiltinScore) => {
    if (busyName) return;
    setBusyName(s.filename);
    setError(null);
    try {
      const res = await fetch(`/api/builtin/scores/${encodeURIComponent(s.filename)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], s.filename, {
        type: "application/vnd.recordare.musicxml",
      });
      onSelectFile(file);
      setOpen(false);
    } catch (e) {
      setError(`Failed to load "${s.filename}": ${String(e)}`);
    } finally {
      setBusyName(null);
    }
  };

  return (
    <div ref={containerRef} style={{ position: "relative", flexShrink: 0 }}>
      <button
        onClick={toggle}
        title="Open a score from the built-in library (.mxl files served by the backend)"
        aria-label="Open built-in score library"
        aria-haspopup="menu"
        aria-expanded={open}
        style={
          label
            ? {
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                height: 32,
                padding: "0 12px",
                borderRadius: 7,
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 600,
                fontFamily: "inherit",
                flexShrink: 0,
                background: "var(--color-surface-2)",
                border: "1px solid var(--color-border)",
                color: "var(--color-text-muted)",
                transition: "background 0.12s",
              }
            : {
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: 32,
                width: 32,
                padding: 0,
                borderRadius: 7,
                cursor: "pointer",
                flexShrink: 0,
                background: "var(--color-surface-2)",
                border: "1px solid var(--color-border)",
                color: "var(--color-text-muted)",
                transition: "background 0.12s",
                fontFamily: "inherit",
              }
        }
        onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--color-surface-3, var(--color-surface))")}
        onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--color-surface-2)")}
      >
        <LibraryIcon />
        {label && <span>{label}</span>}
      </button>

      {open && rect && (
        <div
          role="menu"
          aria-label="Built-in scores"
          style={{
            position: "fixed",
            bottom: rect.bottom,
            left: rect.left,
            zIndex: 1100,
            minWidth: 280,
            maxWidth: 380,
            padding: 6,
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            borderRadius: 8,
            boxShadow: "0 8px 32px rgba(0,0,0,0.45)",
            fontFamily: "inherit",
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: "var(--color-text-muted)",
              padding: "6px 8px 4px",
              letterSpacing: "0.02em",
            }}
          >
            BUILT-IN SCORES
          </div>

          {error && (
            <div style={{ fontSize: 11, color: "#f87171", padding: "4px 8px 6px", lineHeight: 1.5 }}>
              {error}
            </div>
          )}

          {scores === null && !error && (
            <div style={{ fontSize: 12, color: "var(--color-text-muted)", padding: "8px 8px 10px" }}>
              Loading…
            </div>
          )}

          {scores !== null && scores.length === 0 && (
            <div
              style={{ fontSize: 12, color: "var(--color-text-muted)", padding: "8px 8px 10px", lineHeight: 1.5 }}
            >
              No built-in scores found. Drop .mxl, .musicxml or .xml files into the scores directory on the server.
            </div>
          )}

          {scores !== null && scores.length > 0 && (
            <div style={{ maxHeight: 280, overflowY: "auto" }}>
              {scores.map((s) => {
                const busy = busyName === s.filename;
                return (
                  <button
                    key={s.filename}
                    role="menuitem"
                    onClick={() => openScore(s)}
                    disabled={busyName !== null}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "7px 8px",
                      border: "none",
                      borderRadius: 6,
                      background: "transparent",
                      cursor: busy ? "wait" : "pointer",
                      textAlign: "left",
                      fontFamily: "inherit",
                      opacity: busy ? 0.6 : 1,
                    }}
                    onMouseEnter={(e) =>
                      ((e.currentTarget as HTMLElement).style.background = "var(--color-surface-2)")
                    }
                    onMouseLeave={(e) =>
                      ((e.currentTarget as HTMLElement).style.background = "transparent")
                    }
                  >
                    <NoteIcon />
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 12,
                        color: "var(--color-text)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {s.title}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        color: "var(--color-text-muted)",
                        flexShrink: 0,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {busy ? "…" : formatSize(s.sizeBytes)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const LibraryIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    <path d="M9 7h6" />
    <path d="M9 11h6" />
  </svg>
);

const NoteIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0, color: "var(--color-accent)" }}>
    <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
  </svg>
);
