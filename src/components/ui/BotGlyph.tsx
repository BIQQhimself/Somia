import type { BotDefinition } from "@/lib/bots";
import type { BotEmotion, BotMood } from "@/lib/emotion";
import { cn } from "@/lib/utils";

export type { BotEmotion, BotMood };

type Palette = {
  light: string;
  mid: string;
  deep: string;
  visor: string;
  eye: string;
  glow: string;
  blush: string;
};

const PALETTES: Record<string, Palette> = {
  aurora: { light: "#fbffd9", mid: "#c8e75b", deep: "#3f4d12", visor: "#071006", eye: "#f8ffd2", glow: "#d7f36a", blush: "#ffb3c7" },
  pulse: { light: "#e8f0ff", mid: "#7aa5ff", deep: "#162b58", visor: "#060d1a", eye: "#e5efff", glow: "#9db8ff", blush: "#ff9fb8" },
  nova: { light: "#f3ecff", mid: "#ad93ff", deep: "#332366", visor: "#09051a", eye: "#f5efff", glow: "#b8a8ff", blush: "#ff9fd2" },
  ember: { light: "#ffe9d4", mid: "#ff8a5b", deep: "#5c1f0b", visor: "#140603", eye: "#ffeeda", glow: "#ff8a5b", blush: "#ff6f86" },
  zen: { light: "#fff7df", mid: "#ffc46b", deep: "#5a3a0c", visor: "#120d04", eye: "#fff6df", glow: "#ffc46b", blush: "#ffb1a0" },
};

const HEADS: Record<string, { back: string; front: string; visor: string }> = {
  aurora: {
    back: "M50 13 C71 13 86 27 86 48 C86 69 71 84 50 86 C29 84 14 69 14 48 C14 27 29 13 50 13 Z",
    front: "M50 17 C68 17 81 29 81 48 C81 66 68 79 50 81 C32 79 19 66 19 48 C19 29 32 17 50 17 Z",
    visor: "M27 39 C27 30 37 26 50 26 C63 26 73 30 73 39 L71 61 C70 72 61 76 50 77 C39 76 30 72 29 61 Z",
  },
  pulse: {
    back: "M50 15 L76 24 L84 49 L75 74 L50 86 L25 74 L16 49 L24 24 Z",
    front: "M50 19 L72 27 L79 49 L71 70 L50 81 L29 70 L21 49 L28 27 Z",
    visor: "M29 38 Q50 28 71 38 L68 61 Q50 73 32 61 Z",
  },
  nova: {
    back: "M50 9 L78 26 L82 58 L63 83 L50 88 L37 83 L18 58 L22 26 Z",
    front: "M50 14 L73 29 L77 56 L60 78 L50 82 L40 78 L23 56 L27 29 Z",
    visor: "M31 39 L50 29 L69 39 L66 59 L50 70 L34 59 Z",
  },
  ember: {
    back: "M50 12 L70 20 L84 41 L78 70 L50 87 L22 70 L16 41 L30 20 Z",
    front: "M50 17 L66 24 L78 43 L72 67 L50 81 L28 67 L22 43 L34 24 Z",
    visor: "M30 39 Q50 30 70 39 L67 60 Q50 72 33 60 Z",
  },
  zen: {
    back: "M50 17 C69 17 83 30 83 48 C83 67 69 81 50 81 C31 81 17 67 17 48 C17 30 31 17 50 17 Z",
    front: "M50 21 C66 21 78 32 78 48 C78 65 66 77 50 77 C34 77 22 65 22 48 C22 32 34 21 50 21 Z",
    visor: "M29 39 Q50 31 71 39 L68 60 Q50 71 32 60 Z",
  },
};

