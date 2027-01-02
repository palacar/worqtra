"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Pencil, Plus } from "lucide-react";
import { addPropertyAction, archivePropertyAction, deletePropertyAction, propertyUsageAction, updatePropertyAction } from "@/server/actions";
import { ClientCardPager } from "@/components/client-card-pager";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CLIENT_CARD_PAGE_SIZE, pageSlice } from "@/lib/client-work";
import { formatAddress, mapsHref } from "@/lib/format";
import { propertyUsageMessage } from "@/lib/property-usage";

export type ClientPropertyView = {
  id: string;
  label: string;
  line1: string;
  line2: string;
  unit: string;
  city: string;
  state: string;
  postalCode: string;
  notes: string;
  accessNotes: string;
  archived: boolean;
};

type Draft = {
  id?: string;
  label: string;
  line1: string;
  line2: string;
  unit: string;
  city: string;
  state: string;
  postalCode: string;
  notes: string;
  accessNotes: string;
};

function emptyDraft(): Draft {
  return { label: "", line1: "", line2: "", unit: "", city: "", state: "", postalCode: "", notes: "", accessNotes: "" };
}

function draftFrom(property: ClientPropertyView): Draft {
  return {
    id: property.id,
    label: property.label === "Service address" ? "" : property.label,
    line1: property.line1,
    line2: property.line2,
    unit: property.unit,
    city: property.city,
    state: property.state,
    postalCode: property.postalCode,
    notes: property.notes,
    accessNotes: property.accessNotes,
  };
}

function oneLine(parts: { line1?: string; line2?: string; city?: string; state?: string; postalCode?: string }) {
  return formatAddress(parts).replaceAll("\n", ", ");
}

