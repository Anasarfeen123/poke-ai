import { Dex, Teams } from '@pkmn/sim';
import { TeamGenerators } from '@pkmn/randoms';

Teams.setGeneratorFactory(TeamGenerators);

const mon = (species, item, ability, nature, evs, moves) => ({
  name: species, species, item, ability, nature, moves, level: 100, gender: '',
  evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...evs },
  ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
});

/** Red's team, after the one waiting at the top of Mt. Silver. */
const red = () => [
  mon('Pikachu', 'Light Ball', 'Static', 'Naive', { atk: 252, spa: 4, spe: 252 }, ['Volt Tackle', 'Thunderbolt', 'Iron Tail', 'Quick Attack']),
  mon('Espeon', 'Light Clay', 'Magic Bounce', 'Timid', { hp: 252, spa: 4, spe: 252 }, ['Psychic', 'Shadow Ball', 'Reflect', 'Calm Mind']),
  mon('Snorlax', 'Leftovers', 'Thick Fat', 'Careful', { hp: 252, atk: 4, spd: 252 }, ['Body Slam', 'Crunch', 'Earthquake', 'Rest']),
  mon('Venusaur', 'Black Sludge', 'Overgrow', 'Timid', { hp: 252, spa: 4, spe: 252 }, ['Giga Drain', 'Sludge Bomb', 'Leech Seed', 'Growth']),
  mon('Charizard', 'Heavy-Duty Boots', 'Blaze', 'Naive', { atk: 4, spa: 252, spe: 252 }, ['Flamethrower', 'Air Slash', 'Dragon Pulse', 'Earthquake']),
  mon('Blastoise', 'White Herb', 'Torrent', 'Modest', { def: 4, spa: 252, spe: 252 }, ['Hydro Pump', 'Ice Beam', 'Flash Cannon', 'Shell Smash']),
];

/** Blue's team, after the Champion's room. */
const blue = () => [
  mon('Pidgeot', 'Heavy-Duty Boots', 'Keen Eye', 'Timid', { def: 4, spa: 252, spe: 252 }, ['Hurricane', 'Heat Wave', 'Roost', 'Defog']),
  mon('Alakazam', 'Focus Sash', 'Magic Guard', 'Timid', { def: 4, spa: 252, spe: 252 }, ['Psychic', 'Focus Blast', 'Shadow Ball', 'Nasty Plot']),
  mon('Rhydon', 'Eviolite', 'Lightning Rod', 'Adamant', { hp: 252, atk: 252, spd: 4 }, ['Earthquake', 'Stone Edge', 'Megahorn', 'Stealth Rock']),
  mon('Exeggutor', 'Sitrus Berry', 'Chlorophyll', 'Modest', { hp: 252, spa: 252, spd: 4 }, ['Psychic', 'Giga Drain', 'Leech Seed', 'Sunny Day']),
  mon('Gyarados', 'Heavy-Duty Boots', 'Intimidate', 'Jolly', { atk: 252, spd: 4, spe: 252 }, ['Waterfall', 'Crunch', 'Earthquake', 'Dragon Dance']),
  mon('Arcanine', 'Heavy-Duty Boots', 'Intimidate', 'Jolly', { atk: 252, spd: 4, spe: 252 }, ['Flare Blitz', 'Extreme Speed', 'Close Combat', 'Morning Sun']),
];

const random = () => Teams.generate('gen9randombattle');

/** kind: 'classic' (Red's and Blue's own teams) or 'random'. */
export function makeTeams(kind) {
  return kind === 'random' ? { p1: random(), p2: random() } : { p1: red(), p2: blue() };
}

/** What the setup screen shows for each Pokémon. */
export function describeTeam(team) {
  return team.map((p) => {
    const s = Dex.species.get(p.species);
    return {
      species: s.name, sprite: s.spriteid, animated: s.gen <= 5 && !s.forme, types: s.types, level: p.level || 100,
      moves: p.moves.map((m) => Dex.moves.get(m).name), item: Dex.items.get(p.item).name || '',
    };
  });
}
