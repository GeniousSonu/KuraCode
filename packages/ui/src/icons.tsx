import { useId } from "react";

/** One set, one stroke: 16px grid, 1.5px lines, round joins. */
const PATHS = {
  all: "M2.5 4.5h11M2.5 8h11M2.5 11.5h7",
  pin: "M9.8 2.2l4 4-2.3.7-2.6 2.6-.4 3L4.5 8.5l3-.4 2.6-2.6zM6.4 9.6L2.5 13.5",
  untagged: "M8.6 2.5h4.9v4.9l-6 6-4.9-4.9zM2.5 2.5l11 11",
  tag: "M8.6 2.5h4.9v4.9l-6 6-4.9-4.9zM11 5h.01",
  trash: "M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.6 9h5.8l.6-9M6.8 7v4M9.2 7v4",
  search: "M7 12A5 5 0 107 2a5 5 0 000 10zM10.6 10.6l3 3",
  plus: "M8 3v10M3 8h10",
  copy: "M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z",
  check: "M3 8.5l3.2 3.2L13 4.8",
  close: "M4 4l8 8M12 4l-8 8",
  back: "M9.5 3.5L5 8l4.5 4.5",
  chevron: "M4.5 6.5L8 10l3.5-3.5",
  updown: "M5 6l3-3 3 3M5 10l3 3 3-3",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  edit: "M10.5 3l2.5 2.5L6 12.5l-3 .5.5-3zM9 4.5L11.5 7",
  share: "M8 9.5v-7M5.2 5L8 2.2 10.8 5M4 8H3v5.5h10V8h-1",
  link: "M6.8 9.2a2.6 2.6 0 003.7 0l2-2a2.6 2.6 0 00-3.7-3.7l-.6.6M9.2 6.8a2.6 2.6 0 00-3.7 0l-2 2a2.6 2.6 0 003.7 3.7l.6-.6",
  external: "M9 3h4v4M13 3L7.5 8.5M11 9.5V13H3V5h3.5",
  user: "M8 8a2.7 2.7 0 100-5.4A2.7 2.7 0 008 8zM2.8 13.5c.6-2.3 2.6-3.5 5.2-3.5s4.6 1.2 5.2 3.5",
  team: "M6 7.8a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8zM1.8 13c.4-2 2-3.2 4.2-3.2S9.8 11 10.2 13M10.5 3.2a2.3 2.3 0 010 4.4M12 9.9c1.2.4 2 1.4 2.2 3.1",
  lock: "M4 7.5h8v6H4zM5.5 7.5V5.3a2.5 2.5 0 015 0v2.2",
  settings: "M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6M10 6.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM6 12.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z",
  keyboard: "M1.8 4h12.4v8H1.8zM4.5 6.7h.01M7 6.7h.01M9.5 6.7h.01M11.8 6.7h.01M5 9.4h6",
  download: "M8 2.5v7M5.2 7L8 9.8 10.8 7M3 12.8h10",
  upload: "M8 9.8v-7M5.2 5.6L8 2.8l2.8 2.8M3 12.8h10",
  restore: "M3 8a5 5 0 105-5c-1.8 0-3.3.9-4.3 2.2M3.5 2.5v3h3",
  panel: "M2.5 3h11v10h-11zM9.5 3v10",
  wrap: "M2.5 4h11M2.5 8h8.6a2.1 2.1 0 010 4.2H8M9.6 10.4L7.8 12.2 9.6 14M2.5 12h2.5",
  numbers: "M6.5 4.5h7M6.5 8h7M6.5 11.5h7M2.6 4h.8v2.4M2.5 9.8h1.6L2.5 12h1.7",
  sync: "M13 6.5A5.2 5.2 0 003.6 5M3 9.5a5.2 5.2 0 009.4 1.5M3.3 2.5V5h2.5M12.7 13.5V11h-2.5",
  warning: "M8 2.5l6 10.8H2zM8 6.5v3.2M8 11.6h.01",
  note: "M3.5 2.5h9v11h-9zM5.8 5.8h4.4M5.8 8.4h4.4M5.8 11h2.2",
  folder: "M2.2 4h4l1.4 1.6h6.2v7H2.2z",
  sort: "M4.5 3v10M2.5 11l2 2 2-2M8.5 4h5M8.5 8h3.6M8.5 12h2.2",
  clipboard: "M5.5 3.5H3.5v10h9v-10h-2M5.8 2.3h4.4v2.4H5.8z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="k-icon" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 2 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The KuraCode mark from brand/source/kuracode-icon.svg. Never recolour it. */
export function Logo({ size = 22 }: { size?: number }) {
  const id = useId();
  const stops: Record<string, string[]> = { a: ["#08e88a", "#00b96c", "#087348"], b: ["#00e98c", "#37f6a6", "#00c979"], c: ["#0be58d", "#20efa0"], d: ["#00854f", "#00613f"], e: ["#00e889", "#00d77e", "#009d63"] };
  return (
    <svg width={size} height={size * 0.8} viewBox="450 25 1070 850" aria-hidden="true">
      <defs>
        {Object.entries(stops).map(([k, colors]) => (
          <linearGradient key={k} id={id + k} x1="0" y1="0" x2="0.9" y2="1">
            {colors.map((c, i) => (
              <stop key={c} offset={i / (colors.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        ))}
      </defs>
      <path fill={`url(#${id}a)`} d="M467 42H644V804H467Z" />
      <path fill={`url(#${id}b)`} d="M1029 36L1100 101L560 583L490 522Z" />
      <path fill={`url(#${id}c)`} d="M490 522L560 583L943 793L868 862Z" />
      <path fill={`url(#${id}d)`} d="M1110 113L1190 180L837 505L1142 789L1059 862L677 506Z" />
      <path fill={`url(#${id}e)`} d="M1207 205L1504 496L1199 784L1124 716L1352 496L1128 279Z" />
    </svg>
  );
}
