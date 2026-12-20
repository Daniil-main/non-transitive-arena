import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleDot, Grid3X3, ListFilter, Search } from 'lucide-react';
import {
  computeOddsPercent,
  evaluateMatchup,
  getBeatenIndices,
  getCounterIndices,
} from '../lib/rules.ts';

type ViewMode = 'graph' | 'inspector' | 'matrix';

interface RulesVisualizerProps {
  moves: string[];
  compact?: boolean;
  initialSelectedIndex?: number;
}

export function RulesVisualizer({
  moves,
  compact = false,
  initialSelectedIndex = 0,
}: RulesVisualizerProps) {
  const { t } = useTranslation();
  const isLargeSet = moves.length > 9;
  const [mode, setMode] = useState<ViewMode>(isLargeSet ? 'inspector' : 'graph');
  const [selectedIndex, setSelectedIndex] = useState<number>(
    moves.length > 0 ? Math.min(initialSelectedIndex, moves.length - 1) : 0,
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    if (selectedIndex >= moves.length) {
      setSelectedIndex(Math.max(0, moves.length - 1));
    }
  }, [moves.length, selectedIndex]);

  useEffect(() => {
    if (moves.length > 9 && mode === 'graph') {
      setMode('inspector');
    }
  }, [moves.length, mode]);

  const activeIndex = hoveredIndex ?? selectedIndex;
  const odds = useMemo(() => computeOddsPercent(moves.length), [moves.length]);
  const beatenSet = useMemo(
    () => new Set(moves.length >= 3 && moves.length % 2 === 1 ? getBeatenIndices(moves.length, activeIndex) : []),
    [moves.length, activeIndex],
  );
  const counterSet = useMemo(
    () => new Set(moves.length >= 3 && moves.length % 2 === 1 ? getCounterIndices(moves.length, activeIndex) : []),
    [moves.length, activeIndex],
  );

  const beatenList = useMemo(
    () => (moves.length >= 3 && moves.length % 2 === 1 ? getBeatenIndices(moves.length, selectedIndex) : []),
    [moves.length, selectedIndex],
  );
  const counterList = useMemo(
    () => (moves.length >= 3 && moves.length % 2 === 1 ? getCounterIndices(moves.length, selectedIndex) : []),
    [moves.length, selectedIndex],
  );

  const filteredMoves = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return moves
      .map((name, index) => ({ name, index }))
      .filter((item) => !q || item.name.toLowerCase().includes(q) || String(item.index + 1).includes(q));
  }, [moves, filterText]);

  // SVG layout coordinates for Circle graph
  const svgSize = compact ? 360 : 420;
  const center = svgSize / 2;
  const orbitRadius = compact ? 116 : 138;
  const labelRadius = compact ? 150 : 178;
  const nodeRadius = moves.length <= 5 ? 24 : moves.length <= 9 ? 20 : 13;

  const nodePositions = useMemo(() => {
    const total = Math.max(moves.length, 1);
    return moves.map((_, idx) => {
      const angle = (2 * Math.PI * idx) / total - Math.PI / 2;
      return {
        x: center + orbitRadius * Math.cos(angle),
        y: center + orbitRadius * Math.sin(angle),
        lx: center + labelRadius * Math.cos(angle),
        ly: center + labelRadius * Math.sin(angle),
        angle,
      };
    });
  }, [moves, center, orbitRadius, labelRadius]);

  const computeShortenedLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    padStart: number,
    padEnd: number,
  ) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < padStart + padEnd + 1) {
      return { sx: x1, sy: y1, ex: x2, ey: y2 };
    }
    const ux = dx / len;
    const uy = dy / len;
    return {
      sx: x1 + ux * padStart,
      sy: y1 + uy * padStart,
      ex: x2 - ux * padEnd,
      ey: y2 - uy * padEnd,
    };
  };

  const truncateLabel = (text: string, maxLen = 12) =>
    text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;

  const validOdd = moves.length >= 3 && moves.length % 2 === 1;

  return (
    <div className="space-y-4">
      {/* Mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          className="inline-flex rounded-xl border border-slate-800 bg-slate-950/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'graph'}
            onClick={() => setMode('graph')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'graph'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
            {t('rules.modeGraph')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'inspector'}
            onClick={() => setMode('inspector')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'inspector'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
            {t('rules.modeInspector')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'matrix'}
            onClick={() => setMode('matrix')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === 'matrix'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/35'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('rules.modeMatrix')}
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
            {t('rules.legendWin')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" aria-hidden="true" />
            {t('rules.legendLose')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" aria-hidden="true" />
            {t('rules.legendDraw')}
          </span>
        </div>
      </div>

      {isLargeSet && mode === 'graph' && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {t('rules.largeSetNote')}
        </div>
      )}

      {/* Circle Graph Mode */}
      {mode === 'graph' && validOdd && (
        <div className="flex flex-col items-center gap-4">
          <p className="text-xs text-slate-400">{t('rules.selectPrompt')}</p>
          <div className="w-full max-w-[440px] rounded-2xl border border-slate-800/80 bg-slate-950/75 p-2">
            <svg
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label={t('rules.title')}
            >
              <defs>
                <marker
                  id="arrow-win"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
                </marker>
                <marker
                  id="arrow-lose"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#fb7185" />
                </marker>
              </defs>

              <circle
                cx={center}
                cy={center}
                r={orbitRadius}
                fill="none"
                stroke="rgba(148,163,184,0.14)"
                strokeDasharray="4 6"
                strokeWidth="1.25"
              />

              {/* Background subtle edges for small graphs */}
              {moves.length <= 9 &&
                moves.map((_, i) =>
                  getBeatenIndices(moves.length, i).map((j) => {
                    if (i === activeIndex || j === activeIndex) return null;
                    const p1 = nodePositions[i];
                    const p2 = nodePositions[j];
                    const { sx, sy, ex, ey } = computeShortenedLine(
                      p1.x,
                      p1.y,
                      p2.x,
                      p2.y,
                      nodeRadius + 2,
                      nodeRadius + 2,
                    );
                    return (
                      <line
                        key={`bg-${i}-${j}`}
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke="rgba(100,116,139,0.2)"
                        strokeWidth="1"
                      />
                    );
                  }),
                )}

              {/* Highlighted outgoing edges (activeIndex beats j) */}
              {getBeatenIndices(moves.length, activeIndex).map((j) => {
                const p1 = nodePositions[activeIndex];
                const p2 = nodePositions[j];
                const { sx, sy, ex, ey } = computeShortenedLine(
                  p1.x,
                  p1.y,
                  p2.x,
                  p2.y,
                  nodeRadius + 3,
                  nodeRadius + 6,
                );
                return (
                  <line
                    key={`win-${activeIndex}-${j}`}
                    x1={sx}
                    y1={sy}
                    x2={ex}
                    y2={ey}
                    stroke="#34d399"
                    strokeWidth="2.2"
                    strokeOpacity="0.92"
                    markerEnd="url(#arrow-win)"
                  />
                );
              })}

              {/* Highlighted incoming edges (j beats activeIndex) */}
              {getCounterIndices(moves.length, activeIndex).map((j) => {
                const p1 = nodePositions[j];
                const p2 = nodePositions[activeIndex];
                const { sx, sy, ex, ey } = computeShortenedLine(
                  p1.x,
                  p1.y,
                  p2.x,
                  p2.y,
                  nodeRadius + 3,
                  nodeRadius + 6,
                );
                return (
                  <line
                    key={`lose-${j}-${activeIndex}`}
                    x1={sx}
                    y1={sy}
                    x2={ex}
                    y2={ey}
                    stroke="#fb7185"
                    strokeWidth="2.2"
                    strokeOpacity="0.88"
                    markerEnd="url(#arrow-lose)"
                  />
                );
              })}

              {/* Nodes */}
              {moves.map((move, idx) => {
                const pos = nodePositions[idx];
                const isSelected = idx === activeIndex;
                const isBeaten = beatenSet.has(idx);
                const isCounter = counterSet.has(idx);

                let fill = '#0f172a';
                let stroke = '#475569';
                let textFill = '#e2e8f0';

                if (isSelected) {
                  fill = '#083344';
                  stroke = '#22d3ee';
                  textFill = '#cffafe';
                } else if (isBeaten) {
                  fill = '#052e22';
                  stroke = '#34d399';
                  textFill = '#a7f3d0';
                } else if (isCounter) {
                  fill = '#3b0a18';
                  stroke = '#fb7185';
                  textFill = '#fecdd3';
                }

                const labelAnchor =
                  Math.abs(Math.cos(pos.angle)) < 0.25
                    ? 'middle'
                    : Math.cos(pos.angle) > 0
                      ? 'start'
                      : 'end';

                return (
                  <g
                    key={`node-${idx}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    onClick={() => setSelectedIndex(idx)}
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={nodeRadius}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.8 : 1.8}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 4}
                      textAnchor="middle"
                      fontSize={moves.length <= 9 ? 12 : 10}
                      fontWeight={700}
                      fill={textFill}
                      className="font-mono"
                    >
                      {idx + 1}
                    </text>
                    {moves.length <= 15 && (
                      <text
                        x={pos.lx}
                        y={pos.ly + 4}
                        textAnchor={labelAnchor}
                        fontSize={11}
                        fontWeight={isSelected ? 700 : 500}
                        fill={isSelected ? '#f8fafc' : '#94a3b8'}
                      >
                        {truncateLabel(move)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
            <div className="text-sm font-semibold text-cyan-200">
              #{activeIndex + 1} {moves[activeIndex]}
            </div>
            <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-start">
                <div className="font-semibold text-emerald-300">
                  {t('rules.beatsTitle', { count: odds.half })}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {getBeatenIndices(moves.length, activeIndex).map((i) => (
                    <span
                      key={`g-win-${i}`}
                      className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-emerald-100"
                    >
                      {moves[i]}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 text-start">
                <div className="font-semibold text-rose-300">
                  {t('rules.losesTitle', { count: odds.half })}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {getCounterIndices(moves.length, activeIndex).map((i) => (
                    <span
                      key={`g-lose-${i}`}
                      className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[11px] text-rose-100"
                    >
                      {moves[i]}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inspector Mode */}
      {mode === 'inspector' && validOdd && (
        <div className="grid gap-4 md:grid-cols-[240px_1fr]">
          <div className="flex flex-col gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={t('rules.filterPlaceholder')}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2 ps-8 pe-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/70 focus:outline-none"
              />
            </div>

            <div className="custom-scrollbar max-h-72 space-y-1 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/65 p-1.5">
              {filteredMoves.map(({ name, index }) => {
                const selected = index === selectedIndex;
                return (
                  <button
                    key={`insp-${index}`}
                    type="button"
                    onClick={() => setSelectedIndex(index)}
                    className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-xs transition ${
                      selected
                        ? 'bg-cyan-500/20 font-semibold text-cyan-100 ring-1 ring-cyan-500/40'
                        : 'text-slate-300 hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="font-mono text-[10px] text-slate-500">#{index + 1}</span>
                    <span className="truncate">{name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/65 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-base font-bold text-slate-100">
                <span className="me-2 font-mono text-xs text-cyan-400">#{selectedIndex + 1}</span>
                {moves[selectedIndex]}
              </div>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-400">
                {odds.half} / {odds.half}
              </span>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
              <h3 className="text-xs font-semibold text-emerald-300">
                {t('rules.beatsTitle', { count: beatenList.length })}
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {beatenList.map((idx) => (
                  <button
                    key={`insp-win-${idx}`}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 text-xs text-emerald-100 transition hover:bg-emerald-500/25"
                  >
                    <span className="me-1 font-mono text-[10px] opacity-70">#{idx + 1}</span>
                    {moves[idx]}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
              <h3 className="text-xs font-semibold text-rose-300">
                {t('rules.losesTitle', { count: counterList.length })}
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {counterList.map((idx) => (
                  <button
                    key={`insp-lose-${idx}`}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2 py-1 text-xs text-rose-100 transition hover:bg-rose-500/25"
                  >
                    <span className="me-1 font-mono text-[10px] opacity-70">#{idx + 1}</span>
                    {moves[idx]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Matrix Mode */}
      {mode === 'matrix' && validOdd && (
        <div className="custom-scrollbar max-h-[380px] overflow-auto rounded-2xl border border-slate-800 bg-slate-950/80">
          <table className="w-max min-w-full border-collapse text-center text-[11px]">
            <thead>
              <tr>
                <th className="sticky start-0 top-0 z-20 border-b border-e border-slate-800 bg-slate-900 px-2.5 py-2 text-start font-semibold text-slate-300">
                  {t('rules.matrixCorner')}
                </th>
                {moves.map((colMove, colIdx) => (
                  <th
                    key={`col-${colIdx}`}
                    title={`#${colIdx + 1} ${colMove}`}
                    className="sticky top-0 z-10 max-w-[78px] border-b border-slate-800 bg-slate-900 px-2 py-2 font-medium text-slate-300"
                  >
                    <div className="truncate">{moves.length <= 13 ? colMove : `#${colIdx + 1}`}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {moves.map((rowMove, rowIdx) => (
                <tr key={`row-${rowIdx}`}>
                  <th
                    title={`#${rowIdx + 1} ${rowMove}`}
                    className="sticky start-0 z-10 max-w-[130px] border-e border-b border-slate-800/80 bg-slate-900 px-2.5 py-1.5 text-start font-medium text-slate-200"
                  >
                    <div className="truncate">
                      <span className="me-1 font-mono text-[10px] text-slate-500">
                        {rowIdx + 1}.
                      </span>
                      {rowMove}
                    </div>
                  </th>
                  {moves.map((colMove, colIdx) => {
                    const outcome = evaluateMatchup(moves.length, rowIdx, colIdx);
                    const cellClass =
                      outcome === 'win'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : outcome === 'lose'
                          ? 'bg-rose-500/18 text-rose-300'
                          : 'bg-slate-900/60 text-slate-500';
                    const symbol =
                      outcome === 'win'
                        ? t('rules.matrixWin')
                        : outcome === 'lose'
                          ? t('rules.matrixLose')
                          : t('rules.matrixDraw');

                    return (
                      <td
                        key={`cell-${rowIdx}-${colIdx}`}
                        title={`${rowMove} vs ${colMove}: ${symbol}`}
                        className={`border-b border-e border-slate-800/40 px-2 py-1.5 font-mono font-semibold ${cellClass}`}
                      >
                        {symbol}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Odds Breakdown */}
      {validOdd && (
        <div className="rounded-2xl border border-slate-800/90 bg-slate-950/65 p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-300">{t('rules.oddsTitle')}</span>
            <span dir="ltr" className="font-mono text-[11px] text-slate-400">
              {odds.half}/{moves.length} · 1/{moves.length} · {odds.half}/{moves.length}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5">
              <div className="text-[10px] uppercase text-emerald-300/90">{t('rules.winChance')}</div>
              <div className="font-mono text-sm font-bold text-emerald-300">{odds.winLosePct}%</div>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-900/80 px-2 py-1.5">
              <div className="text-[10px] uppercase text-slate-400">{t('rules.drawChance')}</div>
              <div className="font-mono text-sm font-bold text-slate-200">{odds.drawPct}%</div>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-2 py-1.5">
              <div className="text-[10px] uppercase text-rose-300/90">{t('rules.loseChance')}</div>
              <div className="font-mono text-sm font-bold text-rose-300">{odds.winLosePct}%</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
