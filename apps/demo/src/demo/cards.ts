import { createElement } from "react";
import Chat from "./cards/Chat";
import Combo from "./cards/Combo";
import Deposit from "./cards/Deposit";
import EventCard from "./cards/EventCard";
import GameCard from "./cards/GameCard";
import LiveVote from "./cards/LiveVote";
import MarketInfo from "./cards/MarketInfo";
import MatchupCard from "./cards/MatchupCard";
import Materials from "./cards/Materials";
import OrderBook from "./cards/OrderBook";
import Positions from "./cards/Positions";
import Profile from "./cards/Profile";
import Search from "./cards/Search";
import Settings from "./cards/Settings";
import SignIn from "./cards/SignIn";
import TradeTicket from "./cards/TradeTicket";
import type { CardSpec } from "./types";

/**
 * The board, a card of each kind, in order. The ones that grow come last: the
 * columns end in them, as many as there are columns.
 */
export const CARDS: readonly CardSpec[] = [
  { id: "event", label: "Event with chart", origin: "print", span: 2, grows: true, element: createElement(EventCard) },
  { id: "materials", label: "Materials", origin: "proposal", span: 1, element: createElement(Materials) },
  { id: "game", label: "Game", origin: "print", span: 1, element: createElement(GameCard) },
  { id: "matchup", label: "Featured game", origin: "print", span: 1, element: createElement(MatchupCard) },
  { id: "ticket", label: "Trade ticket", origin: "print", span: 1, element: createElement(TradeTicket) },
  { id: "positions", label: "Positions", origin: "proposal", span: 2, grows: true, element: createElement(Positions) },
  { id: "signin", label: "Sign in", origin: "print", span: 1, element: createElement(SignIn) },
  { id: "race", label: "Live vote", origin: "proposal", span: 1, element: createElement(LiveVote) },
  { id: "combo", label: "Premade combo", origin: "proposal", span: 1, element: createElement(Combo) },
  { id: "settings", label: "Settings", origin: "proposal", span: 1, element: createElement(Settings) },
  { id: "deposit", label: "Deposit", origin: "proposal", span: 1, grows: true, element: createElement(Deposit) },
  { id: "profile", label: "Profile", origin: "proposal", span: 1, grows: true, element: createElement(Profile) },
  { id: "info", label: "Market info", origin: "proposal", span: 1, grows: true, element: createElement(MarketInfo) },
  { id: "search", label: "Search", origin: "proposal", span: 1, grows: true, element: createElement(Search) },
  { id: "book", label: "Order book", origin: "proposal", span: 1, grows: true, element: createElement(OrderBook) },
  { id: "chat", label: "Chat", origin: "proposal", span: 1, grows: true, element: createElement(Chat) },
];
