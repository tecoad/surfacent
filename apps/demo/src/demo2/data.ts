// Content for the drafts, shaped like Polymarket US's view models (apps/us):
// MarketCardVM, TopGame, TradeForm, HeroCard, the order book,
// PortfolioPositionVM, the deposit flow, settings, the market's info, chat,
// profile, live vote, search and premade combos. Only the fields the cards
// show; the samples come from apps/us's fixtures unless a comment says they're
// the demo's own. The lists run longer than a card shows at its own height:
// where a column has room, its last card shows more of them.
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

/** The order book's display rows, from the spread out: price and shares; depth and totals are summed on screen. The demo's own. */
export const book = {
  outcome: "NE Patriots · Yes",
  asks: [
    { price: 0.26, size: 610 },
    { price: 0.27, size: 2410 },
    { price: 0.28, size: 920 },
    { price: 0.29, size: 1840 },
    { price: 0.3, size: 4120 },
    { price: 0.31, size: 1350 },
    { price: 0.32, size: 2780 },
    { price: 0.33, size: 960 },
    { price: 0.34, size: 3320 },
    { price: 0.35, size: 1180 },
    { price: 0.36, size: 2050 },
    { price: 0.37, size: 740 },
  ],
  bids: [
    { price: 0.25, size: 1200 },
    { price: 0.24, size: 3050 },
    { price: 0.23, size: 780 },
    { price: 0.22, size: 1990 },
    { price: 0.21, size: 2640 },
    { price: 0.2, size: 5100 },
    { price: 0.19, size: 870 },
    { price: 0.18, size: 1460 },
    { price: 0.17, size: 3900 },
    { price: 0.16, size: 1020 },
    { price: 0.15, size: 2480 },
    { price: 0.14, size: 690 },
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

/** PortfolioPositionVM, the numbers before they're labels; positions on the board's own markets, the demo's own. */
export const positions = [
  { id: "nyg", marketTitle: "NY Giants vs IND Colts", sideLabel: "NY Giants", entry: 0.62, current: 0.69, contracts: 150 },
  { id: "nvda", marketTitle: "Jensen Huang Announced Out as NVIDIA CEO Again?", sideLabel: "Dec 31, 2027 · No", entry: 0.74, current: 0.71, contracts: 200 },
  { id: "ne", marketTitle: "Pro Football Playoff Qualifiers", sideLabel: "NE Patriots · Yes", entry: 0.21, current: 0.26, contracts: 400 },
  { id: "alaska", marketTitle: "Alaska Senate Election Winner", sideLabel: "Mary Peltola", entry: 0.88, current: 0.96, contracts: 120 },
  { id: "fed", marketTitle: "Fed Rate Cut in 2026?", sideLabel: "No", entry: 0.97, current: 0.98, contracts: 500 },
  { id: "spurs", marketTitle: "2027 NBA Champion", sideLabel: "San Antonio Spurs", entry: 0.18, current: 0.21, contracts: 300 },
  { id: "time", marketTitle: "TIME Person of the Year 2026", sideLabel: "Zohran Mamdani", entry: 0.4, current: 0.32, contracts: 100 },
];

/** Deposit: the presets, and the deposit flow's methods (their details are the demo's own). */
export const deposit = {
  presets: [10, 50, 100, 500],
  amount: 50,
  methods: [
    { id: "apple-pay", label: "Apple Pay", detail: "Instant" },
    { id: "card", label: "Debit card", detail: "Instant" },
    { id: "bank", label: "Bank account", detail: "1–3 business days · No fee" },
    { id: "paypal", label: "PayPal", detail: "Instant" },
    { id: "venmo", label: "Venmo", detail: "Instant" },
    { id: "wire", label: "Wire transfer", detail: "1 business day" },
    { id: "usdc", label: "USDC", detail: "On Base or Ethereum" },
  ],
  limit: "Daily limit $2,500",
};



/** The settings page's preference and privacy rows (Ketch's purposes; Essential is always on). */
export const settings = {
  themes: ["System", "Light", "Dark"],
  oddsFormat: { label: "Price", preview: "67¢" },
  purposes: [
    { name: "Essential Services", checked: true, alwaysActive: true },
    { name: "Data Analytics", checked: false, alwaysActive: false },
    { name: "Targeted Advertising", checked: false, alwaysActive: false },
  ],
};

/** The event page's info: its rules (the demo's own text), the timeline to payout and the FAQ (event-faq.tsx). */
export const marketInfo = {
  rules: [
    "This market resolves to \"Yes\" if the Federal Reserve lowers the target federal funds rate at any meeting before the end of December 31, 2026, ET. Otherwise it resolves to \"No\".",
    "A cut is any decrease in the upper bound of the target range announced in an FOMC statement. Emergency cuts between meetings count.",
    "The resolution source is the Federal Reserve's own announcements. If they're unclear, the market waits for the next statement before resolving.",
  ],
  steps: [
    { title: "Event start", description: "Trading is open", done: true },
    { title: "Market closes", description: "By end of Dec 31, 2026", done: false },
    { title: "Payout", description: "Usually within 25 min of market closing", done: false },
  ],
  faq: [
    { question: "How are prices determined?", answer: "Prices move with supply and demand as traders buy and sell outcome shares. A price of 60¢ implies the market estimates a 60% chance." },
    { question: "When does this market resolve?", answer: "The market resolves when the outcome is officially determined, per the resolution rules above. Winning shares redeem at $1." },
  ],
};

/**
 * The event chat's messages, oldest first: the poster, their rank, the
 * position they hold, and the text with its mentions. The last three are
 * chat-fixtures.ts's; the ones before them, the demo's own.
 */
export const chat = {
  messages: [
    { id: "m0a", user: "Rafa", rank: null, position: { label: "BRA", cost: "$85" }, segments: [{ kind: "text", text: "Kickoff in five, who's on Brazil?" }] },
    { id: "m0b", user: "Lena K", rank: "3", position: null, segments: [{ kind: "text", text: "Fading the favorite again tonight." }] },
    { id: "m0c", user: "Theo", rank: null, position: { label: "ARG", cost: "$40" }, segments: [{ kind: "mention", text: "@Lena" }, { kind: "text", text: " bold. Argentina's been sharp." }] },
    { id: "m0d", user: "June", rank: null, position: null, segments: [{ kind: "text", text: "Price hasn't moved since the lineups." }] },
    { id: "m1", user: "Maya Chen", rank: "500", position: { label: "ARG", cost: "$620" }, segments: [{ kind: "text", text: "Did that move before the whistle?" }] },
    { id: "m2", user: "Niko V", rank: null, position: { label: "GER", cost: "$1.4K" }, segments: [{ kind: "text", text: "Starting XI just dropped." }] },
    { id: "m3", user: "Devon", rank: null, position: null, segments: [{ kind: "mention", text: "@Ada" }, { kind: "text", text: " did you see that price jump?" }] },
  ],
  unseen: 3,
  placeholder: "Say something...",
} as const;

/** A trader's profile header and their last seven days (the profile playground's sample). */
export const profile = {
  displayName: "Jordan Miles",
  username: "ravensfan",
  joined: "May 2026",
  verified: true,
  bio: "Football Sundays, macro Mondays. Mostly NFL and Fed markets.",
  pnl: 2_481.2,
  volume: 48_200,
  followers: 1_240,
  following: 84,
  mutuals: { count: 12, previews: ["ana", "bo", "cam"] },
  week: { pnl: 210, trend: [0, 40, 25, 90, 140, 120, 210], bestDay: { date: "2026-11-08T17:00:00Z", pnl: 90 } },
};

/** A race with its live vote (the home feed's snapshot): the count so far and each candidate's votes, share and price. */
export const race = {
  title: "Alaska Senate Election Winner",
  rating: "Safe D",
  percentCounted: 70.15,
  totalVotes: 213_733,
  candidates: [
    { name: "Mary Peltola", party: "D", votes: 102_962, share: 48.17, price: 0.96 },
    { name: "Dan Sullivan", party: "R", votes: 102_325, share: 47.88, price: 0.07 },
  ],
};

/** Search: the browse chips and a query's results (bitcoin, resolved 15-minute markets; past the first four, the demo's own). */
export const search = {
  query: "bitcoin",
  chips: ["Politics", "NBA", "MLB", "ATP", "WTA", "NHL"],
  results: [
    { id: "r1", title: "BTC Up or Down 15m", meta: "Oct 11 · 9:00–9:15 PM", outcome: "Up" },
    { id: "r2", title: "BTC Up or Down 15m", meta: "Oct 11 · 8:45–9:00 PM", outcome: "Down" },
    { id: "r3", title: "BTC Up or Down 15m", meta: "Oct 11 · 8:30–8:45 PM", outcome: "Up" },
    { id: "r4", title: "BTC Up or Down 15m", meta: "Oct 11 · 8:15–8:30 PM", outcome: "Up" },
    { id: "r5", title: "BTC Up or Down Hourly", meta: "Oct 11 · 8 PM", outcome: "Down" },
    { id: "r6", title: "BTC Up or Down Daily", meta: "Oct 11", outcome: "Up" },
    { id: "r7", title: "Bitcoin above $120,000 on October 31?", meta: "Oct 31", outcome: "No" },
    { id: "r8", title: "Bitcoin Reserve Bill Signed in 2026?", meta: "Dec 31", outcome: "No" },
  ],
};

/** A premade combo (the NBA capture): its legs with their prices, and what a $10 stake pays. */
export const combo = {
  title: "Cavs Grind It Out",
  legs: [
    { title: "Cavaliers to win", price: 0.49 },
    { title: "Peyton Watson 15+ points", price: 0.43 },
    { title: "Evan Mobley 10+ rebounds", price: 0.46 },
    { title: "Under 238.5 total points", price: 0.53 },
  ],
  stake: 10,
  payout: 147.33,
};
