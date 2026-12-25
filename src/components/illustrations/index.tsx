/**
 * Buddy Craftwork illustration set — "workshop line" style (docs/production-audit/CREATIVE_MOTION_AUDIT.md §4).
 * Original inline SVGs: charcoal 2.5 px rounded strokes on a 160 viewBox, cream fills, gold accents,
 * and at most one red focal element. Motifs: neem leaf, comb, bamboo, kraft parcel with twine, "DB" seal.
 *
 * Every illustration is decorative (aria-hidden): the surrounding heading and text carry the meaning.
 * One-shot entrance motion comes from the .ill-* classes in globals.css and is disabled for reduced motion.
 */
import React from "react";

const INK = "#0F2942";
const CREAM = "#F4FAFF";
const CREAM2 = "#E8F4FD";
const KRAFT = "#E9D9BC";
const WOOD = "#C9A27A";
const GOLD = "#38BDF8";
const RED = "#0284C7";
const LEAF = "#6E8F4E";

export type IllustrationSize = "sm" | "md" | "lg";
const PX: Record<IllustrationSize, number> = { sm: 96, md: 160, lg: 240 };

interface FrameProps {
  size?: IllustrationSize;
  className?: string;
  /** Plays the one-shot entrance (default true) */
  animate?: boolean;
  children?: React.ReactNode;
}

function Frame({ size = "md", className = "", animate = true, children }: FrameProps) {
  const px = PX[size];
  return (
    <svg
      viewBox="0 0 160 160"
      width={px}
      height={px}
      aria-hidden="true"
      focusable="false"
      className={`${animate ? "ill-animate" : ""} ${className}`}
      fill="none"
      stroke={INK}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* soft ground shadow shared by the whole family */}
      <ellipse cx="80" cy="140" rx="52" ry="6" fill={CREAM2} stroke="none" />
      {children}
    </svg>
  );
}

/* ── Building blocks ─────────────────────────────────────────── */

function Leaf({ x, y, r = 0, s = 1, className = "" }: { x: number; y: number; r?: number; s?: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} className={className}>
      <path d="M0 0 C 6 -10, 18 -12, 26 -6 C 18 2, 6 4, 0 0 Z" fill={LEAF} fillOpacity={0.9} />
      <path d="M2 -1 L 22 -6" strokeWidth={1.5} />
    </g>
  );
}

/** Neem sprig: a stem with alternating leaflets */
function Sprig({ x, y, r = 0, s = 1, className = "" }: { x: number; y: number; r?: number; s?: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} className={className}>
      <path d="M0 0 C 8 -10, 18 -22, 30 -30" />
      <Leaf x={6} y={-6} r={-70} s={0.55} />
      <Leaf x={13} y={-14} r={10} s={0.55} />
      <Leaf x={19} y={-20} r={-75} s={0.55} />
      <Leaf x={26} y={-27} r={5} s={0.55} />
    </g>
  );
}

