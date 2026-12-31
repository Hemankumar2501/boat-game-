import { buildNoticePoster } from '../game/progression/renown';
import type { SaveDataV1 } from '../game/save/saveSystem';

const CREW_DISPLAY_NAMES: Record<string, string> = {
  bran: 'Bran Tull',
  ilse: 'Ilse Quill',
  pym: 'Mother Pym',
  fenn: 'Doctor Osric Fenn',
  kettle: 'Kettle',
  marisol: 'Marisol Vane',
};

interface FinaleCreditsProps {
  save: SaveDataV1;
  onContinue: () => void;
}

/**
 * Credits & Notice Poster celebration shown after ringing all seven bells
 * and completing "The First Shore" finale cutscene.
 */
export function FinaleCredits({ save, onContinue }: FinaleCreditsProps) {
  const poster = buildNoticePoster(save);
  const crewNames = save.crewJoined.map((id) =>
    id === 'captain' ? save.captainName : (CREW_DISPLAY_NAMES[id] ?? id),
  );

  return (
    <div
      data-testid="finale-credits"
      role="dialog"
      aria-modal="true"
      aria-label="The First Shore — Finale Credits"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040c16]/94 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-[520px] rounded-lg border-2 border-[#f4d498]/70 bg-[#0b1f33] p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.75)] flex flex-col items-center gap-4">
        <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-sky-300">
          Seven Drowned Bells Answered
        </span>
        <h2 className="font-display text-4xl sm:text-5xl text-[#fbf7ef] tracking-[0.12em] leading-none">
          The First Shore
        </h2>
        <p className="text-xs text-[#f4d498]/90 italic">
          &ldquo;Right. What&apos;s behind that?&rdquo;
        </p>

        {/* Earned Notice Poster summary */}
        <div
          data-testid="notice-poster"
          className="w-full max-w-[360px] rounded border-4 border-[#5c4028] bg-[#efe6d5] text-[#26201a] p-4"
        >
          <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-[#7c2d3a] font-bold">
            {poster.tierLabel}
          </div>
          <div className="font-display text-3xl font-bold">{poster.captainName}</div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#2c7da0]">
            &ldquo;{poster.epithet}&rdquo;
          </div>
          <div className="mt-2 pt-2 border-t border-[#5c4028]/35 font-mono text-xs flex justify-center gap-4">
            <span>Crew: {poster.crewCount}</span>
            <span>Bells: {poster.bellsRungCount}/7</span>
            <span>{poster.bountyShells.toLocaleString()} Sh</span>
          </div>
        </div>

        <div className="text-[11px] font-mono text-white/75 flex flex-wrap justify-center gap-x-4 gap-y-1">
          <span>Crew: {crewNames.join(', ')}</span>
          {save.wardensSpared.length > 0 && (
            <span className="text-emerald-300">
              Spared Wardens: {save.wardensSpared.join(', ')}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="finale-continue-btn"
          onClick={onContinue}
          className="px-7 py-2.5 rounded-md bg-[#f4d498] hover:bg-[#fae2b3] text-[#0a2239] text-xs font-bold uppercase tracking-[0.16em] cursor-pointer"
        >
          Keep Sailing
        </button>
      </div>
    </div>
  );
}
