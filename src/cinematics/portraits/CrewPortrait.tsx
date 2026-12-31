import type { Mood } from '../engine/types';

interface CrewPortraitProps {
  who: string;
  mood: Mood;
  mouthOpen: boolean;
  className?: string;
}

const SPEAKER_NAMES: Record<string, string> = {
  captain: 'Captain Wren',
  bran: 'Bran Tull',
  ilse: 'Ilse Quill',
  pym: 'Mother Pym',
  osric: 'Dr. Osric Fenn',
  kettle: 'Kettle',
  marisol: 'Marisol Vane',
  ash: 'Admiral Ash',
};

export function getSpeakerDisplayName(who: string): string {
  return SPEAKER_NAMES[who] ?? who;
}

/**
 * Original layered 2D SVG character portraits with six moods and 2-frame mouth animation.
 * Zero external image assets and zero emoji.
 */
export function CrewPortrait({ who, mood, mouthOpen, className = '' }: CrewPortraitProps) {
  const isBran = who === 'bran';
  const isAsh = who === 'ash';
  const isIlse = who === 'ilse';
  const isPym = who === 'pym';

  // Mood-driven brow geometry
  const browPaths: Record<Mood, { l: string; r: string }> = {
    neutral: { l: 'M34 45 Q42 43 49 45', r: 'M59 45 Q66 43 74 45' },
    joy: { l: 'M34 42 Q42 37 49 42', r: 'M59 42 Q66 37 74 42' },
    fury: { l: 'M33 41 L49 48', r: 'M75 41 L59 48' },
    shock: { l: 'M33 38 Q41 32 49 38', r: 'M59 38 Q67 32 75 38' },
    sorrow: { l: 'M34 46 Q41 42 49 40', r: 'M74 46 Q67 42 59 40' },
    smug: { l: 'M34 46 Q42 45 49 46', r: 'M59 41 Q67 36 75 43' },
  };
  const brows = browPaths[mood];

  // Mood-driven eyes
  const eyeScaleY = mood === 'joy' ? 0.55 : mood === 'shock' ? 1.3 : mood === 'smug' ? 0.72 : 1.0;

  // 2-frame talking mouth synced with typewriter progress
  const renderMouth = () => {
    if (mood === 'shock') {
      return <ellipse cx="54" cy="69" rx="5.5" ry={mouthOpen ? 6.5 : 4.2} fill="#3f1e1a" stroke="#6c3930" strokeWidth="1.4" />;
    }
    if (mood === 'fury') {
      return mouthOpen ? (
        <path d="M43 68 Q54 64 65 68 L63 74 Q54 71 45 74 Z" fill="#f7efe3" stroke="#3f1e1a" strokeWidth="1.6" />
      ) : (
        <path d="M43 71 Q54 65 65 71" fill="none" stroke="#3f1e1a" strokeWidth="2.4" strokeLinecap="round" />
      );
    }
    if (mood === 'sorrow') {
      return mouthOpen ? (
        <path d="M46 72 Q54 66 62 72 Q54 75 46 72 Z" fill="#3f1e1a" />
      ) : (
        <path d="M45 72 Q54 66 63 72" fill="none" stroke="#3f1e1a" strokeWidth="2.2" strokeLinecap="round" />
      );
    }
    if (mood === 'smug') {
      return mouthOpen ? (
        <path d="M45 68 Q56 72 67 64 Q60 76 47 72 Z" fill="#f7efe3" stroke="#3f1e1a" strokeWidth="1.5" />
      ) : (
        <path d="M46 69 Q57 72 67 64" fill="none" stroke="#3f1e1a" strokeWidth="2.4" strokeLinecap="round" />
      );
    }
    if (mood === 'joy') {
      return mouthOpen ? (
        <path d="M42 66 Q54 79 66 66 Z" fill="#f7efe3" stroke="#3f1e1a" strokeWidth="1.6" />
      ) : (
        <path d="M43 66 Q54 76 65 66" fill="none" stroke="#3f1e1a" strokeWidth="2.4" strokeLinecap="round" />
      );
    }
    return mouthOpen ? (
      <ellipse cx="54" cy="69" rx="6" ry="3.6" fill="#3f1e1a" />
    ) : (
      <path d="M46 69 Q54 71 62 69" fill="none" stroke="#3f1e1a" strokeWidth="2.2" strokeLinecap="round" />
    );
  };

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-md border-2 border-[#f4d498]/70 bg-[#102437] shadow-[0_6px_20px_rgba(0,0,0,0.45)] ${className}`}
      aria-label={`${getSpeakerDisplayName(who)} portrait (${mood})`}
    >
      <svg viewBox="0 0 108 108" className="w-full h-full block">
        <defs>
          <radialGradient id={`rim-${who}`} cx="80%" cy="22%" r="70%">
            <stop offset="0%" stopColor="rgba(244,212,152,0.4)" />
            <stop offset="100%" stopColor="rgba(16,36,55,0)" />
          </radialGradient>
        </defs>
        <rect width="108" height="108" fill={`url(#rim-${who})`} />

        {/* Coat & shoulders */}
        {isAsh ? (
          <g>
            {/* Admiral Corvane Ash: calm slate-grey greatcoat with cloth-wrapped bell pin */}
            <path d="M10 108 C14 80 28 74 54 74 C80 74 94 80 98 108 Z" fill="#475569" stroke="#0f172a" strokeWidth="2.6" />
            <path d="M36 75 L54 104 L72 75" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
            <circle cx="66" cy="88" r="4" fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" />
          </g>
        ) : isIlse ? (
          <g>
            {/* Ilse Quill: ink-navy navigator coat with map-lined lapels */}
            <path d="M10 108 C14 80 28 74 54 74 C80 74 94 80 98 108 Z" fill="#1e3a5f" stroke="#0f172a" strokeWidth="2.6" />
            <path d="M36 75 L54 102 L72 75" fill="#efe6d5" stroke="#0f172a" strokeWidth="2" />
            <path d="M44 82 L60 88 M47 90 L58 94" stroke="#2c7da0" strokeWidth="1.5" strokeDasharray="3 2" />
          </g>
        ) : isPym ? (
          <g>
            {/* Mother Pym: warm burgundy smuggler shawl + brass ladle strap */}
            <path d="M12 108 C14 80 28 74 54 74 C80 74 94 80 96 108 Z" fill="#7c2d3a" stroke="#18212b" strokeWidth="2.6" />
            <path d="M26 78 L82 96" stroke="#d4a44d" strokeWidth="5" strokeLinecap="round" />
            <circle cx="72" cy="92" r="5" fill="#f4d498" stroke="#5c4014" strokeWidth="1.4" />
          </g>
        ) : isBran ? (
          <g>
            <path d="M12 108 C14 82 28 76 54 76 C80 76 94 82 96 108 Z" fill="#8e5a23" stroke="#18212b" strokeWidth="2.6" />
            <path d="M35 76 L54 96 L73 76" fill="#2c3e50" stroke="#18212b" strokeWidth="2.2" />
          </g>
        ) : (
          <g>
            {/* Captain Wren: patched sailcloth long coat + brass horn strap */}
            <path d="M10 108 C14 80 28 74 54 74 C80 74 94 80 98 108 Z" fill="#d9cbb0" stroke="#18212b" strokeWidth="2.6" />
            <path d="M24 78 L46 108 L58 108 L34 75 Z" fill="#1d4e66" stroke="#18212b" strokeWidth="2" />
            {/* Diagonal brass horn strap */}
            <path d="M78 79 L28 108" stroke="#c89a45" strokeWidth="6" strokeLinecap="round" />
            <circle cx="48" cy="96" r="4" fill="#f4d498" stroke="#6b4e16" strokeWidth="1.2" />
            {/* Popped teal collar */}
            <path d="M31 74 L24 62 L39 76 Z" fill="#215e73" stroke="#18212b" strokeWidth="2" />
            <path d="M77 74 L84 62 L69 76 Z" fill="#215e73" stroke="#18212b" strokeWidth="2" />
          </g>
        )}

        {/* Neck */}
        <rect x="46" y="69" width="16" height="16" rx="4" fill={isBran ? '#c99371' : '#d89b72'} stroke="#18212b" strokeWidth="2" />

        {/* Back hair */}
        {!isBran && (
          <path d="M27 52 C22 30 34 15 54 16 C76 16 86 30 81 55 L78 66 L30 66 Z" fill="#2c1d18" stroke="#14181f" strokeWidth="2.4" />
        )}

        {/* Head shape */}
        <path
          d={isBran ? 'M29 44 C29 24 79 24 79 44 C79 68 68 80 54 80 C40 80 29 68 29 44 Z' : 'M31 44 C31 24 77 24 77 44 C77 67 66 79 54 79 C42 79 31 67 31 44 Z'}
          fill={isBran ? '#d9a482' : '#e4ab82'}
          stroke="#18212b"
          strokeWidth="2.4"
        />

        {/* Wind-burn cheek tint / Bran soot freckles */}
        {isBran ? (
          <g fill="#5b3a29" opacity="0.65">
            <circle cx="40" cy="60" r="1.4" />
            <circle cx="44" cy="62" r="1.2" />
            <circle cx="38" cy="63" r="1.1" />
            <circle cx="67" cy="60" r="1.4" />
            <circle cx="71" cy="62" r="1.2" />
          </g>
        ) : (
          <g fill="#c96e52" opacity="0.34">
            <ellipse cx="40" cy="61" rx="6" ry="3.2" />
            <ellipse cx="68" cy="61" rx="6" ry="3.2" />
          </g>
        )}

        {/* Eyes */}
        <g transform={`translate(42,53) scale(1,${eyeScaleY})`}>
          <ellipse cx="0" cy="0" rx="5.2" ry="4.4" fill="#fbf7ef" stroke="#18212b" strokeWidth="1.6" />
          <circle cx="0.6" cy="0.2" r="2.6" fill="#1c3044" />
          <circle cx="1.6" cy="-1.2" r="1.0" fill="#ffffff" />
        </g>
        <g transform={`translate(66,53) scale(1,${eyeScaleY})`}>
          <ellipse cx="0" cy="0" rx="5.2" ry="4.4" fill="#fbf7ef" stroke="#18212b" strokeWidth="1.6" />
          <circle cx="0.6" cy="0.2" r="2.6" fill="#1c3044" />
          <circle cx="1.6" cy="-1.2" r="1.0" fill="#ffffff" />
        </g>
        {/* Ilse Quill: brass round spectacles */}
        {isIlse && (
          <g fill="none" stroke="#c89a45" strokeWidth="1.8">
            <circle cx="42" cy="53" r="8" />
            <circle cx="66" cy="53" r="8" />
            <line x1="50" y1="53" x2="58" y2="53" />
          </g>
        )}

        {/* Eyebrows */}
        <path d={brows.l} fill="none" stroke="#2c1d18" strokeWidth="2.8" strokeLinecap="round" />
        <path d={brows.r} fill="none" stroke="#2c1d18" strokeWidth="2.8" strokeLinecap="round" />

        {/* Nose */}
        <path d="M54 55 L52 62 L56 62" fill="none" stroke="#9e6447" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />

        {/* Mouth (2-frame animated) */}
        {renderMouth()}

        {/* Front hair / cap — distinct silhouette per crew member */}
        {isBran ? (
          <path d="M27 38 C32 22 76 22 81 38 C76 30 32 30 27 38 Z" fill="#6b4423" stroke="#18212b" strokeWidth="2.2" />
        ) : isIlse ? (
          <g>
            {/* High navigator hair bun + brass quill pin */}
            <circle cx="54" cy="14" r="10" fill="#2d3748" stroke="#0f172a" strokeWidth="2.2" />
            <line x1="40" y1="22" x2="72" y2="6" stroke="#f4d498" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M29 44 C30 24 78 24 79 44 C70 30 38 30 29 44 Z" fill="#2d3748" stroke="#0f172a" strokeWidth="2.2" />
          </g>
        ) : isPym ? (
          <g>
            {/* Silver curls & burgundy smuggler headscarf */}
            <path d="M26 42 C24 22 84 22 82 42 C72 28 36 28 26 42 Z" fill="#cbd5e1" stroke="#18212b" strokeWidth="2.2" />
            <path d="M24 34 Q54 14 84 34 L80 28 Q54 8 28 28 Z" fill="#9f1239" stroke="#18212b" strokeWidth="2.2" />
          </g>
        ) : isAsh ? (
          <g>
            {/* Swept iron-grey hair & flat officer brim */}
            <path d="M26 40 C30 20 78 20 82 40 C72 28 36 28 26 40 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2.2" />
            <path d="M20 30 L88 30 L78 16 L30 16 Z" fill="#334155" stroke="#0f172a" strokeWidth="2.2" />
            <line x1="30" y1="27" x2="78" y2="27" stroke="#cbd5e1" strokeWidth="2" />
          </g>
        ) : (
          <g>
            {/* Captain Wren: wind-swept dark hair fringe + tricorn-inspired patched wool cap */}
            <path d="M27 42 C32 24 54 19 78 36 C68 30 57 34 51 28 C44 34 36 33 27 42 Z" fill="#2c1d18" stroke="#14181f" strokeWidth="2" />
            <path d="M18 33 Q52 10 89 31 Q55 24 18 33 Z" fill="#1c364b" stroke="#101820" strokeWidth="2.4" />
            <path d="M36 22 Q52 18 68 23" fill="none" stroke="#f4d498" strokeWidth="1.8" strokeDasharray="4 3" />
          </g>
        )}

        {/* Crisp outer ink frame line */}
        <rect x="1" y="1" width="106" height="106" rx="5" fill="none" stroke="rgba(244,212,152,0.45)" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
