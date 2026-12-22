"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitPortalRequestAction } from "@/server/actions";

export function PortalRequestForm({
  token,
  properties,
}: {
  token: string;
  properties: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? "");
  const [preferredDate, setPreferredDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        + New Request
      </Button>
    );
  }

  return (
    <form
      className="mb-5 space-y-3 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      onSubmit={(event) => {
        event.preventDefault();
        setPending(true);
        void submitPortalRequestAction(token, { title, description, propertyId: propertyId || null, preferredDate: preferredDate || null }).then((result) => {
          setPending(false);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setTitle("");
          setDescription("");
          setPreferredDate("");
          setError(null);
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <div>
        <Label htmlFor="portal-request-title">What do you need?</Label>
        <Input id="portal-request-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
      </div>
      {properties.length > 0 ? (
        <div>
          <Label htmlFor="portal-request-property">Property</Label>
          <select
            id="portal-request-property"
            className="mt-1 h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm"
            value={propertyId}
            onChange={(event) => setPropertyId(event.target.value)}
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div>
        <Label htmlFor="portal-request-details">Details</Label>
        <Textarea id="portal-request-details" value={description} onChange={(event) => setDescription(event.target.value)} />
      </div>
      <div>
        <Label htmlFor="portal-request-date">Preferred date</Label>
        <Input id="portal-request-date" type="date" value={preferredDate} onChange={(event) => setPreferredDate(event.target.value)} />
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Submit request"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
