// A small, dependency-free SVG line chart with one line per series (server-rendered; no chart library or CDN).

import { niceMaximum, round1 } from "./scale";

export interface LinePoint {
  value: number;
  /** Shown in the point's tooltip. */
  valueLabel: string;
}

export interface LineSeries {
  key: string;
  label: string;
  /** One point per x-axis label, in the same order. */
  points: LinePoint[];
}

interface LineChartProps {
  title: string;
  /** X-axis labels. */
  labels: string[];
  series: LineSeries[];
  formatTick: (value: number) => string;
  /** Bottom of the value axis; 0 unless the values all sit far above it. */
  minimum?: number;
}

const WIDTH = 720;
const HEIGHT = 300;
const PAD = { top: 16, right: 24, bottom: 40, left: 80 };
const TICKS = 4;
/** Lines are coloured series-0, series-1, … in the stylesheet. */
const SERIES_COLOURS = 4;

export function LineChart({ title, labels, series, formatTick, minimum = 0 }: Readonly<LineChartProps>) {
  const values = series.flatMap((line) => line.points.map((point) => point.value));
  const top = niceMaximum(Math.max(minimum, ...values));
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => round1(PAD.left + (index * plotWidth) / Math.max(labels.length - 1, 1));
  const y = (value: number) => round1(PAD.top + (1 - (value - minimum) / (top - minimum)) * plotHeight);
  const ticks = Array.from({ length: TICKS + 1 }, (_, index) => minimum + ((top - minimum) * index) / TICKS);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={title}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} />
            <text className="tick" x={PAD.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {labels.map((label, index) => (
          <text key={label} className="axis-label" x={x(index)} y={HEIGHT - PAD.bottom + 22} textAnchor="middle">
            {label}
          </text>
        ))}
        {series.map((line, seriesIndex) => (
          <g key={line.key} className={`series-${seriesIndex % SERIES_COLOURS}`}>
            <path
              className="line"
              d={line.points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)},${y(point.value)}`).join(" ")}
            />
            {line.points.map((point, index) => (
              <circle key={labels[index]} className="dot" cx={x(index)} cy={y(point.value)} r={4}>
                <title>{`${line.label} · ${labels[index] ?? ""}: ${point.valueLabel}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      {series.length > 1 && (
        <ul className="legend">
          {series.map((line, seriesIndex) => (
            <li key={line.key} className={`legend-series-${seriesIndex % SERIES_COLOURS}`}>
              {line.label}
            </li>
          ))}
        </ul>
      )}
      <figcaption>{title}</figcaption>
    </figure>
  );
}
