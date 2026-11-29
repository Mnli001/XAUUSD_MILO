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

export const FIGURES: Record<string, () => ReactNode> = {
  xauusd: Xauusd, chain: Chain, exchange: Exchange, bidask: BidAsk, "spread-cost": SpreadCost, lots: Lots, leverage: Leverage,
  equity: Equity, "buy-sell": BuySell, orders: Orders, sltp: SlTp, drawdown: Drawdown, "margin-level": MarginLevel,
};
