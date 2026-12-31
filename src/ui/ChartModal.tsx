import { useEffect, useRef, useState } from 'react';
import { BookOpen, Fish, Map as MapIcon, ScrollText, Target, X } from 'lucide-react';
import { CUTSCENES } from '../cinematics/shots';
import {
  BOUNTY_CONTRACTS,
  FISH_SPECIES,
  getBountyProgress,
  rollFishCatch,
  type FishSpecies,
} from '../game/progression/activities';
import { buildNoticePoster } from '../game/progression/renown';
import type { BellId, SaveDataV1, SaveWaypoint } from '../game/save/saveSystem';
import { REGIONS, type RegionId } from '../game/world/regions';
import { SHIVERGLASS_ISLANDS } from '../game/world/shiverglassReach';

interface ChartModalProps {
  save: SaveDataV1;
  activeRegionId: RegionId;
  playerX: number;
  playerZ: number;
  playerHeadingDeg: number;
  activeEventPos: { x: number; z: number; label: string } | null;
  onClose: () => void;
  onSetWaypoint: (wp: SaveWaypoint | null) => void;
  onSailToRegion: (regionId: RegionId) => void;
  onEquipBell: (bellId: BellId) => void;
  onClaimBounty: (bountyId: string) => void;
  onSelectBounty: (bountyId: string) => void;
  onFishCaught: (fish: FishSpecies) => void;
  onReplayCutscene: (id: string) => void;
}

type ModalTab = 'chart' | 'poster' | 'fishing' | 'log';

