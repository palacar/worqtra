import { cn } from "@/lib/utils";

export function WorqtraMark({
  size = 32,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/worqtra-icon.svg"
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0 rounded-[22%] ring-1 ring-white/15", className)}
    />
  );
}
