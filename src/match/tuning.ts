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

export const WALKING = 0;
export const RAGDOLL = 1;
export const HELD = 2;
