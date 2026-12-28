import { MetricHelp } from './AnalysisHelp';
import { useEffect, useId, useRef, useState } from 'react';
import { HISTOGRAM_DENOMINATOR as D, HISTOGRAM_WIDTH, type SimulationResult } from '../analysis/simulation';
import { formatIndex as scoreLabel, histogramDomain, histogramScale } from '../analysis/presentation';
export default function AnalysisHistogram({ result }: { result: SimulationResult }) {
  const id = useId(),
    plotArea = useRef<HTMLDivElement>(null),
    [{ width, height }, setSize] = useState({ width: 480, height: 210 });
  useEffect(() => {
    const el = plotArea.current;
    if (!el) return;
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width: Math.round(width), height: Math.round(height) });
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  const left = 46,
    right = 25,
    top = 20,
    bottom = top + Math.max(90, height - top - 30),
    plot = width - left - right;
  const { lo, hi } = histogramDomain(result.histogram),
    { top: maxY, precision } = histogramScale(Math.max(...result.histogram.map((b) => b.mass)));
  const x = (value: number) => left + ((value * D - lo) / (hi - lo)) * plot,
    y = (mass: number) => bottom - (mass / maxY) * (bottom - top);
  const markers = [
    { name: 'Q10', value: result.q10, color: '#93b3eda1' },
    { name: 'Q90', value: result.q90, color: '#93b3eda1' },
    { name: 'Expected advantage', value: result.mean, color: '#f2ce87' },
    { name: 'Zero', value: 0, color: '#dae5ef9c' },
  ];
  // Wider strokes behind coincident markers keep each reference visible at its actual position.
  const stroke = (i: number) =>
    (i === 2 ? 2 : 1) +
    markers.slice(i + 1).filter((m) => Math.abs(x(m.value) - x(markers[i].value)) < 3).length * 2;
  const target = width < 500 ? 4 : 7,
    range = (hi - lo) / D,
    rough = range / target,
    power = 10 ** Math.floor(Math.log10(rough)),
    step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? 10 * power;
  const ticks: number[] = [];
  for (let i = Math.ceil(lo / D / step); i <= Math.floor(hi / D / step); i++)
    ticks.push(Number((i * step).toPrecision(12)));
  const tickDecimals = Math.max(1, Math.min(3, Math.ceil(-Math.log10(step)) + (step / power === 2.5 ? 1 : 0)));
  const barWidth = plot / (hi - lo),
    gap = Math.min(2, barWidth * 0.27);
  return (
    <section className="card distribution">
      <div className="sectionhead">
        <h3>
          <MetricHelp text="Bar height shows the probability that Draft advantage falls in this interval. Red bars favor enemies, green bars favor allies and grey indicates an exact tie.">
            Draft distribution
          </MetricHelp>
        </h3>
        <small className="legend">
          <i /> Expected advantage {scoreLabel(result.mean)}
        </small>
      </div>
      <figure className="analysis-histogram">
        <div className="plot-area" ref={plotArea}>
          <svg
            viewBox={`0 0 ${width} ${bottom + 30}`}
            role="img"
            data-domain-min={lo / D}
            data-domain-max={hi / D}
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-description`}
          >
            <title id={`${id}-title`}>Distribution of draft advantage</title>
            <desc id={`${id}-description`}>
              Each bin spans {HISTOGRAM_WIDTH} points. Bar heights show probability mass. Negative
              values favor enemies. Positive values favor allies. Expected advantage {scoreLabel(result.mean)}, Q10{' '}
              {scoreLabel(result.q10)}, Q90 {scoreLabel(result.q90)}.
            </desc>
            <defs>
              {[
                ['#ff9294', '#ba5361'],
                ['#70eac8', '#259589'],
              ].map(([a, b], i) => (
                <linearGradient id={id + i} key={i} x2="0" y2="100%">
                  <stop stopColor={a} />
                  <stop offset="1" stopColor={b} />
                </linearGradient>
              ))}
            </defs>
            <rect
              x={x(result.q10)}
              width={x(result.q90) - x(result.q10)}
              y={top}
              height={bottom - top}
              fill="#799ee017"
            />
            {[0, 1, 2].map((i) => {
              const mass = (maxY * i) / 2;
              return (
                <g key={i}>
                  <line x1={left} x2={width - right} y1={y(mass)} y2={y(mass)} className="hist-grid" />
                  <text x={left - 9} y={y(mass) + 4} textAnchor="end">
                    {(mass * 100).toFixed(precision)}%
                  </text>
                </g>
              );
            })}

            {result.histogram.map((bin) => {
              const bx = x(bin.index / D),
                bw = barWidth - gap,
                zero = bin.zeroMass ?? bin.zero / result.N,
                total = bin.mass;
              const negative = result.symmetric && bin.index < 0;
              const interval =
                (negative ? '(' : '[') +
                (bin.index / D).toFixed(3) +
                ', ' +
                ((bin.index + 1) / D).toFixed(3) +
                (negative ? ']' : ')');
              return (
                <g key={bin.index} data-bin={bin.index}>
                  <rect
                    x={bx + gap / 2}
                    y={y(total)}
                    width={bw}
                    height={bottom - y(total)}
                    fill={'url(#' + id + (bin.index < 0 ? 0 : 1) + ')'}
                  >
                    <title>{`${interval}: ${(100 * total).toFixed(2)}% (${bin.count.toLocaleString('en-US')} ${result.symmetric ? 'weighted matchups' : result.method === 'exact' ? 'compositions' : 'scenarios'})`}</title>
                  </rect>
                  {zero > 0 && (
                    <rect x={bx + gap / 2} y={y(zero)} width={bw} height={bottom - y(zero)} fill="#8594aa">
                      <title>{`Exactly zero${result.symmetric ? ' (half on each side)' : ''}: ${(100 * zero).toFixed(2)}%`}</title>
                    </rect>
                  )}
                </g>
              );
            })}

            {markers.map((m, i) => (
              <line
                key={m.name}
                data-marker={m.name}
                x1={x(m.value)}
                x2={x(m.value)}
                y1={i === 2 ? top - 7 : top}
                y2={bottom}
                stroke={m.color}
                strokeDasharray={i < 2 ? '3 3' : undefined}
                strokeWidth={stroke(i)}
              >
                <title>
                  {m.name}: {scoreLabel(m.value)}
                </title>
              </line>
            ))}
            {ticks.map((t) => (
              <text
                key={t}
                className={t === 0 ? 'hist-zero-tick' : undefined}
                x={x(t)}
                y={bottom + 18}
                textAnchor="middle"
              >
                {t.toFixed(tickDecimals)}
              </text>
            ))}
            <path
              transform={'translate(' + x(result.mean) + ' ' + (top - 8) + ')'}
              d="M0 -5 L5 0 L0 5 L-5 0Z"
              fill="#f2ce87"
            />
          </svg>
        </div>
        <figcaption className="stats">
          <div>
            <small>
              <MetricHelp text="Q10 to Q90 covers the central range of draft scenarios. Discrete values may include extra probability at either end. This is not a confidence interval for the mean.">
                Middle 80%
              </MetricHelp>
            </small>
            <b>
              {scoreLabel(result.q10)} <span>to</span> {scoreLabel(result.q90)}
            </b>
          </div>
          <div>
            <small>
              <MetricHelp text="The spread of Draft advantage across scenarios, in points.">
                Std. deviation
              </MetricHelp>
            </small>
            <b>{Math.sqrt(result.variance).toFixed(3)}</b>
          </div>
        </figcaption>
      </figure>
    </section>
  );
}
