"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NOTIFICATION_EVENTS, type NotificationPrefs } from "@/lib/notification-prefs";

const LABELS: Record<string, string> = {
  quoteViewed: "Quote opened",
  quoteApproved: "Quote approved",
  quoteDeclined: "Quote declined",
  quoteChanges: "Quote changes requested",
  assignment: "Assignments and schedule changes",
  visitReminder: "Appointment reminders",
  returnTripNeeded: "Return trip needed",
  quoteNeeded: "Quote needed",
  requestReceived: "New client request",
};

export function NotificationSettings({
  prefs,
  vapidPublicKey,
  technician,
}: {
  prefs: NotificationPrefs;
  vapidPublicKey: string;
  technician: boolean;
}) {
  const [value, setValue] = useState(prefs);
  const [message, setMessage] = useState<string | null>(null);
  const events = NOTIFICATION_EVENTS.filter(
    (event) => !technician || (!event.startsWith("quote") && event !== "returnTripNeeded" && event !== "quoteNeeded" && event !== "requestReceived"),
  );

  async function save() {
    const response = await fetch("/api/notifications/prefs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(value),
    });
    setMessage(response.ok ? "Preferences saved." : "Preferences could not be saved.");
  }

  async function enablePush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !vapidPublicKey) {
      setMessage("This browser cannot enable phone notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setMessage("Notifications were not allowed.");
      return;
    }
    const registration = await navigator.serviceWorker.register("/sw.js");
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapidPublicKey,
    });
    const json = subscription.toJSON();
    const response = await fetch("/api/notifications/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth }),
    });
    setMessage(response.ok ? "Phone notifications are on." : "Phone notifications could not be saved.");
  }

  return (
    <div className="space-y-4">
      <Button type="button" onClick={() => void enablePush()}>
        Enable notifications
      </Button>
      <div className="space-y-3">
        {events.map((event) => (
          <div key={event} className="rounded-xl border border-line p-3">
            <p className="text-sm font-medium">{LABELS[event]}</p>
            <div className="mt-2 flex flex-wrap gap-3 text-sm">
              {(["inApp", "email", "push"] as const).map((channel) => (
                <label key={channel} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={value[event][channel]}
                    onChange={(eventChange) =>
                      setValue((current) => ({
                        ...current,
                        [event]: { ...current[event], [channel]: eventChange.target.checked },
                      }))
                    }
                  />
                  {channel === "inApp" ? "In app" : channel === "email" ? "Email" : "Phone"}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" onClick={() => void save()}>
        Save notification preferences
      </Button>
      {message ? <p className="text-sm text-stone-600">{message}</p> : null}
    </div>
  );
}
