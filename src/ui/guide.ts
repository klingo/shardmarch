/** Picture-based explanations: unit cards and the counter guide. */
import type { FactionDef, GameData } from '../data/types';
import { unitSprite } from '../render/sprites';
import { unitCounters } from '../sim/duel';
import { icon } from './icons';

const pictures = new Map<string, string>();

function portrait(faction: FactionDef, id: string, title = true): string {
  const unit = faction.units[id];
  const key = `${faction.id}|${unit.sprite}`;
  let src = pictures.get(key);
  if (!src) pictures.set(key, (src = unitSprite(unit.sprite, faction.teamColors.left, false).frames[0].toDataURL()));
  return `<img class="portrait" src="${src}" alt="${unit.name}"${title ? ` title="${unit.name}"` : ''} />`;
}

const group = (faction: FactionDef, ids: string[]) => ids.map((id) => portrait(faction, id)).join('') || '<i>—</i>';

function types(faction: FactionDef, id: string): string {
  const u = faction.units[id];
  const attack = u.attack ? `${icon(u.attackType)}<span>${u.attackType}</span>` : `${icon('heal')}<span>healer</span>`;
  return `${attack} ${icon(u.armorType)}<span>${u.armorType}</span>`;
}

function counterRows(data: GameData, faction: FactionDef, id: string): string {
  const counters = unitCounters(data, faction.id)[id];
  if (!counters) return '<div class="versus">Support: keep it behind your fighters.</div>';
  return (
    `<div class="versus good"><b>Beats</b>${group(faction, counters.beats)}</div>` +
    `<div class="versus bad"><b>Loses to</b>${group(faction, counters.losesTo)}</div>`
  );
}

/** Tooltip for a unit, or for the building that trains it. */
export function unitCard(data: GameData, faction: FactionDef, id: string, title: string): string {
  const u = faction.units[id];
  const traits = [
    u.flying && 'flying',
    u.canHitAir && 'hits air',
    u.abilities?.heal && 'heals',
    u.abilities?.splash && 'splash',
    u.abilities?.leap && 'leaps',
    u.abilities?.siege && 'siege',
  ].filter(Boolean);
  return (
    `<div class="card-head">${portrait(faction, id, false)}<div><b>${title}</b><div class="types">${types(faction, id)}</div></div></div>` +
    `<div class="stats">${icon('hp')}${u.hp} ${u.attack ? `${icon('attack')}${u.attack}` : `${icon('heal')}${u.abilities?.heal?.amount}`} ${icon('range')}${u.range} ${icon('speed')}${u.speed}</div>` +
    (traits.length ? `<div class="traits">${traits.join(' · ')}</div>` : '') +
    counterRows(data, faction, id)
  );
}

export function guide(data: GameData, faction: FactionDef): string {
  const { attackTypes, armorTypes, multipliers } = data.matchups;
  const head = armorTypes.map((a) => `<th>${icon(a)}<br>${a}</th>`).join('');
  const rows = attackTypes
    .map((attack) => {
      const cells = armorTypes.map((armor) => {
        const m = multipliers[attack][armor];
        return `<td class="${m > 1 ? 'good' : m < 1 ? 'bad' : ''}">${m === 1 ? '·' : `×${m}`}</td>`;
      });
      return `<tr><th>${icon(attack)} ${attack}</th>${cells.join('')}</tr>`;
    })
    .join('');
  const units = Object.keys(faction.units)
    .filter((id) => id !== faction.lodge.unit)
    .map(
      (id) =>
        `<div class="unit">${portrait(faction, id)}<div><b>${faction.units[id].name}</b> ${icon(faction.units[id].attack ? faction.units[id].attackType : 'heal')}${icon(faction.units[id].armorType)}${counterRows(data, faction, id)}</div></div>`,
    )
    .join('');
  return (
    `<h2>What beats what</h2>` +
    `<h4>Units, tested in fights between equally valuable groups</h4><div class="units">${units}</div>` +
    `<h4>Damage: attack (rows) against armor (columns)</h4><table class="matrix"><tr><th></th>${head}</tr>${rows}</table>`
  );
}
