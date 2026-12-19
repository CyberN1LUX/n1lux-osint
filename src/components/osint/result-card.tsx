import { Copy, Download, Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { downloadJson } from "@/lib/osint/export";
import { resultToText, type LookupResult } from "@/lib/osint/mock-data";

const CHARS_PER_TICK = 3;
const TICK_MS = 22;

export function ResultSkeleton() {
  return (
    <div className="glass p-4" role="status" aria-label="Loading sample result">
      <div className="skeleton-shimmer h-4 w-1/3 rounded" />
      <div className="mt-4 grid gap-3">
        {[70, 55, 80, 45, 62].map((width) => (
          <div key={width} className="flex items-center justify-between gap-6">
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-3 rounded" style={{ width: `${width}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Key-value result with a typing effect, plus copy, JSON download and print. */
export function ResultCard({ result }: { result: LookupResult }) {
  const total = useMemo(
    () => result.fields.reduce((sum, field) => sum + field.value.length, 0),
    [result],
  );
  // Where each value starts in the one long typed sequence.
  const starts = useMemo(
    () =>
      result.fields.map((_, index) =>
        result.fields.slice(0, index).reduce((sum, field) => sum + field.value.length, 0),
      ),
    [result],
  );
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTyped(total);
      return;
    }
    const id = window.setInterval(() => {
      setTyped((current) => {
        const next = Math.min(total, current + CHARS_PER_TICK);
        if (next >= total) window.clearInterval(id);
        return next;
      });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [total]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(resultToText(result));
      toast.success("Result copied to clipboard");
    } catch {
      toast.error("Copy was blocked by the browser");
    }
  };

  const download = () => {
    downloadJson(result, `osint-hub-${result.toolId}-sample.json`);
    toast.success("JSON file downloaded");
  };

  const rows = result.fields.map((field, index) => {
    const start = starts[index] ?? 0;
    const end = start + field.value.length;
    const shown = Math.max(0, Math.min(field.value.length, typed - start));
    return { ...field, shown, typing: typed >= start && typed < end };
  });

  return (
    <div>
      <div className="glass print-area p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{result.tool} result</h3>
        </div>
        <dl className="mt-3 divide-y divide-glass-border">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2 text-sm">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="min-w-0 break-words text-right font-medium">
                <span className="sr-only">{row.value}</span>
                <span aria-hidden className={row.typing ? "typing-caret" : undefined}>
                  {row.value.slice(0, row.shown)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
        {result.photos !== undefined && result.photos.length > 0 && (
          <div className="mt-4 border-t border-glass-border pt-3">
            <p className="text-xs font-medium text-muted-foreground">
              Beneficiary photo{result.photos.length > 1 ? "s" : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              {result.photos.map((photo, index) => (
                <img
                  key={`${result.generatedAt}-${index}`}
                  src={photo}
                  alt={`Beneficiary ${index + 1}`}
                  className="size-28 rounded-xl border border-glass-border object-cover"
                />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 print-hide">
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          <Copy aria-hidden /> Copy
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={download}>
          <Download aria-hidden /> Download JSON
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer aria-hidden /> Print
        </Button>
      </div>
    </div>
  );
}
