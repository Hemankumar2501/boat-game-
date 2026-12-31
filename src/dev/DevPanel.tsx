import { useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Skull } from 'lucide-react';
import { ATMOSPHERE_PRESETS } from '../game/atmosphere';
import type { GameState } from '../game/core/stateMachine';
import type { PerfSnapshot } from '../game/core/perfMonitor';
import {
  SEA_PRESETS,
  type CameraMode,
  type SeaState,
  type TimeOfDay,
  type WeatherMode,
} from '../game/types';
import { WEATHER_PRESETS } from '../game/weather';

interface DevPanelProps {
  gameState: GameState;
  perf: PerfSnapshot;
  monsterActive: boolean;
  seaState: SeaState;
  timeOfDay: TimeOfDay;
  weatherMode: WeatherMode;
  cameraMode: CameraMode;
  onToggleMonster: () => void;
  onFillResolve: () => void;
  onTriggerEvent: () => void;
  onDockBeaconhold: () => void;
  onSeaStateChange: (s: SeaState) => void;
  onTimeOfDayChange: (t: TimeOfDay) => void;
  onWeatherModeChange: (w: WeatherMode) => void;
  onCameraModeChange: (c: CameraMode) => void;
}

const SEA_OPTIONS: SeaState[] = ['calm', 'swell', 'choppy'];
const TIME_OPTIONS: TimeOfDay[] = ['morning', 'noon', 'sunset', 'night'];
const WEATHER_OPTIONS: WeatherMode[] = ['auto', 'clear', 'breezy', 'fog', 'storm'];
const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'helm', label: 'Helm' },
  { id: 'wake', label: 'Wake' },
  { id: 'high', label: 'Aerial' },
];

/**
 * Developer diagnostics & testing drawer gated behind `?dev=1`.
 * Holds Monster Spawner, baseline FPS/draw-call telemetry, and quick environment toggles.
 */
export function DevPanel(props: DevPanelProps) {
  const [open, setOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const { perf } = props;

  return (
    <aside
      data-testid="dev-panel"
      aria-label="Developer tools"
      className="fixed right-3 bottom-32 lg:bottom-3 z-40 pointer-events-auto max-w-[calc(100vw-24px)] sm:w-[272px] rounded-md bg-[rgba(5,14,24,0.9)] border border-amber-400/35 text-white shadow-[0_12px_36px_rgba(0,0,0,0.55)]"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-mono uppercase tracking-[0.14em] text-amber-300 cursor-pointer hover:bg-white/5"
      >
        <span className="inline-flex items-center gap-1.5">
          <Bug className="w-3.5 h-3.5" aria-hidden="true" />
          Dev Panel · {props.gameState}
        </span>
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 flex flex-col gap-2.5 border-t border-white/10 text-[11px]">
          {/* Performance baseline telemetry */}
          <div className="grid grid-cols-3 gap-1.5 rounded bg-black/35 px-2 py-1.5 font-mono tabular-nums">
            <div>
              <div className="text-[9px] uppercase text-white/50">FPS</div>
              <div className="text-sm font-semibold text-emerald-300 leading-tight">{perf.fps || '--'}</div>
            </div>
            <div>
              <div className="text-[9px] uppercase text-white/50">ms / min</div>
              <div className="text-xs text-white/90 leading-tight">
                {perf.frameMs ? perf.frameMs.toFixed(1) : '--'} / {perf.minFps || '--'}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase text-white/50">Draws</div>
              <div className="text-xs text-white/90 leading-tight">{perf.drawCalls || '--'}</div>
            </div>
            <div className="col-span-3 flex items-center justify-between text-[9px] text-white/55 border-t border-white/10 pt-1">
              <span>{perf.rendererLabel}</span>
              <span>{perf.triangles ? `${Math.round(perf.triangles / 1000)}k tris` : '-- tris'}</span>
            </div>
          </div>

          {/* Monster Spawner & Phase 1 Resolve debug trigger (moved out of main player HUD) */}
          <div className="flex gap-1.5">
            <button
              type="button"
              data-testid="monster-spawner-btn"
              aria-pressed={props.monsterActive}
              onClick={(e) => {
                e.currentTarget.blur();
                props.onToggleMonster();
              }}
              className={`flex-1 py-2 px-2.5 rounded border text-xs font-semibold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                props.monsterActive
                  ? 'bg-rose-600/90 hover:bg-rose-500 border-rose-300/60 text-white'
                  : 'bg-white/10 hover:bg-white/15 border-amber-300/45 text-amber-200'
              }`}
            >
              <Skull className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {props.monsterActive ? 'Dismiss Boss' : 'Spawn Boss'}
            </button>
            <button
              type="button"
              data-testid="fill-resolve-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                props.onFillResolve();
              }}
              className="py-2 px-2.5 rounded border text-[11px] font-mono font-semibold bg-sky-500/20 hover:bg-sky-500/30 border-sky-300/45 text-sky-200 cursor-pointer whitespace-nowrap"
            >
              Res 100
            </button>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              data-testid="dev-spawn-event-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                props.onTriggerEvent();
              }}
              className="flex-1 py-1.5 px-2 rounded border text-[10px] font-mono font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-300/40 text-emerald-200 cursor-pointer"
            >
              Spawn Event
            </button>
            <button
              type="button"
              data-testid="dev-dock-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                props.onDockBeaconhold();
              }}
              className="flex-1 py-1.5 px-2 rounded border text-[10px] font-mono font-semibold bg-amber-500/15 hover:bg-amber-500/25 border-amber-300/40 text-[#f4d498] cursor-pointer"
            >
              Dock Beaconhold
            </button>
          </div>

          {/* Environment quick toggles */}
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap gap-1">
              <span className="w-12 text-[9px] uppercase tracking-wider text-white/50 self-center">View</span>
              {CAMERA_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => props.onCameraModeChange(opt.id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                    props.cameraMode === opt.id
                      ? 'bg-[#f4d498] text-[#0a2239] font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1">
              <span className="w-12 text-[9px] uppercase tracking-wider text-white/50 self-center">Sea</span>
              {SEA_OPTIONS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.onSeaStateChange(id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                    props.seaState === id
                      ? 'bg-[#f4d498] text-[#0a2239] font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {SEA_PRESETS[id].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1">
              <span className="w-12 text-[9px] uppercase tracking-wider text-white/50 self-center">Sky</span>
              {TIME_OPTIONS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.onTimeOfDayChange(id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                    props.timeOfDay === id
                      ? 'bg-[#f4d498] text-[#0a2239] font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {ATMOSPHERE_PRESETS[id].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1">
              <span className="w-12 text-[9px] uppercase tracking-wider text-white/50 self-center">Weather</span>
              {WEATHER_OPTIONS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.onWeatherModeChange(id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                    props.weatherMode === id
                      ? 'bg-[#f4d498] text-[#0a2239] font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {id === 'auto' ? 'Auto' : WEATHER_PRESETS[id].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
