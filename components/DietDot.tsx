// Solid colored circle for the "Diet" column. Class strings are literal so
// Tailwind can see them at build time.
const MAP: Record<string, string> = {
  green: "bg-green-500",
  yellow: "bg-yellow-400",
  red: "bg-red-500",
  black: "bg-black",
  none: "bg-gray-200 border border-gray-400",
};

export function DietDot({ color, title }: { color: string; title?: string }) {
  return (
    <span
      title={title}
      aria-label={title}
      role="img"
      className={`inline-block h-4 w-4 shrink-0 rounded-full ${MAP[color] ?? MAP.none}`}
    />
  );
}

export default DietDot;
