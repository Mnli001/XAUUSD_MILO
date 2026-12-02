// i18n-content: mn-only — the course is written for Mongolian beginners; its lessons, titles and drawings are not translated.
import type { ReactNode } from "react";

/**
 * The course's drawings, by name (a lesson's { t: "fig", id }). Plain SVG with theme colours (the zinc scale flips
 * in the light theme), sized by viewBox so they fit a phone; text is at least 11px at phone width.
 */
const UP = "fill-emerald-400", DOWN = "fill-red-400", GOLD = "fill-amber-300", INK = "fill-zinc-100", MUTED = "fill-zinc-400";
const LINE = "stroke-zinc-600", PANEL = "fill-zinc-800";

function Svg({ h, label, children }: { h: number; label: string; children: ReactNode }) {
  return <svg viewBox={`0 0 360 ${h}`} role="img" aria-label={label} className="h-auto w-full max-w-xl" style={{ fontFamily: "inherit" }}>{children}</svg>;
}
const T = ({ x, y, c = INK, s = 13, w = 400, a = "middle", children }: { x: number; y: number; c?: string; s?: number; w?: number; a?: "start" | "middle" | "end"; children: ReactNode }) =>
  <text x={x} y={y} className={c} fontSize={s} fontWeight={w} textAnchor={a} dominantBaseline="central">{children}</text>;
const Box = ({ x, y, w, h, c = PANEL, r = 10 }: { x: number; y: number; w: number; h: number; c?: string; r?: number }) =>
  <rect x={x} y={y} width={w} height={h} rx={r} className={c} />;
const Arrow = ({ x1, y1, x2, y2, c = "stroke-zinc-400" }: { x1: number; y1: number; x2: number; y2: number; c?: string }) => {
  const a = Math.atan2(y2 - y1, x2 - x1), l = 7;
  return <g className={c} strokeWidth={1.6} fill="none" strokeLinecap="round">
    <line x1={x1} y1={y1} x2={x2} y2={y2} />
    <polyline points={`${x2 - l * Math.cos(a - 0.5)},${y2 - l * Math.sin(a - 0.5)} ${x2},${y2} ${x2 - l * Math.cos(a + 0.5)},${y2 - l * Math.sin(a + 0.5)}`} />
  </g>;
};

/** XAU / USD taken apart. */
function Xauusd() {
  return <Svg h={190} label="XAUUSD гэдэг нь XAU (алт) ба USD (доллар)">
    <Box x={40} y={14} w={130} h={64} c="fill-amber-300/15" />
    <Box x={190} y={14} w={130} h={64} c="fill-emerald-400/15" />
    <T x={105} y={38} s={26} w={700} c={GOLD}>XAU</T>
    <T x={105} y={64} s={12} c={MUTED}>алт · 1 унц ≈ 31.1 г</T>
    <T x={255} y={38} s={26} w={700} c={UP}>USD</T>
    <T x={255} y={64} s={12} c={MUTED}>Америк доллар</T>
    <T x={180} y={46} s={22} c={MUTED}>/</T>
    <Box x={40} y={100} w={280} h={70} />
    <T x={180} y={124} s={24} w={700}>3,650.25</T>
    <T x={180} y={152} s={12} c={MUTED}>= 1 унц алтыг 3,650.25 доллараар</T>
  </Svg>;
}

/** You → broker → market. */
function Chain() {
  const node = (x: number, title: string, sub: string, c: string) => <g>
    <Box x={x} y={30} w={96} h={70} c={c} />
    <T x={x + 48} y={56} s={14} w={700}>{title}</T>
    <T x={x + 48} y={80} s={11} c={MUTED}>{sub}</T>
  </g>;
  return <Svg h={140} label="Та брокероор дамжуулан зах зээл дээр арилжаа хийнэ">
    {node(12, "Та", "утас, компьютер", "fill-amber-300/15")}
    {node(132, "Broker", "дундын компани", PANEL)}
    {node(252, "Зах зээл", "банкууд, сангууд", "fill-emerald-400/15")}
    <Arrow x1={110} y1={65} x2={130} y2={65} />
    <Arrow x1={230} y1={65} x2={250} y2={65} />
    <T x={180} y={124} s={12} c={MUTED}>MT5 програмаар захиалга өгнө → брокер биелүүлнэ</T>
  </Svg>;
}

/** A Mongolian exchange booth's two prices, the everyday picture of Bid and Ask. */
function Exchange() {
  return <Svg h={190} label="Ченжийн самбар: авах үнэ ба зарах үнэ">
    <Box x={50} y={12} w={260} h={34} c="fill-amber-300/20" />
    <T x={180} y={29} s={15} w={700} c={GOLD}>ВАЛЮТ СОЛИХ ЦЭГ</T>
    <Box x={50} y={54} w={260} h={120} />
    <T x={110} y={76} s={12} c={MUTED}>Валют</T>
    <T x={200} y={76} s={12} c={MUTED}>Авах</T>
    <T x={270} y={76} s={12} c={MUTED}>Зарах</T>
    <line x1={64} y1={90} x2={296} y2={90} className={LINE} />
    <T x={110} y={112} s={15} w={700}>$ USD</T>
    <T x={200} y={112} s={15} w={700} c={UP}>3,440₮</T>
    <T x={270} y={112} s={15} w={700} c={DOWN}>3,460₮</T>
    <T x={180} y={146} s={12} c={MUTED}>Хоёр үнийн ялгаа 20₮</T>
    <T x={180} y={162} s={12} c={MUTED}>нь ченжийн ашиг</T>
  </Svg>;
}

/** The two prices of gold and the gap between them. */
function BidAsk() {
  return <Svg h={210} label="Ask нь дээр, Bid нь доор, хоорондох зай нь Spread">
    <line x1={70} y1={20} x2={70} y2={190} className={LINE} strokeWidth={1.5} />
    <Box x={90} y={30} w={170} h={46} c="fill-red-400/15" />
    <T x={175} y={46} s={18} w={700} c={DOWN}>Ask 3,650.55</T>
    <T x={175} y={66} s={11} c={MUTED}>Та АВАХ (BUY) үнэ</T>
    <Box x={90} y={134} w={170} h={46} c="fill-emerald-400/15" />
    <T x={175} y={150} s={18} w={700} c={UP}>Bid 3,650.25</T>
    <T x={175} y={170} s={11} c={MUTED}>Та ЗАРАХ (SELL) үнэ</T>
    <Arrow x1={290} y1={94} x2={290} y2={78} c="stroke-amber-300" />
    <Arrow x1={290} y1={116} x2={290} y2={132} c="stroke-amber-300" />
    <T x={290} y={105} s={13} w={700} c={GOLD}>Spread $0.30</T>
    <T x={40} y={36} s={11} c={MUTED}>өндөр</T>
    <T x={40} y={176} s={11} c={MUTED}>нам</T>
  </Svg>;
}

/** Why a new trade starts slightly negative. */
function SpreadCost() {
  return <Svg h={170} label="Арилжаа нээмэгц spread-ийн хэмжээгээр хасахаас эхэлдэг">
    <Box x={20} y={20} w={150} h={110} />
    <T x={95} y={44} s={12} c={MUTED}>1. Та BUY дарлаа</T>
    <T x={95} y={72} s={16} w={700} c={DOWN}>Ask 3,650.55</T>
    <T x={95} y={98} s={11} c={MUTED}>энэ үнээр орсон</T>
    <Arrow x1={176} y1={75} x2={186} y2={75} />
    <Box x={190} y={20} w={150} h={110} />
    <T x={265} y={44} s={12} c={MUTED}>2. Хэрэв яг одоо хаавал</T>
    <T x={265} y={72} s={16} w={700} c={UP}>Bid 3,650.25</T>
    <T x={265} y={98} s={11} c={MUTED}>энэ үнээр хаагдана</T>
    <T x={180} y={152} s={13} w={700} c={DOWN}>Үр дүн: 1 унц тутамд −$0.30 (spread)</T>
  </Svg>;
}

/** Lot sizes and what one dollar of movement means for each. */
function Lots() {
  const row = (y: number, lot: string, oz: string, usd: string, w: number) => <g>
    <T x={16} y={y} s={15} w={700} a="start">{lot}</T>
    <rect x={92} y={y - 11} width={w} height={22} rx={5} className="fill-amber-300/70" />
    <T x={100 + w} y={y} s={12} c={MUTED} a="start">{oz}</T>
    <T x={344} y={y} s={13} w={700} c={UP} a="end">{usd}</T>
  </g>;
  return <Svg h={170} label="1.00 lot = 100 унц, 0.10 lot = 10 унц, 0.01 lot = 1 унц">
    <T x={16} y={18} s={11} c={MUTED} a="start">Lot</T>
    <T x={92} y={18} s={11} c={MUTED} a="start">Хэдэн унц алт</T>
    <T x={344} y={18} s={11} c={MUTED} a="end">$1 хөдлөхөд</T>
    {row(52, "1.00", "100 унц", "$100", 150)}
    {row(94, "0.10", "10 унц", "$10", 50)}
    {row(136, "0.01", "1 унц", "$1", 10)}
  </Svg>;
}

/** Leverage: a small deposit holds a big position. */
function Leverage() {
  return <Svg h={190} label="Leverage 1:100 — таны $36.50 барьцаагаар $3,650-ийн алт эзэмшинэ">
    <rect x={30} y={30} width={14} height={120} rx={3} className="fill-amber-300" />
    <T x={37} y={166} s={12} w={700} c={GOLD}>$36.50</T>
    <T x={37} y={182} s={11} c={MUTED}>таны мөнгө</T>
    <Arrow x1={60} y1={90} x2={92} y2={90} />
    <rect x={100} y={30} width={14} height={120} rx={3} className="fill-amber-300" />
    <rect x={116} y={30} width={200} height={120} rx={8} className="fill-zinc-700/70" />
    <T x={216} y={78} s={13} w={700}>Брокерын зээл</T>
    <T x={216} y={98} s={13}>$3,613.50</T>
    <T x={208} y={166} s={13} w={700}>Нийт: $3,650 = 1 унц алт</T>
    <T x={208} y={182} s={11} c={MUTED}>Leverage 1:100 → 100 дахин том арилжаа</T>
  </Svg>;
}

/** Balance stays; equity moves with open trades. */
function Equity() {
  const bar = (x: number, h: number, c: string, top: string, label: string, sub1: string, sub2: string) => <g>
    <rect x={x} y={150 - h} width={64} height={h} rx={6} className={c} />
    <T x={x + 32} y={140 - h} s={13} w={700}>{top}</T>
    <T x={x + 32} y={166} s={12}>{label}</T>
    <T x={x + 32} y={182} s={11} c={MUTED}>{sub1}</T>
    <T x={x + 32} y={196} s={11} c={MUTED}>{sub2}</T>
  </g>;
  return <Svg h={208} label="Balance бол хаасан мөнгө, Equity бол нээлттэй арилжааг тооцсон одоогийн мөнгө">
    {bar(16, 100, "fill-zinc-500", "$1,000", "Balance", "хаасан", "мөнгө")}
    {bar(106, 105, "fill-emerald-400/80", "$1,050", "Equity", "+$50", "ашигтай үед")}
    {bar(196, 92, "fill-red-400/80", "$920", "Equity", "−$80", "алдагдалтай үед")}
    <T x={318} y={60} s={11} c={MUTED}>Balance нь</T>
    <T x={318} y={76} s={11} c={MUTED}>арилжаа</T>
    <T x={318} y={92} s={11} c={MUTED}>хаагдтал</T>
    <T x={318} y={108} s={11} c={MUTED}>өөрчлөгдөхгүй</T>
  </Svg>;
}

