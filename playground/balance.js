// The parameters of the balance: how hard the game is, for each level of difficulty and in each biome. The game and the test suites read them here and nowhere else.
// Written by the balancing suite (tools/balance). Don't change a number here by hand: it would be gone after the next decision. Fix it in tools/balance/targets.json instead. Why each one is what it is stands in spec/balance.md.
const Balance = {
  // the same in every biome and on every level, because it is part of how a fight works
  all: {
    force: 2 // how many times as hard a blow counts between two creatures of 1 g as between two of 1 kg, and in between by their weight. The same for both sides, so it changes how long a battle takes and hardly who wins
  },
  // the same in every biome, with a value for each level of difficulty
  levels: {
    damage: { creative: 0.85, easy: 0.95, normal: 0.95, hard: 1 }, // how hard animals hit in a fight
    needs: { creative: 0, easy: 0.6, normal: 1, hard: 1.7 }, // how fast hunger and thirst come. At 0 only another creature can kill
    hunters: { creative: 0.6, easy: 0.6, normal: 1, hard: 1.5 }, // how fast hunters notice a creature
    cost: { creative: 0, easy: 0.81, normal: 1, hard: 1.1 }, // what growing a creature costs. At 0 it is free
    back: { creative: 80, easy: 100, normal: 80, hard: 80 }, // how many percent of that Mother gets back when she absorbs it
    prey: { creative: 40, easy: 40, normal: 40, hard: 40 }, // how many percent of what it would cost to grow a killed animal is worth to Mother
    belly: { creative: 2, easy: 1.5, normal: 1, hard: 1 }, // how much food for Mother fits into a creature
    regrow: { creative: 1, easy: 1, normal: 1, hard: 1 }, // how long food takes to grow back
    redo: { creative: 100, easy: 67, normal: 0, hard: 0 }, // how many percent of the embryos that bring nothing useful are bred again before the player sees them (litter.js)
    again: { creative: 200, easy: 200, normal: 200, hard: 200 } // seconds until another animal lives where one was killed
  },
  // of one biome, the same on every level
  biomes: {
    forest: {
      dry: 18.7, // seconds in full sun until a creature that dries out like the worm is dry
      slow: 420, // the same in the shade
      starve: 400, // seconds until a full creature that keeps moving has starved
      store: 12, // biomass that Mother has at the start
      circle: 8.5, // cells that her roots reach, where no hunter comes
      hunters: { frog: { sees: 7.5, leaps: 5.6 } }, // how many cells away it sees what moves, and how far it leaps
      foods: { berry: { energy: 0.5, water: 0.35, back: 100, home: 300 }, mushroom: { back: 160, home: 520, load: [0.35, 0.1, 0.15, 0.4] } }, // load: how much protein, fat, minerals and fiber a piece brings to Mother, together 1 biomass. energy and water: what one gives to whoever eats it, as a part of all that fits in. back: seconds until it has grown again, home: the same within Mother's circle
      passes: 1, // how many times as often as today its animals should pass on their traits. The game doesn't read this: it is for whoever writes their genes, and is 1 again when that is done
      many: { caterpillar: 4, snail: 3, frog: 2, berry: 11, mushroom: 11 } // how many of each there are. Where they are is up to the design of the biome
    },
    brook: {
      dry: 30, // these mean the same as in the forest. The air by the water is damp, so a creature lasts longer in the sun here
      slow: 600,
      starve: 400,
      store: 6, // biomass that Mother has once she has been planted
      circle: 8,
      plant: 9, // biomass that a creature has to bring to become a Mother, counted as when one absorbs it
      hunters: { heron: { sees: 8.5, strikes: 5, slow: 3 }, crayfish: { sees: 5.5, leaps: 2.6, high: 0.12 }, grasshopper: { sees: 4.5, rests: 7 } }, // slow: seconds until it is sure of what it sees. high: how high it leaps, 1 is like the frog. rests: seconds until it can leap away again
      foods: { cloudberry: { energy: 0.5, water: 0.35, back: 110, home: 300 }, nut: { back: 160, home: 420, load: [0.35, 0.15, 0.15, 0.35] } },
      passes: 1,
      many: { grub: 3, grasshopper: 3, crayfish: 2, heron: 1, cloudberry: 10, nut: 12 }
    }
  }
};
if (typeof module !== 'undefined') module.exports = Balance;
