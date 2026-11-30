// i18n-content: mn-only — the certificate is the course's, written for Mongolian learners.

const GOLD = "#b08429", GOLD_LIGHT = "#d9b566", INK = "#1d1a14", SOFT = "#5f5646", PAPER = "#fbf7ee";

/** The guilloche behind the text: fine rings round the centre, as on a printed diploma. */
function Rings() {
  return (
    <g opacity={0.09} fill="none" stroke={GOLD} strokeWidth={0.8}>
      {Array.from({ length: 22 }, (_, i) => <ellipse key={i} cx={561} cy={400} rx={120 + i * 22} ry={70 + i * 14} />)}
    </g>
  );
}

/** The gold seal: a serrated rim, the site's name around it, Au in the middle. */
function Seal({ cx, cy }: { cx: number; cy: number }) {
  const teeth = 48, r1 = 66, r2 = 60;
  const pts = Array.from({ length: teeth * 2 }, (_, i) => {
    const a = (i / (teeth * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return (
    <g>
      <defs>
        <radialGradient id="seal-g" cx="40%" cy="35%" r="75%"><stop offset="0%" stopColor="#f3dc9c" /><stop offset="60%" stopColor={GOLD_LIGHT} /><stop offset="100%" stopColor={GOLD} /></radialGradient>
        <path id="seal-ring" d={`M ${cx - 44} ${cy} a 44 44 0 1 1 88 0 a 44 44 0 1 1 -88 0`} />
      </defs>
      <polygon points={pts} fill="url(#seal-g)" />
      <circle cx={cx} cy={cy} r={54} fill="none" stroke={PAPER} strokeWidth={1.2} opacity={0.8} />
      <circle cx={cx} cy={cy} r={34} fill="none" stroke={PAPER} strokeWidth={1} opacity={0.8} />
      <text fontSize={9} fontWeight={700} fill={PAPER}>
        <textPath href="#seal-ring" startOffset="0" textLength={272} lengthAdjust="spacing">XAU ANALYTICS · АЛТНЫ СУРГАЛТ · XAU ANALYTICS · АЛТНЫ СУРГАЛТ ·</textPath>
      </text>
      <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="central" fontSize={26} fill={PAPER} style={{ fontFamily: "var(--font-display)" }}>Au</text>
    </g>
  );
}

/**
 * The course certificate as a printed diploma would be: ivory paper, a gold double rule, the member's name, what was
 * completed, the date, a seal and a number anyone can check at `verify`. One SVG on an A4 landscape sheet, so it
 * looks the same on a phone, on a computer and on paper.
 */
export function Certificate({ name, date, code, lessons, chapters, verify }: {
  name: string; date: string; code: string; lessons: number; chapters: string[]; verify: string;
}) {
  const nameSize = name.length <= 18 ? 54 : name.length <= 28 ? 44 : 34;
  const display = { fontFamily: "var(--font-display)" };
  const sans = { fontFamily: "var(--font-sans)" };
  const half = Math.ceil(chapters.length / 2);
  return (
    <svg viewBox="0 0 1123 794" role="img" aria-label={`Гэрчилгээ: ${name}, ${date}, ${code}`} className="h-auto w-full" style={sans}>
      <rect width={1123} height={794} fill={PAPER} />
      <Rings />
      {/* The gold double rule and its corners. */}
      <rect x={28} y={28} width={1067} height={738} fill="none" stroke={GOLD} strokeWidth={5} />
      <rect x={44} y={44} width={1035} height={706} fill="none" stroke={GOLD} strokeWidth={1.2} />
      {[[44, 44, 1, 1], [1079, 44, -1, 1], [44, 750, 1, -1], [1079, 750, -1, -1]].map(([x, y, sx, sy], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${sx} ${sy})`} fill="none" stroke={GOLD} strokeWidth={1.4}>
          <path d="M0 34 Q 0 0 34 0" /><path d="M10 34 Q 10 10 34 10" /><rect x={-4} y={-4} width={8} height={8} fill={GOLD} transform="rotate(45)" />
        </g>
      ))}

      {/* The issuer. */}
      <rect x={526} y={78} width={34} height={34} rx={6} fill={GOLD} />
      <text x={543} y={96} textAnchor="middle" dominantBaseline="central" fontSize={17} fill={PAPER} style={display}>Au</text>
      <text x={570} y={96} dominantBaseline="central" fontSize={20} fill={INK} style={display}>XAU Analytics</text>

      <text x={561} y={176} textAnchor="middle" fontSize={62} letterSpacing={10} fill={INK} style={display}>ГЭРЧИЛГЭЭ</text>
      <text x={561} y={210} textAnchor="middle" fontSize={13} fontWeight={600} letterSpacing={6} fill={GOLD}>CERTIFICATE OF COMPLETION</text>

      <text x={561} y={262} textAnchor="middle" fontSize={16} fill={SOFT}>Энэхүү гэрчилгээг</text>
      <text x={561} y={326} textAnchor="middle" fontSize={nameSize} fill={INK} style={display}>{name}</text>
      <line x1={331} y1={350} x2={791} y2={350} stroke={GOLD} strokeWidth={1.2} />
      <circle cx={561} cy={350} r={3.5} fill={GOLD} />

      <text x={561} y={390} textAnchor="middle" fontSize={17} fill={INK}>{`алтны (XAUUSD) арилжааны 10 бүлэг, ${lessons} хичээлийн сургалтыг бүрэн дүүргэж,`}</text>
      <text x={561} y={416} textAnchor="middle" fontSize={17} fill={INK}>хичээл бүрийн болон эцсийн шалгалтыг амжилттай тэнцсэнийг гэрчилж олгов.</text>

      {/* What the course covered, in two columns. */}
      {chapters.map((c, i) => {
        const col = i < half ? 0 : 1, row = col ? i - half : i;
        return (
          <text key={c} x={col ? 585 : 265} y={462 + row * 21} fontSize={12.5} fill={SOFT}>
            <tspan fill={GOLD} fontWeight={700}>{`${i + 1}.  `}</tspan>{c}
          </text>
        );
      })}

      {/* Date, seal, number. */}
      <text x={250} y={648} textAnchor="middle" fontSize={18} fill={INK}>{date}</text>
      <line x1={150} y1={662} x2={350} y2={662} stroke={SOFT} strokeWidth={0.8} />
      <text x={250} y={682} textAnchor="middle" fontSize={11.5} letterSpacing={1.5} fill={SOFT}>ОЛГОСОН ОГНОО</text>

      <Seal cx={561} cy={632} />

      <text x={872} y={648} textAnchor="middle" fontSize={18} fill={INK} letterSpacing={1}>{code}</text>
      <line x1={772} y1={662} x2={972} y2={662} stroke={SOFT} strokeWidth={0.8} />
      <text x={872} y={682} textAnchor="middle" fontSize={11.5} letterSpacing={1.5} fill={SOFT}>ГЭРЧИЛГЭЭНИЙ ДУГААР</text>

      <text x={561} y={722} textAnchor="middle" fontSize={11} fill={SOFT}>Жинхэнэ эсэхийг шалгах: <tspan fill={INK} fontWeight={600}>{verify}</tspan></text>
      <text x={561} y={740} textAnchor="middle" fontSize={10} fill={SOFT}>Энэ гэрчилгээ нь сургалтын мэдлэгийг гэрчилнэ. Санхүүгийн мэргэжлийн лиценз, арилжааны ашгийн баталгаа биш.</text>
    </svg>
  );
}