/** BUY wins when price rises, SELL wins when it falls. */
function BuySell() {
  const panel = (x: number, title: string, up: boolean) => <g>
    <Box x={x} y={10} w={160} h={150} />
    <T x={x + 80} y={30} s={15} w={700} c={up ? UP : DOWN}>{title}</T>
    <polyline points={up ? `${x + 20},130 ${x + 55},110 ${x + 80},118 ${x + 110},80 ${x + 140},60` : `${x + 20},60 ${x + 55},80 ${x + 80},72 ${x + 110},110 ${x + 140},130`} fill="none" className={up ? "stroke-emerald-400" : "stroke-red-400"} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
    <circle cx={x + 20} cy={up ? 130 : 60} r={5} className={GOLD} />
    <T x={x + 80} y={148} s={11} c={MUTED}>{up ? "Үнэ өсвөл ашиг" : "Үнэ унавал ашиг"}</T>
  </g>;
  return <Svg h={170} label="BUY нь үнэ өсөхөд, SELL нь үнэ унахад ашиг олно">
    {panel(12, "BUY (Long)", true)}
    {panel(188, "SELL (Short)", false)}
  </Svg>;
}

/** The four pending orders around the current price. */
function Orders() {
  const tag = (y: number, name: string, sub: string, c: string) => <g>
    <line x1={40} y1={y} x2={200} y2={y} className={c === UP ? "stroke-emerald-400" : "stroke-red-400"} strokeDasharray="5 4" strokeWidth={1.6} />
    <T x={210} y={y - 7} s={13} w={700} c={c} a="start">{name}</T>
    <T x={210} y={y + 9} s={11} c={MUTED} a="start">{sub}</T>
  </g>;
  return <Svg h={260} label="Одоогийн үнээс дээш: Buy Stop, Sell Limit. Доош: Buy Limit, Sell Stop">
    {tag(30, "Buy Stop", "өсөөд давбал АВНА", UP)}
    {tag(78, "Sell Limit", "өссөн үед ЗАРНА", DOWN)}
    <line x1={40} y1={130} x2={200} y2={130} className="stroke-amber-300" strokeWidth={2.5} />
    <T x={210} y={130} s={14} w={700} c={GOLD} a="start">Одоогийн үнэ</T>
    {tag(182, "Buy Limit", "буурсан үед АВНА", UP)}
    {tag(230, "Sell Stop", "буураад давбал ЗАРНА", DOWN)}
    <T x={22} y={30} s={11} c={MUTED}>↑</T>
    <T x={22} y={230} s={11} c={MUTED}>↓</T>
  </Svg>;
}

/** A BUY with its Stop Loss below and Take Profit above. */
function SlTp() {
  return <Svg h={220} label="BUY арилжаа: Take Profit дээр, Stop Loss доор">
    <rect x={30} y={20} width={300} height={100} className="fill-emerald-400/10" />
    <rect x={30} y={120} width={300} height={50} className="fill-red-400/10" />
    <line x1={30} y1={20} x2={330} y2={20} className="stroke-emerald-400" strokeWidth={2} />
    <T x={38} y={34} s={12} w={700} c={UP} a="start">Take Profit 3,670 (+$20)</T>
    <line x1={30} y1={120} x2={330} y2={120} className="stroke-amber-300" strokeWidth={2} />
    <T x={38} y={106} s={12} w={700} c={GOLD} a="start">Орсон үнэ 3,650</T>
    <line x1={30} y1={170} x2={330} y2={170} className="stroke-red-400" strokeWidth={2} />
    <T x={38} y={156} s={12} w={700} c={DOWN} a="start">Stop Loss 3,640 (−$10)</T>
    <polyline points="190,120 212,130 232,112 252,138 272,100 292,82 308,52 322,22" fill="none" className="stroke-zinc-300" strokeWidth={2} strokeLinejoin="round" />
    <circle cx={322} cy={22} r={4} className={UP} />
    <T x={180} y={198} s={11} c={MUTED}>Үнэ аль шугамд түрүүлж хүрнэ, тэнд хаагдана</T>
  </Svg>;
}

/** An equity curve's fall from its peak. */
function Drawdown() {
  return <Svg h={200} label="Drawdown: оргилоос хамгийн их уналт">
    <polyline points="20,150 60,130 100,120 140,70 170,60 200,95 230,120 255,128 290,100 330,80" fill="none" className="stroke-amber-300" strokeWidth={2.5} strokeLinejoin="round" />
    <circle cx={170} cy={60} r={5} className={UP} />
    <T x={170} y={44} s={12} w={700} c={UP}>Оргил $1,200</T>
    <circle cx={255} cy={128} r={5} className={DOWN} />
    <T x={255} y={146} s={12} w={700} c={DOWN}>Ёроол $960</T>
    <line x1={170} y1={60} x2={255} y2={60} className={LINE} strokeDasharray="4 4" />
    <Arrow x1={255} y1={64} x2={255} y2={120} c="stroke-red-400" />
    <T x={266} y={70} s={13} w={700} c={DOWN} a="start">−20%</T>
    <T x={180} y={184} s={11} c={MUTED}>Drawdown = (1,200 − 960) ÷ 1,200 = 20%</T>
  </Svg>;
}

/** Margin level zones: safe, margin call, stop out. */
function MarginLevel() {
  return <Svg h={160} label="Margin level: 100%-д Margin call, 50%-д Stop out">
    <rect x={20} y={50} width={80} height={30} rx={6} className="fill-red-400/80" />
    <rect x={100} y={50} width={80} height={30} className="fill-amber-300/80" />
    <rect x={180} y={50} width={160} height={30} rx={6} className="fill-emerald-400/70" />
    <T x={20} y={98} s={12} c={MUTED} a="start">0%</T>
    <T x={100} y={98} s={12} w={700}>50%</T>
    <T x={180} y={98} s={12} w={700}>100%</T>
    <T x={340} y={98} s={12} c={MUTED} a="end">200%+</T>
    <T x={60} y={34} s={12} w={700} c={DOWN}>Stop out</T>
    <T x={140} y={34} s={12} w={700} c={GOLD}>Margin call</T>
    <T x={260} y={34} s={12} w={700} c={UP}>Аюулгүй</T>
    <T x={180} y={130} s={12}>Margin level = Equity ÷ Margin × 100%</T>
    <T x={180} y={148} s={11} c={MUTED}>(хязгаар нь брокер бүрт өөр, энд түгээмэл утгыг харуулав)</T>
  </Svg>;
}


// ── Chapter 2 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Where gold goes: four rough shares of demand. */
function GoldUses() {
  const rows: [string, number, string, string][] = [
    ["Үнэт эдлэл", 45, "бөгж, зүүлт", "fill-amber-300/80"],
    ["Хөрөнгө оруулалт", 25, "гулдмай, зоос, ETF", "fill-emerald-400/70"],
    ["Төв банкууд", 20, "улсын нөөц", "fill-sky-400/70"],
    ["Технологи", 7, "электроник, шүд", "fill-zinc-400/70"],
  ];
  return <Svg h={190} label="Алтны эрэлт: үнэт эдлэл ойролцоогоор 45%, хөрөнгө оруулалт 25%, төв банкууд 20%, технологи 7%">
    {rows.map(([name, pct, sub, c], i) => {
      const y = 16 + i * 42;
      return <g key={name}>
        <T x={20} y={y + 6} s={13} w={700} a="start">{name}</T>
        <T x={20} y={y + 22} s={11} c={MUTED} a="start">{sub}</T>
        <rect x={150} y={y} width={Math.round(pct * 3.6)} height={26} rx={5} className={c} />
        <T x={156 + Math.round(pct * 3.6)} y={y + 13} s={13} w={700} a="start">≈{pct}%</T>
      </g>;
    })}
    <T x={180} y={182} s={11} c={MUTED}>Ойролцоо хувь. Үлдсэн хэсэг нь бусад хэрэглээ.</T>
  </Svg>;
}

/** Gold's long road, with the big fall of 2011–2015 marked. */
function GoldHistory() {
  const pts: [number, number, string][] = [[2000, 280, "$280"], [2005, 510, ""], [2008, 870, ""], [2011, 1900, "$1,900"], [2015, 1050, "$1,050"], [2019, 1520, ""], [2020, 2070, "$2,070"], [2023, 2060, ""], [2024, 2620, ""], [2025, 4000, "$4,000"]];
  const x = (yr: number) => 40 + (yr - 2000) * 11.6, y = (v: number) => 170 - v * 0.037;
  return <Svg h={210} label="Алтны үнэ 2000 онд 280 доллар орчим, 2011 онд 1,900, 2015 онд 1,050 хүртэл унасан, 2025 онд 4,000-аас давсан">
    {[1000, 2000, 3000, 4000].map((v) => <g key={v}>
      <line x1={40} y1={y(v)} x2={335} y2={y(v)} className={LINE} strokeWidth={0.6} strokeDasharray="3 4" />
      <T x={34} y={y(v)} s={11} c={MUTED} a="end">{v / 1000}k</T>
    </g>)}
    <rect x={x(2011)} y={20} width={x(2015) - x(2011)} height={150} className="fill-red-400/10" />
    <T x={(x(2011) + x(2015)) / 2} y={28} s={11} w={700} c={DOWN}>−45%</T>
    <polyline points={pts.map(([yr, v]) => `${x(yr)},${y(v)}`).join(" ")} fill="none" className="stroke-amber-300" strokeWidth={2.5} strokeLinejoin="round" />
    {pts.filter((p) => p[2]).map(([yr, v, l]) => <g key={yr}>
      <circle cx={x(yr)} cy={y(v)} r={3.5} className={GOLD} />
      <T x={x(yr)} y={yr === 2015 ? y(v) + 14 : y(v) - 12} s={11} w={700} c={yr === 2015 ? DOWN : INK}>{l}</T>
    </g>)}
    {[2000, 2005, 2010, 2015, 2020, 2025].map((yr) => <T key={yr} x={x(yr)} y={188} s={11} c={MUTED}>{yr}</T>)}
  </Svg>;
}

/** The dollar and gold on a seesaw. */
function UsdSeesaw() {
  const side = (x: number, low: boolean) => <g>
    <circle cx={x} cy={low ? 92 : 38} r={24} className={low ? "fill-amber-300/30" : "fill-emerald-400/30"} />
  </g>;
  return <Svg h={200} label="Доллар дээш гарахад алт доошилно">
    <line x1={60} y1={64} x2={300} y2={118} className="stroke-zinc-400" strokeWidth={5} strokeLinecap="round" />
    <polygon points="180,92 160,150 200,150" className="fill-zinc-700" />
    {side(70, false)}
    {side(290, true)}
    <T x={70} y={38} s={14} w={700} c={UP}>USD</T>
    <T x={290} y={92} s={14} w={700} c={GOLD}>XAU</T>
    <T x={150} y={30} s={12} c={UP}>← Доллар хүчтэй ↑</T>
    <T x={290} y={140} s={12} c={DOWN}>Алт хямдрах ↓</T>
    <T x={180} y={180} s={11} c={MUTED}>Ихэнх үед эсрэг хөдөлдөг, гэхдээ үргэлж биш</T>
  </Svg>;
}

/** The trading week in Ulaanbaatar time: open Monday morning, close Saturday morning, a short daily break. */
function WeekHours() {
  const days = ["Да", "Мя", "Лх", "Пү", "Ба", "Бя", "Ня"];
  const w = 44, x0 = 26;
  return <Svg h={160} label="Даваа гарагийн өглөө нээгдэж Бямба гарагийн өглөө хаагдана, өдөр бүр өглөө богино завсарлагатай">
    {days.map((d, i) => <g key={d}>
      <T x={x0 + i * w + w / 2} y={20} s={12} w={700} c={i >= 5 ? MUTED : INK}>{d}</T>
      <rect x={x0 + i * w + 1} y={34} width={w - 2} height={40} rx={4} className={i >= 5 ? "fill-zinc-800" : "fill-emerald-400/25"} />
    </g>)}
    {/* closed: Saturday from ~06:00 to Monday ~06:00 */}
    <rect x={x0 + 5 * w + w * 0.25} y={34} width={w * 1.75 + w * 0.25} height={40} rx={4} className="fill-zinc-800" />
    <rect x={x0 + 1} y={34} width={w * 0.25} height={40} rx={4} className="fill-zinc-800" />
    {[1, 2, 3, 4].map((i) => <rect key={i} x={x0 + i * w + 1} y={34} width={w * 0.08} height={40} className="fill-zinc-900" />)}
    <T x={x0 + w * 0.15} y={90} s={11} w={700} c={UP} a="start">↑ Даваа ≈06:00 нээгдэнэ</T>
    <T x={x0 + 5 * w + w * 0.3} y={108} s={11} w={700} c={DOWN} a="end">Бямба ≈05:00 хаагдана ↑</T>
    <T x={180} y={130} s={11} c={MUTED}>Өдөр бүр ≈05:00–07:00 богино завсарлага (rollover)</T>
    <T x={180} y={148} s={11} c={MUTED}>Ногоон = арилжаа явагдана · Саарал = хаалттай</T>
  </Svg>;
}

