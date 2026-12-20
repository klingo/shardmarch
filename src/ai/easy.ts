import type { GameData } from '../data/types';
import { freeTowerSlot, pendingPerks } from '../sim/commands';
import { allegiance, isFoe } from '../sim/invasion';
import { random } from '../sim/rng';
import { type Brain, freeSlot } from './brain';

/** Follows a fixed build order and pays little attention to the opponent. */
export function easyBrain(data: GameData, seed: number): Brain {
  const cfg = data.ai.easy;
  const rng = { rng: seed };
  let next = 0;
  return {
    interval: cfg.interval,
    think(data, game, side, issue) {
      const s = game.sides[side];
      const faction = data.factions[s.faction];
      const spawners = Object.keys(faction.spawners).sort((a, b) => faction.spawners[a].gold - faction.spawners[b].gold);

      s.plots.forEach((b, plot) => {
        const options = b && pendingPerks(data, game, b);
        if (options) issue({ type: 'perk', plot, perk: options[Math.floor(random(rng) * options.length)] });
      });

      s.towers.forEach((t, plot) => {
        const options = t && pendingPerks(data, game, t);
        if (options) issue({ type: 'perk', group: 'tower', plot, perk: options[Math.floor(random(rng) * options.length)] });
      });

      const step = cfg.order[next % cfg.order.length];
      const plot = freeSlot(s.plots);
      let done: boolean;
      if (step === 'mine') done = freeSlot(s.mines) < 0 || issue({ type: 'mine', slot: freeSlot(s.mines) });
      else if (step === 'tower') done = freeTowerSlot(game, s) < 0 || issue({ type: 'tower', slot: freeTowerSlot(game, s), tower: Object.keys(faction.towers)[0] });
      else if (step === 'lodge') done = plot < 0 || issue({ type: 'build', plot, building: 'lodge' });
      else done = plot < 0 || issue({ type: 'build', plot, building: spawners[Number(step.slice(1)) % spawners.length] });
      if (done) next++;

      if (random(rng) < cfg.researchChance) {
        const plot = Math.floor(random(rng) * s.plots.length);
        const b = s.plots[plot];
        if (b?.kind === 'spawner') {
          const tracks = faction.research.units[faction.spawners[b.type].unit];
          issue({ type: 'research', plot, track: tracks[Math.floor(random(rng) * tracks.length)] });
        }
      }

      const enemies = game.units.filter((u) => isFoe(side, allegiance(u)));
      if (enemies.length && random(rng) < cfg.powerChance) {
        const target = enemies[Math.floor(random(rng) * enemies.length)];
        const power = Object.keys(faction.powers).find((p) => s.meter >= faction.powers[p].cost && faction.powers[p].kind !== 'healRain');
        if (power) issue({ type: 'power', power, x: target.x, y: target.y });
      }
    },
  };
}
