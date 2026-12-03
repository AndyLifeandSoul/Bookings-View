import crypto from "node:crypto";

/**
 * Passwords people can actually type on a tablet (audit S5): four everyday
 * words and two digits, e.g. "maple-river-candle-tiger-47". With 222 words
 * that's about 37 bits, and sign-in is throttled (login-guard.ts), so it
 * can't be guessed online. Staff are asked to change it after first use.
 */
const WORDS = [
  "acorn", "amber", "anchor", "apple", "arrow", "aspen", "autumn", "badge", "bakery", "bamboo", "banjo", "barley",
  "basil", "beacon", "berry", "birch", "biscuit", "blossom", "bonfire", "branch", "breeze", "brick", "bridge", "brook",
  "bubble", "bucket", "butter", "button", "cabin", "cactus", "camel", "candle", "canyon", "carrot", "castle", "cedar",
  "cello", "cherry", "chess", "cider", "cinema", "circus", "clover", "cobalt", "coffee", "comet", "copper", "coral",
  "cotton", "cradle", "crane", "crayon", "cricket", "crystal", "cupcake", "dahlia", "daisy", "dance", "delta", "denim",
  "desert", "diesel", "dolphin", "dragon", "drum", "eagle", "echo", "ember", "falcon", "fennel", "fern", "fiddle",
  "figure", "flame", "flint", "forest", "fossil", "fox", "frost", "galaxy", "garden", "garlic", "ginger", "glacier",
  "globe", "gold", "granite", "grape", "gravel", "harbor", "harvest", "hazel", "heron", "honey", "horizon", "island",
  "ivory", "jacket", "jade", "jasmine", "jelly", "jungle", "kettle", "kite", "koala", "ladder", "lagoon", "lantern",
  "lava", "lemon", "lily", "linen", "lion", "lotus", "maple", "marble", "meadow", "melon", "meteor", "mint",
  "mirror", "mocha", "monsoon", "moss", "mountain", "mustard", "nectar", "needle", "nickel", "noodle", "nutmeg", "oak",
  "oasis", "ocean", "olive", "onion", "opal", "orbit", "orchid", "otter", "owl", "paddle", "panda", "paper",
  "parrot", "peach", "pebble", "pepper", "piano", "pickle", "pigeon", "pillow", "pine", "planet", "plum", "pocket",
  "pony", "poppy", "prism", "puffin", "pumpkin", "quartz", "quill", "rabbit", "radar", "raven", "reef", "ribbon",
  "river", "robin", "rocket", "rose", "ruby", "saddle", "saffron", "salmon", "sandal", "sapphire", "satin", "school",
  "shadow", "shell", "silver", "sketch", "sky", "slate", "snow", "sonnet", "spark", "spice", "spruce", "squash",
  "star", "stone", "storm", "sugar", "summit", "sun", "swan", "tango", "teapot", "thistle", "thunder", "tiger",
  "timber", "toast", "topaz", "torch", "tulip", "tunnel", "turtle", "velvet", "violet", "walnut", "wave", "whale",
  "willow", "window", "winter", "wolf", "yarrow", "zebra",
];

export function friendlyPassword(): string {
  const picked = Array.from({ length: 4 }, () => WORDS[crypto.randomInt(WORDS.length)]);
  return `${picked.join("-")}-${crypto.randomInt(10, 100)}`;
}