/** The three sessions on a 24-hour Ulaanbaatar clock, with the London–New York overlap. */
function Sessions() {
  const x = (h: number) => 20 + h * 13.33;
  const bar = (from: number, to: number, y: number, name: string, c: string) => <g>
    <rect x={x(from)} y={y} width={x(to) - x(from)} height={26} rx={5} className={c} />
    <T x={(x(from) + x(to)) / 2} y={y + 13} s={12} w={700}>{name}</T>
  </g>;
  return <Svg h={190} label="Ази 08:00–15:00, Лондон 15:00–21:00 (идэвхтэй үе нь шөнө 01:00 хүртэл), Нью-Йорк 21:00–05:00, Улаанбаатарын цагаар">
    {bar(8, 15, 20, "Ази", "fill-sky-400/30")}
    {bar(15, 24, 54, "Лондон", "fill-amber-300/30")}
    {bar(21, 24, 88, "", "fill-emerald-400/30")}
    {bar(0, 5, 88, "", "fill-emerald-400/30")}
    <T x={x(5) + 4} y={101} s={11} c={MUTED} a="start">Нью-Йорк →05</T>
    <T x={x(21) - 4} y={101} s={12} w={700} a="end">Нью-Йорк</T>
    {bar(0, 1, 54, "", "fill-amber-300/30")}
    <T x={x(1) + 4} y={67} s={11} c={MUTED} a="start">Лондон →01</T>
    <rect x={x(21)} y={16} width={x(24) - x(21)} height={102} rx={6} fill="none" className="stroke-amber-300" strokeWidth={1.5} strokeDasharray="4 3" />
    <T x={x(22.5)} y={130} s={11} w={700} c={GOLD}>Overlap</T>
    {[0, 4, 8, 12, 16, 20, 24].map((h) => <g key={h}>
      <line x1={x(h)} y1={118} x2={x(h)} y2={124} className={LINE} />
      <T x={x(h)} y={146} s={11} c={MUTED}>{String(h % 24).padStart(2, "0")}:00</T>
    </g>)}
    <T x={180} y={172} s={11} c={MUTED}>Улаанбаатарын цаг · Лондон, Нью-Йорк зун нэг цагаар эрт</T>
  </Svg>;
}

/** The usual shape of a day: how much gold tends to move in each Ulaanbaatar hour (illustrative, winter time). */
function HourlyActivity() {
  // relative typical movement per UB hour 0..23 (a shape, not a measurement)
  const lvl = [6, 5, 4, 3, 3, 2, 1, 2, 3, 3, 3, 3, 3, 3, 4, 6, 7, 6, 6, 6, 7, 10, 9, 8];
  const x = (h: number) => 20 + h * 13.5, base = 140;
  return <Svg h={190} label="Ази сешнд бага, Лондон нээгдэхэд нэмэгдэж, Америкийн мэдээ ба Нью-Йорк нээлтийн үед хамгийн их, өглөө 05:00–07:00-д хамгийн бага">
    {lvl.map((v, h) => <rect key={h} x={x(h) + 1} y={base - v * 11} width={11} height={v * 11} rx={2}
      className={h >= 21 ? "fill-emerald-400/80" : h >= 15 ? "fill-amber-300/70" : h >= 8 ? "fill-sky-400/60" : "fill-zinc-500/60"} />)}
    <line x1={20} y1={base} x2={344} y2={base} className={LINE} />
    {[0, 6, 12, 18, 23].map((h) => <T key={h} x={x(h) + 6} y={154} s={11} c={MUTED}>{String(h).padStart(2, "0")}</T>)}
    <T x={344} y={base - 122} s={11} w={700} c={UP} a="end">Мэдээ, Нью-Йорк</T>
    <T x={x(15) + 6} y={base - 90} s={11} w={700} c={GOLD}>Лондон</T>
    <T x={x(10)} y={base - 46} s={11} w={700} c="fill-sky-300">Ази тайван</T>
    <T x={x(6) + 6} y={base - 36} s={11} c={MUTED}>rollover</T>
    <T x={180} y={176} s={11} c={MUTED}>Ерөнхий хэлбэр, хэмжилт биш · өдөр бүр өөр</T>
  </Svg>;
}

/** A quiet Asian range, then a breakout when London opens. */
function RangeBreakout() {
  const candles: [number, number, number, number][] = [
    [100, 104, 96, 102], [102, 106, 99, 100], [100, 103, 95, 97], [97, 102, 95, 101], [101, 105, 98, 99], [99, 103, 96, 102],
    [102, 112, 101, 111], [111, 120, 109, 118], [118, 124, 115, 122],
  ];
  const cx = (i: number) => 40 + i * 32, y = (v: number) => 220 - (v - 90) * 5.5;
  return <Svg h={230} label="Ази сешнд үнэ хүрээнд хэлбэлзэнэ, Лондон нээгдэхэд хүрээний дээд хилийг давж гарна">
    <rect x={22} y={y(106)} width={cx(5) - 22 + 16} height={y(95) - y(106)} className="fill-sky-400/10" />
    <line x1={22} y1={y(106)} x2={340} y2={y(106)} className="stroke-sky-400" strokeDasharray="5 4" strokeWidth={1.4} />
    <line x1={22} y1={y(95)} x2={340} y2={y(95)} className="stroke-sky-400" strokeDasharray="5 4" strokeWidth={1.4} />
    <T x={338} y={y(106) + 11} s={11} w={700} c="fill-sky-300" a="end">Дээд хил (high)</T>
    <T x={338} y={y(95) - 11} s={11} w={700} c="fill-sky-300" a="end">Доод хил (low)</T>
    {candles.map(([o, h, l, c], i) => {
      const up = c >= o;
      return <g key={i} className={up ? "fill-emerald-400 stroke-emerald-400" : "fill-red-400 stroke-red-400"}>
        <line x1={cx(i)} y1={y(h)} x2={cx(i)} y2={y(l)} strokeWidth={1.5} />
        <rect x={cx(i) - 8} y={y(Math.max(o, c))} width={16} height={Math.max(2, Math.abs(y(o) - y(c)))} rx={2} />
      </g>;
    })}
    <line x1={cx(5) + 16} y1={20} x2={cx(5) + 16} y2={222} className={LINE} strokeDasharray="3 3" />
    <T x={(22 + cx(5) + 16) / 2} y={14} s={12} w={700} c="fill-sky-300">Ази: хүрээ</T>
    <T x={cx(6) - 4} y={14} s={12} w={700} c={UP}>Лондон: breakout ↑</T>
  </Svg>;
}


// ── Chapter 3 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Standard, Raw/ECN and Cent accounts side by side. */
function AccountTypes() {
  const col = (x: number, name: string, a: string, b: string, c: string, tone: string) => <g>
    <Box x={x} y={10} w={108} h={150} c={tone} />
    <T x={x + 54} y={34} s={13} w={700}>{name}</T>
    <T x={x + 54} y={70} s={11} c={MUTED}>{a}</T>
    <T x={x + 54} y={96} s={11} c={MUTED}>{b}</T>
    <T x={x + 54} y={130} s={11} w={700} c={GOLD}>{c}</T>
  </g>;
  return <Svg h={170} label="Standard: spread өргөн, commission үгүй. Raw: spread бага, commission бий. Cent: центээр, бага мөнгөөр туршихад">
    {col(10, "Standard", "spread өргөн", "commission үгүй", "энгийн", PANEL)}
    {col(126, "Raw / ECN", "spread маш бага", "+ commission", "олон арилжаанд", "fill-emerald-400/15")}
    {col(242, "Cent", "дүн центээр", "lot 100× жижиг", "туршихад", "fill-amber-300/15")}
  </Svg>;
}

/** The main parts of the MT5 desktop window. */
function Mt5Window() {
  return <Svg h={220} label="MT5: зүүн дээд Market Watch, зүүн доод Navigator, төвд chart, доор Toolbox">
    <Box x={10} y={10} w={340} h={22} c="fill-zinc-700" r={5} />
    <T x={20} y={21} s={11} c={MUTED} a="start">File · View · Insert · Charts · Tools · Window</T>
    <Box x={10} y={38} w={100} h={74} c="fill-sky-400/20" r={6} />
    <T x={60} y={60} s={12} w={700}>Market Watch</T>
    <T x={60} y={80} s={11} c={MUTED}>Ctrl+M · үнэ</T>
    <T x={60} y={98} s={11} c={GOLD}>XAUUSD</T>
    <Box x={10} y={118} w={100} h={50} c="fill-violet-400/20" r={6} />
    <T x={60} y={136} s={12} w={700}>Navigator</T>
    <T x={60} y={154} s={11} c={MUTED}>Ctrl+N · робот</T>
    <Box x={116} y={38} w={234} h={130} c={PANEL} r={6} />
    <polyline points="130,140 160,128 185,134 210,104 240,112 265,82 295,90 330,60" fill="none" className="stroke-amber-300" strokeWidth={2} strokeLinejoin="round" />
    <T x={233} y={52} s={12} w={700}>Chart</T>
    <Box x={10} y={174} w={340} h={38} c="fill-emerald-400/15" r={6} />
    <T x={180} y={186} s={12} w={700}>Toolbox (Ctrl+T)</T>
    <T x={180} y={202} s={11} c={MUTED}>Trade · History · Journal · Experts</T>
  </Svg>;
}

/** The New Order window, labelled. */
function OrderWindow() {
  const row = (y: number, label: string, value: string) => <g>
    <T x={26} y={y} s={12} c={MUTED} a="start">{label}</T>
    <Box x={140} y={y - 11} w={196} h={22} c="fill-zinc-700" r={4} />
    <T x={148} y={y} s={12} a="start">{value}</T>
  </g>;
  return <Svg h={230} label="New Order цонх: Symbol, Type, Volume, Stop Loss, Take Profit, Sell by Market, Buy by Market">
    <Box x={12} y={8} w={336} h={214} />
    <T x={180} y={24} s={13} w={700}>New Order (F9)</T>
    {row(52, "Symbol", "XAUUSD")}
    {row(80, "Type", "Market Execution")}
    {row(108, "Volume", "0.01")}
    {row(136, "Stop Loss", "3,640.00")}
    {row(164, "Take Profit", "3,670.00")}
    <rect x={26} y={184} width={148} height={30} rx={6} className="fill-red-500/80" />
    <T x={100} y={199} s={12} w={700}>Sell by Market</T>
    <rect x={186} y={184} width={148} height={30} rx={6} className="fill-sky-500/80" />
    <T x={260} y={199} s={12} w={700}>Buy by Market</T>
  </Svg>;
}

