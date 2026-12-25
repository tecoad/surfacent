// Content for the cards, shaped like Polymarket US's view models (apps/us):
// MarketCardVM, TopGame, TradeForm, HeroCard, the order book,
// PortfolioPositionVM, the deposit flow, settings, the market's info, chat,
// profile, live vote, search and premade combos. Only the fields the cards
// show; the samples come from apps/us's fixtures unless a comment says they're
// the demo's own. The lists run longer than a card shows at its own height:
// where a column has room, its last card shows more of them.
// Prices are 0–1 as there, and formatted on screen like formatOddsParts.

/** A team, with the surfacent hue nearest its color (the Giants' navy is indigo's, the Colts' royal blue blue's) and its helmet facing each way (saved from Polymarket US under generic names): `left` for the left of a matchup, facing right. */
type Team = { name: string; abbreviation: string; record: string; hue: string; logo: { left: string; right: string } };

/** One side of a game, `outcomes` of MarketCardVM. */
type Outcome = { label: string; price: number | null; team: Team };

type Game = {
  title: string;
  startTime: string;
  contextLabel: string;
  displayMarketCount: number;
  volume: number;
  outcomes: [Outcome, Outcome];
};

const giants: Team = { name: "NY Giants", abbreviation: "NYG", record: "6-3-1", hue: "indigo", logo: { left: "/images/team-1-left.png", right: "/images/team-1-right.png" } };
const colts: Team = { name: "IND Colts", abbreviation: "IND", record: "3-8", hue: "blue", logo: { left: "/images/team-2-left.png", right: "/images/team-2-right.png" } };

export const game: Game = {
  title: "NY Giants vs IND Colts",
  startTime: "2026-11-29T20:00:00Z",
  contextLabel: "NFL",
  displayMarketCount: 647,
  volume: 1_240_000,
  outcomes: [
    { label: "NY Giants", price: 0.69, team: giants },
    { label: "IND Colts", price: 0.315, team: colts },
  ],
};

/** TradeForm for a limit order, with the book's best prices. */
export const ticket = {
  market: { title: "Pro Football Playoff Qualifiers", outcome: "NE Patriots", logo: "/images/team-3-left.png" },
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
  breadcrumb: ["Finance", "Tech"],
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
  /** The provider used last time, which says so. */
  lastUsed: "google",
  legal: {
    text: "By continuing, you agree to Polymarket's legal terms.",
    link: "Review them here.",
    documents: ["Terms of Service", "Privacy Policy", "US Rulebook", "Clearing Rulebook", "Participant Agreement", "Risk Disclosure"],
  },
};

/** What the positions can be sorted by. */
export const positionSorts = [
  { value: "recent", label: "Most recent" },
  { value: "return", label: "Largest return" },
];

/** PortfolioPositionVM, the numbers before they're labels; positions on the board's own markets, the demo's own. */
export const positions = [
  { id: "nyg", market: "NY Giants vs IND Colts", choice: "NY Giants", side: "Yes", image: "/images/team-1-left.png", entry: 0.62, current: 0.69, contracts: 150 },
  { id: "nvda", market: "Jensen Huang Announced Out as NVIDIA CEO Again?", choice: "By Dec 31, 2027", side: "No", image: "/images/event-1.png", entry: 0.74, current: 0.71, contracts: 200 },
  { id: "ne", market: "Pro Football Playoff Qualifiers", choice: "NE Patriots", side: "Yes", image: "/images/team-3-left.png", entry: 0.21, current: 0.26, contracts: 400 },
  { id: "alaska", market: "Alaska Senate Election Winner", choice: "M. Peltola", side: "Yes", image: "/images/candidate-1.png", hue: "blue", entry: 0.88, current: 0.96, contracts: 120 },
  { id: "fed", market: "Fed Rate Cut in 2026?", choice: "Fed Rate Cut", side: "No", entry: 0.97, current: 0.98, contracts: 500 },
  { id: "spurs", market: "2027 NBA Champion", choice: "San Antonio Spurs", side: "Yes", entry: 0.18, current: 0.21, contracts: 300 },
  { id: "time", market: "TIME Person of the Year 2026", choice: "Zohran Mamdani", side: "Yes", entry: 0.4, current: 0.32, contracts: 100 },
];

/** Deposit: the presets, and the deposit flow's methods (their details are the demo's own). */
export const deposit = {
  amount: 50,
  /** What each preset adds to the amount. */
  presets: [10, 50, 100, 500],
  limit: "$2,500 limit",
  /** The saved methods, as Polymarket names them; Apple Pay says nothing more. */
  methods: [
    { id: "apple-pay", label: "Apple Pay" },
    { id: "card", label: "Visa ····4242", detail: "Debit card" },
    { id: "bank", label: "Chase ····1234", detail: "Checking" },
    { id: "wire", label: "Wire transfer", detail: "No limit" },
    { id: "usdc", label: "Stablecoins", detail: "Ethereum & Solana" },
  ],
  method: "card",
};



