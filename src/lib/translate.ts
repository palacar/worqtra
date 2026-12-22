import { createHash } from "crypto";
import type { Lang } from "@/lib/i18n";

const cache = new Map<string, string>();

export function translationConfigured() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export async function translateToSpanish(text: string) {
  const source = text.trim();
  if (!source || !translationConfigured()) return null;
  const key = createHash("sha256").update(source).digest("hex");
  const cached = cache.get(key);
  if (cached) return cached;
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,
        messages: [
          {
            role: "system",
            content: "Translate the user's field-service note into natural Latin American Spanish. Return only the translation.",
          },
          { role: "user", content: source },
        ],
      }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const translated = data.choices?.[0]?.message?.content?.trim();
    if (!translated) return null;
    cache.set(key, translated);
    return translated;
  } catch {
    return null;
  }
}

export async function translatedOrNull(text: string | null | undefined, lang: Lang) {
  if (lang !== "es" || !text?.trim()) return null;
  return translateToSpanish(text);
}