/** The same two orders in a hedging and in a netting account. */
function HedgeNet() {
  const line = (x: number, y: number, text: string, c: string) => <g>
    <Box x={x} y={y} w={150} h={28} c={c} r={6} />
    <T x={x + 75} y={y + 14} s={12} w={700}>{text}</T>
  </g>;
  return <Svg h={170} label="Hedging дансанд BUY 0.02 ба SELL 0.01 хоёр тусдаа үлдэнэ, netting дансанд BUY 0.01 болж нэгдэнэ">
    <T x={90} y={18} s={13} w={700} c={UP}>Hedging</T>
    <T x={270} y={18} s={13} w={700} c={GOLD}>Netting</T>
    {line(15, 36, "BUY 0.02", "fill-emerald-400/20")}
    {line(15, 72, "SELL 0.01", "fill-red-400/20")}
    {line(195, 54, "BUY 0.01", "fill-emerald-400/20")}
    <T x={90} y={124} s={11} c={MUTED}>2 тусдаа арилжаа</T>
    <T x={270} y={124} s={11} c={MUTED}>0.02 − 0.01 = нэг байрлал</T>
    <line x1={180} y1={30} x2={180} y2={140} className={LINE} strokeDasharray="3 3" />
    <T x={180} y={156} s={11} c={MUTED}>Манай робот зөвхөн Hedging дансанд ажиллана</T>
  </Svg>;
}



/** The Demo trade order panel, laid out as XM's, labelled. */
function XmTicket() {
  const sw = (x: number, y: number, on: boolean) => <g>
    <rect x={x} y={y - 8} width={28} height={16} rx={8} className={on ? "fill-emerald-500" : "fill-zinc-600"} />
    <circle cx={on ? x + 20 : x + 8} cy={y} r={6} className="fill-zinc-100" />
  </g>;
  const note = (y: number, n: string, text: string) => <g>
    <circle cx={214} cy={y} r={8} className="fill-amber-300" />
    <T x={214} y={y} s={10} w={700} c="fill-zinc-950">{n}</T>
    <T x={228} y={y} s={11} c={MUTED} a="start">{text}</T>
  </g>;
  return <Svg h={300} label="Demo trade-ийн захиалгын хэсэг: One Click Order, SELL ба BUY, spread, Lots, Required margin, Buy when price is, TP/SL, Place Order">
    <Box x={8} y={8} w={196} h={284} />
    <T x={18} y={26} s={11} w={700} a="start">One Click Order</T>{sw(166, 26, false)}
    <rect x={18} y={40} width={86} height={38} rx={6} className="fill-zinc-700" />
    <T x={26} y={52} s={10} w={700} c={DOWN} a="start">SELL</T><T x={26} y={68} s={11} w={700} a="start">3,652.41</T>
    <rect x={108} y={40} width={86} height={38} rx={6} className="fill-emerald-500" />
    <T x={186} y={52} s={10} w={700} a="end">BUY</T><T x={186} y={68} s={11} w={700} a="end">3,652.71</T>
    <rect x={92} y={52} width={28} height={14} rx={4} className="fill-zinc-900" /><T x={106} y={59} s={9}>0.30</T>
    <rect x={18} y={86} width={176} height={20} rx={5} className="fill-zinc-700" />
    <T x={62} y={96} s={10} c={MUTED}>Quantity</T><rect x={106} y={88} width={86} height={16} rx={4} className="fill-zinc-950" /><T x={149} y={96} s={10} w={700}>Lots</T>
    <rect x={18} y={112} width={176} height={30} rx={6} className="fill-zinc-700" />
    <T x={26} y={127} s={12} w={700} a="start">0.10</T><T x={186} y={127} s={11} c={MUTED} a="end">−  +</T>
    <T x={18} y={154} s={10} c={MUTED} a="start">Required margin $365.27</T>
    <rect x={18} y={162} width={176} height={4} rx={2} className="fill-zinc-700" /><rect x={18} y={162} width={20} height={4} rx={2} className="fill-sky-400" />
    <T x={18} y={184} s={11} a="start">Buy when price is</T>{sw(166, 184, false)}
    <T x={18} y={208} s={11} a="start">TP/SL</T>{sw(166, 208, true)}
    <rect x={18} y={218} width={84} height={20} rx={5} className="fill-zinc-700" /><T x={26} y={228} s={10} c={UP} a="start">TP 3,662.71</T>
    <rect x={110} y={218} width={84} height={20} rx={5} className="fill-zinc-700" /><T x={118} y={228} s={10} c={DOWN} a="start">SL 3,647.71</T>
    <rect x={18} y={248} width={176} height={36} rx={7} className="fill-emerald-500" />
    <T x={28} y={259} s={9} a="start">Place Buy Market · 0.10 lot</T><T x={28} y={274} s={12} w={700} a="start">Place Order at 3,652.71</T>
    {note(26, "1", "1 дарахад шууд нээх")}
    {note(59, "2", "SELL / spread / BUY")}
    {note(96, "3", "oz эсвэл lot")}
    {note(127, "4", "хэмжээ")}
    {note(158, "5", "барьцаалах мөнгө")}
    {note(184, "6", "pending захиалга")}
    {note(218, "7", "TP ба SL")}
    {note(266, "8", "илгээх")}
  </Svg>;
}

/** A position, its stop and its target as lines on the chart, with what each does. */
function TradeLinesFig() {
  const line = (y: number, fill: string, stroke: string, tag: string, mid: string, dash: boolean) => <g>
    <line x1={10} y1={y} x2={244} y2={y} className={stroke} strokeWidth={1.6} strokeDasharray={dash ? "4 3" : undefined} />
    <rect x={112} y={y - 10} width={128} height={20} rx={4} className="fill-zinc-900" />
    <rect x={112} y={y - 10} width={36} height={20} rx={4} className={fill} />
    <T x={130} y={y} s={10} w={700}>{tag}</T>
    <T x={184} y={y} s={10} w={700} c={mid.startsWith("−") ? DOWN : UP}>{mid}</T>
    <T x={230} y={y} s={11} c={MUTED}>×</T>
  </g>;
  return <Svg h={200} label="Chart дээр арилжааны мөр, TP мөр, SL мөр: шошгыг чирж зөөнө, × дарж арилгана">
    <Box x={4} y={6} w={352} h={188} c="fill-zinc-800/60" />
    {line(40, "fill-emerald-600", "stroke-emerald-500", "TP", "+$100.00", true)}
    {line(100, "fill-blue-600", "stroke-blue-500", "0.10", "+$12.40", false)}
    {line(160, "fill-red-600", "stroke-red-500", "SL", "−$50.00", true)}
    <Arrow x1={256} y1={40} x2={256} y2={22} c="stroke-amber-300" /><Arrow x1={256} y1={40} x2={256} y2={58} c="stroke-amber-300" />
    <T x={266} y={40} s={10} c={GOLD} a="start">чирж зөөнө</T>
    <T x={256} y={100} s={10} c={MUTED} a="start">арилжаа</T>
    <T x={256} y={160} s={10} c={MUTED} a="start">× = арилгах</T>
    <T x={16} y={72} s={10} c={MUTED} a="start">Арилжааны шошгыг дээш чирвэл TP,</T>
    <T x={16} y={128} s={10} c={MUTED} a="start">доош чирвэл SL тавигдана (BUY үед)</T>
  </Svg>;
}

/** TradingView's drawing toolbar, group by group. */
function TvToolbar() {
  const rows: [string, string][] = [
    ["Cursors", "Cross, Dot, Arrow, Eraser"],
    ["Lines", "Trend line, Ray, Horizontal line, Parallel channel…"],
    ["Fibonacci", "Fib retracement, Fib extension, Fib time zone"],
    ["Patterns", "XABCD, ABCD, Head and shoulders, Elliott"],
    ["Forecasting", "Long / Short position, Price · Date range"],
    ["Brushes and shapes", "Brush, Highlighter, Arrow, Rectangle…"],
    ["Text and notes", "Text, Callout, Price label, Flag mark"],
    ["Icons", "⭐ 🚀 🔥 👍 💰 ⚠️ 🎯 …"],
    ["Measure · Zoom in", "хэмжих, томруулах"],
    ["Magnet · Keep · Lock · Hide · Remove", "туслах товчнууд"],
  ];
  return <Svg h={300} label="TradingView-ийн зурах хэрэгслийн самбар: курсор, шугам, Fibonacci, хэв загвар, forecasting, бийр ба дүрс, текст, дүрс тэмдэг, хэмжих, magnet">
    <Box x={8} y={8} w={34} h={284} r={8} />
    {rows.map(([g, items], i) => <g key={g}>
      <rect x={14} y={16 + i * 28} width={22} height={20} rx={4} className={i === 0 ? "fill-sky-500/40" : "fill-zinc-700"} />
      <polygon points={`${33},${33 + i * 28} ${36},${33 + i * 28} ${36},${30 + i * 28}`} className="fill-zinc-400" />
      <T x={52} y={21 + i * 28} s={11} w={700} a="start">{g}</T>
      <T x={52} y={34 + i * 28} s={10} c={MUTED} a="start">{items}</T>
    </g>)}
  </Svg>;
}

// ── Chapter 4 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** One candle drawn at chart scale. */
function Candle({ x, o, h, l, c, y, w = 16 }: { x: number; o: number; h: number; l: number; c: number; y: (v: number) => number; w?: number }) {
  const up = c >= o;
  return <g className={up ? "fill-emerald-400 stroke-emerald-400" : "fill-red-400 stroke-red-400"}>
    <line x1={x} y1={y(h)} x2={x} y2={y(l)} strokeWidth={1.5} />
    <rect x={x - w / 2} y={y(Math.max(o, c))} width={w} height={Math.max(2, Math.abs(y(o) - y(c)))} rx={2} />
  </g>;
}

/** A rising and a falling candle with Open, High, Low, Close, body and wick named. */
function CandleParts() {
  const y = (v: number) => 200 - v * 1.7;
  const tag = (x: number, v: number, text: string, a: "start" | "end") => <g>
    <line x1={a === "start" ? x - 22 : x + 22} y1={y(v)} x2={a === "start" ? x - 4 : x + 4} y2={y(v)} className={LINE} strokeDasharray="2 2" />
    <T x={x} y={y(v)} s={11} c={MUTED} a={a}>{text}</T>
  </g>;
  return <Svg h={210} label="Ногоон лаа: доор Open, дээр Close. Улаан лаа: дээр Open, доор Close. Дээд, доод сүүл нь High ба Low">
    <g className="fill-emerald-400 stroke-emerald-400"><line x1={110} y1={y(105)} x2={110} y2={y(15)} strokeWidth={2} /><rect x={92} y={y(85)} width={36} height={y(35) - y(85)} rx={3} /></g>
    {tag(152, 105, "High", "start")}{tag(152, 85, "Close", "start")}{tag(152, 35, "Open", "start")}{tag(152, 15, "Low", "start")}
    <T x={110} y={y(60)} s={11} w={700} c="fill-zinc-900">Body</T>
    <g className="fill-red-400 stroke-red-400"><line x1={270} y1={y(105)} x2={270} y2={y(15)} strokeWidth={2} /><rect x={252} y={y(85)} width={36} height={y(35) - y(85)} rx={3} /></g>
    {tag(228, 105, "High", "end")}{tag(228, 85, "Open", "end")}{tag(228, 35, "Close", "end")}{tag(228, 15, "Low", "end")}
    <T x={270} y={y(60)} s={11} w={700} c="fill-zinc-900">Body</T>
    <T x={110} y={y(96)} s={11} c={MUTED} a="end">wick ─</T>
    <T x={110} y={200} s={12} w={700} c={UP}>Bullish (өссөн)</T>
    <T x={270} y={200} s={12} w={700} c={DOWN}>Bearish (унасан)</T>
  </Svg>;
}

