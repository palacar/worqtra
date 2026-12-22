"use client";

import { useState } from "react";

export function TranslatedText({
  original,
  translated,
  viewOriginal,
  viewTranslation,
  className,
}: {
  original: string;
  translated: string | null;
  viewOriginal: string;
  viewTranslation: string;
  className?: string;
}) {
  const [showOriginal, setShowOriginal] = useState(false);
  if (!translated || translated === original) {
    return <p className={className}>{original}</p>;
  }
  return (
    <div>
      <p className={className}>{showOriginal ? original : translated}</p>
      <button type="button" className="mt-1 text-xs text-copper" onClick={() => setShowOriginal((value) => !value)}>
        {showOriginal ? viewTranslation : viewOriginal}
      </button>
    </div>
  );
}
