// A small, dependency-free SVG line chart (server-rendered; no chart library or CDN).

import { niceMaximum, round1 } from "./scale";

export interface LinePoint {
  label: string;
  value: number;
  /** Shown in the point's tooltip. */
  valueLabel: string;
}

interface LineChartProps {
  points: LinePoint[];
  title: string;
  formatTick: (value: number) => string;
}

const WIDTH = 720;
const HEIGHT = 300;
const PAD = { top: 16, right: 24, bottom: 40, left: 80 };
const TICKS = 4;

export function LineChart({ points, title, formatTick }: Readonly<LineChartProps>) {
  const top = niceMaximum(Math.max(0, ...points.map((point) => point.value)));
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => round1(PAD.left + (index * plotWidth) / Math.max(points.length - 1, 1));
  const y = (value: number) => round1(PAD.top + (1 - value / top) * plotHeight);
  const ticks = Array.from({ length: TICKS + 1 }, (_, index) => (top * index) / TICKS);
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)},${y(point.value)}`).join(" ");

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
        <path className="line" d={path} />
        {points.map((point, index) => (
          <g key={point.label}>
            <circle className="dot" cx={x(index)} cy={y(point.value)} r={4}>
              <title>{`${point.label}: ${point.valueLabel}`}</title>
            </circle>
            <text className="axis-label" x={x(index)} y={HEIGHT - PAD.bottom + 22} textAnchor="middle">
              {point.label}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}
