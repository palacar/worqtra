"use client";

import { useState } from "react";
import { PricebookPicker } from "@/components/pricebook-picker";
import { useRouter } from "next/navigation";
import { EXPENSE_CATEGORIES } from "@/lib/labels";
import {
  addPropertyAction,
  createExpenseAction,
  createMemberAction,
  createTenantAction,
  createVisitAction,
  createJobAction,
  saveClientAction,
  saveRequestAction,
  setPlanAction,
  setSubscriptionAction,
  setAccessAction,
  setCompedAction,
  revokeCompanyDiscountAction,
  updateAccountAction,
  updateJobAction,
  updateMemberAction,
  updateSettingsAction,
} from "@/server/actions";
import { ClientPicker, PropertyPicker } from "@/components/client-picker";
import type { ClientPickerOption } from "@/lib/client-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

function useSubmit() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function submit(work: () => Promise<{ ok: boolean; error?: string; id?: string }>, href?: (id: string) => string) {
    setPending(true);
    setError(null);
    const result = await work();
    setPending(false);
    if (!result.ok) {
      setError(result.error ?? "Something went wrong.");
      return;
    }
    if (result.id && href) router.push(href(result.id));
    else router.refresh();
  }
  return { error, pending, submit };
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="text-sm text-red-700">{error}</p> : null;
}

const selectClass = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm";

export function ClientForm({ client }: { client?: { id: string; name: string; email: string; phone: string; notes: string; allowCardPayments?: boolean } }) {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(
          () =>
            saveClientAction(
              {
                name: String(data.get("name") ?? ""),
                email: String(data.get("email") ?? ""),
                phone: String(data.get("phone") ?? ""),
                notes: String(data.get("notes") ?? ""),
                allowCardPayments: data.get("allowCardPayments") === "on",
              },
              client?.id,
            ),
          (id) => `/clients/${id}`,
        );
      }}
    >
      <div>
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" defaultValue={client?.name} required />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" defaultValue={client?.email} />
        </div>
        <div>
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" name="phone" defaultValue={client?.phone} />
        </div>
      </div>
      <div>
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" defaultValue={client?.notes} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="allowCardPayments" defaultChecked={client?.allowCardPayments !== false} />
        Allow card payments
      </label>
      <ErrorLine error={error} />
      <Button disabled={pending}>{pending ? "Saving…" : client ? "Save client" : "Create client"}</Button>
    </form>
  );
}

export function PropertyForm({ clientId }: { clientId: string }) {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(() =>
          addPropertyAction(clientId, {
            label: String(data.get("label") ?? ""),
            line1: String(data.get("line1") ?? ""),
            unit: String(data.get("unit") ?? ""),
            line2: String(data.get("line2") ?? ""),
            accessNotes: String(data.get("accessNotes") ?? ""),
            city: String(data.get("city") ?? ""),
            state: String(data.get("state") ?? ""),
            postalCode: String(data.get("postalCode") ?? ""),
          }),
        );
        event.currentTarget.reset();
      }}
    >
      <div>
        <Label htmlFor="label">Label</Label>
        <Input id="label" name="label" placeholder="Kitchen" />
      </div>
      <div>
        <Label htmlFor="line1">Street</Label>
        <Input id="line1" name="line1" required />
      </div>
      <div>
        <Label htmlFor="unit">Unit</Label>
        <Input id="unit" name="unit" />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="accessNotes">Gate code or access notes</Label>
        <Input id="accessNotes" name="accessNotes" />
      </div>
      <div>
        <Label htmlFor="city">City</Label>
        <Input id="city" name="city" required />
      </div>
      <div>
        <Label htmlFor="state">State</Label>
        <Input id="state" name="state" required />
      </div>
      <div>
        <Label htmlFor="postalCode">Postal code</Label>
        <Input id="postalCode" name="postalCode" required />
      </div>
      <div className="sm:col-span-2">
        <ErrorLine error={error} />
        <Button disabled={pending}>Add property</Button>
      </div>
    </form>
  );
}