/** The settings page's preference and privacy rows (Ketch's purposes; Essential is always on). */
export const settings = {
  themes: ["System", "Light", "Dark"],
  /** The odds formats, each with how a 67% market reads in it. */
  oddsFormats: [
    { value: "percent", label: "Percent", detail: "67%" },
    { value: "price", label: "Price", detail: "67¢" },
    { value: "decimal", label: "Decimal", detail: "1.493" },
  ],
  /** Your privacy choices: the essential services stay on. */
  purposes: [
    { name: "Data Analytics", checked: true, alwaysActive: false },
    { name: "Targeted Advertising", checked: false, alwaysActive: false },
    { name: "Essential Services", checked: true, alwaysActive: true },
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
/**
 * The event's chat: how many are in it and its latest messages. A poster who
 * holds a position wears it as a pill in their team's hue (solid from $1,000);
 * a ranked one (their position's cost) wears a ring.
 */
export const chat = {
  chatting: 38_636,
  messages: [
    { id: "m0a", user: "Rafa", ranked: false, traded: false, position: { label: "BRA", cost: 85, hue: "green" }, segments: [{ kind: "text", text: "Kickoff in five, who's on Brazil?" }] },
    { id: "m0b", user: "Lena K", ranked: true, traded: false, position: null, segments: [{ kind: "text", text: "Fading the favorite again tonight." }] },
    { id: "m0c", user: "Theo", ranked: false, traded: false, position: { label: "ARG", cost: 40, hue: "cyan" }, segments: [{ kind: "mention", text: "@Lena" }, { kind: "text", text: " bold. Argentina's been sharp." }] },
    { id: "m0d", user: "June", ranked: false, traded: false, position: null, segments: [{ kind: "text", text: "Price hasn't moved since the lineups." }] },
    { id: "m1", user: "Maya Chen", ranked: true, traded: false, position: { label: "ARG", cost: 620, hue: "cyan" }, segments: [{ kind: "text", text: "Did that move before the whistle?" }] },
    { id: "m2", user: "Niko V", ranked: true, traded: true, position: { label: "GER", cost: 1_400, hue: "amber" }, segments: [{ kind: "text", text: "Starting XI just dropped." }] },
    { id: "m3", user: "Devon", ranked: false, traded: false, position: null, segments: [{ kind: "mention", text: "@Ada" }, { kind: "text", text: " did you see that price jump?" }] },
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

/** A race with its live vote (the home feed's snapshot): the count so far and each candidate's portrait (cut out of its background, which their party's hue fills), votes, share and price. */
export const race = {
  title: "Alaska Senate Election Winner",
  rating: "Safe D",
  percentCounted: 70.15,
  totalVotes: 213_733,
  candidates: [
    { name: "Mary Peltola", party: "D", photo: "/images/candidate-1.png", votes: 102_962, share: 48.17, price: 0.96 },
    { name: "Dan Sullivan", party: "R", photo: "/images/candidate-2.png", votes: 102_325, share: 47.88, price: 0.07 },
  ],
};

/**
 * Search: the browse capsules (Polymarket's categories) and a query's results
 * as polymarket.us lists them for bitcoin: the live ones with their clock,
 * the rest with when they close, then the ended ones. Each has the market's
 * art: bitcoin's ₿, cut out of its orange so the tile's hue shows through.
 */
export const search = {
  query: "bitcoin",
  chips: ["Politics", "Crypto", "Sports", "Culture", "Tech", "Weather", "Econ"],
  image: "/images/crypto-1.png",
  topic: "Bitcoin",
  results: [
    { id: "r1", title: "BTC Up or Down 1h", when: "Sun, Nov 29", live: "12:45" },
    { id: "r2", title: "BTC Up or Down 5m", when: "Sun, Nov 29", live: "2:45" },
    { id: "r3", title: "Bitcoin price at the end of 2026?", when: "Fri, Jan 1" },
    { id: "r4", title: "How low will Bitcoin get this year?", when: "Fri, Jan 1" },
    { id: "r5", title: "BTC Price at 7:00PM ET on Sun, Nov 29", when: "Sun, Nov 29" },
    { id: "r6", title: "BTC Price at 5:00PM ET on Fri, Dec 4", when: "Fri, Dec 4" },
  ],
  ended: [
    { id: "e1", title: "BTC Up or Down 15m", when: "Sun, Nov 29" },
    { id: "e2", title: "Bitcoin above $120,000 on October 31?", when: "Sat, Oct 31" },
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
  traders: 1_204,
  volume: 58_300,
};
