import React from "react";

/**
 * Buddy Craftwork own line-icon set (24×24, 1.6 stroke, round caps) with a soft accent fill layer.
 * Each icon has one small "alive" detail that moves when its parent `.group` is hovered or focused
 * (smoke rises, a flame flickers, a drop falls, crates settle). Motion is CSS-only and switched off
 * under prefers-reduced-motion (see globals.css, "Brand icons").
 */

export type BrandIconProps = { className?: string; title?: string };

function Svg({ className = "w-6 h-6", title, children }: BrandIconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`bi ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

/** Accent fill (uses the parent's --bi-accent, defaulting to brand gold at low strength) */
const ACCENT = { fill: "var(--bi-accent, rgba(197,155,39,0.22))", stroke: "none" } as const;

/* ───────────── Categories ───────────── */

/** Herbal thailam: amber bottle with a falling oil drop */
export function ThailamIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M9.5 8.5h5v1.6c1.6.7 2.5 2.2 2.5 3.9v5.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5V14c0-1.7.9-3.2 2.5-3.9z" style={ACCENT} />
      <path d="M9.5 8.5h5v1.6c1.6.7 2.5 2.2 2.5 3.9v5.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5V14c0-1.7.9-3.2 2.5-3.9z" />
      <path d="M10 8.5V6.2h4v2.3" />
      <path d="M9.5 15.5c1.2-.8 3.8-.8 5 0" />
      <path className="bi-drip" d="M12 1.6c.8 1.1 1.2 1.8 1.2 2.3a1.2 1.2 0 0 1-2.4 0c0-.5.4-1.2 1.2-2.3z" />
    </Svg>
  );
}

/** Oudh & attar: faceted perfume bottle with a rising scent wisp */
export function AttarIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M12 9.5l5 3.6-1.6 7.4H8.6L7 13.1z" style={ACCENT} />
      <path d="M12 9.5l5 3.6-1.6 7.4H8.6L7 13.1z" />
      <path d="M12 9.5v11M7 13.1h10" />
      <path d="M10.6 9.5V7.6h2.8v1.9" />
      <path d="M11 7.6c0-1.6.4-2.4 1-2.4s1 .8 1 2.4" />
      <path className="bi-wisp" d="M15.5 6c.9-.6.9-1.6 0-2.2s-.9-1.6 0-2.2" />
    </Svg>
  );
}

/** Divine needs: a lit diya with a flickering flame */
export function DiyaIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 14.5h17c-.6 3-3.9 5-8.5 5s-7.9-2-8.5-5z" style={ACCENT} />
      <path d="M3.5 14.5h17c-.6 3-3.9 5-8.5 5s-7.9-2-8.5-5z" />
      <path d="M17.5 14.5c.6-1 1.6-1.6 3-1.6" />
      <path className="bi-flame" d="M12 4.2c1.6 1.9 2.4 3.4 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1.2.8-2.7 2.4-4.6z" style={{ fill: "var(--bi-flame, rgba(232,160,40,0.35))" }} />
      <path d="M12 11.2v3.3" />
    </Svg>
  );
}

/** Home incense: incense stick in a holder with curling smoke */
export function IncenseIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M4 19.5h16l-1.2 1.6H5.2z" style={ACCENT} />
      <path d="M4 19.5h16l-1.2 1.6H5.2z" />
      <path d="M9 19.5l6-11" />
      <circle cx="15.3" cy="7.9" r=".7" fill="currentColor" stroke="none" />
      <path className="bi-smoke" d="M15.5 6.2c-1-.9-1-1.9 0-2.8s1-1.9 0-2.8" />
      <path className="bi-smoke bi-smoke-2" d="M18 6.6c-.8-.7-.8-1.5 0-2.2s.8-1.5 0-2.2" />
    </Svg>
  );
}

/** Wooden crafts: a log section with growth rings and a carving chisel */
export function WoodCraftIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <ellipse cx="10" cy="14" rx="6.5" ry="6.5" style={ACCENT} />
      <circle cx="10" cy="14" r="6.5" />
      <circle cx="10" cy="14" r="3.8" />
      <circle cx="10" cy="14" r="1.2" />
      <path className="bi-tilt" d="M15.6 8.4l4.6-4.6M18.6 3.2l2.2 2.2" />
    </Svg>
  );
}

/** Bamboo crafts: two bamboo stalks with a sprouting leaf */
export function BambooIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <rect x="6" y="3" width="4" height="18" rx="2" style={ACCENT} />
      <path d="M6 5v14a2 2 0 0 0 4 0V5a2 2 0 0 0-4 0zM6 9.5h4M6 14.5h4" />
      <path d="M14 8v12a2 2 0 0 0 4 0V8a2 2 0 0 0-4 0zM14 13h4" />
      <path className="bi-sway" d="M18 8c1.8-1.6 3.4-2 4.4-1.8-.4 1.6-2 2.8-4.4 2.6" />
    </Svg>
  );
}

/** Neem / wooden comb with a neem leaf */
export function CombIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M3 10.5h18v3H3z" style={ACCENT} />
      <path d="M3 10.5h18v3H3z" />
      <path d="M5 13.5v5M7.5 13.5v5M10 13.5v5M12.5 13.5v5M15 13.5v5M17.5 13.5v5M20 13.5v3" />
      <path className="bi-sway" d="M13 9.5c.3-3 2.4-5.4 6-6-.2 3.4-2.6 5.8-6 6z M13 9.5l3.5-3.5" />
    </Svg>
  );
}

/** Combos & gift sets: a tied gift box */
export function GiftIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="10" width="16" height="10.5" rx="1.5" style={ACCENT} />
      <rect x="4" y="10" width="16" height="10.5" rx="1.5" />
      <path d="M3 7.5h18V10H3zM12 7.5v13" />
      <path className="bi-bow" d="M12 7.5C10.6 5.2 8 4.6 7.6 6.2 7.2 7.6 10 7.5 12 7.5zM12 7.5c1.4-2.3 4-2.9 4.4-1.3.4 1.4-2.4 1.3-4.4 1.3z" />
    </Svg>
  );
}

/** Everyday eco essentials: a leaf inside a circle */
export function EcoLeafIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" style={ACCENT} />
      <circle cx="12" cy="12" r="9" />
      <path className="bi-sway" d="M8 16c0-5 3.2-8 8.5-8.5C16 12.8 13 16 8 16zM8 16l5-5" />
    </Svg>
  );
}

/* ───────────── Trade & help ───────────── */

/** Wholesale: stacked cartons on a pallet (the top carton settles on hover) */
export function WholesaleIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M2.5 19.5h19M4 19.5v2M12 19.5v2M20 19.5v2" />
      <rect x="3.5" y="13" width="8" height="6.5" rx=".8" style={ACCENT} />
      <rect x="3.5" y="13" width="8" height="6.5" rx=".8" />
      <rect x="12.5" y="13" width="8" height="6.5" rx=".8" />
      <path d="M7.5 13v2.2M16.5 13v2.2" />
      <g className="bi-crate">
        <rect x="8" y="5.5" width="8" height="6.5" rx=".8" style={ACCENT} />
        <rect x="8" y="5.5" width="8" height="6.5" rx=".8" />
        <path d="M12 5.5v2.2" />
      </g>
    </Svg>
  );
}

/** Export: a globe with an orbiting route and a plane */
export function ExportIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <circle cx="11" cy="13" r="7.5" style={ACCENT} />
      <circle cx="11" cy="13" r="7.5" />
      <path d="M3.5 13h15M11 5.5c2 2 3 4.6 3 7.5s-1 5.5-3 7.5c-2-2-3-4.6-3-7.5s1-5.5 3-7.5z" />
      <g className="bi-orbit">
        <path d="M17.2 2.8l4 1.2-2.8 3.1-.6-1.6-1.6-.6z" fill="currentColor" stroke="none" />
      </g>
    </Svg>
  );
}

/** Our story: a wax seal with a leaf */
export function StoryIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M12 2.8l2 1.6 2.5-.3.9 2.4 2.3 1-.3 2.5 1.6 2-1.6 2 .3 2.5-2.3 1-.9 2.4-2.5-.3-2 1.6-2-1.6-2.5.3-.9-2.4-2.3-1 .3-2.5-1.6-2 1.6-2-.3-2.5 2.3-1 .9-2.4 2.5.3z" style={ACCENT} />
      <path d="M12 2.8l2 1.6 2.5-.3.9 2.4 2.3 1-.3 2.5 1.6 2-1.6 2 .3 2.5-2.3 1-.9 2.4-2.5-.3-2 1.6-2-1.6-2.5.3-.9-2.4-2.3-1 .3-2.5-1.6-2 1.6-2-.3-2.5 2.3-1 .9-2.4 2.5.3z" />
      <path className="bi-sway" d="M9 15c0-3.6 2.2-5.8 6-6.2-.3 3.8-2.4 6-6 6.2zM9 15l3.4-3.4" />
    </Svg>
  );
}

/** Journal: an open book with a bookmark */
export function JournalIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" style={ACCENT} />
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13" />
      <path className="bi-ribbon" d="M16 4.6v5l-1.3-1-1.3 1V5.2" />
    </Svg>
  );
}

/** Help: a speech bubble with a question mark */
export function HelpIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z" style={ACCENT} />
      <path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z" />
      <g className="bi-nod">
        <path d="M10 9.6a2 2 0 1 1 2.6 1.9c-.4.1-.6.5-.6.9v.4" />
        <circle cx="12" cy="14.6" r=".6" fill="currentColor" stroke="none" />
      </g>
    </Svg>
  );
}

/** Shipping & delivery: a parcel with motion lines */
export function ParcelIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M9 7.5l6.5-3 6 3v8l-6 3-6.5-3z" style={ACCENT} />
      <path d="M9 7.5l6.5-3 6 3v8l-6 3-6.5-3zM9 7.5l6.3 3 6.2-3M15.3 10.5v8" />
      <path className="bi-dash" d="M2.5 9.5h4M1.5 12.5h5M3 15.5h3.5" />
    </Svg>
  );
}

/** Contact: an envelope whose flap lifts */
export function ContactIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="6" width="18" height="13" rx="1.8" style={ACCENT} />
      <rect x="3" y="6" width="18" height="13" rx="1.8" />
      <path className="bi-flap" d="M3.5 7l8.5 6.5L20.5 7" />
    </Svg>
  );
}

/** Handshake: agreement / commercial terms */
export function HandshakeIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M2.5 9.5l3-3 3 1.5h3l3.5-1.5 3 1.5 3.5-1v7l-3 2.5-3.5-2.5H11l-4 3-4.5-4z" style={ACCENT} />
      <path d="M2.5 9.5l3-3 3 1.5M21.5 8.5L18.5 7l-3.5 1.5h-3.4l-3 2.6a1.3 1.3 0 0 0 1.7 2l2.4-1.6 4.8 4.2a1.2 1.2 0 0 0 1.7-1.7l-.5-.5M2.5 9.5v5.5l4.4 3.6a1.2 1.2 0 0 0 1.7-1.7M8.6 17l1.5 1.3a1.2 1.2 0 0 0 1.7-1.7M11.8 16.6l.9.8a1.2 1.2 0 0 0 1.7-1.7M21.5 8.5v6.2l-2.6 1.7" />
    </Svg>
  );
}

/** Quotation / commercial terms document */
export function QuoteDocIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M6 2.5h8.5l4 4V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5z" style={ACCENT} />
      <path d="M6 2.5h8.5l4 4V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5zM14.5 2.5v4h4" />
      <path d="M8 11h7M8 14h7M8 17h4" />
      <path className="bi-tick" d="M14 17.3l1.2 1.2 2.6-2.6" />
    </Svg>
  );
}

/** Dispatch: a delivery truck */
export function DispatchIcon(p: BrandIconProps) {
  return (
    <Svg {...p}>
      <path d="M2.5 6.5h11v10h-11z" style={ACCENT} />
      <path d="M2.5 6.5h11v10h-11zM13.5 9.5h4l3.5 3.5v3.5h-7.5" />
      <g className="bi-wheels">
        <circle cx="6.5" cy="17.5" r="1.8" />
        <circle cx="17" cy="17.5" r="1.8" />
      </g>
    </Svg>
  );
}

/* ───────────── Category matching ───────────── */

type IconComponent = (p: BrandIconProps) => React.JSX.Element;

/** Keyword rules, most specific first. Matched against the category slug and name. */
const RULES: Array<[RegExp, IconComponent]> = [
  [/comb/i, CombIcon],
  [/thailam|oil|hair\s*care|herb/i, ThailamIcon],
  [/oudh|oud|attar|perfume|fragrance|scent/i, AttarIcon],
  [/incense|agarbatti|dhoop|aroma|sambrani/i, IncenseIcon],
  [/divine|pooja|puja|diya|sacred|ritual/i, DiyaIcon],
  [/bamboo/i, BambooIcon],
  [/wood|neem|teak|craft/i, WoodCraftIcon],
  [/combo|gift|kit|bundle|set/i, GiftIcon],
];

/** The icon that best fits a category (falls back to the eco leaf). */
export function categoryIconFor(slugOrName: string | undefined | null): IconComponent {
  const s = slugOrName || "";
  for (const [re, Icon] of RULES) if (re.test(s)) return Icon;
  return EcoLeafIcon;
}

export function CategoryIcon({ slug, name, className }: { slug?: string; name?: string } & BrandIconProps) {
  const Icon = categoryIconFor(`${slug || ""} ${name || ""}`);
  return <Icon className={className} />;
}