export function RequestForm({
  clients,
  initial,
}: {
  clients: ClientPickerOption[];
  initial?: { id: string; clientId: string; propertyId: string | null; title: string; description: string; preferredDate: string; status: string };
}) {
  const { error, pending, submit } = useSubmit();
  const [clientChoices, setClientChoices] = useState(clients);
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
  const [propertyId, setPropertyId] = useState(initial?.propertyId ?? "");
  const client = clientChoices.find((item) => item.id === clientId);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(
          () =>
            saveRequestAction(
              {
                clientId,
                propertyId: propertyId || null,
                title: String(data.get("title") ?? ""),
                description: String(data.get("description") ?? ""),
                preferredDate: String(data.get("preferredDate") ?? "") || null,
                status: initial ? String(data.get("status") ?? "") : "NEW",
              },
              initial?.id,
            ),
          (id) => `/requests/${id}`,
        );
      }}
    >
      <ClientPicker
        clients={clientChoices}
        clientId={clientId}
        onClientsChange={setClientChoices}
        onSelect={(nextClientId, nextPropertyId) => {
          setClientId(nextClientId);
          setPropertyId(nextPropertyId);
        }}
      />
      <PropertyPicker
        client={client ?? null}
        propertyId={propertyId}
        onSelect={setPropertyId}
        onPropertyAdded={(property) => {
          setClientChoices((current) =>
            current.map((item) => (item.id === clientId ? { ...item, properties: [...item.properties, property] } : item)),
          );
        }}
      />
      <div>
        <Label htmlFor="title">What do they need?</Label>
        <Input id="title" name="title" defaultValue={initial?.title} required />
      </div>
      <div>
        <Label htmlFor="description">Details</Label>
        <Textarea id="description" name="description" defaultValue={initial?.description} />
      </div>
      <div>
        <Label htmlFor="preferredDate">Preferred date</Label>
        <Input id="preferredDate" name="preferredDate" type="date" defaultValue={initial?.preferredDate} />
      </div>
      {initial ? (
        <div>
          <Label htmlFor="status">Status</Label>
          <select id="status" name="status" className={selectClass} defaultValue={initial.status}>
            {["NEW", "ASSESSED", "QUOTED", "CONVERTED", "CLOSED", "LOST"].map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <ErrorLine error={error} />
      <Button disabled={pending || !clientId}>{initial ? "Save request" : "Create request"}</Button>
    </form>
  );
}

export function JobForm({ clients, initialClientId = "", pricebookItems = [] }: { clients: ClientPickerOption[]; initialClientId?: string; pricebookItems?: { id: string; name: string; description: string; unitPriceCents: number; taxable: boolean }[] }) {
  const { error, pending, submit } = useSubmit();
  const [clientChoices, setClientChoices] = useState(clients);
  const [clientId, setClientId] = useState(initialClientId);
  const [propertyId, setPropertyId] = useState(clients.find((client) => client.id === initialClientId)?.properties[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const client = clientChoices.find((item) => item.id === clientId);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(
          () =>
            createJobAction({
              clientId,
              propertyId: propertyId || null,
              title: String(data.get("title") ?? ""),
              description: String(data.get("description") ?? ""),
            }),
          (id) => `/jobs/${id}`,
        );
      }}
    >
      <ClientPicker
        clients={clientChoices}
        clientId={clientId}
        onClientsChange={setClientChoices}
        onSelect={(nextClientId, nextPropertyId) => {
          setClientId(nextClientId);
          setPropertyId(nextPropertyId);
        }}
      />
      <PropertyPicker
        client={client ?? null}
        propertyId={propertyId}
        onSelect={setPropertyId}
        onPropertyAdded={(property) => {
          setClientChoices((current) =>
            current.map((item) => (item.id === clientId ? { ...item, properties: [...item.properties, property] } : item)),
          );
        }}
      />
      <div>
        <Label htmlFor="title">Job title</Label>
        <Input id="title" name="title" required />
      </div>
      <div>
        <Label htmlFor="description">Details</Label>
        <Textarea id="description" name="description" value={description} onChange={(event) => setDescription(event.target.value)} />
      </div>
      <PricebookPicker
        items={pricebookItems}
        onPick={(item) => setDescription((current) => [current, `${item.name}${item.description ? ` — ${item.description}` : ""}`].filter(Boolean).join("\n"))}
      />
      <ErrorLine error={error} />
      <Button disabled={pending || !clientId}>Create job</Button>
    </form>
  );
}

