import { freeTowerSlot, pendingPerks } from '../sim/commands';
import { type Brain, count, freeSlot } from './brain';

export type Script = 'rush' | 'turtle' | 'greed' | `mono:${string}`;

/** Simple one-idea opponents used by the simulator to probe the balance. */
export function scriptedBrain(script: Script): Brain {
  return {
    interval: 1,
    think(data, game, side, issue) {
      const s = game.sides[side];
      const faction = data.factions[s.faction];
      const byCost = Object.keys(faction.spawners).sort((a, b) => faction.spawners[a].gold - faction.spawners[b].gold);
      s.towers.forEach((t, plot) => {
        const options = t && pendingPerks(data, game, t);
        if (options) issue({ type: 'perk', group: 'tower', plot, perk: options[0] });
      });
      s.plots.forEach((b, plot) => {
        const options = b && pendingPerks(data, game, b);
        if (options) issue({ type: 'perk', plot, perk: options[0] });
      });
      const plot = freeSlot(s.plots);
      const build = (building: string) => plot >= 0 && issue({ type: 'build', plot, building });
      const mine = (max: number) => count(s.mines) < max && issue({ type: 'mine', slot: freeSlot(s.mines) });
      const research = () => {
        for (const [plot, b] of s.plots.entries()) {
          if (b?.kind !== 'spawner') continue;
          for (const track of faction.research.units[faction.spawners[b.type].unit] ?? []) if (issue({ type: 'research', plot, track })) return;
        }
      };

      if (script === 'rush') {
        issue({ type: 'stance', stance: 'charge' });
        if (!build(byCost[plot % 2])) research();
      } else if (script === 'turtle') {
        issue({ type: 'stance', stance: game.time < 600 ? 'hold' : 'advance' });
        mine(2);
        const towers = Object.keys(faction.towers);
        if (count(s.plots) >= 3 && freeTowerSlot(game, s) >= 0) {
          issue({ type: 'tower', slot: freeTowerSlot(game, s), tower: towers[count(s.towers) % towers.length] });
        } else if (!build(plot % 2 ? byCost[2] : byCost[0])) research();
      } else if (script === 'greed') {
        if (count(s.mines) < 4 && count(s.plots) >= 2) mine(4);
        else if (!build(byCost[plot % 4])) research();
      } else {
        const id = script.slice(5);
        const def = faction.spawners[id];
        if (def.crystals && !s.plots.some((b) => b?.kind === 'lodge')) build('lodge');
        else if (count(s.mines) < 3 && count(s.plots) >= 2) mine(3);
        else if (!build(id)) research();
      }
    },
  };
}