function Crest({ slug, palette }: { slug: string; palette: Palette }) {
  if (slug === "aurora") {
    return (
      <g>
        <ellipse cx="50" cy="18" rx="27" ry="9" fill="none" stroke={palette.glow} strokeOpacity="0.5" strokeWidth="1.3" strokeDasharray="2 5" className="bot-avatar-orbit" />
        <line x1="50" y1="17" x2="50" y2="6" stroke={palette.light} strokeOpacity="0.6" strokeWidth="1.2" />
        <circle cx="50" cy="5" r="2.6" fill={palette.glow} className="bot-avatar-core" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line key={angle} x1="50" y1="18" x2="50" y2="10" stroke={palette.light} strokeOpacity="0.35" strokeWidth="1.1" strokeLinecap="round" transform={`rotate(${angle} 50 18)`} />
        ))}
      </g>
    );
  }
  if (slug === "pulse") {
    return (
      <g>
        <path d="M22 34 L12 24 L16 47 L27 50 Z" fill={palette.deep} stroke={palette.mid} strokeOpacity="0.55" strokeWidth="1.2" />
        <path d="M78 34 L88 24 L84 47 L73 50 Z" fill={palette.deep} stroke={palette.mid} strokeOpacity="0.55" strokeWidth="1.2" />
        <path d="M18 18 L27 18 L30 12 L34 23 L38 16 L42 20 L46 16 L50 23 L54 16 L58 20 L62 16 L66 23 L70 12 L73 18 L82 18" fill="none" stroke={palette.glow} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="bot-avatar-wave" />
      </g>
    );
  }
  if (slug === "nova") {
    return (
      <g>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <path key={angle} d="M50 9 L53 2 L47 2 Z" fill={palette.glow} fillOpacity="0.55" transform={`rotate(${angle} 50 45)`} />
        ))}
        <circle cx="50" cy="45" r="30" fill="none" stroke={palette.glow} strokeOpacity="0.16" strokeWidth="1" />
      </g>
    );
  }
  if (slug === "ember") {
    return (
      <g>
        <path d="M28 32 C20 21 30 13 34 7 C35 17 43 19 42 27 C48 17 56 12 60 5 C61 16 70 19 68 29 C75 24 80 30 78 38 C70 30 60 31 54 25 C50 35 38 37 28 32 Z" fill={palette.glow} fillOpacity="0.24" stroke={palette.glow} strokeOpacity="0.6" strokeWidth="1" />
        <path d="M29 33 L20 25 L23 43 Z" fill={palette.deep} stroke={palette.mid} strokeOpacity="0.55" strokeWidth="1" />
        <path d="M71 33 L80 25 L77 43 Z" fill={palette.deep} stroke={palette.mid} strokeOpacity="0.55" strokeWidth="1" />
        <circle cx="21" cy="21" r="1.2" fill={palette.glow} className="bot-avatar-ember" />
        <circle cx="80" cy="17" r="1" fill={palette.glow} className="bot-avatar-ember" />
      </g>
    );
  }
  return (
    <g>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <ellipse key={angle} cx="50" cy="12" rx="5.2" ry="10" fill={palette.glow} fillOpacity="0.1" stroke={palette.glow} strokeOpacity="0.24" strokeWidth="0.8" transform={`rotate(${angle} 50 50)`} />
      ))}
      <path d="M63 9 A13 13 0 1 0 65 34 A10 10 0 1 1 63 9 Z" fill={palette.glow} fillOpacity="0.3" stroke={palette.glow} strokeOpacity="0.55" strokeWidth="1" />
    </g>
  );
}

