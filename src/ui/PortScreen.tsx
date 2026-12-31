import { useState } from 'react';
import { Anchor, ArrowLeft, Compass, Hammer, Sparkles, Utensils } from 'lucide-react';
import { MEALS_MENU, type MealDef } from '../game/progression/activities';
import {
  exportSaveCode,
  getMaxHullFromUpgrades,
  getUpgradeCost,
  importSaveCode,
  type MealBuffId,
  type SaveDataV1,
} from '../game/save/saveSystem';
import type { IslandDef } from '../game/world/shiverglassReach';

interface PortScreenProps {
  island: IslandDef;
  save: SaveDataV1;
  onLeave: () => void;
  onRestAndMeal: (mealId?: MealBuffId, shellsCost?: number) => void;
  onBuyUpgrade: (kind: 'hull' | 'gun' | 'lamp') => void;
  onTriggerOddity: () => void;
  onRecruitCrew?: (id: 'ilse' | 'pym') => void;
  onImportSave: (data: SaveDataV1) => void;
}

type PortTab = 'tavern' | 'shipyard' | 'market' | 'oddity';

/**
 * Illustrated side-view port screen (no 3D on-foot movement per Section 4).
 * 4 focused stops: Tavern, Shipyard, Market (currencies + save code), and Oddity.
 */