export function ClientPropertiesCard({
  clientId,
  billing,
  properties,
  canManage,
  onEditBilling,
}: {
  clientId: string;
  billing: { line1: string; line2: string; city: string; state: string; postalCode: string };
  properties: ClientPropertyView[];
  canManage: boolean;
  onEditBilling: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [usageMessage, setUsageMessage] = useState<string | null>(null);

  const active = properties.filter((property) => !property.archived);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return active;
    return active.filter((property) =>
      [property.label, property.line1, property.line2, property.unit, property.city, property.state, property.postalCode, property.notes]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [active, query]);
  const paged = pageSlice(filtered, page, CLIENT_CARD_PAGE_SIZE);
  const billingLine = oneLine(billing) || (active[0] ? oneLine({ ...active[0], line2: active[0].unit || active[0].line2 }) : "");

  function openAdd() {
    setError(null);
    setUsageMessage(null);
    setDraft(emptyDraft());
  }

  function openEdit(property: ClientPropertyView) {
    setError(null);
    setUsageMessage(null);
    setDraft(draftFrom(property));
  }

  async function save() {
    if (!draft) return;
    setPending(true);
    setError(null);
    const payload = {
      label: draft.label,
      line1: draft.line1,
      line2: draft.line2,
      unit: draft.unit,
      city: draft.city,
      state: draft.state,
      postalCode: draft.postalCode,
      notes: draft.notes,
      accessNotes: draft.accessNotes,
    };
    const result = draft.id ? await updatePropertyAction(draft.id, payload) : await addPropertyAction(clientId, payload);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(null);
    router.refresh();
  }

  async function remove() {
    if (!draft?.id) return;
    setPending(true);
    setError(null);
    const usage = await propertyUsageAction(draft.id);
    if (!usage.ok) {
      setPending(false);
      setError(usage.error);
      return;
    }
    const message = propertyUsageMessage(usage);
    if (message) {
      setPending(false);
      setUsageMessage(message);
      return;
    }
    if (!window.confirm("Delete this property?")) {
      setPending(false);
      return;
    }
    const result = await deletePropertyAction(draft.id);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(null);
    router.refresh();
  }

  async function archive() {
    if (!draft?.id) return;
    setPending(true);
    const result = await archivePropertyAction(draft.id);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(null);
    setUsageMessage(null);
    router.refresh();
  }

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <h2 className="mr-auto text-sm font-semibold">Properties</h2>
        <Input
          className="h-8 w-full max-w-[14rem] text-sm"
          placeholder="Search properties"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        {canManage ? (
          <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="Add property" onClick={openAdd}>
            <Plus className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      <div className="flex items-start justify-between gap-3 border-t border-line px-4 py-3">
        <div className="min-w-0">
          <p className="font-semibold">{billingLine || "No billing address yet."}</p>
          <p className="text-xs text-stone-500">Billing address</p>
        </div>
        {canManage ? (
          <button type="button" className="rounded-md p-2 text-stone-600 hover:bg-sand" aria-label="Edit billing address" onClick={onEditBilling}>
            <Pencil className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500">
            <tr className="border-t border-line">
              <th className="px-4 py-2 font-medium">Address</th>
              <th className="px-4 py-2 font-medium">City</th>
              <th className="px-4 py-2 font-medium">State</th>
              <th className="px-4 py-2 font-medium">ZIP code</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((property) => {
              const maps = mapsHref(formatAddress({ ...property, line2: property.unit || property.line2 }));
              const second = [property.unit || property.line2, property.label !== "Service address" ? property.label : ""].filter(Boolean).join(" · ");
              return (
                <tr key={property.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <p className="font-semibold">{property.line1}</p>
                    {second ? <p className="text-xs text-stone-500">{second}</p> : null}
                  </td>
                  <td className="px-4 py-2">{property.city}</td>
                  <td className="px-4 py-2">{property.state}</td>
                  <td className="px-4 py-2">{property.postalCode}</td>
                  <td className="px-4 py-2 text-right">
                    <a className="inline-flex rounded-md p-2 text-stone-600 hover:bg-sand" href={maps} target="_blank" rel="noreferrer" aria-label={`Map ${property.line1}`}>
                      <MapPin className="h-4 w-4" />
                    </a>
                    {canManage ? (
                      <button type="button" className="rounded-md p-2 text-stone-600 hover:bg-sand" aria-label={`Edit ${property.line1}`} onClick={() => openEdit(property)}>
                        <Pencil className="h-4 w-4" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            {paged.rows.length === 0 ? (
              <tr className="border-t border-line">
                <td colSpan={5} className="px-4 py-4 text-stone-500">
                  {active.length === 0 ? "No properties yet." : "No properties match."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <ul className="md:hidden">
        {paged.rows.map((property) => {
          const maps = mapsHref(formatAddress({ ...property, line2: property.unit || property.line2 }));
          const second = [property.unit || property.line2, property.label !== "Service address" ? property.label : ""].filter(Boolean).join(" · ");
          return (
            <li key={property.id} className="flex items-start justify-between gap-2 border-t border-line px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{property.line1}</p>
                {second ? <p className="text-xs text-stone-500">{second}</p> : null}
                <p className="text-sm text-stone-600">
                  {property.city}, {property.state} {property.postalCode}
                </p>
              </div>
              <div className="flex shrink-0">
                <a className="rounded-md p-2 text-stone-600" href={maps} target="_blank" rel="noreferrer" aria-label={`Map ${property.line1}`}>
                  <MapPin className="h-4 w-4" />
                </a>
                {canManage ? (
                  <button type="button" className="rounded-md p-2 text-stone-600" aria-label={`Edit ${property.line1}`} onClick={() => openEdit(property)}>
                    <Pencil className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
        {paged.rows.length === 0 ? <li className="border-t border-line px-4 py-4 text-sm text-stone-500">{active.length === 0 ? "No properties yet." : "No properties match."}</li> : null}
      </ul>

      <ClientCardPager page={paged.page} pages={paged.pages} start={paged.start} end={paged.end} total={paged.total} noun="properties" onPage={setPage} />

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit property" : "Add property"}</DialogTitle>
            <DialogDescription>Service address for this client. Saving updates the map location.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div>
                <Label htmlFor="property-line1">Street 1</Label>
                <Input id="property-line1" value={draft.line1} onChange={(event) => setDraft({ ...draft, line1: event.target.value })} required />
              </div>
              <div>
                <Label htmlFor="property-line2">Street 2</Label>
                <Input id="property-line2" value={draft.line2} onChange={(event) => setDraft({ ...draft, line2: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="property-unit">Unit</Label>
                <Input id="property-unit" value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })} />
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <Label htmlFor="property-city">City</Label>
                  <Input id="property-city" value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} required />
                </div>
                <div>
                  <Label htmlFor="property-state">State</Label>
                  <Input id="property-state" value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })} required />
                </div>
                <div>
                  <Label htmlFor="property-zip">ZIP</Label>
                  <Input id="property-zip" value={draft.postalCode} onChange={(event) => setDraft({ ...draft, postalCode: event.target.value })} required />
                </div>
              </div>
              <div>
                <Label htmlFor="property-label">Property name</Label>
                <Input id="property-label" value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder="Optional" />
              </div>
              <div>
                <Label htmlFor="property-notes">Notes</Label>
                <Textarea id="property-notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="property-access">Gate code or access notes</Label>
                <Input id="property-access" value={draft.accessNotes} onChange={(event) => setDraft({ ...draft, accessNotes: event.target.value })} />
              </div>
              {usageMessage ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <p>{usageMessage}</p>
                  <Button type="button" className="mt-2" variant="outline" disabled={pending} onClick={() => void archive()}>
                    Archive property
                  </Button>
                </div>
              ) : null}
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {draft.id && canManage ? (
                  <Button type="button" variant="destructive" disabled={pending} onClick={() => void remove()}>
                    Delete property
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={pending}>
                    Save
                  </Button>
                </div>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