export function VisitForm({
  jobs,
  people,
  date,
}: {
  jobs: { id: string; label: string }[];
  people: { id: string; name: string }[];
  date: string;
}) {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="grid gap-3 md:grid-cols-6"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(() =>
          createVisitAction({
            jobId: String(data.get("jobId") ?? ""),
            technicianId: String(data.get("technicianId") ?? ""),
            date: String(data.get("date") ?? ""),
            start: String(data.get("start") ?? ""),
            end: String(data.get("end") ?? ""),
            notes: String(data.get("notes") ?? ""),
          }),
        );
      }}
    >
      <select name="jobId" className={`${selectClass} md:col-span-2`} defaultValue={jobs[0]?.id}>
        {jobs.map((job) => (
          <option key={job.id} value={job.id}>
            {job.label}
          </option>
        ))}
      </select>
      <select name="technicianId" className={selectClass} defaultValue={people[0]?.id}>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </select>
      <Input name="date" type="date" defaultValue={date} required />
      <Input name="start" type="time" defaultValue="08:00" required />
      <Input name="end" type="time" defaultValue="12:00" required />
      <Input name="notes" placeholder="Notes" className="md:col-span-4" />
      <div className="md:col-span-2">
        <Button disabled={pending || jobs.length === 0} className="w-full">
          Add visit
        </Button>
      </div>
      <div className="md:col-span-6">
        <ErrorLine error={error} />
      </div>
    </form>
  );
}

export function ExpenseForm({ jobs, today }: { jobs: { id: string; label: string }[]; today: string }) {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(() => createExpenseAction(data));
      }}
    >
      <div>
        <Label htmlFor="amount">Amount</Label>
        <Input id="amount" name="amount" inputMode="decimal" required />
      </div>
      <div>
        <Label htmlFor="category">Category</Label>
        <select id="category" name="category" className={selectClass} defaultValue="Materials">
          {EXPENSE_CATEGORIES.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="vendor">Vendor</Label>
        <Input id="vendor" name="vendor" required />
      </div>
      <div>
        <Label htmlFor="spentOn">Date</Label>
        <Input id="spentOn" name="spentOn" type="date" defaultValue={today} required />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="jobId">Job</Label>
        <select id="jobId" name="jobId" className={selectClass} defaultValue="">
          <option value="">No job</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.label}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="description">Description</Label>
        <Textarea id="description" name="description" />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="receipt">Receipt</Label>
        <Input id="receipt" name="receipt" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" />
      </div>
      <div className="sm:col-span-2">
        <ErrorLine error={error} />
        <Button disabled={pending}>{pending ? "Saving…" : "Submit expense"}</Button>
      </div>
    </form>
  );
}

export function JobStatusForm({
  jobId,
  status,
  assignedTo,
  note,
  people,
}: {
  jobId: string;
  status: string;
  assignedTo: string | null;
  note: string;
  people: { id: string; name: string }[];
}) {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(() =>
          updateJobAction(jobId, {
            status: String(data.get("status")) as "UNSCHEDULED" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELED",
            assignedTechnicianId: String(data.get("assigned") ?? "") || null,
            internalNote: String(data.get("note") ?? ""),
          }),
        );
      }}
    >
      <div>
        <Label htmlFor="status">Status</Label>
        <select id="status" name="status" className={selectClass} defaultValue={status}>
          {["UNSCHEDULED", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELED"].map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="assigned">Assigned to</Label>
        <select id="assigned" name="assigned" className={selectClass} defaultValue={assignedTo ?? ""}>
          <option value="">Unassigned</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="note">Crew note</Label>
        <Textarea id="note" name="note" defaultValue={note} />
      </div>
      <ErrorLine error={error} />
      <Button disabled={pending}>Update job</Button>
    </form>
  );
}

export function TeamForm() {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(() =>
          createMemberAction({
            name: String(data.get("name") ?? ""),
            email: String(data.get("email") ?? ""),
            role: String(data.get("role") ?? "TECHNICIAN") as "ADMIN" | "MANAGER" | "TECHNICIAN",
            password: String(data.get("password") ?? ""),
            phone: String(data.get("phone") ?? ""),
            hourlyCostCents: Math.round(Number(data.get("rate") ?? 0) * 100),
          }),
        );
      }}
    >
      <div>
        <Label htmlFor="member-name">Name</Label>
        <Input id="member-name" name="name" required />
      </div>
      <div>
        <Label htmlFor="member-email">Email</Label>
        <Input id="member-email" name="email" type="email" required />
      </div>
      <div>
        <Label htmlFor="role">Role</Label>
        <select id="role" name="role" className={selectClass} defaultValue="TECHNICIAN">
          <option value="TECHNICIAN">Technician</option>
          <option value="MANAGER">Manager</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>
      <div>
        <Label htmlFor="rate">Hourly cost</Label>
        <Input id="rate" name="rate" inputMode="decimal" defaultValue="0" />
      </div>
      <div>
        <Label htmlFor="member-phone">Phone</Label>
        <Input id="member-phone" name="phone" />
      </div>
      <div>
        <Label htmlFor="member-password">Temporary password</Label>
        <Input id="member-password" name="password" required minLength={10} />
      </div>
      <div className="sm:col-span-2">
        <ErrorLine error={error} />
        <Button disabled={pending}>Add person</Button>
        <p className="mt-2 text-xs text-stone-500">Share the password directly. Worqtra does not email it.</p>
      </div>
    </form>
  );
}

