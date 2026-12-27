import { useId } from "react";
import { demoSpells, type DemoSpell } from "@/data/demoSpells";
import { markFrame, sealLayouts, type DrawnMark } from "@/lib/sealLayout";

export const sealSize = 520;
export const traceRadius = 218;

const pigment = {
  fire: "#aa4327",
  wind: "#28665a",
  earth: "#86512e",
  light: "#986316",
  water: "#225e86",
};

const library = demoSpells.flatMap((spell) => [...spell.libraryComponents]);

function MarkInk({ id, assetPath }: { id: DrawnMark; assetPath: string }) {
  const mask = `ink-${id}-${useId()}`;
  const { x, y, size } = markFrame(id);
  return (
    <g transform="translate(-50 -50)">
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100" style={{ maskType: "alpha" }}>
        <image href={assetPath} x={x} y={y} width={size} height={size} />
      </mask>
      <rect width="100" height="100" fill="currentColor" mask={`url(#${mask})`} />
    </g>
  );
}

export function SpellMark({ id, className }: { id: DrawnMark; className?: string }) {
  const mark = library.find((entry) => entry.id === id);
  if (!mark) return null;
  return (
    <svg viewBox="-50 -50 100 100" aria-hidden="true" className={className}>
      <MarkInk id={id} assetPath={mark.assetPath} />
    </svg>
  );
}

function SealFrame({ color, coreY, tracing }: { color: string; coreY: number; tracing: boolean }) {
  return (
    <>
      {!tracing && (
        <>
          <circle r="246" fill="#faf6ec" stroke="#aa8044" strokeWidth="8" />
          <circle r="234" stroke="#c29b60" strokeWidth="2" />
        </>
      )}
      <circle r="193" fill={color} fillOpacity=".04" stroke={color} strokeWidth="3" />
      <circle r="185" stroke="#af8349" strokeWidth="2" />
      <circle cy={coreY} r="92" fill="#fffaf0" stroke={color} strokeWidth="3" />
      <circle cy={coreY} r="84" stroke="#b18750" strokeWidth="2" />
      {Array.from({ length: 4 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 90}) translate(0 ${tracing ? -242 : -214})`}>
          <path d="M0 -15 L6 0 L0 13 L-6 0 Z M-14 0 L0 -3 L14 0 L0 3 Z" fill="#91602c" />
          <path d="M-58 11 Q-34 2 -17 1 M58 11 Q34 2 17 1" stroke="#bc914e" strokeWidth="2" />
        </g>
      ))}
    </>
  );
}

export default function SpellSealPreview({
  spell,
  className = "",
  tracing = false,
  revealed,
}: {
  spell: DemoSpell;
  className?: string;
  tracing?: boolean;
  revealed?: readonly string[];
}) {
  const [core, ...modifiers] = spell.libraryComponents;
  const { coreY, signs } = sealLayouts[spell.id];
  const color = pigment[spell.element];
  const visible = (id: string) => revealed === undefined || revealed.includes(id);

  return (
    <svg
      viewBox={`-260 -260 ${sealSize} ${sealSize}`}
      className={`aspect-square ${className}`}
      role="img"
      aria-label={`${spell.name} library-derived seal`}
      fill="none"
    >
      {revealed === undefined && <SealFrame color={color} coreY={coreY} tracing={tracing} />}
      {visible("region") && modifiers.some((mark) => mark.id === "region") && (
        <g stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray="10 10">
          <path pathLength="90" d="M-76 -144 Q-115 -53 -99 51" />
          <path pathLength="90" d="M76 -144 Q115 -53 99 51" />
        </g>
      )}
      {visible(core.id) && (
        <g color={color} transform={`translate(0 ${coreY}) scale(${core.id === "fire" ? 1.23 : 1.48})`}>
          <MarkInk id={core.id} assetPath={core.assetPath} />
        </g>
      )}
      {signs.map(({ id, angle, radius, turn, width, height }) => {
        const mark = modifiers.find((entry) => entry.id === id);
        if (!mark || !visible(id)) return null;
        return (
          <g
            key={angle}
            color="#3e2c43"
            transform={`rotate(${angle}) translate(0 -${radius}) rotate(${turn}) scale(${width / 100} ${height / 100})`}
          >
            <MarkInk id={id} assetPath={mark.assetPath} />
          </g>
        );
      })}
      {tracing && (
        <>
          <circle r={traceRadius} stroke="#553b72" strokeOpacity=".1" strokeWidth="22" />
          <circle r={traceRadius} stroke="#553b72" strokeWidth="5" strokeLinecap="round" pathLength="360" strokeDasharray="4 4" />
        </>
      )}
    </svg>
  );
}
