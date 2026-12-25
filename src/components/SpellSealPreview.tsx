import type { DemoSpell } from "@/data/demoSpells";

type Mark = DemoSpell["libraryComponents"][number]["id"];
type DrawnMark = Exclude<Mark, "region">;

export const sealSize = 520;
export const traceRadius = 218;

const pigment = {
  fire: "#aa4327",
  wind: "#28665a",
  earth: "#86512e",
  light: "#986316",
  water: "#225e86",
};

// Drawn on a common 64-unit grid. Directional marks face the center from north.
const paths: Record<DrawnMark, string> = {
  fire: "M0 -25 L23 15 H-23 Z M-12 -4 L-22 -10 M12 -4 L22 -10 M0 15 V27",
  water: "M5 -27 C-19 -25 20 24 -5 27 M-17 -16 Q-29 13 -17 13 Q-5 13 -17 -16 Z M17 16 Q29 -13 17 -13 Q5 -13 17 16 Z",
  wind: "M5 -19 C-5 -9 17 -6 11 -21 C6 -32 -13 -26 -12 -15 C-11 -2 12 2 12 15 C12 28 -6 32 -11 21 C-17 6 5 9 -5 19 M-29 0 H-17 M17 0 H29 M-25 -11 L-20 -6 M-25 11 L-20 6 M25 -11 L20 -6 M25 11 L20 6",
  wind_underfoot: "M1 -15 C4 -10 9 -17 3 -20 C-5 -24 -12 -13 -6 -7 C4 2 17 -14 7 -23 C-5 -33 -22 -15 -11 -5 L10 11 M-1 15 C-4 10 -9 17 -3 20 C5 24 12 13 6 7 C-4 -2 -17 14 -7 23 C5 33 22 15 11 5 L-10 -11 M-10 -21 C-32 -12 -33 13 -8 21 M10 21 C32 12 33 -13 8 -21 M-12 -11 Q-24 0 -11 10 M12 11 Q24 0 11 -10",
  earth: "M-20 -19 H20 M0 -19 V23 M-11 -6 L-21 5 L0 23 L21 5 L11 -6 M-29 -2 h1 M28 -2 h1",
  light: "M-16 -16 H16 V16 H-16 Z M0 -16 L16 0 L0 16 L-16 0 Z M0 -28 V-16 M0 16 V28 M-28 0 H-16 M16 0 H28",
  column: "M-18 -20 H18 M0 -20 V22",
  levitation: "M-14 -22 H14 M0 -22 V23 M-14 6 L0 23 L14 6",
  convergence: "M-23 -17 H23 L0 22 Z",
  crush: "M-27 8 L-14 -9 L0 8 L14 -9 L27 8",
};

function MarkPath({ id }: { id: DrawnMark }) {
  return (
    <path
      d={paths[id]}
      transform={id === "crush" ? "rotate(180)" : undefined}
      fill="none"
      stroke="currentColor"
      strokeWidth={id === "wind_underfoot" ? 3 : 4.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export function SpellMark({ id, className }: { id: DrawnMark; className?: string }) {
  return (
    <svg viewBox="-32 -32 64 64" aria-hidden="true" className={className}>
      <MarkPath id={id} />
    </svg>
  );
}

export default function SpellSealPreview({
  spell,
  className = "",
  tracing = false,
}: {
  spell: DemoSpell;
  className?: string;
  tracing?: boolean;
}) {
  const [core, ...modifiers] = spell.libraryComponents;
  const signs = modifiers.filter((mark) => mark.id !== "region");
  const count = signs.length === 2 ? 8 : spell.element === "fire" ? 6 : 4;
  const color = pigment[spell.element];
  const region = modifiers.some((mark) => mark.id === "region");

  return (
    <svg
      viewBox={`-260 -260 ${sealSize} ${sealSize}`}
      className={`aspect-square ${className}`}
      role="img"
      aria-label={`${spell.name} library-derived seal`}
      fill="none"
    >
      {!tracing && <circle r="246" fill="#faf6ec" stroke="#b38b52" strokeWidth="10" />}
      <circle r="192" fill={color} fillOpacity=".045" stroke="#a5793e" strokeWidth="2" />
      <circle r="182" stroke={color} strokeWidth="3" />
      {region && (
        <circle r="171" stroke={color} strokeWidth="3" pathLength="60" strokeDasharray="6 4" strokeDashoffset="3" />
      )}
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`rotate(${(360 * i) / count})`}>
          <g transform={`rotate(${180 / count})`}>
            <path d="M0 -192 L-10 -152 L0 -113 L10 -152 Z" stroke="#a5793e" strokeWidth="2" />
            <path d="M0 -178 L-5 -152 L0 -126 L5 -152 Z" fill="#bb9052" />
            <circle cy="-102" r="4" fill="#91602c" />
            {tracing && (
              <path d="M-40 -177 Q-27 -120 0 -112 Q27 -120 40 -177 M-28 -180 Q-23 -144 -12 -136 M28 -180 Q23 -144 12 -136" stroke="#a5793e" strokeWidth="1.5" />
            )}
          </g>
          <g transform="translate(0 -141) scale(1.12)" color="#342640">
            <MarkPath id={signs[i % signs.length].id} />
          </g>
        </g>
      ))}
      <circle r="95" fill="#fffaf0" stroke={color} strokeWidth="4" />
      <circle r="86" stroke="#ab804b" strokeWidth="2" />
      <g color={color} transform="scale(2.55)">
        <MarkPath id={core.id} />
      </g>
      {tracing && (
        <>
          {Array.from({ length: 4 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 90})`}>
              <path d="M0 -258 L6 -242 L0 -230 L-6 -242 Z M-14 -242 L0 -245 L14 -242 L0 -239 Z" fill="#91602c" />
              <path d="M-58 -229 Q-34 -238 -12 -239 M58 -229 Q34 -238 12 -239" stroke="#bc914e" strokeWidth="2" />
            </g>
          ))}
          <circle r={traceRadius} stroke="#553b72" strokeOpacity=".1" strokeWidth="22" />
          <circle r={traceRadius} stroke="#553b72" strokeWidth="5" strokeLinecap="round" pathLength="360" strokeDasharray="4 4" />
        </>
      )}
    </svg>
  );
}