function EyeLens({ cx, cy, palette, id, small = false }: { cx: number; cy: number; palette: Palette; id: string; small?: boolean }) {
  const rx = small ? 4.1 : 5.4;
  const ry = small ? 4.7 : 6.2;
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={rx + 1.7} ry={ry + 1.7} fill="#020409" opacity="0.95" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id}-lens)`} stroke={palette.eye} strokeOpacity="0.22" strokeWidth="0.7" />
      <ellipse cx={cx - 1.2} cy={cy - 1.7} rx={rx * 0.48} ry={ry * 0.34} fill="#ffffff" opacity="0.82" />
      <ellipse cx={cx + 1.6} cy={cy + 1.4} rx={rx * 0.55} ry={ry * 0.45} fill={palette.mid} opacity="0.22" />
    </g>
  );
}

function Face({ state, palette, id }: { state: BotEmotion; palette: Palette; id: string }) {
  if (state === "won") {
    return (
      <g>
        <g className="bot-avatar-happy">
          <path d="M30 50 Q37 42 44 50" fill="none" stroke={palette.eye} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M56 50 Q63 42 70 50" fill="none" stroke={palette.eye} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <circle cx="31" cy="58" r="3.2" fill={palette.blush} opacity="0.36" />
        <circle cx="69" cy="58" r="3.2" fill={palette.blush} opacity="0.36" />
        <path d="M41 62 Q50 73 59 62" fill={palette.visor} stroke={palette.glow} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M46 67 Q50 70 54 67" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="0.9" strokeLinecap="round" />
        <g className="bot-avatar-sparkle" fill={palette.glow}>
          <path d="M20 28 L21.5 23 L23 28 L28 29.5 L23 31 L21.5 36 L20 31 L15 29.5 Z" />
          <path d="M80 38 L81 34 L82 38 L86 39 L82 40 L81 44 L80 40 L76 39 Z" />
          <path d="M74 72 L75 68 L76 72 L80 73 L76 74 L75 78 L74 74 L70 73 Z" />
        </g>
      </g>
    );
  }
  if (state === "lost") {
    return (
      <g>
        <g opacity="0.9">
          <path d="M30 48 Q36 43 43 48" fill="none" stroke={palette.eye} strokeWidth="2" strokeLinecap="round" />
          <path d="M57 48 Q64 43 70 48" fill="none" stroke={palette.eye} strokeWidth="2" strokeLinecap="round" />
          <path d="M33 53 Q37 51 41 53" fill="none" stroke={palette.eye} strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />
          <path d="M59 53 Q63 51 67 53" fill="none" stroke={palette.eye} strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />
        </g>
        <path d="M43 67 Q50 61 57 67" fill="none" stroke={palette.glow} strokeWidth="1.7" strokeLinecap="round" />
        <path d="M68 54 Q70 58 68 61 Q66 58 68 54 Z" fill="#9fd6ff" opacity="0.9" className="bot-avatar-tear" />
        <g fill={palette.glow} opacity="0.35">
          <circle cx="24" cy="34" r="1.2" />
          <circle cx="79" cy="62" r="1" />
        </g>
      </g>
    );
  }
  if (state === "cautious") {
    return (
      <g>
        <path d="M30 45 L43 42" stroke={palette.eye} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M57 42 L70 45" stroke={palette.eye} strokeWidth="1.8" strokeLinecap="round" />
        <EyeLens cx={36.5} cy={51} palette={palette} id={id} small />
        <EyeLens cx={63.5} cy={51} palette={palette} id={id} small />
        <path d="M44 66 Q50 63 56 66" fill="none" stroke={palette.glow} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M72 41 Q75 46 72 50 Q69 46 72 41 Z" fill="#9fd6ff" opacity="0.8" className="bot-avatar-tear" />
      </g>
    );
  }
  if (state === "sleeping") {
    return (
      <g>
        <path d="M31 51 Q37 55 43 51" fill="none" stroke={palette.eye} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        <path d="M57 51 Q63 55 69 51" fill="none" stroke={palette.eye} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        <path d="M47 65 Q50 67 53 65" fill="none" stroke={palette.glow} strokeWidth="1.3" strokeLinecap="round" />
        <g fill={palette.glow} className="bot-avatar-zzz" fontFamily="ui-monospace, monospace" fontWeight="700">
          <text x="73" y="28" fontSize="7">z</text>
          <text x="80" y="20" fontSize="5">z</text>
          <text x="85" y="14" fontSize="3.5">z</text>
        </g>
      </g>
    );
  }
  if (state === "open" || state === "focused") {
    return (
      <g>
        <EyeLens cx={36.5} cy={50} palette={palette} id={id} />
        <EyeLens cx={63.5} cy={50} palette={palette} id={id} />
        <circle cx="36.5" cy="50" r="2.1" fill={palette.mid} />
        <circle cx="63.5" cy="50" r="2.1" fill={palette.mid} />
        <circle cx="37.2" cy="49.3" r="0.8" fill="#ffffff" />
        <circle cx="64.2" cy="49.3" r="0.8" fill="#ffffff" />
        <ellipse cx="50" cy="65" rx="3.1" ry="4" fill={palette.visor} stroke={palette.glow} strokeOpacity="0.7" strokeWidth="1" />
        <ellipse cx="49.2" cy="63.6" rx="1" ry="0.8" fill="#ffffff" opacity="0.45" />
        <rect x="28" y="50" width="16" height="0.9" fill={palette.glow} opacity="0.45" className="bot-avatar-scan" />
        <rect x="56" y="50" width="16" height="0.9" fill={palette.glow} opacity="0.45" className="bot-avatar-scan" />
      </g>
    );
  }
  return (
    <g>
      <EyeLens cx={36.5} cy={50} palette={palette} id={id} small />
      <EyeLens cx={63.5} cy={50} palette={palette} id={id} small />
      <path d="M45 65 Q50 67 55 65" fill="none" stroke={palette.glow} strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

export function BotGlyph({
  bot,
  size = 46,
  className,
  dim = false,
  mood = "idle",
  emotion,
  active = false,
}: {
  bot: BotDefinition;
  size?: number;
  className?: string;
  dim?: boolean;
  mood?: BotMood;
  emotion?: BotEmotion;
  active?: boolean;
}) {
  const state = emotion ?? mood;
  const palette = PALETTES[bot.slug] ?? PALETTES.aurora;
  const head = HEADS[bot.slug] ?? HEADS.aurora;
  const id = `bot-${bot.slug}`;
  const winning = state === "won";
  const losing = state === "lost";
  const live = state === "open";
  const glowStrength = winning ? "66" : losing ? "22" : live ? "4d" : "3a";
  const ring = winning ? "#7dffb0" : losing ? "#ff7189" : live ? "#ffc46b" : `${palette.glow}66`;

  return (
    <span
      className={cn(
        "bot-glyph relative grid shrink-0 place-items-center overflow-hidden rounded-[16px] border",
        active && "bot-avatar-active",
        `bot-emotion-${state}`,
        className
      )}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 8%, ${palette.glow}${glowStrength}, transparent 45%), radial-gradient(circle at 78% 88%, ${palette.deep}cc, transparent 58%), linear-gradient(155deg, ${palette.deep}, #05070a 82%)`,
        borderColor: ring,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.24), inset 0 -14px 28px rgba(0,0,0,0.62), 0 0 0 1px ${ring}22, 0 16px 38px -18px ${ring}`,
        opacity: dim ? 0.55 : 1,
        filter: losing ? "saturate(0.7) brightness(0.88)" : undefined,
      }}
      aria-hidden="true"
    >
      <span className="bot-glyph-shine pointer-events-none absolute inset-0" />
      <svg viewBox="0 0 100 100" width={size} height={size} className="relative overflow-visible">
        <defs>
          <linearGradient id={`${id}-shell`} x1="20" y1="10" x2="82" y2="90" gradientUnits="userSpaceOnUse">
            <stop stopColor={palette.light} />
            <stop offset="0.22" stopColor={palette.mid} />
            <stop offset="0.52" stopColor={palette.deep} />
            <stop offset="0.78" stopColor="#05070a" />
            <stop offset="1" stopColor={palette.mid} stopOpacity="0.65" />
          </linearGradient>
          <linearGradient id={`${id}-back`} x1="30" y1="12" x2="70" y2="88" gradientUnits="userSpaceOnUse">
            <stop stopColor={palette.mid} stopOpacity="0.55" />
            <stop offset="0.6" stopColor={palette.deep} />
            <stop offset="1" stopColor="#020306" />
          </linearGradient>
          <linearGradient id={`${id}-visor`} x1="30" y1="28" x2="70" y2="74" gradientUnits="userSpaceOnUse">
            <stop stopColor={palette.visor} />
            <stop offset="0.5" stopColor="#020408" />
            <stop offset="1" stopColor={palette.deep} stopOpacity="0.85" />
          </linearGradient>
          <radialGradient id={`${id}-spec`} cx="28%" cy="16%" r="62%">
            <stop stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="0.28" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-lens`} cx="38%" cy="28%" r="72%">
            <stop stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="0.22" stopColor={palette.eye} stopOpacity="0.82" />
            <stop offset="0.62" stopColor={palette.mid} stopOpacity="0.35" />
            <stop offset="1" stopColor="#020409" stopOpacity="0.96" />
          </radialGradient>
          <filter id={`${id}-glow`} x="-70%" y="-70%" width="240%" height="240%">
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={`${id}-shadow`} x="-30%" y="-20%" width="160%" height="160%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="1.6" floodColor="#000000" floodOpacity="0.55" />
          </filter>
        </defs>

        <g className="bot-avatar-breathe">
          <ellipse cx="50" cy="90" rx="27" ry="4" fill="#000000" opacity="0.45" />
          <Crest slug={bot.slug} palette={palette} />

          <g filter={`url(#${id}-shadow)`}>
            <path d={head.back} fill={palette.deep} transform="translate(3.2 1.4)" opacity="0.72" />
            <path d={head.back} fill={`url(#${id}-back)`} transform="translate(0 2.4)" opacity="0.92" />
            <path d={head.front} fill={`url(#${id}-shell)`} stroke={palette.light} strokeOpacity="0.46" strokeWidth="1.1" />
            <path d={head.front} fill={`url(#${id}-spec)`} opacity="0.72" />
            <ellipse cx="35" cy="27" rx="17" ry="9.5" fill={`url(#${id}-spec)`} opacity="0.85" transform="rotate(-18 35 27)" />
          </g>

          <path d={head.visor} fill="none" stroke="#000000" strokeOpacity="0.3" strokeWidth="3.2" />
          <path d={head.visor} fill={`url(#${id}-visor)`} stroke={palette.light} strokeOpacity="0.22" strokeWidth="0.9" />
          <path d={head.visor} fill="none" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="0.6" />
          <path d="M30 33 Q50 24 70 33" fill="none" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1.3" strokeLinecap="round" />

          <Face state={state} palette={palette} id={id} />

          <path d="M26 70 Q50 81 74 70" fill="none" stroke={palette.light} strokeOpacity="0.26" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M78 40 Q84 54 75 68" fill="none" stroke={palette.light} strokeOpacity="0.5" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M22 40 Q18 52 25 66" fill="none" stroke={palette.mid} strokeOpacity="0.28" strokeWidth="1" strokeLinecap="round" />

          <g filter={`url(#${id}-glow)`} opacity={winning ? "1" : "0.82"}>
            <circle cx="50" cy="75" r="4.6" fill={palette.glow} opacity="0.16" />
            <circle cx="50" cy="75" r="2" fill={palette.glow} className="bot-avatar-core" />
            <circle cx="50" cy="75" r="1" fill="#ffffff" opacity="0.8" />
          </g>
        </g>
      </svg>
      <span
        className={cn("absolute bottom-1.5 right-1.5 size-1.5 rounded-full", active ? "live-dot" : "opacity-40")}
        style={{ backgroundColor: winning ? "#7dffb0" : losing ? "#ff7189" : palette.glow }}
      />
    </span>
  );
}
