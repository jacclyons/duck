/** Where something is worn. There is room for one thing in each place. */
export type Slot = "hat" | "face" | "neck" | "back" | "paint" | "trail" | "burst";
/** What a duck wears, as item ids. 0 is nothing. The match holds the same seven numbers for each player. */
export type Look = Record<Slot, number>;
export interface Item { id: number; slot: Slot; name: string; price: number }

/** The parts of the shop, in order. */
export const SLOTS: readonly (readonly [Slot, string])[] = [["hat", "Hats"], ["face", "Faces"], ["neck", "Necks"], ["back", "Backs"], ["paint", "Paint"], ["trail", "Trails"], ["burst", "Knockouts"]];
export const BARE: Readonly<Look> = { hat: 0, face: 0, neck: 0, back: 0, paint: 0, trail: 0, burst: 0 };

const shelf = (slot: Slot, ...list: [id: number, name: string, price: number][]): Item[] => list.map(([id, name, price]) => ({ id, slot, name, price }));
/** Everything for sale. Browsers remember what was bought by its id, so an id never changes and is never used again. */
export const ITEMS: readonly Item[] = [
    ...shelf("hat", [1, "Party Hat", 200], [2, "Traffic Cone", 250], [3, "Bobble Hat", 300], [4, "Ball Cap", 350], [5, "Chef's Hat", 500], [6, "Cowboy Hat", 750], [7, "Propeller Cap", 900], [8, "Pirate Hat", 1200], [9, "Viking Helmet", 1500], [10, "Top Hat", 1800], [11, "Wizard Hat", 2500], [12, "Baby Duck", 3500], [13, "Halo", 5000], [14, "Crown", 10000]),
    ...shelf("face", [20, "Round Glasses", 200], [21, "Mustache", 300], [22, "Eye Patch", 350], [23, "Sunglasses", 400], [24, "3D Glasses", 450], [25, "Star Shades", 800], [26, "Monocle", 900], [27, "Snorkel", 1000], [28, "Laser Visor", 2500]),
    ...shelf("neck", [40, "Bow Tie", 250], [41, "Necktie", 300], [42, "Scarf", 400], [43, "Flower Necklace", 600], [44, "Medal", 900], [45, "Gold Chain", 3000]),
    ...shelf("back", [60, "Backpack", 400], [61, "Swim Ring", 600], [62, "Balloon", 700], [63, "Cape", 800], [64, "Turtle Shell", 1000], [65, "Butterfly Wings", 1500], [66, "Angel Wings", 3000], [67, "Jetpack", 4500]),
    ...shelf("paint", [80, "Snow", 300], [81, "Midnight", 300], [82, "Ruby", 300], [83, "Mallard", 800], [84, "Cow", 900], [85, "Tiger", 1000], [86, "Camo", 1000], [87, "Watermelon", 1200], [88, "Sunset", 1500], [89, "Galaxy", 4000], [90, "Lava", 4500], [91, "Chrome", 6000], [92, "Rainbow", 8000], [93, "Solid Gold", 12000]),
    ...shelf("trail", [100, "Bubbles", 300], [101, "Feathers", 400], [102, "Hearts", 600], [103, "Stardust", 900], [104, "Fire", 2500], [105, "Rainbow Trail", 4000], [106, "Money Trail", 6000]),
    ...shelf("burst", [120, "Confetti", 400], [121, "Pillow Fight", 500], [122, "Love Bomb", 600], [123, "Fireworks", 2000], [124, "Payday", 3000]),
];
/** The one trail that is drawn as a strip. */
export const RAINBOW = 105;
const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemOf = (id: number): Item | undefined => BY_ID.get(id);
