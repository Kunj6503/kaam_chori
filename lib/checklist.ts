// The cleaning tasks that must be ticked before a week can be marked done.
// To change the tasks, edit this list. `onlyFor` limits a task to certain housemates (by name).
export type ChecklistItem = { id: string; label: string; onlyFor?: string[] };

export const CHECKLIST: ChecklistItem[] = [
  { id: "mop", label: "Mop the kitchen and hall" },
  { id: "microwave", label: "Clean the microwave and its table" },
  { id: "bathroom", label: "Clean the bathroom" },
  { id: "toilet-garbage", label: "Collect the garbage from the toilet", onlyFor: ["Unnati", "Trupti"] },
  { id: "bin-outside", label: "Take the garbage out to the big bin outside" },
  { id: "new-bags", label: "Put new garbage bags in the bins" },
];

export function checklistFor(name: string): ChecklistItem[] {
  return CHECKLIST.filter(
    (item) => !item.onlyFor || item.onlyFor.some((n) => n.toLowerCase() === name.toLowerCase())
  );
}
