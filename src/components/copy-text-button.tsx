"use client";

export function CopyTextButton({ value, label }: { value: string; label: string }) {
  return (
    <button
      className="block w-full px-2 py-1 text-left text-sm"
      type="button"
      onClick={() => void navigator.clipboard.writeText(value)}
    >
      {label}
    </button>
  );
}