export function MemberToggle({
  userId,
  active,
  role,
  canEditTimesheets = false,
  canDeleteClients = false,
}: {
  userId: string;
  active: boolean;
  role: "ADMIN" | "MANAGER" | "TECHNICIAN";
  canEditTimesheets?: boolean;
  canDeleteClients?: boolean;
}) {
  const { error, pending, submit } = useSubmit();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => void submit(() => updateMemberAction(userId, { active: !active }))}
      >
        {active ? "Deactivate" : "Reactivate"}
      </Button>
      <select
        className="h-8 rounded-md border border-line bg-white px-2 text-xs"
        defaultValue={role}
        onChange={(event) => void submit(() => updateMemberAction(userId, { role: event.target.value as "ADMIN" | "MANAGER" | "TECHNICIAN" }))}
      >
        <option value="TECHNICIAN">Technician</option>
        <option value="MANAGER">Manager</option>
        <option value="ADMIN">Admin</option>
      </select>
      {role === "MANAGER" ? (
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={canEditTimesheets}
            onChange={(event) => void submit(() => updateMemberAction(userId, { canEditTimesheets: event.target.checked }))}
          />
          Edit & delete timesheets
        </label>
      ) : null}
      {role === "MANAGER" ? (
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={canDeleteClients}
            onChange={(event) => void submit(() => updateMemberAction(userId, { canDeleteClients: event.target.checked }))}
          />
          Delete clients
        </label>
      ) : null}
      <ErrorLine error={error} />
    </div>
  );
}

export function SettingsForm({
  company,
}: {
  company: {
    name: string;
    email: string;
    phone: string;
    website: string;
    addressLine: string;
    city: string;
    state: string;
    postalCode: string;
    brandColor: string;
    defaultTaxPercent: number;
    estimateTerms: string;
    invoiceTerms: string;
  };
}) {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(() => updateSettingsAction(new FormData(event.currentTarget)));
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="name" label="Company name" defaultValue={company.name} />
        <Field name="email" label="Email" defaultValue={company.email} type="email" />
        <Field name="phone" label="Phone" defaultValue={company.phone} />
        <Field name="website" label="Website" defaultValue={company.website} />
        <Field name="addressLine" label="Street" defaultValue={company.addressLine} />
        <Field name="city" label="City" defaultValue={company.city} />
        <Field name="state" label="State" defaultValue={company.state} />
        <Field name="postalCode" label="Postal code" defaultValue={company.postalCode} />
        <Field name="brandColor" label="Brand color" defaultValue={company.brandColor} />
        <Field name="defaultTaxPercent" label="Default tax %" defaultValue={String(company.defaultTaxPercent)} />
      </div>
      <div>
        <Label htmlFor="estimateTerms">Estimate terms</Label>
        <Textarea id="estimateTerms" name="estimateTerms" defaultValue={company.estimateTerms} />
      </div>
      <div>
        <Label htmlFor="invoiceTerms">Invoice terms</Label>
        <Textarea id="invoiceTerms" name="invoiceTerms" defaultValue={company.invoiceTerms} />
      </div>
      <ErrorLine error={error} />
      <Button disabled={pending}>Save company profile</Button>
    </form>
  );
}

function Field({ name, label, defaultValue, type = "text" }: { name: string; label: string; defaultValue?: string; type?: string }) {
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue} />
    </div>
  );
}

