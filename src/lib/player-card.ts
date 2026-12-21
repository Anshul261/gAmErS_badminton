import { playerDashboard, seasonPerformance, type PlayerDashboard, type Rival, type Title } from "./player-stats";
import type { StatGame } from "./types";

export type CardType = "Clutch" | "Power" | "Stamina" | "Speed" | "Flow" | "Wall" | "Normal";
export type CardMove = { type: CardType; name: string; value: string; line: string };
export type PlayerCard = {
  playerId: string;
  score: number;
  rank: number;
  of: number;
  played: number;
  wins: number;
  losses: number;
  type: CardType;
  moves: CardMove[];
  weakness: Rival | null;
  partner: Rival | null;
  title: Title;
};
export type LockedCard = { playerId: string; played: number };

const rate = (wins: number, losses: number) => wins + losses ? wins / (wins + losses) : 0;

/** Every move a player could have, with a raw strength. Strengths are compared across the crew below. */
function candidates(stats: PlayerDashboard): (CardMove & { strength: number })[] {
  const list: (CardMove & { strength: number })[] = [];
  const deucePlayed = stats.deuce.wins + stats.deuce.losses;
  if (stats.deuce.wins >= 2) list.push({ type: "Clutch", name: "Ice Veins", value: `${stats.deuce.wins}–${stats.deuce.losses}`, line: "Games that went to deuce, won–lost", strength: rate(stats.deuce.wins, stats.deuce.losses) * Math.min(1, deucePlayed / 4) });
  if (stats.demolitions >= 2) list.push({ type: "Power", name: "Landslide", value: `${stats.demolitions}`, line: "Games won by a big margin", strength: stats.demolitions / Math.max(1, stats.wins) });
  const busiest = stats.busiestDay ? stats.busiestDay.wins + stats.busiestDay.losses : 0;
  if (busiest >= 6) list.push({ type: "Stamina", name: "Iron Lungs", value: `${busiest}`, line: "Most games played in one day", strength: busiest });
  const openers = stats.openers.wins + stats.openers.losses;
  if (openers >= 3 && stats.openers.wins >= 2) list.push({ type: "Speed", name: "Quick Start", value: `${stats.openers.wins}–${stats.openers.losses}`, line: "First game of the day, won–lost", strength: rate(stats.openers.wins, stats.openers.losses) * Math.min(1, openers / 5) });
  if (stats.bestWinStreak >= 3) list.push({ type: "Flow", name: "Hot Streak", value: `${stats.bestWinStreak}`, line: "Most wins in a row", strength: stats.bestWinStreak });
  if (stats.losses >= 3 && stats.avgLossMargin <= 4) list.push({ type: "Wall", name: "Never Easy", value: stats.avgLossMargin.toFixed(1), line: "Points they lose by, on average", strength: 1 - stats.avgLossMargin / 6 });
  return list;
}

/** Cards for players with enough games in these games; everyone else is locked with their count. */
export function playerCards(games: StatGame[]): { cards: PlayerCard[]; locked: LockedCard[] } {
  const ranked = seasonPerformance(games);
  const settled = ranked.filter((player) => !player.provisional);
  const all = settled.map((player) => {
    const stats = playerDashboard(player.player_id, games);
    return { player, stats, moves: candidates(stats) };
  });
  // A move's strength is how it ranks against everyone else with that move (0 = lowest, 1 = highest),
  // so a card shows what makes this player stand out, not what every regular racks up.
  const field = new Map<string, number[]>();
  for (const { moves } of all) for (const move of moves) field.set(move.name, [...(field.get(move.name) ?? []), move.strength]);
  const standing = (move: CardMove & { strength: number }) => {
    const others = field.get(move.name)!;
    if (others.length < 2) return 0.5;
    const below = others.filter((value) => value < move.strength).length;
    const tied = others.filter((value) => value === move.strength).length - 1;
    return (below + tied / 2) / (others.length - 1);
  };
  const cards = all.map(({ player, stats, moves: raw }, index): PlayerCard => {
    const picks = raw.map((move) => ({ ...move, strength: standing(move) })).sort((a, b) => b.strength - a.strength);
    const moves: CardMove[] = picks.slice(0, 2).map(({ type, name, value, line }) => ({ type, name, value, line }));
    if (moves.length < 2) moves.push({ type: "Normal", name: "Rally", value: `${Math.round(rate(stats.wins, stats.losses) * 100)}%`, line: "Share of games won" });
    return {
      playerId: player.player_id,
      score: player.score,
      rank: index + 1,
      of: settled.length,
      played: player.played,
      wins: player.wins,
      losses: player.losses,
      type: picks[0]?.type ?? "Normal",
      moves,
      weakness: stats.lostMost[0] ?? null,
      partner: stats.teammates[0] ?? null,
      title: stats.title,
    };
  });
  const locked = ranked.filter((player) => player.provisional).map((player) => ({ playerId: player.player_id, played: player.played }));
  return { cards, locked };
}
