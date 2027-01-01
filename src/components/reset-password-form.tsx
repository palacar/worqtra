"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!token) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-red-700">This reset link is invalid or expired.</p>
        <Link href="/forgot-password" className="text-sm text-copper">
          Request a new reset link
        </Link>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (password.length < 10 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
          setError("Use at least 10 characters, with upper and lower case letters and a number.");
          return;
        }
        if (password !== confirm) {
          setError("Passwords do not match.");
          return;
        }
        setPending(true);
        setError(null);
        void fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, password }),
        })
          .then(async (response) => {
            const body = (await response.json()) as { ok?: boolean; error?: string };
            if (!response.ok || !body.ok) {
              setError(body.error ?? "This reset link is invalid or expired.");
              setPending(false);
              return;
            }
            router.push("/login?reset=1");
          })
          .catch(() => {
            setError("This reset link is invalid or expired.");
            setPending(false);
          });
      }}
    >
      <div>
        <Label htmlFor="password">New password</Label>
        <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="confirm">Confirm password</Label>
        <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
      </div>
      {error ? (
        <div className="space-y-2">
          <p className="text-sm text-red-700">{error}</p>
          <Link href="/forgot-password" className="text-sm text-copper">
            Request a new reset link
          </Link>
        </div>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
