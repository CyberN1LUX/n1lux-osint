import { useEffect, useRef } from "react";

export type ChartBar = { label: string; value: number };

function draw(canvas: HTMLCanvasElement, bars: readonly ChartBar[]) {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const primary = token("--primary", "#6c7cff");
  const cyan = token("--brand-cyan", "#22d3ee");
  const muted = token("--muted-foreground", "#8b93b0");
  const text = token("--foreground", "#e6e9f5");
  const grid = token("--glass-border", "rgba(255,255,255,0.12)");

  const pad = { top: 22, right: 8, bottom: 30, left: 26 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  // Round the top of the scale up to a multiple of the step count, so ticks are whole numbers.
  const max = Math.ceil(Math.max(4, ...bars.map((bar) => bar.value)) / 4) * 4;
  const steps = 4;

  ctx.font = "11px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  for (let step = 0; step <= steps; step += 1) {
    const y = pad.top + plotHeight - (plotHeight * step) / steps;
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, Math.round(y) + 0.5);
    ctx.lineTo(width - pad.right, Math.round(y) + 0.5);
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round((max * step) / steps)), pad.left - 8, y);
  }

  const slot = plotWidth / Math.max(1, bars.length);
  const barWidth = Math.min(44, slot * 0.56);
  ctx.textAlign = "center";
  bars.forEach((bar, index) => {
    const x = pad.left + slot * index + (slot - barWidth) / 2;
    const barHeight = (plotHeight * bar.value) / max;
    const y = pad.top + plotHeight - barHeight;
    if (bar.value > 0) {
      const fill = ctx.createLinearGradient(0, y, 0, pad.top + plotHeight);
      fill.addColorStop(0, cyan);
      fill.addColorStop(1, primary);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, [6, 6, 0, 0]);
      ctx.fill();
      ctx.fillStyle = text;
      ctx.fillText(String(bar.value), x + barWidth / 2, y - 9);
    }
    ctx.fillStyle = muted;
    const label = slot < 52 ? bar.label.slice(0, 4) : bar.label;
    ctx.fillText(label, x + barWidth / 2, height - pad.bottom / 2 + 2);
  });
}

/** Bar chart of lookups per tool, drawn on a plain canvas. */
export function UsageChart({ bars }: { bars: readonly ChartBar[] }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (canvas === null) return;
    let frame = window.requestAnimationFrame(() => draw(canvas, bars));
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => draw(canvas, bars));
    });
    observer.observe(canvas);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [bars]);

  const summary = bars.map((bar) => `${bar.label} ${bar.value}`).join(", ");

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Lookups per tool: ${summary}`}
      className="block h-56 w-full"
    />
  );
}
