// Funny roast lines for the top of the home screen. {name} = the person on duty.
// Picked by date so it stays the same all day; the 🔄 button shows another.
import type { Phase } from "./rotation";

const MINE: Partial<Record<Phase, string[]>> & { default: string[] } = {
  upcoming: [
    "Your cleaning weekend is coming. Start stretching your mopping arm now.",
    "Friday is near. The microwave already knows it's you.",
    "Heads up: the dust has been told you're coming. It's not scared.",
    "Your turn is loading… 87%… please don't pretend you didn't see this.",
    "Your turn is coming. \"મને ખબર જ નહોતી\" won't work this time.",
  ],
  open: [
    "The mop has been staring at you since Friday. It's getting personal.",
    "The garbage bag is full and so is your excuse list. Pick one to empty.",
    "Fun fact: the microwave can't clean itself. We checked. Twice.",
    "Your housemates believe in you. The sink has doubts.",
    "Clean now, brag all week. Skip it, and the group chat brags about you.",
    "Netflix પછી પણ ચાલશે. The mop won't wait.",
  ],
  "last-day": [
    "It's Monday. The dust bunnies have started a family. Evict them.",
    "Last day! The bin outside is wondering if you moved out.",
    "Tick-tock. Miss today and you get 2 bonus weeks of mop cardio.",
    "Today's forecast: 100% chance of mopping, or 2 penalty weeks. Your call.",
    "\"કાલે કરીશ\" expired today.",
  ],
  extended: [
    "Extension granted. The admin was kind. The garbage is not.",
    "Borrowed time is still time. The mop is waiting by the door.",
  ],
  overdue: [
    "Deadline missed. The garbage has filed a complaint with HR.",
    "The kitchen floor wants to speak to your manager.",
    "Two penalty weeks are warming up. Maybe text the admin. Nicely.",
  ],
  done: [
    "You cleaned! Please frame this moment. And don't touch anything for 6 days.",
    "Legend status unlocked. The microwave sends its regards.",
    "જોરદાર! Frame this moment. 🫡",
  ],
  late: ["Late, but done. The house forgives you. Mostly."],
  default: ["The house is watching. Lovingly. Mostly."],
};

const OTHERS: Partial<Record<Phase, string[]>> & { default: string[] } = {
  upcoming: [
    "{name} is up next. Enjoy your free weekend; don't make the kitchen worse.",
    "{name}'s turn is coming. Stock up on garbage bags out of respect.",
  ],
  open: [
    "{name} is on duty. Everyone else: try not to leave dishes like a raccoon.",
    "{name} is cleaning this weekend. Please wipe your crumbs like a grown-up.",
    "{name} is on it. Stay out of the kitchen unless you're bringing snacks.",
  ],
  "last-day": [
    "Last day for {name}. Gentle encouragement is allowed. Hiding the mop is not.",
    "{name} has until tonight. The bin outside is getting lonely.",
  ],
  extended: ["{name} got an extension. The garbage remains unimpressed."],
  overdue: ["{name} missed Monday. The dust bunnies are throwing a party."],
  done: [
    "{name} cleaned the house. Please don't ruin it before Tuesday.",
    "Shoutout to {name}. The sink is sparkling and slightly emotional.",
  ],
  late: ["{name} got there in the end. Applause, at a respectful volume."],
  default: ["Keep calm and પોતું મારો."],
};

function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

export function pickRoast(opts: { mine: boolean; phase: Phase; name: string; today: string; shuffle: number }) {
  const pool = (opts.mine ? MINE : OTHERS)[opts.phase] ?? (opts.mine ? MINE : OTHERS).default;
  const index = (hash(opts.today + opts.phase) + opts.shuffle) % pool.length;
  return pool[index].replaceAll("{name}", opts.name);
}