function Comb({ x, y, w = 70, r = 0, className = "" }: { x: number; y: number; w?: number; r?: number; className?: string }) {
  const teeth = Math.floor((w - 10) / 5);
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`} className={className}>
      <rect x={0} y={0} width={w} height={10} rx={4} fill={WOOD} />
      {Array.from({ length: teeth }, (_, i) => (
        <path key={i} d={`M${6 + i * 5} 10 V 24`} strokeWidth={2} />
      ))}
    </g>
  );
}

function Parcel({
  x,
  y,
  w = 64,
  h = 48,
  seal = true,
  dashed = false,
  twine = true,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  seal?: boolean;
  dashed?: boolean;
  twine?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={0} y={0} width={w} height={h} rx={5} fill={KRAFT} strokeDasharray={dashed ? "5 6" : undefined} />
      <path d={`M0 ${h * 0.32} H ${w}`} strokeWidth={1.5} opacity={0.6} strokeDasharray={dashed ? "5 6" : undefined} />
      {twine && (
        <g stroke={WOOD} strokeWidth={2}>
          <path d={`M${w / 2} 0 V ${h}`} />
          <path d={`M0 ${h / 2} H ${w}`} />
        </g>
      )}
      {seal && (
        <g className="ill-stamp" style={{ transformOrigin: `${w / 2}px ${h / 2}px` }}>
          <circle cx={w / 2} cy={h / 2} r={9} fill={RED} stroke={RED} />
          <text
            x={w / 2}
            y={h / 2 + 3.5}
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill={CREAM}
            stroke="none"
            fontFamily="Inter, system-ui, sans-serif"
          >
            DB
          </text>
        </g>
      )}
    </g>
  );
}

function Sparkle({ x, y, s = 1, color = GOLD, className = "" }: { x: number; y: number; s?: number; color?: string; className?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 -7 L 1.6 -1.6 L 7 0 L 1.6 1.6 L 0 7 L -1.6 1.6 L -7 0 L -1.6 -1.6 Z"
      fill={color}
      stroke="none"
      className={className}
    />
  );
}

/* ── Core set ─────────────────────────────────────────────────── */

/** 1. Empty cart: an open kraft bag with a neem leaf drifting in */
export function EmptyCartIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <path d="M44 62 H116 L110 134 H50 Z" fill={KRAFT} />
      <path d="M62 62 V52 a18 18 0 0 1 36 0 V62" />
      <path d="M44 62 L52 74 H108 L116 62" fill={CREAM2} />
      <Leaf x={66} y={38} r={20} s={1.1} className="ill-drift" />
      <Sparkle x={124} y={48} s={0.8} className="ill-twinkle" />
    </Frame>
  );
}

/** 2. No search results: a comb lying beside a magnifier */
export function NoResultsIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Comb x={26} y={110} w={70} r={-4} />
      <g className="ill-tilt" style={{ transformOrigin: "100px 72px" }}>
        <circle cx={96} cy={66} r={24} fill={CREAM} />
        <path d="M114 84 L132 104" strokeWidth={6} stroke={WOOD} />
        <path d="M114 84 L132 104" />
        <path d="M86 62 h20" stroke={GOLD} />
      </g>
    </Frame>
  );
}

/** 3. Order placed: twine-tied parcel with the red DB seal */
export function OrderPlacedIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Parcel x={40} y={70} w={80} h={60} />
      <Sprig x={112} y={74} r={-10} s={0.9} />
      <Sparkle x={36} y={56} className="ill-twinkle" />
      <Sparkle x={128} y={46} s={0.7} className="ill-twinkle" />
    </Frame>
  );
}

/** 4. Delivered: parcel resting on a doormat with a leaf sprig */
export function DeliveredIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <path d="M30 40 V128 M30 40 H90 V128" stroke={INK} opacity={0.35} />
      <rect x={36} y={126} width={92} height={8} rx={3} fill={GOLD} className="ill-draw" pathLength={1} />
      <Parcel x={50} y={82} w={60} h={44} seal={false} />
      <Sprig x={104} y={92} r={-20} s={0.9} className="ill-sway" />
      <circle cx={80} cy={104} r={8} fill={CREAM} stroke={LEAF} />
      <path d="M76 104 l3 3 l6 -6" stroke={LEAF} />
    </Frame>
  );
}

/** 5. Payment pending: parcel with a gold hourglass (loops only while pending) */
export function PaymentPendingIllustration({ pending = true, ...p }: FrameProps & { pending?: boolean }) {
  return (
    <Frame {...p}>
      <Parcel x={34} y={78} w={70} h={52} seal={false} />
      <g className={pending ? "ill-hourglass" : ""} style={{ transformOrigin: "112px 70px" }}>
        <path d="M100 48 H124 M100 92 H124" strokeWidth={3} />
        <path d="M103 48 C103 62, 121 62, 121 70 C121 78, 103 78, 103 92 M121 48 C121 62, 103 62, 103 70 C103 78, 121 78, 121 92" fill={CREAM} />
        <path d="M106 88 H118 L112 80 Z" fill={GOLD} stroke="none" />
      </g>
    </Frame>
  );
}

/** 6. Payment failed: parcel with loose twine and a red notch */
export function PaymentFailedIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Parcel x={40} y={74} w={76} h={56} seal={false} twine={false} />
      <path d="M78 74 V96 C78 108, 92 108, 96 120" stroke={WOOD} strokeWidth={2} className="ill-slip" />
      <path d="M40 102 H72" stroke={WOOD} strokeWidth={2} />
      <circle cx={118} cy={60} r={14} fill={RED} stroke={RED} />
      <path d="M112 54 l12 12 M124 54 l-12 12" stroke={CREAM} strokeWidth={3} />
    </Frame>
  );
}

/** 7. Offline: a leaf with a broken stem */
export function OfflineIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <path d="M48 128 C56 112, 64 102, 72 94" />
      <path d="M80 86 C88 78, 96 68, 104 56" />
      <path d="M72 94 l5 -3 M80 86 l-4 4" stroke={RED} />
      <Leaf x={100} y={58} r={-40} s={1.6} />
      <Leaf x={58} y={112} r={-150} s={1.1} />
      <path d="M118 104 q8 -8 16 0 M122 110 q4 -4 8 0" stroke={GOLD} />
    </Frame>
  );
}

/** 8. Empty wishlist: an empty comb stand with a heart-shaped leaf */
export function EmptyWishlistIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <rect x={40} y={110} width={80} height={18} rx={6} fill={WOOD} />
      <path d="M52 110 V92 M108 110 V92" />
      <g className="ill-pop" style={{ transformOrigin: "80px 66px" }}>
        <path
          d="M80 86 C 58 72, 56 52, 70 48 C 76 46, 80 52, 80 56 C 80 52, 84 46, 90 48 C 104 52, 102 72, 80 86 Z"
          fill={LEAF}
          fillOpacity={0.9}
        />
        <path d="M80 56 V82" strokeWidth={1.5} />
      </g>
    </Frame>
  );
}

/** 9. Empty order history: an open ledger with a comb as a bookmark */
export function EmptyOrdersIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <path d="M30 56 Q55 48 80 58 V128 Q55 118 30 126 Z" fill={CREAM} />
      <path d="M130 56 Q105 48 80 58 V128 Q105 118 130 126 Z" fill={CREAM} className="ill-turn" />
      <path d="M42 72 H68 M42 84 H66 M42 96 H62 M92 72 H118 M94 84 H118" strokeWidth={1.8} opacity={0.5} />
      <Comb x={96} y={30} w={30} r={80} />
    </Frame>
  );
}

/** 10. AI generation: a comb on a photo easel with gold sparkles (twinkle only while working) */
export function AiGeneratingIllustration({ working = true, ...p }: FrameProps & { working?: boolean }) {
  return (
    <Frame {...p}>
      <path d="M54 134 L72 54 M106 134 L88 54 M80 54 V134" />
      <rect x={44} y={44} width={72} height={56} rx={6} fill={CREAM} />
      <Comb x={52} y={62} w={56} />
      <Sparkle x={120} y={40} className={working ? "ill-twinkle-loop" : ""} />
      <Sparkle x={34} y={58} s={0.7} className={working ? "ill-twinkle-loop ill-delay" : ""} />
      <Sparkle x={128} y={86} s={0.55} color={RED} className={working ? "ill-twinkle-loop ill-delay-2" : ""} />
    </Frame>
  );
}

/** 11. Product unavailable: a comb behind a soft "sold out" ribbon */
export function UnavailableIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Comb x={40} y={70} w={80} />
      <path d="M30 116 L130 70 L134 84 L34 130 Z" fill={CREAM2} />
      <path d="M48 116 L118 84" stroke={GOLD} strokeDasharray="4 5" />
    </Frame>
  );
}

/** Extra: order cancelled — a dotted, unsealed parcel */
export function CancelledIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Parcel x={44} y={74} w={72} h={54} seal={false} dashed twine={false} />
      <path d="M68 92 l24 24 M92 92 l-24 24" stroke={RED} />
    </Frame>
  );
}

/** Extra: something went wrong — a tangled sprig with a gold alert mark */
export function SomethingWrongIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <path d="M40 120 C60 80, 100 130, 120 90 C130 70, 100 60, 90 80" />
      <Leaf x={88} y={80} r={-120} s={1.2} />
      <Leaf x={52} y={104} r={-30} s={1} />
      <circle cx={116} cy={50} r={14} fill={GOLD} stroke={GOLD} />
      <path d="M116 42 V52 M116 57 V58" stroke={CREAM} strokeWidth={3} />
    </Frame>
  );
}

/* ── Order tracking stages (same parcel character progressing) ── */

/** Stage 2: confirmed — parcel with a swinging gold check tag */
export function OrderConfirmedIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Parcel x={40} y={74} w={76} h={56} />
      <g className="ill-swing" style={{ transformOrigin: "116px 74px" }}>
        <path d="M116 74 L126 92" stroke={WOOD} strokeWidth={2} />
        <rect x={118} y={90} width={22} height={16} rx={3} fill={GOLD} stroke={GOLD} />
        <path d="M123 98 l4 4 l7 -7" stroke={CREAM} strokeWidth={2.5} />
      </g>
    </Frame>
  );
}

/** Stage 3: processing / packing — open box with a comb sliding in */
export function PackingIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <path d="M36 84 H124 V130 H36 Z" fill={KRAFT} />
      <path d="M36 84 L22 68 M124 84 L138 68" />
      <path d="M36 84 L50 66 H110 L124 84" fill={CREAM2} />
      <g className="ill-slide-in">
        <Comb x={52} y={52} w={56} r={8} />
      </g>
    </Frame>
  );
}

/** Stage 4: shipped — parcel on a bamboo hand-cart */
export function ShippedIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <Parcel x={46} y={66} w={64} h={48} />
      <path d="M30 114 H128 M122 114 L136 84" stroke={WOOD} strokeWidth={5} />
      <path d="M30 114 H128" />
      <g className="ill-roll" style={{ transformOrigin: "52px 126px" }}>
        <circle cx={52} cy={126} r={9} fill={CREAM} />
        <path d="M52 117 V135 M43 126 H61" strokeWidth={1.5} />
      </g>
      <g className="ill-roll" style={{ transformOrigin: "106px 126px" }}>
        <circle cx={106} cy={126} r={9} fill={CREAM} />
        <path d="M106 117 V135 M97 126 H115" strokeWidth={1.5} />
      </g>
    </Frame>
  );
}

/** Stage 5: out for delivery — bicycle with a parcel bag */
export function OutForDeliveryIllustration(p: FrameProps) {
  return (
    <Frame {...p}>
      <g className="ill-nudge">
        <circle cx={46} cy={116} r={18} fill={CREAM} />
        <circle cx={118} cy={116} r={18} fill={CREAM} />
        <path d="M46 116 L72 84 H104 L118 116 M72 84 L84 116 H46 M98 72 H112 M104 72 L104 84" />
        <path d="M66 74 H84" strokeWidth={4} />
        <rect x={86} y={88} width={30} height={22} rx={4} fill={KRAFT} />
        <circle cx={101} cy={99} r={5} fill={RED} stroke={RED} />
      </g>
      <path d="M14 98 H28 M8 108 H24" stroke={GOLD} />
    </Frame>
  );
}

/** Map of tracking stage → illustration, used by the order tracker */
export const TRACKING_ILLUSTRATIONS = {
  placed: OrderPlacedIllustration,
  confirmed: OrderConfirmedIllustration,
  processing: PackingIllustration,
  shipped: ShippedIllustration,
  out_for_delivery: OutForDeliveryIllustration,
  delivered: DeliveredIllustration,
  cancelled: CancelledIllustration,
} as const;
