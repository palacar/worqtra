"use client";

import { useMemo, useState } from "react";
import { addPropertyAction, saveClientAction } from "@/server/actions";
import { clientMatchesQuery, propertySummary, type ClientPickerOption } from "@/lib/client-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ClientPicker({
  clients,
  clientId,
  disabled,
  onSelect,
  onClientsChange,
}: {
  clients: ClientPickerOption[];
  clientId: string;
  disabled?: boolean;
  onSelect: (clientId: string, propertyId: string) => void;
  onClientsChange: (clients: ClientPickerOption[]) => void;
}) {
  const selected = clients.find((client) => client.id === clientId) ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(selected?.name ?? "");
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const matches = useMemo(() => clients.filter((client) => clientMatchesQuery(client, query)), [clients, query]);

  async function createClient(form: HTMLFormElement) {
    const data = new FormData(form);
    setPending(true);
    setError(null);
    const created = await saveClientAction({
      name: String(data.get("name") ?? ""),
      companyName: String(data.get("companyName") ?? ""),
      email: String(data.get("email") ?? ""),
      phone: String(data.get("phone") ?? ""),
    });
    if (!created.ok) {
      setPending(false);
      setError(created.error);
      return;
    }
    const property = await addPropertyAction(created.id, {
      label: "Service address",
      line1: String(data.get("line1") ?? ""),
      city: String(data.get("city") ?? ""),
      state: String(data.get("state") ?? ""),
      postalCode: String(data.get("postalCode") ?? ""),
    });
    setPending(false);
    if (!property.ok || !("id" in property) || !property.id) {
      setError(property.ok ? "The property could not be saved." : property.error);
      return;
    }
    const next: ClientPickerOption = {
      id: created.id,
      name: String(data.get("name") ?? ""),
      companyName: String(data.get("companyName") ?? ""),
      email: String(data.get("email") ?? ""),
      phone: String(data.get("phone") ?? ""),
      properties: [
        {
          id: property.id,
          label: "Service address",
          line1: String(data.get("line1") ?? ""),
          city: String(data.get("city") ?? ""),
          state: String(data.get("state") ?? ""),
          postalCode: String(data.get("postalCode") ?? ""),
        },
      ],
    };
    onClientsChange([...clients, next].sort((a, b) => a.name.localeCompare(b.name)));
    onSelect(next.id, property.id);
    setQuery(next.name);
    setCreateOpen(false);
    setOpen(false);
  }

  return (
    <div className="relative">
      <Label htmlFor="client-search">Select a client</Label>
      <Input
        id="client-search"
        placeholder="Select a client"
        value={open ? query : selected?.name ?? query}
        disabled={disabled}
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
      />
      {open && !disabled ? (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-lg">
          <ul className="max-h-72 overflow-y-auto">
            {matches.length === 0 ? <li className="px-3 py-3 text-sm text-stone-500">No matching clients.</li> : null}
            {matches.map((client) => (
              <li key={client.id}>
                <button
                  type="button"
                  className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left hover:bg-sand"
                  onClick={() => {
                    onSelect(client.id, client.properties[0]?.id ?? "");
                    setQuery(client.name);
                    setOpen(false);
                  }}
                >
                  <span>
                    <span className="block text-sm font-semibold text-ink">{client.name}</span>
                    <span className="block text-xs text-stone-500">{propertySummary(client.properties)}</span>
                    <span className="block text-xs text-stone-500">
                      {[client.email, client.phone].filter(Boolean).join(" · ") || "No contact info"}
                    </span>
                  </span>
                  <span className="mt-0.5 rounded-full bg-moss-soft px-2 py-0.5 text-[11px] font-medium text-moss">• Active</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="w-full border-t border-line px-3 py-2 text-left text-sm font-medium text-copper hover:bg-sand"
            onClick={() => {
              setCreateOpen(true);
              setOpen(false);
            }}
          >
            + Create new client
          </button>
        </div>
      ) : null}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create new client</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void createClient(event.currentTarget);
            }}
          >
            <div>
              <Label htmlFor="new-client-name">Name</Label>
              <Input id="new-client-name" name="name" required />
            </div>
            <div>
              <Label htmlFor="new-client-company">Company name</Label>
              <Input id="new-client-company" name="companyName" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="new-client-email">Email</Label>
                <Input id="new-client-email" name="email" type="email" />
              </div>
              <div>
                <Label htmlFor="new-client-phone">Phone</Label>
                <Input id="new-client-phone" name="phone" />
              </div>
            </div>
            <div>
              <Label htmlFor="new-client-line1">Property address</Label>
              <Input id="new-client-line1" name="line1" required />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="new-client-city">City</Label>
                <Input id="new-client-city" name="city" required />
              </div>
              <div>
                <Label htmlFor="new-client-state">State</Label>
                <Input id="new-client-state" name="state" required />
              </div>
              <div>
                <Label htmlFor="new-client-postal">Postal code</Label>
                <Input id="new-client-postal" name="postalCode" required />
              </div>
            </div>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            <Button disabled={pending}>{pending ? "Creating…" : "Create client"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PropertyPicker({
  client,
  propertyId,
  onSelect,
  onPropertyAdded,
}: {
  client: ClientPickerOption | null;
  propertyId: string;
  onSelect: (propertyId: string) => void;
  onPropertyAdded: (property: ClientPickerOption["properties"][number]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ label: "Service address", line1: "", city: "", state: "", postalCode: "" });
  if (!client) {
    return (
      <div>
        <Label htmlFor="property">Property</Label>
        <Input id="property" value="" disabled placeholder="Select a client first" />
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <Label htmlFor="property">Property</Label>
      <select
        id="property"
        className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
        value={propertyId}
        onChange={(event) => onSelect(event.target.value)}
      >
        <option value="">{client.properties.length ? "Choose a property" : "No property yet"}</option>
        {client.properties.map((property) => (
          <option key={property.id} value={property.id}>
            {property.label} · {property.line1}, {property.city}
          </option>
        ))}
      </select>
      <button type="button" className="text-sm text-copper" onClick={() => setAdding((value) => !value)}>
        {adding ? "Cancel" : "+ Add property"}
      </button>
      {adding ? (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3">
          <Input placeholder="Label" value={draft.label} onChange={(event) => setDraft((current) => ({ ...current, label: event.target.value }))} />
          <Input placeholder="Street address" value={draft.line1} onChange={(event) => setDraft((current) => ({ ...current, line1: event.target.value }))} />
          <div className="grid gap-2 sm:grid-cols-3">
            <Input placeholder="City" value={draft.city} onChange={(event) => setDraft((current) => ({ ...current, city: event.target.value }))} />
            <Input placeholder="State" value={draft.state} onChange={(event) => setDraft((current) => ({ ...current, state: event.target.value }))} />
            <Input placeholder="Postal code" value={draft.postalCode} onChange={(event) => setDraft((current) => ({ ...current, postalCode: event.target.value }))} />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const line1 = draft.line1.trim();
              const city = draft.city.trim();
              const state = draft.state.trim();
              const postalCode = draft.postalCode.trim();
              if (!line1 || !city || !state || !postalCode) {
                setError("Add the street, city, state, and postal code.");
                return;
              }
              void addPropertyAction(client.id, {
                label: draft.label.trim() || "Service address",
                line1,
                city,
                state,
                postalCode,
              }).then((result) => {
                if (!result.ok || !("id" in result) || !result.id) {
                  setError(result.ok ? "The property could not be saved." : result.error);
                  return;
                }
                const property = {
                  id: result.id,
                  label: draft.label.trim() || "Service address",
                  line1,
                  city,
                  state,
                  postalCode,
                };
                onPropertyAdded(property);
                onSelect(property.id);
                setAdding(false);
                setDraft({ label: "Service address", line1: "", city: "", state: "", postalCode: "" });
                setError(null);
              });
            }}
          >
            Save property
          </Button>
        </div>
      ) : null}
    </div>
  );
}