/** Four common candle shapes. */
function CandleShapes() {
  const y = (v: number) => 150 - v * 1.2;
  return <Svg h={190} label="Том биетэй лаа, урт доод сүүлтэй лаа, урт дээд сүүлтэй лаа, Doji">
    <Candle x={50} o={20} h={102} l={16} c={98} y={y} w={22} />
    <Candle x={140} o={84} h={90} l={10} c={88} y={y} w={22} />
    <Candle x={230} o={30} h={104} l={24} c={26} y={y} w={22} />
    <Candle x={320} o={60} h={92} l={28} c={61} y={y} w={22} />
    <T x={50} y={162} s={11} w={700}>Том бие</T>
    <T x={140} y={162} s={11} w={700}>Доод сүүл</T>
    <T x={230} y={162} s={11} w={700}>Дээд сүүл</T>
    <T x={320} y={162} s={11} w={700}>Doji</T>
    <T x={50} y={180} s={11} c={MUTED}>хүчтэй</T>
    <T x={140} y={180} s={11} c={MUTED}>доошоо буцсан</T>
    <T x={230} y={180} s={11} c={MUTED}>дээшээ буцсан</T>
    <T x={320} y={180} s={11} c={MUTED}>тэнцүү</T>
  </Svg>;
}

/** Four 15-minute candles make one 1-hour candle. */
function Timeframes() {
  const y = (v: number) => 160 - v * 1.3;
  return <Svg h={190} label="Дөрвөн M15 лаа нийлээд нэг H1 лаа болно">
    <Candle x={40} o={30} h={52} l={22} c={48} y={y} />
    <Candle x={72} o={48} h={60} l={36} c={40} y={y} />
    <Candle x={104} o={40} h={76} l={38} c={72} y={y} />
    <Candle x={136} o={72} h={96} l={66} c={90} y={y} />
    <T x={88} y={176} s={12} w={700}>4 × M15</T>
    <T x={190} y={y(60)} s={20} c={MUTED}>=</T>
    <Candle x={270} o={30} h={96} l={22} c={90} y={y} w={30} />
    <T x={270} y={176} s={12} w={700}>1 × H1</T>
    <T x={310} y={y(96)} s={11} c={MUTED} a="start">High</T>
    <T x={310} y={y(22)} s={11} c={MUTED} a="start">Low</T>
  </Svg>;
}

/** Uptrend, downtrend, sideways. */
function TrendTypes() {
  const panel = (x: number, pts: string, name: string, c: string, tone: string) => <g>
    <Box x={x} y={10} w={108} h={130} />
    <polyline points={pts} fill="none" className={c} strokeWidth={2.5} strokeLinejoin="round" />
    <T x={x + 54} y={156} s={12} w={700} c={tone}>{name}</T>
  </g>;
  return <Svg h={170} label="Uptrend шат шиг өгсөнө, downtrend уруудна, sideways хоёр үнийн хооронд хэлбэлзэнэ">
    {panel(10, "22,122 42,100 54,110 74,78 86,90 104,56 112,64", "Uptrend", "stroke-emerald-400", UP)}
    {panel(126, "138,28 158,52 170,42 190,76 202,64 220,100 228,92", "Downtrend", "stroke-red-400", DOWN)}
    {panel(242, "254,90 270,50 286,92 302,52 318,88 334,54 344,72", "Sideways", "stroke-amber-300", GOLD)}
  </Svg>;
}

/** An uptrend's higher highs and higher lows, labelled. */
function HhHl() {
  const pts: [number, number, string][] = [[20, 170, ""], [80, 100, "HH"], [120, 135, "HL"], [190, 65, "HH"], [230, 100, "HL"], [300, 30, "HH"]];
  return <Svg h={190} label="Шинэ оргил бүр өмнөхөөсөө өндөр (HH), шинэ ёроол бүр өмнөхөөсөө өндөр (HL)">
    <line x1={20} y1={170} x2={330} y2={88} className="stroke-sky-400" strokeDasharray="5 4" strokeWidth={1.5} />
    <T x={330} y={104} s={11} c="fill-sky-300" a="end">Trend line</T>
    <polyline points={pts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" className="stroke-emerald-400" strokeWidth={2.5} strokeLinejoin="round" />
    {pts.filter((p) => p[2]).map(([x, y, l]) => <g key={x}>
      <circle cx={x} cy={y} r={4} className={GOLD} />
      <T x={x} y={l === "HH" ? y - 14 : y + 14} s={12} w={700} c={l === "HH" ? UP : GOLD}>{l}</T>
    </g>)}
  </Svg>;
}

/** Price bouncing between a floor and a ceiling. */
function SupportResistance() {
  return <Svg h={190} label="Үнэ доор support бүсээс үсэрч, дээр resistance бүсэнд мөргөж буцна">
    <rect x={20} y={26} width={320} height={16} className="fill-red-400/15" />
    <T x={336} y={18} s={12} w={700} c={DOWN} a="end">Resistance (тааз)</T>
    <rect x={20} y={140} width={320} height={16} className="fill-emerald-400/15" />
    <T x={336} y={172} s={12} w={700} c={UP} a="end">Support (шал)</T>
    <polyline points="24,120 60,36 96,146 130,40 170,150 210,36 250,144 290,60 330,96" fill="none" className="stroke-amber-300" strokeWidth={2.2} strokeLinejoin="round" />
  </Svg>;
}

/** A broken ceiling becomes a floor. */
function RoleReversal() {
  return <Svg h={190} label="3,650-ийн тааз нэвтлэгдсэний дараа шал болно">
    <line x1={20} y1={95} x2={340} y2={95} className="stroke-sky-400" strokeDasharray="6 4" strokeWidth={1.6} />
    <T x={26} y={83} s={11} w={700} c="fill-sky-300" a="start">3,650</T>
    <polyline points="20,160 60,98 92,140 132,98 168,130 210,40 250,92 290,30 336,14" fill="none" className="stroke-amber-300" strokeWidth={2.2} strokeLinejoin="round" />
    <T x={96} y={112} s={11} c={DOWN}>өмнө нь тааз</T>
    <circle cx={250} cy={92} r={5} className={UP} />
    <T x={250} y={118} s={11} w={700} c={UP}>одоо шал</T>
  </Svg>;
}

/** Orders piled above a range's high that a breakout sets off. */
function BreakoutAnatomy() {
  return <Svg h={190} label="Хүрээний дээд хилийн цаана SELL хийсэн хүмүүсийн stop ба Buy Stop захиалгууд хуримтлагдана">
    <rect x={20} y={90} width={200} height={70} className="fill-sky-400/10" />
    <line x1={20} y1={90} x2={340} y2={90} className="stroke-sky-400" strokeDasharray="5 4" strokeWidth={1.5} />
    <T x={120} y={176} s={11} c="fill-sky-300">хүрээ</T>
    <polyline points="24,140 50,100 76,150 104,104 130,146 160,98 190,136 220,92 250,60 290,40 330,24" fill="none" className="stroke-amber-300" strokeWidth={2.2} strokeLinejoin="round" />
    {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={30 + i * 30} y={70} width={22} height={12} rx={3} className="fill-red-400/50" />)}
    <T x={118} y={56} s={11} w={700} c={DOWN}>SELL-ийн stop · Buy Stop захиалга</T>
    <T x={300} y={74} s={11} w={700} c={UP}>breakout ↑</T>
  </Svg>;
}

/** A wick pokes above the range, the candle closes back inside. */
function Fakeout() {
  const y = (v: number) => 200 - (v - 90) * 6;
  const cs: [number, number, number, number][] = [[100, 104, 96, 102], [102, 105, 98, 99], [99, 103, 95, 101], [101, 105, 97, 103], [103, 111, 101, 104], [104, 105, 96, 97], [97, 99, 91, 92]];
  return <Svg h={210} label="Лаа хүрээний дээд хилийг сүүлээрээ давсан ч хүрээн дотор хаагдаж, дараа нь үнэ уналаа">
    <line x1={20} y1={y(106)} x2={340} y2={y(106)} className="stroke-sky-400" strokeDasharray="5 4" strokeWidth={1.5} />
    <T x={24} y={y(106) - 10} s={11} w={700} c="fill-sky-300" a="start">хүрээний дээд хил</T>
    {cs.map(([o, h, l, c], i) => <Candle key={i} x={50 + i * 42} o={o} h={h} l={l} c={c} y={y} />)}
    <T x={218} y={y(111) - 12} s={11} w={700} c={GOLD}>сүүл давсан, хаалт дотор</T>
  </Svg>;
}


// ── Chapter 5 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** A smooth line through noisy points: an exponential average of `vals`. */
const emaOf = (vals: number[], n: number) => { const k = 2 / (n + 1); const out: number[] = []; vals.forEach((v, i) => out.push(i ? v * k + out[i - 1] * (1 - k) : v)); return out; };
const PRICE = [40, 44, 41, 47, 45, 52, 50, 56, 53, 60, 64, 61, 68, 66, 72, 70, 76, 73, 70, 66, 69, 64, 60, 63, 58, 55, 58, 52, 50, 54];

