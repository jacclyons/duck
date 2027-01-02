// Every gameplay number from the brief. One unit is one meter, and the match runs 60 ticks a second.
// The match can only share literals with the page, so derived values are written out.

export const GRAVITY = 32;
export const WALK = 9.5;
export const SPRINT = 14.5;
export const JUMP = 9.5;
export const TELEJUMP_MIN = 18;
export const TELEJUMP_MAX = 55;
export const TELEJUMP_UP = 0.5;
export const TELEJUMP_FORWARD = 0.9;
export const LAUNCH_DECAY = 4.5;
export const LAUNCH_LANDING = 0.3;
export const CHARGE_TICKS = 90;
/** About as tall as a person, so that ducks fit the doors, cars and furniture. */
export const DUCK_RADIUS = 0.45;
export const DUCK_HEIGHT = 1.8;
export const DUCK_MASS = 1.5;
export const PITCH_LIMIT = 1.45;
export const SENSITIVITY = 0.004;
export const FOV = 75;
export const PIVOT_Y = 1;
export const FIRST_Y = 0.05;
export const FIRST_Z = 0.2;
export const THIRD_Y = 0.4;
export const THIRD_Z = 5.5;

export const GRAB_RANGE = 40;
export const HOLD_MIN = 2;
export const HOLD_MAX = 40;
export const WHEEL_STEP = 1.2;
export const HOLD_RISE = 5;
export const HOLD_RISE_PLAYER = 2;
export const HOLD_RATE = 6.9;
export const HOLD_MAX_SPEED = 40;
export const HOLD_LOST = 6;
export const HOLD_LOST_TICKS = 90;
export const THROW_MIN = 28;
export const THROW_MAX = 85;
/** Throws fly to the point under the crosshair. False throws them parallel to the camera, as the old game did. */
export const THROW_CONVERGES = true;

export const SWEEP_SPEED = 40;
export const CRACK_SPEED = 25;
export const BREAK_SPEED = 55;
export const BREAK_KEEP = 0.4;
export const KO_SPEED = 15;
/** A hit this hard knocks a player over. A weaker one only shoves them. */
export const KNOCK_OVER = 9;
export const RAGDOLL_DRAG = 0.995;
export const RAGDOLL_BOUNCE = 0.3;
export const RAGDOLL_SLOW = 2.5;
export const RAGDOLL_TICKS = 360;
export const RESET_TICKS = 90;
/** A duck that has tumbled through the air this long can jump out of it. */
export const AIR_JUMP_TICKS = 150;
/** A player whose machine is quiet this long lets go of everything and falls asleep until it is back. */
export const AWAY_TICKS = 120;

export const SWIM = 7.5;
export const SWIM_SPRINT = 12;
/** How fast Space lifts a duck through the water, and how fast it then hops out. That is enough to get onto the pier. */
export const SWIM_UP = 5.5;
export const SWIM_HOP = 12;
/** How quickly water changes a duck's speed, as a share each second. */
export const SWIM_GRIP = 4.5;
/** How high the middle of a floating duck is above the water. */
export const FLOAT = 0.25;
/** How quickly feet on ice change a duck's speed, as a share each second. */
export const ICE_GRIP = 1.3;
/** Looking down more than this at the surface dives. */
export const DIVE_PITCH = -0.4;

export const CELL = 3;
export const STOREY = 3.2;
export const RUBBLE_CAP = 150;
export const RUBBLE_PER_HIT = 24;
export const COLLAPSE_DELAY = 24;
export const WEAK_STOREY = 0.4;

export const ISLAND = 168;
export const WATER_Y = -0.7;
/** The shore slopes from ISLAND down to the seabed, which it meets this far out. */
export const SEABED = -16;
export const SEABED_R = 254;
export const NPCS = 20;

/** Physics layers, as bits. */
export const L_GROUND = 1;
export const L_BUILDING = 2;
export const L_PROP = 4;
export const L_DUCK = 8;
export const L_SECTION = 16;
export const L_AIR = 32;

/** What is thrown at the blimp or a balloon at least this fast sets it on fire. */
export const IGNITE_SPEED = 14;
/** A burning one falls faster by this each second, up to the highest speed. That takes one from 45 m up about 5 seconds. */
export const BURN_FALL = 4;
export const BURN_FALL_MAX = 20;
/** The style of rubble that burned. The others are the styles of buildings. */
export const CHARRED = 7;

