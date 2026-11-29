// Content for the drafts, shaped like Polymarket US's view models (apps/us):
// MarketCardVM, TopGame, TradeForm, HeroCard, the order book,
// PortfolioPositionVM and activities. Only the fields the cards show.
// Prices are 0–1 as there, and formatted on screen like formatOddsParts.

type Team = { name: string; abbreviation: string; record: string };

/** One side of a game, `outcomes` of MarketCardVM. */
type Outcome = { label: string; price: number | null; team: Team };

type Game = {
  title: string;
  startTime: string;
  contextLabel: string;
  displayMarketCount: number;
  outcomes: [Outcome, Outcome];
};

const giants: Team = { name: "NY Giants", abbreviation: "NYG", record: "6-3-1" };
const colts: Team = { name: "IND Colts", abbreviation: "IND", record: "3-8" };

export const game: Game = {
  title: "NY Giants vs IND Colts",
  startTime: "2026-11-29T20:00:00Z",
  contextLabel: "NFL",
  displayMarketCount: 647,
  outcomes: [
    { label: "NY Giants", price: 0.69, team: giants },
    { label: "IND Colts", price: 0.315, team: colts },
  ],
};

/** TradeForm for a limit order, with the book's best prices. */
export const ticket = {
  market: { title: "Pro Football Playoff Qualifiers", outcome: "NE Patriots" },
  orderTypes: [
    { id: "limit", label: "Limit" },
    { id: "market", label: "Market" },
  ],
  sides: ["Yes", "No"],
  limitPrice: 0.26,
  bestBid: 0.25,
  bestAsk: 0.26,
  shares: 0,
  shareSteps: [-100, -10, 10, 100],
  expiries: [
    { id: "gtc", label: "Good 'til canceled" },
    { id: "ioc", label: "Immediate or cancel" },
    { id: "eod", label: "12am PT" },
    { id: "sog", label: "Start of game" },
  ],
};

/** The order book's display rows: price and shares; depth and totals are summed on screen. */
export const book = {
  outcome: "NE Patriots · Yes",
  asks: [
    { price: 0.29, size: 1840 },
    { price: 0.28, size: 920 },
    { price: 0.27, size: 2410 },
    { price: 0.26, size: 610 },
  ],
  bids: [
    { price: 0.25, size: 1200 },
    { price: 0.24, size: 3050 },
    { price: 0.23, size: 780 },
    { price: 0.22, size: 1990 },
  ],
  lastPrice: 0.26,
};

type ChartPoint = { time: number; value: number };
type Leg = { id: string; label: string; price: number; history: ChartPoint[] };

const DAY_START = Date.parse("2026-11-28T20:00:00Z") / 1000;
const BUCKET = 5 * 60;

/** A day of 5-minute buckets that holds each knot's value from its share of the day on. */
function steps(knots: [at: number, value: number][]): ChartPoint[] {
  return Array.from({ length: 289 }, (_, index) => {
    const at = index / 288;
    const value = knots.filter(([from]) => from <= at).at(-1)?.[1] ?? knots[0][1];
    return { time: DAY_START + index * BUCKET, value };
  });
}

/** HeroCard: breadcrumbs, title, and the legs with their price history. */
export const event = {
  contextLabel: "Finance · Tech",
  title: "Jensen Huang Announced Out as NVIDIA CEO Again?",
  legs: [
    { id: "2027-12", label: "By December 31, 2027", price: 0.29, history: steps([[0, 0.37], [0.75, 0.35], [0.79, 0.29]]) },
    { id: "2027-03", label: "By March 31, 2027", price: 0.17, history: steps([[0, 0.24], [0.73, 0.23], [0.77, 0.18], [0.8, 0.17]]) },
    { id: "2026-12", label: "By December 31, 2026", price: 0.06, history: steps([[0, 0.07], [0.17, 0.06], [0.2, 0.07], [0.55, 0.06], [0.58, 0.07], [0.97, 0.06]]) },
  ] satisfies Leg[],
};

/** The sign-in card with this week's skin (SignInSkin) and its legal documents. */
export const signIn = {
  headline: "HAPPY\nTRADESGIVING",
  providers: [
    { id: "google", label: "Continue with Google" },
    { id: "apple", label: "Continue with Apple" },
  ],
  legal: { text: "By continuing, you agree to Polymarket's legal terms.", link: "Review them here." },
};

