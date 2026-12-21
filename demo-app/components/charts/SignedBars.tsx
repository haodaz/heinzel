// Horizontal SVG bars that may be negative (gains and losses grow left and right of a zero line).
// Values are printed in a column on the right, so labels never collide with bars.

import { round1 } from "./scale";

export interface SignedBar {
  key: string;
  label: string;
  value: number;
  valueLabel: string;
}

interface SignedBarsProps {
  bars: readonly SignedBar[];
  title: string;
  /** Key of the bar to light up, usually the answer. */
  highlight?: string;
}

const CHART_WIDTH = 720;
const ROW = 32;
const THICKNESS = 16;
const NAME_COLUMN = 200;
const VALUE_COLUMN = 96;
const EDGE = 10;

function barClass(bar: SignedBar, highlight: string | undefined): string {
  if (bar.key === highlight) {
    return "signed-bar is-answer";
  }
  return bar.value < 0 ? "signed-bar is-negative" : "signed-bar";
}

export function SignedBars({ bars, title, highlight }: Readonly<SignedBarsProps>) {
  const low = Math.min(0, ...bars.map((bar) => bar.value));
  const high = Math.max(0, ...bars.map((bar) => bar.value));
  const plot = CHART_WIDTH - NAME_COLUMN - VALUE_COLUMN - EDGE;
  const unit = plot / (high - low || 1);
  const zero = round1(NAME_COLUMN + -low * unit);
  const chartHeight = bars.length * ROW + EDGE * 2;

  return (
    <figure className="chart signed-chart">
      <svg viewBox={`0 0 ${CHART_WIDTH} ${chartHeight}`} role="img" aria-label={title}>
        <line className="zero-line" x1={zero} x2={zero} y1={EDGE / 2} y2={chartHeight - EDGE / 2} />
        {bars.map((bar, row) => {
          const centre = EDGE + row * ROW + ROW / 2;
          const start = bar.value < 0 ? zero + bar.value * unit : zero;
          return (
            <g key={bar.key} className={barClass(bar, highlight)}>
              <text className="bar-label" x={NAME_COLUMN - 12} y={centre} textAnchor="end" dominantBaseline="middle">
                {bar.label}
              </text>
              <rect
                x={round1(start)}
                y={centre - THICKNESS / 2}
                width={round1(Math.max(Math.abs(bar.value) * unit, 1.5))}
                height={THICKNESS}
                rx={4}
              >
                <title>{`${bar.label}: ${bar.valueLabel}`}</title>
              </rect>
              <text className="bar-value" x={CHART_WIDTH - EDGE} y={centre} textAnchor="end" dominantBaseline="middle">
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
