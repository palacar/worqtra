export {};

async function main() {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("CRON_SECRET is not set.");
    process.exit(1);
  }

  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://app.worqtra.com").replace(/\/$/, "");
  const response = await fetch(`${base}/api/cron/reminders`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = (await response.json().catch(() => null)) as {
    ok?: boolean;
    processed?: number;
    sent?: number;
    smtpConfigured?: boolean;
    emails?: { status: string }[];
    error?: string;
  } | null;

  if (!response.ok || !body?.ok) {
    console.error(body?.error || `Reminder request failed with ${response.status}.`);
    process.exit(1);
  }

  const stubbed = body.emails?.filter((item) => item.status === "STUBBED").length ?? 0;
  const delivered = body.emails?.filter((item) => item.status === "SENT").length ?? 0;
  console.log(
    `Reminder run: processed ${body.processed ?? 0}, sent ${body.sent ?? 0}. SMTP transport ${body.smtpConfigured ? "configured" : "not configured"}. Delivered emails: ${delivered}. Stubbed emails: ${stubbed}.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
