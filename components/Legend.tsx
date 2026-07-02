import { DietDot } from "./DietDot";

const ITEMS: { color: string; label: string }[] = [
  { color: "green", label: "On track" },
  { color: "yellow", label: "Due soon" },
  { color: "red", label: "Due" },
  { color: "black", label: "Overdue" },
  { color: "none", label: "No date" },
];

export function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
      {ITEMS.map((it) => (
        <span key={it.color} className="inline-flex items-center gap-1.5">
          <DietDot color={it.color} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

export default Legend;