export function ChartModal({
  save,
  activeRegionId,
  playerX,
  playerZ,
  playerHeadingDeg,
  activeEventPos,
  onClose,
  onSetWaypoint,
  onSailToRegion,
  onEquipBell,
  onClaimBounty,
  onSelectBounty,
  onFishCaught,
  onReplayCutscene,
}: ChartModalProps) {
  const [tab, setTab] = useState<ModalTab>('chart');
  const [fishState, setFishState] = useState<'idle' | 'waiting' | 'bite' | 'caught' | 'missed'>('idle');
  const [lastCatch, setLastCatch] = useState<FishSpecies | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const poster = buildNoticePoster(save);

  // Project Shiverglass Reach world coordinates [-420..420, -760..140] onto 520x320 chart SVG
  const toChartX = (wx: number) => Math.max(24, Math.min(496, ((wx + 360) / 720) * 520));
  const toChartY = (wz: number) => Math.max(24, Math.min(296, ((wz + 740) / 860) * 320));

  const startCast = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setFishState('waiting');
    setLastCatch(null);
    const delay = 1400 + Math.random() * 1600;
    timerRef.current = window.setTimeout(() => {
      setFishState('bite');
      timerRef.current = window.setTimeout(() => {
        setFishState('missed');
      }, 2200);
    }, delay);
  };

  const handleReel = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (fishState === 'bite') {
      const catchItem = rollFishCatch();
      setLastCatch(catchItem);
      setFishState('caught');
      onFishCaught(catchItem);
    } else {
      setFishState('missed');
    }
  };

  const tabs: Array<{ id: ModalTab; label: string; icon: typeof MapIcon }> = [
    { id: 'chart', label: 'Chart', icon: MapIcon },
    { id: 'poster', label: 'Poster', icon: ScrollText },
    { id: 'fishing', label: 'Fishing', icon: Fish },
    { id: 'log', label: 'Log', icon: BookOpen },
  ];

  return (
    <div
      data-testid="chart-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Sea Chart, Notice Poster, Fishing, and Captain's Log"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#061423]/90 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-[780px] rounded-lg border border-[#f4d498]/45 bg-[#0b1f33] shadow-[0_24px_60px_rgba(0,0,0,0.68)] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-white/10 bg-[#081726] flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#f4d498]">
              {REGIONS.find((r) => r.id === activeRegionId)?.name ?? 'Shiverglass Reach'} ·{' '}
              {save.crewJoined.length} Crew
            </span>
            <h2 className="font-display text-2xl sm:text-3xl text-[#fbf7ef] leading-none">
              Captain&apos;s Folio
            </h2>
          </div>
          <button
            type="button"
            data-testid="chart-close-btn"
            aria-label="Close chart folio"
            onClick={onClose}
            className="w-9 h-9 rounded-md bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-4 border-b border-white/10 bg-[#091c2f]">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`folio-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`py-2.5 px-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0f2c47] text-[#f4d498] border-b-2 border-[#f4d498]'
                    : 'text-white/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5 text-white min-h-[280px]">
          {tab === 'chart' && (
            <div className="flex flex-col gap-3">
              {/* Seas 1-7 Fast-Sail Bar & Equipped Bell Switcher */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="region-selector">
                {REGIONS.map((reg) => {
                  const active = reg.id === activeRegionId;
                  const unlockedBell = save.bellsRung.includes(reg.bellId);
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      data-testid={`sail-region-${reg.id}`}
                      onClick={() => {
                        onSailToRegion(reg.id);
                        onClose();
                      }}
                      className={`text-left rounded-md border px-2.5 py-2 transition-colors cursor-pointer ${
                        reg.id === 'undertow' ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'bg-[#133554] border-[#f4d498]'
                          : 'bg-black/25 border-white/15 hover:border-white/35'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span style={{ color: reg.accentColor }}>Sea {reg.index}</span>
                        {unlockedBell && <span className="text-[#f4d498]">Bell</span>}
                      </div>
                      <div className="text-xs font-semibold text-[#fbf7ef] truncate">{reg.name}</div>
                      <div className="text-[9px] text-white/60 truncate">{reg.twistLabel}</div>
                    </button>
                  );
                })}
                {save.bellsRung.length >= 7 && (
                  <button
                    type="button"
                    data-testid="launch-finale-btn"
                    onClick={() => {
                      onClose();
                      onReplayCutscene('first_shore');
                    }}
                    className="text-left rounded-md border border-[#fde047] bg-[#fde047]/18 hover:bg-[#fde047]/28 px-2.5 py-2 cursor-pointer"
                  >
                    <div className="text-[10px] font-mono text-[#fde047]">Finale</div>
                    <div className="text-xs font-semibold text-[#fbf7ef] truncate">The First Shore</div>
                    <div className="text-[9px] text-amber-100/80 truncate">Ring all 7 bells</div>
                  </button>
                )}
              </div>

              {save.bellsRung.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                  <span className="text-white/60 uppercase tracking-wider mr-1">Equipped Bell:</span>
                  {save.bellsRung.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => onEquipBell(b)}
                      className={`px-2 py-0.5 rounded border uppercase cursor-pointer ${
                        save.equippedBell === b
                          ? 'bg-[#f4d498] text-[#0a2239] border-[#f4d498] font-bold'
                          : 'bg-white/5 text-white/80 border-white/20 hover:bg-white/15'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-col lg:flex-row gap-4">
              {/* Interactive parchment sea chart */}
              <div className="flex-1 rounded-md border border-[#8f744c] bg-[#efe6d5] overflow-hidden relative">
                <svg viewBox="0 0 520 320" className="w-full h-auto block">
                  {/* Rhumb grid */}
                  {[1, 2, 3].map((i) => (
                    <line
                      key={`v${i}`}
                      x1={i * 130}
                      y1="0"
                      x2={i * 130}
                      y2="320"
                      stroke="rgba(44,125,160,0.2)"
                      strokeDasharray="4 4"
                    />
                  ))}
                  {[1, 2].map((i) => (
                    <line
                      key={`h${i}`}
                      x1="0"
                      y1={i * 106}
                      x2="520"
                      y2={i * 106}
                      stroke="rgba(44,125,160,0.2)"
                      strokeDasharray="4 4"
                    />
                  ))}
                  {/* Compass rose mark */}
                  <text x="488" y="34" textAnchor="middle" fill="#26201a" fontSize="13" fontWeight="700">
                    N
                  </text>
                  <line x1="488" y1="38" x2="488" y2="62" stroke="#26201a" strokeWidth="1.6" />

                  {/* Waypoint line */}
                  {save.waypoint && (
                    <line
                      x1={toChartX(playerX)}
                      y1={toChartY(playerZ)}
                      x2={toChartX(save.waypoint.x)}
                      y2={toChartY(save.waypoint.z)}
                      stroke="#9b2c2c"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                    />
                  )}

                  {/* Active world event */}
                  {activeEventPos && (
                    <g transform={`translate(${toChartX(activeEventPos.x)}, ${toChartY(activeEventPos.z)})`}>
                      <circle r="8" fill="rgba(16,185,129,0.25)" stroke="#059669" strokeWidth="2" />
                      <text y="20" textAnchor="middle" fill="#065f46" fontSize="10" fontWeight="700">
                        {activeEventPos.label}
                      </text>
                    </g>
                  )}

                  {/* Clickable Shiverglass Reach islands */}
                  {SHIVERGLASS_ISLANDS.map((isl) => {
                    const cx = toChartX(isl.x);
                    const cy = toChartY(isl.z);
                    const pinned = save.waypoint?.label === isl.name;
                    return (
                      <g
                        key={isl.id}
                        transform={`translate(${cx}, ${cy})`}
                        className="cursor-pointer"
                        onClick={() => onSetWaypoint(pinned ? null : { x: isl.x, z: isl.z, label: isl.name })}
                      >
                        <circle
                          r={isl.kind === 'frost_shrine' ? 11 : 9}
                          fill={isl.kind === 'frost_shrine' ? '#2c7da0' : '#6b4423'}
                          stroke={pinned ? '#9b2c2c' : '#26201a'}
                          strokeWidth={pinned ? 3 : 2}
                        />
                        <text y="-14" textAnchor="middle" fill="#26201a" fontSize="11" fontWeight="700">
                          {isl.name}
                        </text>
                      </g>
                    );
                  })}

                  {/* Player ship heading arrow */}
                  <g transform={`translate(${toChartX(playerX)}, ${toChartY(playerZ)}) rotate(${playerHeadingDeg})`}>
                    <path d="M0 -10 L7 8 L0 4 L-7 8 Z" fill="#9b2c2c" stroke="#efe6d5" strokeWidth="1.5" />
                  </g>
                </svg>
                <div className="px-2.5 py-1 bg-[#e4d7bf] border-t border-[#8f744c]/40 flex items-center justify-between text-[10px] font-mono text-[#3b2f21]">
                  <span>{save.waypoint ? `Pinned: ${save.waypoint.label}` : 'Click any island to pin a waypoint'}</span>
                  {save.waypoint && (
                    <button
                      type="button"
                      onClick={() => onSetWaypoint(null)}
                      className="underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Bounty board: players choose their own next goal */}
              <div className="w-full lg:w-[230px] flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#f4d498]">
                  <Target className="w-3.5 h-3.5" aria-hidden="true" />
                  Bounty Goals
                </div>
                {BOUNTY_CONTRACTS.map((b) => {
                  const prog = getBountyProgress(b, save);
                  const claimed = save.completedBounties.includes(b.id);
                  const ready = !claimed && prog >= b.target;
                  const active = save.activeBountyId === b.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => onSelectBounty(b.id)}
                      className={`rounded-md border p-2.5 text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#102d48] border-[#f4d498]/70'
                          : 'bg-black/25 border-white/15 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-[#fbf7ef]">
                        <span>{b.title}</span>
                        <span className="font-mono text-[10px] text-sky-300">
                          {claimed ? 'DONE' : `${prog}/${b.target}`}
                        </span>
                      </div>
                      <p className="text-[10px] text-white/70 mt-0.5">{b.description}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[10px] font-mono text-[#f4d498]">
                          +{b.rewardShells} Sh{b.rewardStarIron > 0 ? ` · +${b.rewardStarIron} Fe` : ''}
                        </span>
                        {ready && (
                          <button
                            type="button"
                            data-testid={`claim-${b.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onClaimBounty(b.id);
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-500 text-[#052018] text-[10px] font-bold cursor-pointer"
                          >
                            CLAIM
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          )}

          {tab === 'poster' && (
            <div className="flex justify-center">
              <div
                data-testid="notice-poster"
                className="w-full max-w-[380px] rounded-md border-4 border-[#5c4028] bg-[#efe6d5] text-[#26201a] p-5 text-center shadow-[0_14px_34px_rgba(0,0,0,0.5)]"
              >
                <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#7c2d3a] font-bold">
                  Hush Fleet Notice · {poster.tierLabel}
                </p>
                <h3 className="font-display text-4xl font-bold tracking-wide mt-1">
                  {poster.captainName}
                </h3>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#2c7da0] mt-0.5">
                  &ldquo;{poster.epithet}&rdquo;
                </p>

                <div className="my-4 py-3 border-y-2 border-[#5c4028]/45 flex items-center justify-center gap-6 font-mono text-xs">
                  <div>
                    <div className="text-[9px] uppercase text-[#5c4028]">Crew</div>
                    <div className="font-bold text-lg">{poster.crewCount}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-[#5c4028]">Bells</div>
                    <div className="font-bold text-lg">{poster.bellsRungCount}/7</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-[#5c4028]">Renown</div>
                    <div className="font-bold text-lg">{save.renown}</div>
                  </div>
                </div>

                <div className="text-[10px] font-mono text-[#5c4028] flex justify-between mb-3">
                  <span>{poster.hullLabel}</span>
                  <span>{poster.gunLabel}</span>
                </div>

                <div className="py-2 rounded bg-[#26201a] text-[#f4d498] font-mono">
                  <span className="text-[9px] uppercase tracking-[0.24em] block opacity-80">
                    Reward Offered
                  </span>
                  <strong className="text-2xl tracking-wider">{poster.bountyShells.toLocaleString()} SHELLS</strong>
                </div>
              </div>
            </div>
          )}

          {tab === 'fishing' && (
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1 rounded-md border border-white/15 bg-black/25 p-5 flex flex-col items-center justify-center text-center gap-3">
                <Fish
                  className={`w-12 h-12 ${
                    fishState === 'bite' ? 'text-[#fde047] animate-bounce' : 'text-sky-300'
                  }`}
                  aria-hidden="true"
                />
                <div className="font-display text-2xl text-[#fbf7ef]">
                  {fishState === 'idle' && 'Drop a Line Over the Rail'}
                  {fishState === 'waiting' && 'Line drifting in cold water...'}
                  {fishState === 'bite' && 'BITE! REEL NOW!'}
                  {fishState === 'caught' && lastCatch && `Caught: ${lastCatch.name}`}
                  {fishState === 'missed' && 'It slipped the hook!'}
                </div>
                {fishState === 'caught' && lastCatch && (
                  <p className="text-xs text-emerald-300 font-mono">
                    {lastCatch.rarity.toUpperCase()} · +{lastCatch.shells} Shells — {lastCatch.note}
                  </p>
                )}
                {fishState === 'idle' || fishState === 'caught' || fishState === 'missed' ? (
                  <button
                    type="button"
                    data-testid="fish-cast-btn"
                    onClick={startCast}
                    className="px-6 py-2.5 rounded-md bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Cast Line
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="fish-reel-btn"
                    onClick={handleReel}
                    className={`px-6 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer ${
                      fishState === 'bite'
                        ? 'bg-[#fde047] text-[#0a2239]'
                        : 'bg-white/15 text-white/80'
                    }`}
                  >
                    Reel In!
                  </button>
                )}
              </div>

              <div className="w-full sm:w-[220px] flex flex-col gap-1.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#f4d498]">
                  Species Caught ({save.fishLog.length}/{FISH_SPECIES.length})
                </div>
                <div className="max-h-[190px] overflow-y-auto flex flex-col gap-1 pr-1 text-[11px]">
                  {save.fishLog.length === 0 ? (
                    <span className="text-white/50">No fish logged yet.</span>
                  ) : (
                    save.fishLog.map((fid) => {
                      const sp = FISH_SPECIES.find((f) => f.id === fid);
                      return (
                        <div key={fid} className="flex justify-between px-2 py-1 rounded bg-white/5">
                          <span>{sp?.name ?? fid}</span>
                          <span className="font-mono text-[#f4d498]">{sp?.rarity[0].toUpperCase()}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'log' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#f4d498] mb-2">
                  Captain&apos;s Log
                </h3>
                <ul className="flex flex-col gap-1.5 max-h-[210px] overflow-y-auto pr-1 text-xs text-white/85">
                  {save.logEntries.slice().reverse().map((entry, idx) => (
                    <li key={idx} className="px-2.5 py-1.5 rounded bg-white/5 border border-white/10">
                      {entry}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#f4d498] mb-2">
                  Replay Cutscenes
                </h3>
                <div className="flex flex-col gap-1.5">
                  {Object.values(CUTSCENES).map((cs) => (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onReplayCutscene(cs.id);
                      }}
                      className="w-full text-left px-3 py-2 rounded bg-white/5 hover:bg-white/12 border border-white/15 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>{cs.title}</span>
                      <span className="font-mono text-[10px] text-sky-300">
                        {save.seenCutscenes.includes(cs.id) ? 'Seen' : 'Watch'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
