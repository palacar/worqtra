"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function PortalRequestForm({
  token,
  properties,
  contact,
}: {
  token: string;
  properties: { id: string; label: string; line1: string }[];
  contact: { name: string; phone: string; email: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? "");
  const [adding, setAdding] = useState(properties.length === 0);
  const [contactName, setContactName] = useState(contact.name);
  const [phone, setPhone] = useState(contact.phone);
  const [email, setEmail] = useState(contact.email);
  const [preferredDate, setPreferredDate] = useState("");
  const [alternateDate, setAlternateDate] = useState("");
  const [window, setWindow] = useState("ANYTIME");
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        New request
      </Button>
    );
  }

  return (
    <form
      className="mb-5 w-full space-y-3 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        data.set("token", token);
        data.set("description", description);
        data.set("propertyId", adding ? "" : propertyId);
        data.set("contactName", contactName);
        data.set("contactPhone", phone);
        data.set("contactEmail", email);
        data.set("preferredDate", preferredDate);
        data.set("alternateDate", alternateDate);
        data.set("preferredTimeWindow", window);
        for (const photo of photos) data.append("photos", photo);
        setPending(true);
        void fetch("/api/portal/requests", { method: "POST", body: data })
          .then(async (response) => {
            const payload = (await response.json()) as { ok?: boolean; error?: string };
            setPending(false);
            if (!response.ok || !payload.ok) {
              setError(payload.error || "The request could not be sent.");
              return;
            }
            setDescription("");
            setPhotos([]);
            setError(null);
            setOpen(false);
            router.refresh();
          })
          .catch(() => {
            setPending(false);
            setError("The request could not be sent.");
          });
      }}
    >
      <h2 className="font-serif text-2xl">What can we help with?</h2>
      <div>
        <Label htmlFor="portal-request-details">Tell us what&apos;s going on</Label>
        <Textarea id="portal-request-details" value={description} onChange={(event) => setDescription(event.target.value)} required />
      </div>
      <div>
        <Label htmlFor="portal-request-property">Property address</Label>
        {properties.length > 0 ? (
          <select
            id="portal-request-property"
            className="mt-1 h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm"
            value={adding ? "new" : propertyId}
            onChange={(event) => {
              setAdding(event.target.value === "new");
              if (event.target.value !== "new") setPropertyId(event.target.value);
            }}
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.label}: {property.line1}
              </option>
            ))}
            <option value="new">Add a new address</option>
          </select>
        ) : null}
        {adding ? (
          <div className="mt-2 space-y-2">
            <Input name="line1" placeholder="Street" required />
            <Input name="unit" placeholder="Unit" />
            <div className="grid gap-2 sm:grid-cols-3">
              <Input name="city" placeholder="City" required />
              <Input name="state" placeholder="State" required />
              <Input name="postalCode" placeholder="ZIP" required />
            </div>
          </div>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="portal-contact-name">Contact name</Label>
          <Input id="portal-contact-name" value={contactName} onChange={(event) => setContactName(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="portal-contact-phone">Phone</Label>
          <Input id="portal-contact-phone" value={phone} onChange={(event) => setPhone(event.target.value)} />
        </div>
      </div>
      <div>
        <Label htmlFor="portal-contact-email">Email</Label>
        <Input id="portal-contact-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="portal-request-date">Preferred date</Label>
          <Input id="portal-request-date" type="date" value={preferredDate} onChange={(event) => setPreferredDate(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="portal-request-alt">Alternate date</Label>
          <Input id="portal-request-alt" type="date" value={alternateDate} onChange={(event) => setAlternateDate(event.target.value)} />
        </div>
      </div>
      <div>
        <Label htmlFor="portal-request-window">Preferred time</Label>
        <select
          id="portal-request-window"
          className="mt-1 h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm"
          value={window}
          onChange={(event) => setWindow(event.target.value)}
        >
          <option value="MORNING">Morning</option>
          <option value="AFTERNOON">Afternoon</option>
          <option value="ANYTIME">Anytime</option>
        </select>
      </div>
      <div>
        <Label htmlFor="portal-request-photos">Photos</Label>
        <Input
          id="portal-request-photos"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          onChange={(event) => setPhotos([...(event.target.files ?? [])])}
        />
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
