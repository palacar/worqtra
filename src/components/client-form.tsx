"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { saveClientAction } from "@/server/actions";
import { PHONE_TYPES, type CommDefaults } from "@/lib/client-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type EmailDraft = { email: string; label: string; primary: boolean };
type PhoneDraft = { phone: string; type: string; primary: boolean };

type ContactDraft = {
  id?: string;
  firstName: string;
  lastName: string;
  roleTitle: string;
  isPrimary: boolean;
  emails: EmailDraft[];
  phones: PhoneDraft[];
};

type ClientFormValue = {
  id?: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  useCompanyNameAsPrimary?: boolean;
  email?: string;
  phone?: string;
  phoneType?: string;
  notes?: string;
  leadSource?: string;
  paymentTerms?: string | null;
  tags?: string[];
  allowCardPayments?: boolean;
  billingSameAsProperty?: boolean;
  billingLine1?: string;
  billingLine2?: string;
  billingCity?: string;
  billingState?: string;
  billingPostalCode?: string;
  quoteFollowUpEnabled?: boolean | null;
  invoiceFollowUpEnabled?: boolean | null;
  visitReminderEnabled?: boolean | null;
  jobClosureFollowUpEnabled?: boolean | null;
  quoteFollowUpDays?: number[];
  invoiceFollowUpDays?: number[];
  contacts?: {
    id?: string;
    firstName: string;
    lastName: string;
    roleTitle: string;
    isPrimary: boolean;
    emails: { email: string; label?: string }[];
    phones: { phone: string; type: string }[];
  }[];
  customFields?: { key: string; value: string }[];
};

const selectClass = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm";

function emptyEmail(primary = false): EmailDraft {
  return { email: "", label: "", primary };
}

function emptyPhone(primary = false, type = "MOBILE"): PhoneDraft {
  return { phone: "", type, primary };
}

function contactFromClient(client?: ClientFormValue): ContactDraft[] {
  if (client?.contacts?.length) {
    return client.contacts.map((contact) => ({
      id: contact.id,
      firstName: contact.firstName,
      lastName: contact.lastName,
      roleTitle: contact.roleTitle,
      isPrimary: contact.isPrimary,
      emails: contact.emails.length
        ? contact.emails.map((item, index) => ({ email: item.email, label: item.label || "", primary: index === 0 }))
        : [emptyEmail(true)],
      phones: contact.phones.length
        ? contact.phones.map((item, index) => ({ phone: item.phone, type: item.type || "MOBILE", primary: index === 0 }))
        : [emptyPhone(true, client.phoneType || "MOBILE")],
    }));
  }
  return [
    {
      firstName: client?.firstName ?? "",
      lastName: client?.lastName ?? "",
      roleTitle: "Primary",
      isPrimary: true,
      emails: [{ email: client?.email ?? "", label: "", primary: true }],
      phones: [{ phone: client?.phone ?? "", type: client?.phoneType || "MOBILE", primary: true }],
    },
  ];
}