/** What a player earns, in DuckDollars. First, for each cell of a building that breaks or falls. */
export const PAY_CELL = 1;
/** For a tree, a lamp post or anything else that stood firm and was torn loose. */
export const PAY_ROOT = 5;
/** For obliterating one of the city's ducks, or a player. */
export const PAY_NPC = 25;
export const PAY_PLAYER = 100;
export const PAY_BALLOON = 150;
export const PAY_BLIMP = 300;
/** The same duck only pays again after this long. */
export const PAY_AGAIN = 180;

/** What a car's engine aims for, in meters a second and that much more each second. Its tires hold it back, so it levels off at 23, and at 35 with Shift, which boosts it. */
export const CAR_SPEED = 26;
export const CAR_ACCELERATION = 15;
export const BOOST_SPEED = 39;
export const BOOST_ACCELERATION = 26;
/** The same for the others. A bus is slow and goes through walls sooner. A bicycle is just faster than a duck that sprints. */
export const BUS_SPEED = 21;
export const BUS_BOOST = 31;
export const BUS_ACCELERATION = 10;
export const BUS_RAM = 21;
export const SCOOTER_SPEED = 27;
export const SCOOTER_BOOST = 37;
export const SCOOTER_ACCELERATION = 17;
export const BIKE_SPEED = 19;
export const BIKE_BOOST = 26;
export const BIKE_ACCELERATION = 13;
/** Where a seat is from the middle of its car: to its side, up, and along it in front and behind. The seats of the others are in rides.ts. */
export const SEAT_X = 0.36;
export const SEAT_Y = 0.3;
export const SEAT_FRONT = 0.1;
export const SEAT_BACK = -0.78;
/** How near its side a duck has to be to get in. */
export const CAR_REACH = 2.2;
/** From this speed on a driven car knocks over trees and lamps, and from RAM_SPEED on it goes through walls, which takes a boost. */
export const PLOW_SPEED = 7;
export const RAM_SPEED = 30;
export const RAM_PUNCH = 0.6;
export const RAM_KEEP = 0.9;
/** A car that is hit or crashes this hard throws out everybody in it. */
export const EJECT_SPEED = 32;
/** Nobody holds on as well on two wheels. */
export const SPILL_SPEED = 15;
/** Getting out faster than this is a tumble. */
export const BAIL_SPEED = 11;
/** A car on its roof hops back onto its wheels after this long, and a bike that lies on its side stands up after this. */
export const RIGHT_TICKS = 50;
export const PICK_UP_TICKS = 6;
/** How fast two wheels turn around in a slide, in radians a second. */
export const SLIDE_SPIN = 2.6;
/** A bus, scooter or bicycle that nobody uses is parked again once it stood still for this long. */
export const STILL_TICKS = 40;
export const HONK_TICKS = 18;

export const WALKING = 0;
export const RAGDOLL = 1;
export const HELD = 2;
/** In a car. */
export const SEATED = 3;

/** Story Mode's lab. Its walls are buildings of this style, which comes after the styles in city.ts and CHARRED. */
export const LAB = 8;
/** The layer of its glass. It stops telekinesis as a wall does, but a throw aims at what is behind it. */
export const L_GLASS = 64;
/** The collar holds every throw under this. It cracks a wall, and even a drop from the ceiling doesn't take it to BREAK_SPEED. */
export const COLLAR_MAX = 48;
/** How far it lets things rise when they are picked up, instead of HOLD_RISE. In a tank that keeps the crate in view and level with the glass. */
export const COLLAR_RISE = 2;
/** What hits glass at least this fast damages it, and from HARD_SPEED on it counts twice. A duck on its feet has to be much faster, so that nobody breaks a tank by sprinting. */
export const GLASS_SPEED = 14;
export const GLASS_DUCK = 25;
export const HARD_SPEED = 32;
/** What a tank takes. A window takes 1. */
export const TANK_HP = 2;
/** What the Dampener takes, from hits of at least DENT_SPEED. */
export const MACHINE_HP = 6;
export const DENT_SPEED = 20;
export const PAY_GLASS = 2;
export const PAY_TANK = 15;
export const PAY_MACHINE = 200;
/** The tanks stand on an arc around the middle of the hall and face it: how far out, how wide, and the height of their floor and their lid. */
export const TANK_RING = 24;
export const TANK_R = 3;
export const TANK_FLOOR = 0.3;
export const TANK_TOP = 7;
/** The inside of the hall and of the wing north of it, whose walls are one cell thick. */
export const HALL_X = 27;
export const HALL_N = -12;
export const HALL_S = 30;
export const WING_X = 18;
export const WING_N = -39;
export const ROOF = 12.8;
/** The Dampener, on its stand. */
export const MACHINE_Z = -30;
export const MACHINE_Y = 0.9;
