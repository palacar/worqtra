export const NOTIFICATION_EVENTS = [
  "quoteViewed",
  "quoteApproved",
  "quoteDeclined",
  "quoteChanges",
  "assignment",
  "visitReminder",
  "returnTripNeeded",
  "quoteNeeded",
  "requestReceived",
] as const;

export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];
export type NotificationChannel = "inApp" | "email" | "push";

export type ChannelPrefs = Record<NotificationChannel, boolean>;
export type NotificationPrefs = Record<NotificationEvent, ChannelPrefs>;

const OFFICE_DEFAULT: ChannelPrefs = { inApp: true, email: true, push: true };
const TECH_DEFAULT: ChannelPrefs = { inApp: true, email: true, push: true };

export function defaultNotificationPrefs(role: string): NotificationPrefs {
  const base = role === "TECHNICIAN" ? TECH_DEFAULT : OFFICE_DEFAULT;
  return {
    quoteViewed: { ...base },
    quoteApproved: { ...base },
    quoteDeclined: { ...base },
    quoteChanges: { ...base },
    assignment: { ...base },
    visitReminder: { ...base },
    returnTripNeeded: { ...base },
    quoteNeeded: { ...base },
    requestReceived: { ...base },
  };
}

export function parseNotificationPrefs(value: unknown, role: string): NotificationPrefs {
  const defaults = defaultNotificationPrefs(role);
  if (!value || typeof value !== "object") return defaults;
  const source = value as Record<string, Partial<ChannelPrefs>>;
  for (const event of NOTIFICATION_EVENTS) {
    const row = source[event];
    if (!row || typeof row !== "object") continue;
    for (const channel of ["inApp", "email", "push"] as const) {
      if (typeof row[channel] === "boolean") defaults[event][channel] = row[channel]!;
    }
  }
  return defaults;
}

export function pushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}