/** PortfolioPositionVM, the numbers before they're labels. */
export const positions = [
  { id: "nyg", marketTitle: "NY Giants vs IND Colts", sideLabel: "NY Giants", entry: 0.62, current: 0.69, contracts: 150 },
  { id: "nvda", marketTitle: "Jensen Huang Announced Out as NVIDIA CEO Again?", sideLabel: "Dec 31, 2027 · No", entry: 0.74, current: 0.71, contracts: 200 },
  { id: "ne", marketTitle: "Pro Football Playoff Qualifiers", sideLabel: "NE Patriots · Yes", entry: 0.21, current: 0.26, contracts: 400 },
];

/** Deposit: the presets, and the deposit flow's methods, the select's list. */
export const deposit = {
  presets: [10, 50, 100, 500],
  amount: 50,
  methods: [
    { id: "apple-pay", label: "Apple Pay", detail: "Instant" },
    { id: "bank", label: "Bank account", detail: "1–3 business days · No fee" },
    { id: "card", label: "Debit card", detail: "Instant" },
    { id: "usdc", label: "USDC", detail: "On Base or Ethereum" },
  ],
  limit: "Daily limit $2,500",
};

/** The latest activities: a trade, a resolution and a balance change, with their signed values. */
export const activity = [
  { id: "a1", activityLabel: "Bought", title: "NY Giants vs IND Colts", badge: "NYG", value: -93, at: "2026-11-29T18:42:00Z", unread: true },
  { id: "a2", activityLabel: "Won", title: "Pro Football Playoff Qualifiers", badge: "Yes", value: 40, at: "2026-11-29T16:05:00Z", unread: true },
  { id: "a3", activityLabel: "Deposit", title: "Apple Pay", badge: null, value: 50, at: "2026-11-29T15:30:00Z", unread: false },
] as const;

/** MarketCardVM for a binary market: the question, Yes's price (its chance), the volume in dollars and the end date. */
export type Market = { id: string; title: string; price: number; volume: number; endDate: string };

/** Binary markets of the feed, for the board's fillers. */
export const markets: Market[] = [
  { id: "fed-dec", title: "Fed decreases interest rates by 25 bps after December meeting?", price: 0.82, volume: 48_200_000, endDate: "2026-12-10T19:00:00Z" },
  { id: "btc-150k", title: "Bitcoin above $150,000 on December 31?", price: 0.18, volume: 21_700_000, endDate: "2026-12-31T23:59:00Z" },
  { id: "gta-vi", title: "GTA VI released before June 2027?", price: 0.41, volume: 6_300_000, endDate: "2027-05-31T23:59:00Z" },
  { id: "eth-flip", title: "Ethereum above $6,000 by end of year?", price: 0.12, volume: 9_800_000, endDate: "2026-12-31T23:59:00Z" },
  { id: "recession", title: "US recession in 2027?", price: 0.27, volume: 3_400_000, endDate: "2027-12-31T23:59:00Z" },
  { id: "oscars", title: "Will a streaming film win Best Picture?", price: 0.36, volume: 1_900_000, endDate: "2027-03-14T23:59:00Z" },
  { id: "chiefs", title: "Kansas City Chiefs make the playoffs?", price: 0.64, volume: 12_100_000, endDate: "2027-01-10T23:59:00Z" },
  { id: "spacex", title: "SpaceX Starship reaches orbit again in December?", price: 0.71, volume: 2_600_000, endDate: "2026-12-31T23:59:00Z" },
  { id: "cpi", title: "November CPI above 3.0%?", price: 0.33, volume: 4_700_000, endDate: "2026-12-10T13:30:00Z" },
  { id: "nba-mvp", title: "Nikola Jokić wins NBA MVP?", price: 0.22, volume: 7_500_000, endDate: "2027-05-20T23:59:00Z" },
  { id: "ai-model", title: "New frontier AI model released in December?", price: 0.58, volume: 2_200_000, endDate: "2026-12-31T23:59:00Z" },
  { id: "snow", title: "Snow in New York City on Christmas Day?", price: 0.19, volume: 850_000, endDate: "2026-12-25T23:59:00Z" },
];