export function PortScreen({
  island,
  save,
  onLeave,
  onRestAndMeal,
  onBuyUpgrade,
  onTriggerOddity,
  onRecruitCrew,
  onImportSave,
}: PortScreenProps) {
  const [tab, setTab] = useState<PortTab>('tavern');
  const [importText, setImportText] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const hasBran = save.crewJoined.includes('bran');
  const hasIlse = save.crewJoined.includes('ilse');
  const hasPym = save.crewJoined.includes('pym');
  const oddityDone = save.visitedOddities.includes(island.id);

  const tabs: Array<{ id: PortTab; label: string; icon: typeof Utensils }> = [
    { id: 'tavern', label: 'Tavern', icon: Utensils },
    { id: 'shipyard', label: 'Shipyard', icon: Hammer },
    { id: 'market', label: 'Market', icon: Compass },
    { id: 'oddity', label: 'Oddity', icon: Sparkles },
  ];

  const handleCopyCode = () => {
    const code = exportSaveCode(save);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setImportText(code);
    setSaveMessage('Export code generated.');
  };

  const handleImport = () => {
    const parsed = importSaveCode(importText);
    if (!parsed) {
      setSaveMessage('Invalid save code.');
      return;
    }
    onImportSave(parsed);
    setSaveMessage('Save imported!');
  };

  return (
    <div
      data-testid="port-screen"
      role="dialog"
      aria-modal="true"
      aria-label={`${island.name} harbor`}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#061423]/92 p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-[780px] rounded-lg border border-[#f4d498]/45 bg-[#0b1f33] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col">
        {/* Illustrated side-view harbor panorama */}
        <div className="relative h-36 sm:h-44 w-full overflow-hidden border-b border-[#f4d498]/30 bg-gradient-to-b from-[#173654] via-[#1f4d6b] to-[#0a1c2e]">
          <svg viewBox="0 0 780 180" className="w-full h-full block" preserveAspectRatio="xMidYMid slice">
            {/* Aurora sheen */}
            <path d="M0 30 Q220 5 440 38 T780 18 L780 68 L0 68 Z" fill="rgba(56,189,248,0.16)" />
            {/* Water */}
            <rect x="0" y="128" width="780" height="52" fill="#0d2a42" />
            <path d="M0 132 Q180 124 360 134 T780 128" fill="none" stroke="rgba(186,230,253,0.45)" strokeWidth="2" />
            {/* Pier */}
            <rect x="0" y="114" width="780" height="14" fill="#5a3b22" />
            {island.kind === 'lighthouse' ? (
              <g>
                <path d="M520 114 L544 18 L576 18 L600 114 Z" fill="#d9cbb0" stroke="#1b2632" strokeWidth="2" />
                <rect x="536" y="54" width="48" height="22" fill="#9b2c2c" />
                <circle cx="560" cy="14" r="10" fill="#fde68a" />
                <path d="M560 14 L220 -10 L220 48 Z" fill="rgba(253,230,138,0.22)" />
              </g>
            ) : (
              <g>
                {/* Upturned hull houses */}
                <path d="M460 114 Q505 64 550 114 Z" fill="#6b4423" stroke="#1b2632" strokeWidth="2" />
                <path d="M535 114 Q590 52 645 114 Z" fill="#8b5a2b" stroke="#1b2632" strokeWidth="2" />
                <path d="M625 114 Q670 72 715 114 Z" fill="#5a3b22" stroke="#1b2632" strokeWidth="2" />
                <circle cx="590" cy="96" r="5" fill="#fde68a" />
              </g>
            )}
            {/* Docked ship silhouette */}
            <path d="M90 122 L210 122 L226 102 L110 102 Z" fill="#2c3e50" stroke="#f4d498" strokeWidth="1.4" />
            <line x1="158" y1="102" x2="158" y2="38" stroke="#d9cbb0" strokeWidth="3" />
            <path d="M160 44 L198 78 L160 88 Z" fill="#efe6d5" opacity="0.88" />
          </svg>

          <div className="absolute inset-x-0 bottom-0 p-4 flex flex-wrap items-end justify-between gap-2 bg-gradient-to-t from-[#081726]/90 to-transparent">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#f4d498]">
                {island.subtitle}
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#fbf7ef] leading-none">
                {island.name}
              </h2>
            </div>
            <button
              type="button"
              data-testid="port-leave-btn"
              onClick={onLeave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] text-xs font-semibold tracking-wider uppercase cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Cast Off
            </button>
          </div>
        </div>

        {/* Currency bar */}
        <div className="px-4 py-2 border-b border-white/10 bg-[#081726] flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono">
          <span className="text-[#f4d498]">
            Shells <strong className="text-white">{save.currencies.shells}</strong>
          </span>
          <span className="text-sky-300">
            Star-Iron <strong className="text-white">{save.currencies.starIron}</strong>
          </span>
          <span className="text-emerald-300">
            Stories <strong className="text-white">{save.currencies.stories}</strong>
          </span>
          <span className="text-white/75">
            Renown <strong className="text-white">{save.renown}</strong>
          </span>
          <span className="ml-auto text-white/60">
            Bells: <strong className="text-sky-200">{save.bellsRung.length}/7</strong>
          </span>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 border-b border-white/10 bg-[#091c2f]">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`port-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`py-2.5 px-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold tracking-wide cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0f2c47] text-[#f4d498] border-b-2 border-[#f4d498]'
                    : 'text-white/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 text-sm text-white/90 min-h-[190px]">
          {tab === 'tavern' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-2xl text-[#f4d498]">The Dry Lantern</h3>
                  <p className="text-xs text-white/75 mt-0.5">
                    {hasPym
                      ? 'Mother Pym guards her iron stove with a brass ladle.'
                      : hasBran
                        ? 'Bran is polishing cannonballs by the hearth, naming each one.'
                        : 'Warm hearth & salted broth restore your hull before setting out.'}
                  </p>
                </div>
                {!hasPym && onRecruitCrew && (
                  <button
                    type="button"
                    data-testid="recruit-pym-btn"
                    onClick={() => onRecruitCrew('pym')}
                    className="px-4 py-2 rounded-md bg-amber-500/90 hover:bg-amber-400 text-[#1b1204] text-xs font-semibold uppercase tracking-wider cursor-pointer shrink-0"
                  >
                    Talk to Mother Pym
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {MEALS_MENU.map((m: MealDef) => {
                  const locked = m.requiresPym && !hasPym;
                  const canBuy = !locked && save.currencies.shells >= m.shellsCost;
                  const active = save.mealBuff === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!canBuy}
                      onClick={() => onRestAndMeal(m.id, m.shellsCost)}
                      className={`text-left rounded-md border p-2.5 transition-colors ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400/70'
                          : canBuy
                            ? 'bg-black/25 border-white/15 hover:border-[#f4d498]/60 cursor-pointer'
                            : 'bg-black/20 border-white/10 opacity-50 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#f4d498]">
                        <span>{m.name}</span>
                        <span className="font-mono text-[10px]">
                          {locked ? 'Pym' : m.shellsCost === 0 ? 'Free' : `${m.shellsCost} Sh`}
                        </span>
                      </div>
                      <p className="text-[10px] text-white/75 mt-1">{m.effect}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'shipyard' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['hull', 'gun', 'lamp'] as const).map((kind) => {
                const level =
                  kind === 'hull'
                    ? save.upgrades.hullLevel
                    : kind === 'gun'
                      ? save.upgrades.gunLevel
                      : save.upgrades.lampLevel;
                const cost = getUpgradeCost(kind, level);
                const canAfford =
                  cost !== null &&
                  save.currencies.shells >= cost.shells &&
                  save.currencies.starIron >= cost.starIron;
                const title =
                  kind === 'hull' ? 'Hull Plating' : kind === 'gun' ? 'Gun Deck' : 'Stern Lamp';
                const desc =
                  kind === 'hull'
                    ? `Max HP ${getMaxHullFromUpgrades(save.upgrades)} (+25/tier)`
                    : kind === 'gun'
                      ? `Damage +${level * 18}% (+18%/tier)`
                      : `Lantern tier ${level}/3`;

                return (
                  <div
                    key={kind}
                    className="rounded-md border border-white/15 bg-black/25 p-3 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#f4d498] text-xs uppercase tracking-wider">
                          {title}
                        </span>
                        <span className="font-mono text-[10px] text-white/60">Lv {level}/3</span>
                      </div>
                      <p className="text-[11px] text-white/75 mt-1">{desc}</p>
                    </div>
                    <button
                      type="button"
                      data-testid={`upgrade-${kind}-btn`}
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(kind)}
                      className={`w-full py-2 rounded text-[11px] font-mono font-semibold cursor-pointer ${
                        cost === null
                          ? 'bg-white/10 text-white/40 cursor-default'
                          : canAfford
                            ? 'bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239]'
                            : 'bg-white/10 text-white/45 cursor-not-allowed'
                      }`}
                    >
                      {cost === null
                        ? 'MAXED'
                        : `${cost.shells} Sh${cost.starIron > 0 ? ` · ${cost.starIron} Fe` : ''}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'market' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-white/80">
                  Autosave active · Crew joined:{' '}
                  <strong className="text-[#f4d498]">{save.crewJoined.join(', ')}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/15 text-[#f4d498] text-[11px] font-mono cursor-pointer"
                >
                  Export Save Code
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste PEL1:... code to import"
                  className="flex-1 min-w-0 px-3 py-2 rounded bg-black/35 border border-white/20 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={handleImport}
                  className="px-4 py-2 rounded bg-sky-500/80 hover:bg-sky-400 text-[#041421] text-xs font-semibold cursor-pointer"
                >
                  Import
                </button>
              </div>
              {saveMessage && <span className="text-[11px] font-mono text-emerald-300">{saveMessage}</span>}
            </div>
          )}

          {tab === 'oddity' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="max-w-md">
                <h3 className="font-display text-2xl text-sky-300 flex items-center gap-2">
                  <Anchor className="w-5 h-5 text-[#f4d498]" aria-hidden="true" />
                  {island.oddityTitle}
                </h3>
                <p className="text-xs text-white/80 mt-1 leading-relaxed">{island.oddityBody}</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="port-oddity-btn"
                  onClick={onTriggerOddity}
                  className="px-5 py-2.5 rounded-md bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] font-semibold text-xs uppercase tracking-wider cursor-pointer shrink-0"
                >
                  {island.id === 'beaconhold'
                    ? hasBran
                      ? 'Visit Tower Lamp'
                      : 'Answer the Lamp'
                    : oddityDone
                      ? 'Honk Again'
                      : 'Greet Mayor Honk'}
                </button>
                {!hasIlse && onRecruitCrew && (
                  <button
                    type="button"
                    data-testid="recruit-ilse-btn"
                    onClick={() => onRecruitCrew('ilse')}
                    className="px-4 py-2.5 rounded-md border border-sky-300/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-semibold text-xs uppercase tracking-wider cursor-pointer shrink-0"
                  >
                    Meet Ilse Quill
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
