// A small, dependency-free horizontal SVG bar chart; bars can be split into coloured segments.

import { round1 } from "./scale";

export type Tone = "primary" | "muted" | "positive" | "neutral" | "negative";

export interface BarSegment {
  value: number;
  tone: Tone;
  /** Shown in the segment's tooltip. */
  label: string;
}

export interface Bar {
  key: string;
  label: string;
  segments: BarSegment[];
  /** Printed after the bar. */
  valueLabel: string;
}

interface BarChartProps {
  bars: Bar[];
  title: string;
}

const WIDTH = 720;
const ROW_HEIGHT = 30;
const BAR_HEIGHT = 18;
const LABEL_WIDTH = 190;
const VALUE_WIDTH = 120;
const PAD = 8;

function total(bar: Bar): number {
  return bar.segments.reduce((sum, segment) => sum + segment.value, 0);
}

function placeSegments(segments: readonly BarSegment[], scale: number) {
  let offset = 0;
  return segments.map((segment) => {
    const width = segment.value * scale;
    const placed = { ...segment, x: round1(LABEL_WIDTH + offset), width: round1(width) };
    offset += width;
    return placed;
  });
}

export function BarChart({ bars, title }: Readonly<BarChartProps>) {
  const height = bars.length * ROW_HEIGHT + PAD * 2;
  const largest = Math.max(1, ...bars.map((bar) => total(bar)));
  const scale = (WIDTH - LABEL_WIDTH - VALUE_WIDTH) / largest;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={title}>
        {bars.map((bar, index) => {
          const top = PAD + index * ROW_HEIGHT;
          const middle = top + ROW_HEIGHT / 2;
          return (
            <g key={bar.key}>
              <text className="bar-label" x={LABEL_WIDTH - 8} y={middle} textAnchor="end" dominantBaseline="middle">
                {bar.label}
              </text>
              {placeSegments(bar.segments, scale).map((segment) => (
                <rect
                  key={segment.tone}
                  className={`tone-${segment.tone}`}
                  x={segment.x}
                  y={top + (ROW_HEIGHT - BAR_HEIGHT) / 2}
                  width={segment.width}
                  height={BAR_HEIGHT}
                >
                  <title>{segment.label}</title>
                </rect>
              ))}
              <text
                className="bar-value"
                x={round1(LABEL_WIDTH + total(bar) * scale + 6)}
                y={middle}
                dominantBaseline="middle"
              >
                {bar.valueLabel}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}