export function AccountForm({
  name,
  phone,
  labels,
}: {
  name: string;
  phone: string;
  labels?: {
    name: string;
    phone: string;
    currentPassword: string;
    newPassword: string;
    saveAccount: string;
    saved: string;
  };
}) {
  const copy = labels ?? {
    name: "Name",
    phone: "Phone",
    currentPassword: "Current password",
    newPassword: "New password",
    saveAccount: "Save account",
    saved: "Saved.",
  };
  const { error, pending, submit } = useSubmit();
  const [done, setDone] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(async () => {
          const result = await updateAccountAction({
            name: String(data.get("name") ?? ""),
            phone: String(data.get("phone") ?? ""),
            currentPassword: String(data.get("current") ?? ""),
            newPassword: String(data.get("next") ?? ""),
          });
          if (result.ok) setDone(true);
          return result;
        });
      }}
    >
      <Field name="name" label={copy.name} defaultValue={name} />
      <Field name="phone" label={copy.phone} defaultValue={phone} />
      <Field name="current" label={copy.currentPassword} type="password" />
      <Field name="next" label={copy.newPassword} type="password" />
      <ErrorLine error={error} />
      {done ? <p className="text-sm text-moss">{copy.saved}</p> : null}
      <Button disabled={pending}>{copy.saveAccount}</Button>
    </form>
  );
}

export function TenantForm() {
  const { error, pending, submit } = useSubmit();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void submit(
          () =>
            createTenantAction({
              name: String(data.get("name") ?? ""),
              email: String(data.get("email") ?? ""),
              plan: String(data.get("plan") ?? "STARTER"),
              comped: data.get("comped") === "on",
              promoCode: String(data.get("promoCode") ?? ""),
              adminName: String(data.get("adminName") ?? ""),
              adminEmail: String(data.get("adminEmail") ?? ""),
              adminPassword: String(data.get("adminPassword") ?? ""),
              phone: String(data.get("phone") ?? ""),
              city: String(data.get("city") ?? ""),
              state: String(data.get("state") ?? ""),
            }),
          (id) => `/master/companies/${id}`,
        );
      }}
    >
      <Field name="name" label="Company name" />
      <Field name="email" label="Company email" type="email" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="city" label="City" />
        <Field name="state" label="State" />
      </div>
      <div>
        <Label htmlFor="plan">Plan</Label>
        <select id="plan" name="plan" className={selectClass} defaultValue="STARTER">
          <option value="STARTER">Starter · $49.99 · up to 5</option>
          <option value="GROWTH">Growth · $89.99 · up to 10</option>
          <option value="BUSINESS">Business · $124.99 · up to 20</option>
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="comped" />
        Comped ($0/mo forever)
      </label>
      <Field name="promoCode" label="Promo / Access Code" />
      <Field name="adminName" label="First admin name" />
      <Field name="adminEmail" label="First admin email" type="email" />
      <Field name="adminPassword" label="Temporary password" type="text" />
      <Field name="phone" label="Phone" />
      <ErrorLine error={error} />
      <Button disabled={pending}>Create company</Button>
    </form>
  );
}

export function BillingControls({
  companyId,
  plan,
  status,
  suspended,
  comped,
  hasPromo,
}: {
  companyId: string;
  plan: string;
  status: string;
  suspended: boolean;
  comped: boolean;
  hasPromo: boolean;
}) {
  const { error, pending, submit } = useSubmit();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(["STARTER", "GROWTH", "BUSINESS"] as const).map((item) => (
          <Button key={item} size="sm" variant={item === plan ? "default" : "outline"} disabled={pending} onClick={() => void submit(() => setPlanAction(companyId, item))}>
            {item}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {comped ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => void submit(() => setCompedAction(companyId, false))}>
            Revoke comped status
          </Button>
        ) : (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => void submit(() => setCompedAction(companyId, true))}>
            Comp $0/mo forever
          </Button>
        )}
        {hasPromo ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => void submit(() => revokeCompanyDiscountAction(companyId))}>
            Revoke Discount
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => void submit(() => setSubscriptionAction(companyId, "ACTIVE"))}>
          Activate
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void submit(() => setSubscriptionAction(companyId, "TRIALING"))}>
          Trial
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void submit(() => setSubscriptionAction(companyId, "PAST_DUE"))}>
          Mark past due
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void submit(() => setSubscriptionAction(companyId, "CANCELED"))}>
          Cancel
        </Button>
        <Button size="sm" variant="destructive" disabled={pending} onClick={() => void submit(() => setAccessAction(companyId, !suspended))}>
          {suspended ? "Reinstate workspace" : "Suspend workspace"}
        </Button>
      </div>
      <p className="text-xs text-stone-500">Current subscription status: {status}. Stub mode records the status without charging a card.</p>
      <ErrorLine error={error} />
    </div>
  );
}
