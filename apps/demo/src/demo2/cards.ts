import { createElement } from "react";
import { markets } from "./data";
import Activity from "./drafts/Activity";
import Deposit from "./drafts/Deposit";
import EventCard from "./drafts/EventCard";
import GameCard from "./drafts/GameCard";
import MarketCard from "./drafts/MarketCard";
import MatchupCard from "./drafts/MatchupCard";
import OrderBook from "./drafts/OrderBook";
import Positions from "./drafts/Positions";
import SignIn from "./drafts/SignIn";
import TradeTicket from "./drafts/TradeTicket";
import type { CardSpec } from "./types";

/** The board in reading order: all of it at every width. */
export const CARDS: readonly CardSpec[] = [
  { id: "event", label: "Event with chart", origin: "print", span: 2, rows: 1, element: createElement(EventCard) },
  { id: "game", label: "Game", origin: "print", span: 1, rows: 1, element: createElement(GameCard) },
  { id: "matchup", label: "Featured game", origin: "print", span: 1, rows: 1, element: createElement(MatchupCard) },
  { id: "ticket", label: "Trade ticket", origin: "print", span: 1, rows: 2, element: createElement(TradeTicket) },
  { id: "positions", label: "Positions", origin: "proposal", span: 2, rows: 1, element: createElement(Positions) },
  { id: "signin", label: "Sign in", origin: "print", span: 1, rows: 1, element: createElement(SignIn) },
  { id: "book", label: "Order book", origin: "proposal", span: 1, rows: 1, element: createElement(OrderBook) },
  { id: "deposit", label: "Deposit", origin: "proposal", span: 1, rows: 1, element: createElement(Deposit) },
  { id: "activity", label: "Activity", origin: "proposal", span: 1, rows: 1, element: createElement(Activity) },
];

/** Feed cards, in order, for where a row would end short: the feed's binary markets, as many as it takes. */
export const FILLERS: readonly CardSpec[] = markets.map((market) => ({
  id: `market-${market.id}`,
  label: "Market",
  origin: "filler",
  span: 1,
  rows: 1,
  element: createElement(MarketCard, { market }),
}));