export function ClientForm({
  client,
  defaults,
}: {
  client?: ClientFormValue;
  defaults: CommDefaults;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [useCompany, setUseCompany] = useState(Boolean(client?.useCompanyNameAsPrimary));
  const [billingSame, setBillingSame] = useState(client?.billingSameAsProperty !== false);
  const [firstName, setFirstName] = useState(client?.firstName ?? "");
  const [lastName, setLastName] = useState(client?.lastName ?? "");
  const [contacts, setContacts] = useState<ContactDraft[]>(() => contactFromClient(client));
  const comm = useMemo(
    () => ({
      quoteFollowUpEnabled: client?.quoteFollowUpEnabled ?? defaults.quoteFollowUpEnabled,
      invoiceFollowUpEnabled: client?.invoiceFollowUpEnabled ?? defaults.invoiceFollowUpEnabled,
      visitReminderEnabled: client?.visitReminderEnabled ?? defaults.visitReminderEnabled,
      jobClosureFollowUpEnabled: client?.jobClosureFollowUpEnabled ?? defaults.jobClosureFollowUpEnabled,
      quoteFollowUpDays: (client?.quoteFollowUpDays?.length ? client.quoteFollowUpDays : defaults.quoteFollowUpDays).join(", "),
      invoiceFollowUpDays: (client?.invoiceFollowUpDays?.length ? client.invoiceFollowUpDays : defaults.invoiceFollowUpDays).join(", "),
    }),
    [client, defaults],
  );

  function updateContact(index: number, patch: Partial<ContactDraft>) {
    setContacts((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function makePrimary(index: number) {
    setContacts((rows) => rows.map((row, i) => ({ ...row, isPrimary: i === index })));
    const chosen = contacts[index];
    if (chosen) {
      setFirstName(chosen.firstName);
      setLastName(chosen.lastName);
    }
  }

  function removeContact(index: number) {
    if (contacts.length === 1) {
      window.alert("A client needs at least one contact.");
      return;
    }
    const contact = contacts[index];
    if (!contact) return;
    const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "this contact";
    const nextIndex = index === 0 ? 1 : 0;
    const next = contacts[nextIndex];
    const nextName = next ? [next.firstName, next.lastName].filter(Boolean).join(" ") || "the next contact" : "the next contact";
    const prompt = contact.isPrimary
      ? `Remove ${name}? ${nextName} will become the primary contact.`
      : `Remove ${name}?`;
    if (!window.confirm(prompt)) return;
    setContacts((rows) => {
      const remaining = rows.filter((_, i) => i !== index);
      if (!contact.isPrimary) return remaining;
      return remaining.map((row, i) => ({ ...row, isPrimary: i === 0 }));
    });
    if (contact.isPrimary && next) {
      setFirstName(next.firstName);
      setLastName(next.lastName);
    }
  }

  async function onSubmit(form: HTMLFormElement) {
    const data = new FormData(form);
    setPending(true);
    setError(null);
    const prepared = contacts
      .map((contact, index) => ({
        ...contact,
        firstName: index === 0 && contact.isPrimary ? firstName || contact.firstName : contact.firstName,
        lastName: index === 0 && contact.isPrimary ? lastName || contact.lastName : contact.lastName,
        emails: contact.emails.filter((item) => item.email.trim()),
        phones: contact.phones.filter((item) => item.phone.trim()),
      }))
      .filter((contact) => contact.firstName || contact.lastName || contact.emails.length || contact.phones.length || contact.isPrimary);
    const primary = prepared.find((contact) => contact.isPrimary) ?? prepared[0];
    const primaryEmail = primary?.emails.find((item) => item.primary)?.email || primary?.emails[0]?.email || "";
    const primaryPhone = primary?.phones.find((item) => item.primary) || primary?.phones[0];
    const result = await saveClientAction(
      {
        firstName: firstName || primary?.firstName || "",
        lastName: lastName || primary?.lastName || "",
        companyName: String(data.get("companyName") ?? ""),
        useCompanyNameAsPrimary: useCompany,
        email: primaryEmail,
        phone: primaryPhone?.phone || "",
        phoneType: primaryPhone?.type || "MOBILE",
        notes: String(data.get("notes") ?? ""),
        leadSource: String(data.get("leadSource") ?? ""),
        paymentTerms: String(data.get("paymentTerms") ?? "") || null,
        tags: String(data.get("tags") ?? ""),
        allowCardPayments: data.get("allowCardPayments") === "on",
        billingSameAsProperty: billingSame,
        billingLine1: String(data.get("billingLine1") ?? ""),
        billingLine2: String(data.get("billingLine2") ?? ""),
        billingCity: String(data.get("billingCity") ?? ""),
        billingState: String(data.get("billingState") ?? ""),
        billingPostalCode: String(data.get("billingPostalCode") ?? ""),
        quoteFollowUpEnabled: data.get("quoteFollowUpEnabled") === "on",
        invoiceFollowUpEnabled: data.get("invoiceFollowUpEnabled") === "on",
        visitReminderEnabled: data.get("visitReminderEnabled") === "on",
        jobClosureFollowUpEnabled: data.get("jobClosureFollowUpEnabled") === "on",
        quoteFollowUpDays: String(data.get("quoteFollowUpDays") ?? ""),
        invoiceFollowUpDays: String(data.get("invoiceFollowUpDays") ?? ""),
        contacts: prepared.map((contact) => ({
          id: contact.id,
          firstName: contact.firstName,
          lastName: contact.lastName,
          roleTitle: contact.roleTitle,
          isPrimary: contact.isPrimary,
          emails: contact.emails.map((item) => ({ email: item.email.trim(), label: item.label.trim() })),
          phones: contact.phones.map((item) => ({ phone: item.phone.trim(), type: item.type })),
        })),
        customFields: String(data.get("customFields") ?? "")
          .split("\n")
          .map((line) => {
            const [key, ...rest] = line.split(":");
            return { key: key?.trim() ?? "", value: rest.join(":").trim() };
          })
          .filter((field) => field.key),
        property: client?.id
          ? undefined
          : {
              label: String(data.get("propertyLabel") ?? "Service address"),
              line1: String(data.get("line1") ?? ""),
              unit: String(data.get("unit") ?? ""),
              city: String(data.get("city") ?? ""),
              state: String(data.get("state") ?? ""),
              postalCode: String(data.get("postalCode") ?? ""),
              accessNotes: String(data.get("accessNotes") ?? ""),
            },
      },
      client?.id,
    );
    setPending(false);
    if (!result.ok) {
      setError(result.error ?? "The client could not be saved.");
      return;
    }
    if (result.id) router.push(`/clients/${result.id}`);
    else router.refresh();
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(event.currentTarget);
      }}
    >
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Identity</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="firstName">First name</Label>
            <Input id="firstName" name="firstName" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="lastName">Last name</Label>
            <Input id="lastName" name="lastName" value={lastName} onChange={(event) => setLastName(event.target.value)} />
          </div>
        </div>
        <div>
          <Label htmlFor="companyName">Company name</Label>
          <Input id="companyName" name="companyName" defaultValue={client?.companyName} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={useCompany} onChange={(event) => setUseCompany(event.target.checked)} />
          Use company name as primary name
        </label>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-2xl">Contacts</h2>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setContacts((current) => [
                ...current,
                {
                  firstName: "",
                  lastName: "",
                  roleTitle: "",
                  isPrimary: current.length === 0,
                  emails: [emptyEmail(true)],
                  phones: [emptyPhone(true)],
                },
              ])
            }
          >
            Add contact
          </Button>
        </div>
        {contacts.map((contact, index) => (
          <div key={contact.id ?? `new-${index}`} className="space-y-3 rounded-xl border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-stone-500">{contact.isPrimary ? "Primary contact" : "Contact"}</p>
              <button
                type="button"
                className="rounded-md p-2 text-stone-600 hover:bg-sand"
                aria-label="Remove contact"
                onClick={() => removeContact(index)}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="First name"
                value={index === 0 && contact.isPrimary ? firstName : contact.firstName}
                onChange={(event) => {
                  updateContact(index, { firstName: event.target.value });
                  if (contact.isPrimary) setFirstName(event.target.value);
                }}
              />
              <Input
                placeholder="Last name"
                value={index === 0 && contact.isPrimary ? lastName : contact.lastName}
                onChange={(event) => {
                  updateContact(index, { lastName: event.target.value });
                  if (contact.isPrimary) setLastName(event.target.value);
                }}
              />
            </div>
            <Input placeholder="Role or title" value={contact.roleTitle} onChange={(event) => updateContact(index, { roleTitle: event.target.value })} />
            <div className="space-y-2">
              {contact.emails.map((item, emailIndex) => (
                <div key={emailIndex} className="grid grid-cols-[auto_7rem_minmax(0,1fr)] items-center gap-2">
                  <button
                    type="button"
                    className={item.primary ? "text-copper" : "text-stone-400"}
                    aria-label="Primary email"
                    onClick={() =>
                      updateContact(index, {
                        emails: contact.emails.map((email, i) => ({ ...email, primary: i === emailIndex })),
                      })
                    }
                  >
                    ★
                  </button>
                  <Input
                    placeholder="Label"
                    aria-label="Email label"
                    value={item.label}
                    onChange={(event) =>
                      updateContact(index, {
                        emails: contact.emails.map((email, i) => (i === emailIndex ? { ...email, label: event.target.value } : email)),
                      })
                    }
                  />
                  <Input
                    type="email"
                    placeholder="Email"
                    value={item.email}
                    onChange={(event) =>
                      updateContact(index, {
                        emails: contact.emails.map((email, i) => (i === emailIndex ? { ...email, email: event.target.value } : email)),
                      })
                    }
                  />
                </div>
              ))}
              <button
                type="button"
                className="text-sm text-copper"
                onClick={() => updateContact(index, { emails: [...contact.emails, emptyEmail(contact.emails.length === 0)] })}
              >
                + Add email
              </button>
            </div>
            <div className="space-y-2">
              {contact.phones.map((item, phoneIndex) => (
                <div key={phoneIndex} className="grid grid-cols-[auto_minmax(0,1fr)_7rem] items-center gap-2">
                  <button
                    type="button"
                    className={item.primary ? "text-copper" : "text-stone-400"}
                    aria-label="Primary phone"
                    onClick={() =>
                      updateContact(index, {
                        phones: contact.phones.map((phone, i) => ({ ...phone, primary: i === phoneIndex })),
                      })
                    }
                  >
                    ★
                  </button>
                  <Input
                    placeholder="Phone"
                    value={item.phone}
                    onChange={(event) =>
                      updateContact(index, {
                        phones: contact.phones.map((phone, i) => (i === phoneIndex ? { ...phone, phone: event.target.value } : phone)),
                      })
                    }
                  />
                  <select
                    className={selectClass}
                    value={item.type}
                    onChange={(event) =>
                      updateContact(index, {
                        phones: contact.phones.map((phone, i) => (i === phoneIndex ? { ...phone, type: event.target.value } : phone)),
                      })
                    }
                  >
                    {PHONE_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <button
                type="button"
                className="text-sm text-copper"
                onClick={() => updateContact(index, { phones: [...contact.phones, emptyPhone(contact.phones.length === 0)] })}
              >
                + Add phone
              </button>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="primaryContact" checked={contact.isPrimary} onChange={() => makePrimary(index)} />
              Primary contact
            </label>
          </div>
        ))}
      </section>

      {!client?.id ? (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl">First property</h2>
          <Input name="propertyLabel" placeholder="Property name" defaultValue="Service address" />
          <Input name="line1" placeholder="Street" />
          <Input name="unit" placeholder="Unit" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input name="city" placeholder="City" />
            <Input name="state" placeholder="State" />
            <Input name="postalCode" placeholder="Postal code" />
          </div>
          <Textarea name="accessNotes" placeholder="Gate code or access notes" />
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Billing address</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={billingSame} onChange={(event) => setBillingSame(event.target.checked)} />
          Billing same as property
        </label>
        {!billingSame ? (
          <div className="space-y-2">
            <Input name="billingLine1" placeholder="Street" defaultValue={client?.billingLine1} />
            <Input name="billingLine2" placeholder="Unit" defaultValue={client?.billingLine2} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Input name="billingCity" placeholder="City" defaultValue={client?.billingCity} />
              <Input name="billingState" placeholder="State" defaultValue={client?.billingState} />
              <Input name="billingPostalCode" placeholder="Postal code" defaultValue={client?.billingPostalCode} />
            </div>
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Communication</h2>
        <p className="text-sm text-stone-600">These start from the company defaults. Change them for this client only. Email only.</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="quoteFollowUpEnabled" defaultChecked={comm.quoteFollowUpEnabled} />
          Outstanding quote follow-ups
        </label>
        <Input name="quoteFollowUpDays" defaultValue={comm.quoteFollowUpDays} aria-label="Quote follow-up days" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="invoiceFollowUpEnabled" defaultChecked={comm.invoiceFollowUpEnabled} />
          Overdue invoice follow-ups
        </label>
        <Input name="invoiceFollowUpDays" defaultValue={comm.invoiceFollowUpDays} aria-label="Invoice follow-up days" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="visitReminderEnabled" defaultChecked={comm.visitReminderEnabled} />
          Upcoming assessment and visit reminders
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="jobClosureFollowUpEnabled" defaultChecked={comm.jobClosureFollowUpEnabled} />
          Job closure follow-ups
        </label>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Additional details</h2>
        <Input name="leadSource" placeholder="Lead source" defaultValue={client?.leadSource} />
        <label className="grid gap-1 text-sm">
          Payment terms
          <select name="paymentTerms" className={selectClass} defaultValue={client?.paymentTerms ?? ""}>
            <option value="">Company default</option>
            <option value="DUE_ON_RECEIPT">Due upon receipt</option>
            <option value="NET_7">Net 7</option>
            <option value="NET_15">Net 15</option>
            <option value="NET_30">Net 30</option>
            <option value="NET_45">Net 45</option>
            <option value="NET_60">Net 60</option>
            <option value="END_OF_MONTH">End of the month</option>
          </select>
        </label>
        <Input name="tags" placeholder="Tags, comma separated" defaultValue={client?.tags?.join(", ")} />
        <Textarea
          name="customFields"
          placeholder="Custom fields, one per line as Key: Value"
          defaultValue={client?.customFields?.map((field) => `${field.key}: ${field.value}`).join("\n")}
        />
        <Textarea name="notes" placeholder="Notes" defaultValue={client?.notes} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="allowCardPayments" defaultChecked={client?.allowCardPayments !== false} />
          Allow card payments
        </label>
      </section>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button disabled={pending}>{pending ? "Saving…" : client?.id ? "Save client" : "Create client"}</Button>
    </form>
  );
}