/** Price with a fast, a middle and a slow EMA. */
function EmaLines() {
  const x = (i: number) => 20 + i * 11, y = (v: number) => 200 - (v - 30) * 3.6;
  const line = (vals: number[], c: string, w = 2) => <polyline points={vals.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" className={c} strokeWidth={w} strokeLinejoin="round" />;
  return <Svg h={210} label="Үнэ хамгийн их хэлбэлзэнэ, EMA20 ойрхон дагана, EMA50 удаан, EMA200 хамгийн гөлгөр">
    {line(PRICE, "stroke-zinc-400", 1.5)}
    {line(emaOf(PRICE, 5), "stroke-amber-300")}
    {line(emaOf(PRICE, 12), "stroke-sky-400")}
    {line(emaOf(PRICE, 30), "stroke-violet-400")}
    <T x={30} y={16} s={11} c={MUTED} a="start">— үнэ</T>
    <T x={100} y={16} s={11} w={700} c={GOLD} a="start">— EMA20</T>
    <T x={175} y={16} s={11} w={700} c="fill-sky-300" a="start">— EMA50</T>
    <T x={250} y={16} s={11} w={700} c="fill-violet-300" a="start">— EMA200</T>
  </Svg>;
}

/** Small candles in a quiet stretch, big ones in a busy stretch, with ATR beneath. */
function AtrBands() {
  const y = (v: number) => 140 - v * 2;
  const quiet: [number, number, number, number][] = [[30, 33, 28, 31], [31, 34, 29, 30], [30, 32, 27, 29], [29, 32, 28, 31], [31, 33, 29, 32]];
  const busy: [number, number, number, number][] = [[32, 44, 30, 42], [42, 50, 33, 36], [36, 52, 34, 50], [50, 58, 38, 41], [41, 54, 36, 52]];
  return <Svg h={200} label="Тайван үед лаа жижиг, ATR бага; идэвхтэй үед лаа том, ATR их">
    {quiet.map(([o, h, l, c], i) => <Candle key={i} x={30 + i * 28} o={o} h={h} l={l} c={c} y={y} w={14} />)}
    {busy.map(([o, h, l, c], i) => <Candle key={i} x={200 + i * 28} o={o} h={h} l={l} c={c} y={y} w={14} />)}
    <T x={86} y={12} s={12} w={700} c="fill-sky-300">Тайван</T>
    <T x={256} y={12} s={12} w={700} c={GOLD}>Идэвхтэй</T>
    <line x1={20} y1={130} x2={340} y2={130} className={LINE} />
    <polyline points="20,180 60,178 100,179 140,177 180,176 210,168 240,158 270,150 300,146 340,142" fill="none" className="stroke-amber-300" strokeWidth={2.2} />
    <T x={24} y={146} s={11} c={MUTED} a="start">ATR(14)</T>
    <T x={86} y={192} s={11} c={MUTED}>≈ $3</T>
    <T x={300} y={164} s={11} w={700} c={GOLD}>≈ $10</T>
  </Svg>;
}

/** RSI under price, with the 70 and 30 lines. */
function RsiPanel() {
  const rsi = [52, 58, 63, 70, 76, 74, 68, 60, 52, 45, 38, 31, 26, 29, 37, 46, 55, 61, 58, 54];
  const x = (i: number) => 30 + i * 16, y = (v: number) => 170 - v * 1.5;
  return <Svg h={190} label="RSI 70-аас дээш гарвал overbought, 30-аас доош бол oversold">
    <rect x={30} y={y(100)} width={304} height={y(70) - y(100)} className="fill-red-400/10" />
    <rect x={30} y={y(30)} width={304} height={y(0) - y(30)} className="fill-emerald-400/10" />
    {[70, 50, 30].map((v) => <g key={v}>
      <line x1={30} y1={y(v)} x2={334} y2={y(v)} className={LINE} strokeDasharray={v === 50 ? "2 4" : "5 4"} />
      <T x={24} y={y(v)} s={11} c={MUTED} a="end">{v}</T>
    </g>)}
    <polyline points={rsi.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" className="stroke-violet-400" strokeWidth={2.2} strokeLinejoin="round" />
    <T x={330} y={y(88)} s={11} w={700} c={DOWN} a="end">Overbought</T>
    <T x={330} y={y(12)} s={11} w={700} c={UP} a="end">Oversold</T>
  </Svg>;
}

/** Price makes a higher high while RSI makes a lower high. */
function Divergence() {
  return <Svg h={220} label="Дээр үнэ өндөр оргил гаргана, доор RSI нам оргил гаргана">
    <T x={20} y={14} s={11} c={MUTED} a="start">Үнэ</T>
    <polyline points="20,100 80,40 120,80 200,26 240,70" fill="none" className="stroke-amber-300" strokeWidth={2.2} strokeLinejoin="round" />
    <line x1={80} y1={40} x2={200} y2={26} className="stroke-emerald-400" strokeDasharray="4 3" strokeWidth={1.6} />
    <T x={200} y={14} s={11} w={700} c={UP}>HH</T>
    <line x1={20} y1={118} x2={340} y2={118} className={LINE} />
    <T x={20} y={132} s={11} c={MUTED} a="start">RSI</T>
    <polyline points="20,200 80,140 120,180 200,160 240,196" fill="none" className="stroke-violet-400" strokeWidth={2.2} strokeLinejoin="round" />
    <line x1={80} y1={140} x2={200} y2={160} className="stroke-red-400" strokeDasharray="4 3" strokeWidth={1.6} />
    <T x={226} y={150} s={11} w={700} c={DOWN} a="start">нам оргил</T>
  </Svg>;
}

/** A clean chart beside one buried under indicators. */
function IndicatorClutter() {
  const pts = "M14,120 L30,104 L44,112 L58,90 L72,98 L88,74 L102,82 L118,60 L132,66 L146,50";
  return <Svg h={180} label="Зүүн талд цэвэр chart: үнэ, нэг EMA. Баруун талд олон шугам, олон цонхтой ойлгомжгүй chart">
    <Box x={8} y={8} w={164} h={150} />
    <path d={pts} fill="none" className="stroke-amber-300" strokeWidth={2.2} />
    <path d="M14,124 C60,110 100,90 146,64" fill="none" className="stroke-sky-400" strokeWidth={1.6} />
    <T x={90} y={170} s={11} w={700} c={UP}>Цэвэр: үнэ + EMA</T>
    <g transform="translate(180 0)">
      <Box x={8} y={8} w={164} h={150} />
      <path d={pts} fill="none" className="stroke-amber-300" strokeWidth={2.2} />
      {["stroke-sky-400", "stroke-violet-400", "stroke-pink-400", "stroke-emerald-400", "stroke-orange-400"].map((c, i) =>
        <path key={c} d={`M14,${130 - i * 8} C60,${100 + i * 9} 100,${70 + i * 6} 146,${60 + i * 7}`} fill="none" className={c} strokeWidth={1.2} />)}
      {[0, 1].map((i) => <rect key={i} x={14} y={104 + i * 24} width={152} height={20} rx={3} className="fill-zinc-700/80" />)}
      <T x={90} y={170} s={11} w={700} c={DOWN}>Дүүрсэн: юу ч харагдахгүй</T>
    </g>
  </Svg>;
}


// ── Chapter 6 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** What is left after ten losses in a row at 1%, 5% and 10% a trade. */
function RiskStreak() {
  const x = (i: number) => 40 + i * 29, y = (v: number) => 180 - (v - 30) * 2.2;
  const curve = (r: number, c: string) => <polyline points={Array.from({ length: 11 }, (_, i) => `${x(i)},${y(100 * (1 - r) ** i)}`).join(" ")} fill="none" className={c} strokeWidth={2.4} strokeLinejoin="round" />;
  return <Svg h={204} label="10 дараалсан алдагдлын дараа 1% эрсдэлд 90%, 5%-д 60%, 10%-д 35% үлдэнэ">
    {[100, 50].map((v) => <g key={v}><line x1={40} y1={y(v)} x2={330} y2={y(v)} className={LINE} strokeDasharray="3 4" /><T x={34} y={y(v)} s={11} c={MUTED} a="end">{v}%</T></g>)}
    {curve(0.01, "stroke-emerald-400")}{curve(0.05, "stroke-amber-300")}{curve(0.1, "stroke-red-400")}
    <T x={334} y={y(90) - 12} s={11} w={700} c={UP} a="end">1% → 90%</T>
    <T x={334} y={y(60) - 12} s={11} w={700} c={GOLD} a="end">5% → 60%</T>
    <T x={334} y={y(35) - 12} s={11} w={700} c={DOWN} a="end">10% → 35%</T>
    <T x={185} y={194} s={11} c={MUTED}>дараалсан алдагдал: 0 → 10</T>
  </Svg>;
}

/** Entry, a stop 1R below and a target 3R above. */
function RrBox() {
  return <Svg h={200} label="Орох үнэ 3,650, stop 3,645 (1R), target 3,665 (3R)">
    <rect x={40} y={20} width={200} height={120} className="fill-emerald-400/15" />
    <rect x={40} y={140} width={200} height={40} className="fill-red-400/15" />
    <line x1={40} y1={140} x2={240} y2={140} className="stroke-amber-300" strokeWidth={2} />
    <T x={250} y={20} s={12} w={700} c={UP} a="start">Target 3,665</T>
    <T x={250} y={80} s={12} w={700} c={UP} a="start">+3R ($15)</T>
    <T x={250} y={140} s={12} w={700} c={GOLD} a="start">Орох 3,650</T>
    <T x={250} y={168} s={12} w={700} c={DOWN} a="start">Stop 3,645 · −1R</T>
    {[1, 2].map((i) => <line key={i} x1={40} y1={140 - i * 40} x2={240} y2={140 - i * 40} className={LINE} strokeDasharray="3 4" />)}
    <T x={140} y={120} s={11} c={MUTED}>1R</T><T x={140} y={80} s={11} c={MUTED}>2R</T><T x={140} y={40} s={11} c={MUTED}>3R</T>
  </Svg>;
}

/** How much a $1 move is worth at each lot size. */
function LotTable() {
  const rows: [string, string, string][] = [["1 lot", "100 унц", "$100"], ["0.10 lot", "10 унц", "$10"], ["0.01 lot", "1 унц", "$1"]];
  return <Svg h={170} label="Үнэ $1 хөдлөхөд 1 lot-д $100, 0.10 lot-д $10, 0.01 lot-д $1">
    <T x={70} y={18} s={11} c={MUTED}>Lot</T><T x={180} y={18} s={11} c={MUTED}>Алт</T><T x={290} y={18} s={11} c={MUTED}>$1 хөдөлгөөнд</T>
    {rows.map(([a, b, c], i) => <g key={a}>
      <Box x={14} y={32 + i * 44} w={332} h={36} c={i === 2 ? "fill-amber-300/15" : PANEL} r={8} />
      <T x={70} y={50 + i * 44} s={14} w={700}>{a}</T>
      <T x={180} y={50 + i * 44} s={13} c={MUTED}>{b}</T>
      <T x={290} y={50 + i * 44} s={14} w={700} c={GOLD}>{c}</T>
    </g>)}
  </Svg>;
}

/** The lowest win rate that breaks even at each R:R. */
function BreakevenCurve() {
  const rows: [string, number][] = [["1:1", 50], ["1:2", 33], ["1:3", 25], ["1:4", 20]];
  return <Svg h={180} label="R:R 1:1 үед 50%, 1:2 үед 33%, 1:3 үед 25%, 1:4 үед 20% win rate хангалттай">
    {rows.map(([rr, pct], i) => <g key={rr}>
      <T x={40} y={24 + i * 40} s={13} w={700}>{rr}</T>
      <rect x={70} y={12 + i * 40} width={pct * 4.5} height={24} rx={5} className="fill-sky-400/60" />
      <T x={78 + pct * 4.5} y={24 + i * 40} s={13} w={700} a="start">{pct}%</T>
    </g>)}
    <T x={180} y={172} s={11} c={MUTED}>Тэгш үр дүнгийн win rate = 1 ÷ (1 + R:R), зардалгүйгээр</T>
  </Svg>;
}

/** The gain needed to recover from each drawdown. */
function Recovery() {
  const rows: [number, number][] = [[10, 11], [20, 25], [30, 43], [50, 100], [80, 400]];
  return <Svg h={220} label="10% уналтад 11%, 20%-д 25%, 30%-д 43%, 50%-д 100%, 80%-д 400% өсөлт хэрэгтэй">
    <T x={90} y={14} s={11} c={DOWN}>Уналт</T><T x={230} y={14} s={11} c={UP}>Сэргэхэд хэрэгтэй</T>
    {rows.map(([dd, need], i) => <g key={dd}>
      <rect x={130 - dd * 0.9} y={28 + i * 36} width={dd * 0.9} height={24} rx={4} className="fill-red-400/60" />
      <T x={124 - dd * 0.9} y={40 + i * 36} s={12} w={700} c={DOWN} a="end">−{dd}%</T>
      <rect x={150} y={28 + i * 36} width={Math.min(need, 200) * 0.7} height={24} rx={4} className="fill-emerald-400/60" />
      <T x={156 + Math.min(need, 200) * 0.7} y={40 + i * 36} s={12} w={700} c={UP} a="start">+{need}%{need > 200 ? " →" : ""}</T>
    </g>)}
  </Svg>;
}

/** A day's account curve that stops at the daily limit. */
function DailyLimit() {
  return <Svg h={180} label="Гурван алдагдлын дараа өдрийн −3% хязгаарт хүрч, тэр өдөр арилжаа зогсоно">
    <line x1={30} y1={40} x2={340} y2={40} className={LINE} strokeDasharray="3 4" />
    <T x={40} y={28} s={11} c={MUTED} a="start">0%</T>
    <line x1={30} y1={130} x2={340} y2={130} className="stroke-red-400" strokeDasharray="6 4" strokeWidth={1.6} />
    <T x={40} y={144} s={11} w={700} c={DOWN} a="start">−3% хязгаар</T>
    <polyline points="30,40 80,70 130,100 180,130" fill="none" className="stroke-amber-300" strokeWidth={2.4} />
    {[80, 130, 180].map((x) => <circle key={x} cx={x} cy={40 + (x - 30) * 0.6} r={4} className={DOWN} />)}
    <rect x={180} y={50} width={160} height={70} rx={8} className="fill-zinc-800" />
    <T x={260} y={76} s={13} w={700}>Өнөөдөр дууслаа</T>
    <T x={260} y={98} s={11} c={MUTED}>маргааш шинээр эхэлнэ</T>
    <T x={105} y={168} s={11} c={MUTED}>3 алдагдал × 1%</T>
  </Svg>;
}


// ── Chapter 7 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** One row of the news calendar, its parts named. */
function NewsRow() {
  const cell = (x: number, w: number, top: string, val: string, c = INK) => <g>
    <T x={x + w / 2} y={36} s={11} c={MUTED}>{top}</T>
    <T x={x + w / 2} y={64} s={13} w={700} c={c}>{val}</T>
  </g>;
  return <Svg h={120} label="Мэдээний мөр: цаг 21:30, өндөр нөлөө, NFP, таамаг 150K, өмнөх 120K, бодит 210K">
    <Box x={8} y={18} w={344} h={64} />
    {cell(8, 54, "Цаг", "21:30")}
    <circle cx={86} cy={64} r={6} className="fill-red-400" />
    <T x={86} y={36} s={11} c={MUTED}>Нөлөө</T>
    {cell(102, 64, "Мэдээ", "NFP")}
    {cell(166, 62, "Таамаг", "150K")}
    {cell(228, 62, "Өмнөх", "120K", MUTED)}
    {cell(290, 62, "Бодит", "210K", GOLD)}
    <T x={180} y={102} s={11} c={MUTED}>Бодит нь таамгаас 60K их → “гэнэтийн зөрүү”</T>
  </Svg>;
}

/** Quiet before, a spike at the release, then a reversal. */
function NewsSpike() {
  const y = (v: number) => 196 - (v - 80) * 6.2;
  const cs: [number, number, number, number][] = [[100, 102, 99, 101], [101, 102, 100, 100], [100, 101, 99, 100], [100, 101, 99.5, 100.5], [100.5, 101, 84, 86], [86, 99, 85, 97], [97, 108, 96, 106], [106, 110, 103, 108]];
  return <Svg h={206} label="Мэдээний өмнө жижиг лаанууд, мэдээ гарахад том уналтын лаа, дараа нь бүрэн эргэж өссөн">
    <line x1={190} y1={14} x2={190} y2={186} className="stroke-amber-300" strokeDasharray="4 3" />
    <T x={190} y={10} s={11} w={700} c={GOLD}>Мэдээ 21:30</T>
    {cs.map(([o, h, l, c], i) => <Candle key={i} x={40 + i * 40} o={o} h={h} l={l} c={c} y={y} w={18} />)}
    <T x={100} y={y(105)} s={11} c={MUTED}>нам гүм</T>
    <T x={200} y={y(82)} s={11} w={700} c={DOWN}>spike ↓</T>
    <T x={330} y={y(104)} s={11} w={700} c={UP}>эргэлт ↑</T>
  </Svg>;
}

/** A stop jumped over by a gap and filled lower. */
function NewsSlippage() {
  return <Svg h={190} label="Үнэ 3,644-өөс шууд 3,633 руу үсэрсэн тул 3,640-ийн stop 3,633-д биелэв">
    {[["3,644", 40], ["3,640", 70], ["3,633", 130]].map(([l, y]) => <g key={l as string}>
      <line x1={70} y1={y as number} x2={330} y2={y as number} className={LINE} strokeDasharray="3 4" />
      <T x={64} y={y as number} s={11} c={MUTED} a="end">{l}</T>
    </g>)}
    <line x1={70} y1={70} x2={330} y2={70} className="stroke-red-400" strokeWidth={1.8} />
    <T x={326} y={60} s={11} w={700} c={DOWN} a="end">Таны stop 3,640</T>
    <polyline points="80,36 120,42 160,38 190,40" fill="none" className="stroke-amber-300" strokeWidth={2.4} />
    <line x1={190} y1={40} x2={196} y2={130} className="stroke-amber-300" strokeWidth={2.4} strokeDasharray="2 3" />
    <polyline points="196,130 240,140 290,126 330,150" fill="none" className="stroke-amber-300" strokeWidth={2.4} />
    <circle cx={196} cy={130} r={5} className={DOWN} />
    <T x={206} y={112} s={11} w={700} c={DOWN} a="start">биелсэн: 3,633</T>
    <T x={200} y={174} s={11} c={MUTED}>3,644 → 3,633: дунд нь нэг ч үнэ байгаагүй (цоорхой)</T>
  </Svg>;
}

/** Which way each macro force usually pushes gold. */
function MacroDrivers() {
  const row = (y: number, name: string, a: string, b: string) => <g>
    <T x={20} y={y} s={13} w={700} a="start">{name}</T>
    <T x={200} y={y} s={12} c={DOWN}>{a}</T>
    <T x={300} y={y} s={12} c={UP}>{b}</T>
  </g>;
  return <Svg h={160} label="Доллар өсвөл алтанд дарамт, суларвал дэмжлэг. Бодит хүү өсвөл дарамт, буурвал дэмжлэг. COT-д хэт олон long бол эргэлтийн эрсдэл">
    <T x={200} y={16} s={11} c={MUTED}>Алтанд дарамт</T><T x={300} y={16} s={11} c={MUTED}>Алтанд дэмжлэг</T>
    {row(48, "Доллар", "↑ чангарвал", "↓ суларвал")}
    {row(84, "Бодит хүү", "↑ өсвөл", "↓ буурвал")}
    {row(120, "COT long", "хэт их", "хэт бага")}
    <T x={180} y={150} s={11} c={MUTED}>Ихэнх үеийн хандлага, баталгаа биш</T>
  </Svg>;
}


// ── Chapter 8 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** The three rules' range and entry windows on an Ulaanbaatar clock from 08:00 to 04:00. */
function SessionWindows() {
  const x = (h: number) => 86 + (h - 8) * 12.6; // 08:00 → 86, 28 (=04:00) → 338
  const row = (y: number, name: string, r0: number, r1: number, e0: number, e1: number) => <g>
    <T x={78} y={y + 11} s={12} w={700} a="end">{name}</T>
    <rect x={x(r0)} y={y} width={x(r1) - x(r0)} height={22} rx={4} className="fill-sky-400/40" />
    <rect x={x(e0)} y={y} width={x(e1) - x(e0)} height={22} rx={4} className="fill-emerald-400/45" />
  </g>;
  return <Svg h={170} label="Ази: хүрээ 08–15, орох 15–20. NY нээлт: хүрээ 20:30–21:30, орох 21:30–02:00. NY 2 дахь цаг: хүрээ 21:30–22:30, орох 22:30–01:00">
    {row(16, "Ази", 8, 15, 15, 20)}
    {row(50, "NY нээлт", 20.5, 21.5, 21.5, 26)}
    {row(84, "NY 2-р цаг", 21.5, 22.5, 22.5, 25)}
    {[8, 12, 16, 20, 24, 28].map((h) => <g key={h}>
      <line x1={x(h)} y1={112} x2={x(h)} y2={118} className={LINE} />
      <T x={x(h)} y={130} s={11} c={MUTED}>{String(h % 24).padStart(2, "0")}:00</T>
    </g>)}
    <rect x={80} y={148} width={14} height={10} rx={2} className="fill-sky-400/40" /><T x={98} y={153} s={11} c={MUTED} a="start">хүрээ</T>
    <rect x={160} y={148} width={14} height={10} rx={2} className="fill-emerald-400/45" /><T x={178} y={153} s={11} c={MUTED} a="start">орох цонх</T>
  </Svg>;
}

/** An Asian breakout: the range, a close above it, stop at the middle, target three stops away. */
function SetupExample() {
  const y = (v: number) => 205 - (v - 3636) * 4.2;
  const cs: [number, number, number, number][] = [[3644, 3648, 3641, 3646], [3646, 3652, 3644, 3649], [3649, 3650, 3640, 3642], [3642, 3647, 3640, 3645], [3645, 3651, 3644, 3650], [3650, 3655, 3649, 3654.2], [3654, 3661, 3652, 3660], [3660, 3671, 3658, 3669], [3669, 3680, 3666, 3679]];
  const lvl = (v: number, label: string, c: string, cl: string) => <g>
    <line x1={20} y1={y(v)} x2={340} y2={y(v)} className={cl} strokeDasharray="5 4" strokeWidth={1.4} />
    <T x={338} y={y(v) - 9} s={11} w={700} c={c} a="end">{label}</T>
  </g>;
  return <Svg h={220} label="Хүрээ 3,640–3,652, 3,654.20-д хаалтаар орно, stop 3,646 хүрээний дунд, target 3,678.80">
    <rect x={20} y={y(3652)} width={132} height={y(3640) - y(3652)} className="fill-sky-400/10" />
    {lvl(3678.8, "Target 3,678.80 (3R)", UP, "stroke-emerald-400")}
    {lvl(3652, "", MUTED, "stroke-sky-400")}
    {lvl(3646, "Stop 3,646 (дунд)", DOWN, "stroke-red-400")}
    {lvl(3640, "", MUTED, "stroke-sky-400")}
    <T x={24} y={y(3652) - 9} s={11} c="fill-sky-300" a="start">high 3,652</T>
    <T x={24} y={y(3640) + 10} s={11} c="fill-sky-300" a="start">low 3,640</T>
    {cs.map(([o, h, l, c], i) => <Candle key={i} x={34 + i * 26} o={o} h={h} l={l} c={c} y={y} w={14} />)}
    <circle cx={34 + 5 * 26} cy={y(3654.2)} r={4} className={GOLD} />
    <T x={34 + 5 * 26 - 10} y={y(3654.2) - 14} s={11} w={700} c={GOLD} a="end">орох 3,654.20</T>
  </Svg>;
}

/** The two test periods. */
function TestPeriods() {
  const x = (yr: number) => 20 + (yr - 2019) * 45;
  return <Svg h={130} label="2019–2022 онд тохиргоо сонгоно, 2023 оноос хойш өөрчлөлтгүй шалгана">
    <rect x={x(2019)} y={30} width={x(2023) - x(2019)} height={36} rx={6} className="fill-sky-400/30" />
    <T x={(x(2019) + x(2023)) / 2} y={48} s={12} w={700}>Тохируулах (2019–2022)</T>
    <rect x={x(2023) + 4} y={30} width={x(2025.8) - x(2023) - 4} height={36} rx={6} className="fill-emerald-400/30" />
    <T x={(x(2023) + x(2025.8)) / 2} y={48} s={12} w={700}>Шалгах (2023 →)</T>
    {[2019, 2021, 2023, 2025].map((yr) => <T key={yr} x={x(yr)} y={84} s={11} c={MUTED}>{yr}</T>)}
    <T x={180} y={112} s={11} c={MUTED}>Хоёр дахь хэсэгт тохиргоог огт өөрчлөхгүй</T>
  </Svg>;
}

/** A smooth backtest line against a bumpier, slightly lower live line. */
function BacktestVsLive() {
  return <Svg h={180} label="Backtest-ийн шугам гөлгөр өснө, бодит шугам арай доогуур, илүү сэгсэрхий">
    <line x1={20} y1={150} x2={340} y2={150} className={LINE} />
    <polyline points="20,150 60,138 100,130 140,116 180,108 220,94 260,84 300,70 340,56" fill="none" className="stroke-sky-400" strokeWidth={2.2} />
    <polyline points="20,150 50,146 70,150 100,138 130,142 160,128 190,134 220,118 250,124 280,104 310,110 340,92" fill="none" className="stroke-amber-300" strokeWidth={2.2} />
    <T x={336} y={44} s={11} w={700} c="fill-sky-300" a="end">Backtest</T>
    <T x={336} y={80} s={11} w={700} c={GOLD} a="end">Бодит</T>
    <T x={180} y={170} s={11} c={MUTED}>Ялгаа: slippage, spread, хүний алдаа, зах зээлийн өөрчлөлт</T>
  </Svg>;
}

/** A profitable but bumpy account curve with a drawdown and a flat stretch marked. */
function EquityReality() {
  const pts = [150, 146, 140, 144, 132, 126, 134, 140, 146, 150, 148, 142, 120, 112, 116, 110, 112, 108, 111, 100, 86, 80, 90, 84, 70, 62];
  const x = (i: number) => 20 + i * 12.8;
  return <Svg h={190} label="Данс ерөнхийдөө өснө, гэвч дундаа уналт, хавтгай үе, огцом өсөлттэй">
    <polyline points={pts.map((v, i) => `${x(i)},${v}`).join(" ")} fill="none" className="stroke-amber-300" strokeWidth={2.4} strokeLinejoin="round" />
    <rect x={x(5)} y={20} width={x(10) - x(5)} height={150} className="fill-red-400/10" />
    <T x={(x(5) + x(10)) / 2} y={30} s={11} w={700} c={DOWN}>уналт</T>
    <rect x={x(13)} y={20} width={x(19) - x(13)} height={150} className="fill-zinc-500/10" />
    <T x={(x(13) + x(19)) / 2} y={30} s={11} w={700} c={MUTED}>хавтгай үе</T>
    <T x={x(23)} y={50} s={11} w={700} c={UP}>өсөлт</T>
    <T x={180} y={182} s={11} c={MUTED}>Ашигтай систем ч шулуун өсдөггүй</T>
  </Svg>;
}


// ── Chapter 9 ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Site → robot → MT5 → broker, and the report back. */
function RobotFlow() {
  const node = (x: number, y: number, title: string, sub: string, c: string) => <g>
    <Box x={x} y={y} w={150} h={52} c={c} />
    <T x={x + 75} y={y + 19} s={13} w={700}>{title}</T>
    <T x={x + 75} y={y + 37} s={11} c={MUTED}>{sub}</T>
  </g>;
  return <Svg h={200} label="Сайт дохио гаргана, робот токеноор асууна, MT5-аар брокерт захиалга тавина, үр дүнгээ сайт руу мэдээлнэ">
    {node(10, 14, "Сайт", "дохио, stop, target", "fill-amber-300/15")}
    {node(200, 14, "XauBot (MT5)", "таны компьютер", "fill-sky-400/15")}
    {node(200, 130, "Брокер", "таны данс, мөнгө", "fill-emerald-400/15")}
    {node(10, 130, "Робот хуудас", "журнал, гүйцэтгэл", PANEL)}
    <Arrow x1={160} y1={34} x2={198} y2={34} />
    <T x={180} y={20} s={11} c={MUTED}>токен</T>
    <Arrow x1={275} y1={68} x2={275} y2={128} />
    <T x={282} y={98} s={11} c={MUTED} a="start">захиалга</T>
    <Arrow x1={198} y1={156} x2={162} y2={156} />
    <T x={180} y={176} s={11} c={MUTED}>тайлан</T>
  </Svg>;
}

/** The three manual steps. */
function RobotSetup() {
  const step = (y: number, n: string, title: string, sub: string) => <g>
    <circle cx={30} cy={y + 18} r={14} className="fill-amber-300/25" />
    <T x={30} y={y + 18} s={13} w={700} c={GOLD}>{n}</T>
    <T x={54} y={y + 10} s={13} w={700} a="start">{title}</T>
    <T x={54} y={y + 28} s={11} c={MUTED} a="start">{sub}</T>
  </g>;
  return <Svg h={170} label="1. XauBot.ex5-ийг MQL5/Experts-д хуулах. 2. Allow WebRequest-д сайтын хаягийг нэмэх. 3. BotToken оруулж Algo Trading асаах">
    {step(6, "1", "Файл", "XauBot.ex5 → MQL5 → Experts → Refresh")}
    {step(60, "2", "Хаяг зөвшөөрөх", "Tools → Options → Expert Advisors → WebRequest")}
    {step(114, "3", "Токен ба асаах", "BotToken оруулах · Algo Trading асаах ●")}
  </Svg>;
}

/** Two layers of safeguards. */
function RobotGuards() {
  const layer = (y: number, title: string, items: string, c: string) => <g>
    <Box x={14} y={y} w={332} h={66} c={c} />
    <T x={28} y={y + 20} s={13} w={700} a="start">{title}</T>
    <T x={28} y={y + 44} s={11} c={MUTED} a="start">{items}</T>
  </g>;
  return <Svg h={170} label="Сайтын дүрэм: мэдээ, trend, өдрийн хязгаар, prop firm. Роботын өөрийн: spread, өдрийн 5%, оргилоос 15%, нээлттэй эрсдэл, netting, жинхэнэ данс">
    {layer(8, "Сайтын дүрэм", "мэдээний цонх · trend · өдрийн хязгаар · prop firm", "fill-sky-400/15")}
    {layer(86, "Роботын өөрийн (сайтгүй ч ажиллана)", "spread · өдөр 5% · оргилоос 15% · эрсдэл ×3 · netting", "fill-amber-300/15")}
  </Svg>;
}

/** Four steps from demo to a growing real account. */
function DemoToReal() {
  const steps: [string, string, string, string][] = [["Demo", "2–4", "долоо хоног", "fill-sky-400/40"], ["Cent", "1–2 сар", "$50–100", "fill-violet-400/40"], ["Жижиг", "0.5–1%", "эрсдэл", "fill-amber-300/40"], ["Өсгөх", "аажмаар", "", "fill-emerald-400/45"]];
  return <Svg h={186} label="Demo, дараа нь cent данс, дараа нь жижиг жинхэнэ данс, эцэст нь аажмаар өсгөх">
    {steps.map(([name, a, b, c], i) => <g key={name}>
      <rect x={14 + i * 86} y={110 - i * 26} width={76} height={34 + i * 26} rx={6} className={c} />
      <T x={52 + i * 86} y={126 - i * 26} s={13} w={700}>{name}</T>
      <T x={52 + i * 86} y={160} s={11} c={MUTED}>{a}</T>
      <T x={52 + i * 86} y={175} s={11} c={MUTED}>{b}</T>
    </g>)}
  </Svg>;
}


// ── Chapter 10 ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The loss → anger → bigger lot → bigger loss spiral. */
function EmotionCycle() {
  const pos: [number, number, string, string][] = [[180, 30, "Алдагдал", DOWN], [292, 95, "Уур, “нөхнө”", GOLD], [180, 160, "Том lot, дүрэмгүй", GOLD], [68, 95, "Их алдагдал", DOWN]];
  return <Svg h={200} label="Алдагдал, уур, том lot, илүү их алдагдал гэсэн мушгиа">
    <circle cx={180} cy={95} r={62} fill="none" className="stroke-red-400/40" strokeWidth={2} strokeDasharray="6 5" />
    {pos.map(([x, y, label, c]) => <g key={label}>
      <rect x={x - 58} y={y - 15} width={116} height={30} rx={8} className="fill-zinc-800" />
      <T x={x} y={y} s={12} w={700} c={c}>{label}</T>
    </g>)}
    <T x={180} y={95} s={11} c={MUTED}>дахин дахин</T>
    <T x={180} y={192} s={11} c={UP}>Таслах арга: өдрийн хязгаар, завсарлага, lot нэмэхгүй</T>
  </Svg>;
}

/** A pre-trade checklist, all ticked. */
function Checklist() {
  const items = ["Төлөвлөгөөний цаг", "Ойрын 30 мин мэдээгүй", "Том trend таарч байна", "Орох нөхцөл биелсэн", "Stop логиктой, lot тооцсон", "Өдрийн хязгаар хүрээгүй", "Тайван байна"];
  return <Svg h={220} label="Арилжааны өмнөх шалгах хуудас: долоон мөр бүгд тэмдэглэгдсэн">
    <Box x={30} y={6} w={300} h={208} />
    {items.map((it, i) => <g key={it}>
      <rect x={48} y={20 + i * 27} width={16} height={16} rx={3} className="fill-emerald-400/30" />
      <T x={56} y={28 + i * 27} s={12} w={700} c={UP}>✓</T>
      <T x={74} y={28 + i * 27} s={12} a="start">{it}</T>
    </g>)}
  </Svg>;
}

/** One journal row with the reason, the rule check and the mood. */
function JournalRow() {
  const cell = (x: number, w: number, top: string, val: string, c = INK) => <g>
    <T x={x + w / 2} y={22} s={11} c={MUTED}>{top}</T>
    <T x={x + w / 2} y={46} s={11} w={700} c={c}>{val}</T>
  </g>;
  return <Svg h={130} label="Журналын мөр: BUY, үр дүн −1R, шалтгаан Азийн breakout, дүрэм мөрдсөн, сэтгэл санаа тайван">
    <Box x={8} y={6} w={344} h={58} />
    {cell(8, 50, "Чиглэл", "BUY", UP)}
    {cell(58, 44, "R", "−1R", DOWN)}
    {cell(102, 108, "Шалтгаан", "Азийн breakout")}
    {cell(210, 80, "Дүрэм", "✓ мөрдсөн", UP)}
    {cell(290, 62, "Сэтгэл", "тайван")}
    <T x={180} y={90} s={12} w={700} c={UP}>= сайн арилжаа</T>
    <T x={180} y={112} s={11} c={MUTED}>Дүрмээ мөрдсөн алдагдал бол системийн хэвийн хэсэг</T>
  </Svg>;
}

/** The road from knowledge to a growing account, with the test at each stage. */
function Roadmap() {
  const st: [string, string, string][] = [["Мэдлэг", "сургалт", ""], ["Demo", "30–50", "арилжаа"], ["Cent", "$50–100", ""], ["Жижиг", "0.5–1%", "эрсдэл"], ["Өсгөх", "3–6 сарын", "дараа"]];
  return <Svg h={140} label="Мэдлэг, Demo, Cent, жижиг жинхэнэ данс, өсгөх">
    <line x1={36} y1={60} x2={324} y2={60} className={LINE} strokeWidth={2} />
    {st.map(([a, b, b2], i) => <g key={a}>
      <circle cx={36 + i * 72} cy={60} r={14} className={i === 0 ? "fill-amber-300" : "fill-emerald-400/50"} />
      <T x={36 + i * 72} y={60} s={11} w={700} c={i === 0 ? "fill-zinc-900" : INK}>{i + 1}</T>
      <T x={36 + i * 72} y={94} s={12} w={700}>{a}</T>
      <T x={36 + i * 72} y={112} s={11} c={MUTED}>{b}</T>
      <T x={36 + i * 72} y={127} s={11} c={MUTED}>{b2}</T>
    </g>)}
    <T x={180} y={20} s={11} c={MUTED}>Шат бүрийн шалгуур: ашиг биш, сахилга бат</T>
  </Svg>;
}

export const FIGURES: Record<string, () => ReactNode> = {
  xauusd: Xauusd, chain: Chain, exchange: Exchange, bidask: BidAsk, "spread-cost": SpreadCost, lots: Lots, leverage: Leverage,
  equity: Equity, "buy-sell": BuySell, orders: Orders, sltp: SlTp, drawdown: Drawdown, "margin-level": MarginLevel,
  "gold-uses": GoldUses, "gold-history": GoldHistory, "usd-seesaw": UsdSeesaw, "week-hours": WeekHours, sessions: Sessions,
  "hourly-activity": HourlyActivity, "range-breakout": RangeBreakout,
  "account-types": AccountTypes, "mt5-window": Mt5Window, "order-window": OrderWindow, "hedge-net": HedgeNet,
  "xm-ticket": XmTicket, "trade-lines": TradeLinesFig, "tv-toolbar": TvToolbar,
  "candle-parts": CandleParts, "candle-shapes": CandleShapes, timeframes: Timeframes, "trend-types": TrendTypes, "hh-hl": HhHl,
  "support-resistance": SupportResistance, "role-reversal": RoleReversal, "breakout-anatomy": BreakoutAnatomy, fakeout: Fakeout,
  "ema-lines": EmaLines, "atr-bands": AtrBands, "rsi-panel": RsiPanel, divergence: Divergence, "indicator-clutter": IndicatorClutter,
  "risk-streak": RiskStreak, "rr-box": RrBox, "lot-table": LotTable, "breakeven-curve": BreakevenCurve, recovery: Recovery, "daily-limit": DailyLimit,
  "news-row": NewsRow, "news-spike": NewsSpike, "news-slippage": NewsSlippage, "macro-drivers": MacroDrivers,
  "session-windows": SessionWindows, "setup-example": SetupExample, "test-periods": TestPeriods, "backtest-vs-live": BacktestVsLive,
  "equity-reality": EquityReality,
  "robot-flow": RobotFlow, "robot-setup": RobotSetup, "robot-guards": RobotGuards, "demo-to-real": DemoToReal,
  "emotion-cycle": EmotionCycle, checklist: Checklist, "journal-row": JournalRow, roadmap: Roadmap,
};
