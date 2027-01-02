"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { deleteClientContactAction, saveClientContactAction } from "@/server/actions";
import { PHONE_TYPES, phoneTypeLabel } from "@/lib/client-identity";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ClientContactView = {
  id: string;
  firstName: string;
  lastName: string;
  roleTitle: string;
  isPrimary: boolean;
  emails: { id: string; email: string; label?: string }[];
  phones: { id: string; phone: string; type: string }[];
};

type EmailDraft = { email: string; label: string };
type PhoneDraft = { phone: string; type: string };

type Draft = {
  id?: string;
  firstName: string;
  lastName: string;
  roleTitle: string;
  isPrimary: boolean;
  emails: EmailDraft[];
  phones: PhoneDraft[];
};

const selectClass = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm";

function contactName(contact: { firstName: string; lastName: string }, fallback: string) {
  return [contact.firstName, contact.lastName].filter(Boolean).join(" ") || fallback;
}

function emptyDraft(isPrimary: boolean): Draft {
  return {
    firstName: "",
    lastName: "",
    roleTitle: "",
    isPrimary,
    emails: [{ email: "", label: "" }],
    phones: [{ phone: "", type: "MOBILE" }],
  };
}

function draftFrom(contact: ClientContactView): Draft {
  return {
    id: contact.id,
    firstName: contact.firstName,
    lastName: contact.lastName,
    roleTitle: contact.roleTitle,
    isPrimary: contact.isPrimary,
    emails: contact.emails.length ? contact.emails.map((item) => ({ email: item.email, label: item.label || "" })) : [{ email: "", label: "" }],
    phones: contact.phones.length ? contact.phones.map((item) => ({ phone: item.phone, type: item.type || "MOBILE" })) : [{ phone: "", type: "MOBILE" }],
  };
}

export function ClientContacts({
  clientId,
  clientName,
  contacts,
  propertyLabel = "—",
}: {
  clientId: string;
  clientName: string;
  contacts: ClientContactView[];
  propertyLabel?: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function openAdd() {
    setError(null);
    setDraft(emptyDraft(contacts.length === 0));
  }

  function openEdit(contact: ClientContactView) {
    setError(null);
    setDraft(draftFrom(contact));
  }

  async function save() {
    if (!draft) return;
    setPending(true);
    setError(null);
    const result = await saveClientContactAction({
      clientId,
      id: draft.id,
      firstName: draft.firstName,
      lastName: draft.lastName,
      roleTitle: draft.roleTitle,
      isPrimary: draft.isPrimary,
      emails: draft.emails,
      phones: draft.phones,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(null);
    router.refresh();
  }

  async function remove(contact: ClientContactView) {
    if (contacts.length === 1) {
      window.alert("A client needs at least one contact.");
      return;
    }
    const name = contactName(contact, clientName);
    const next = contacts.find((item) => item.id !== contact.id);
    const nextName = next ? contactName(next, clientName) : "the next contact";
    const prompt = contact.isPrimary
      ? `Delete ${name}? ${nextName} will become the primary contact.`
      : `Delete ${name}? Past emails will keep this recipient's name and address.`;
    if (!window.confirm(prompt)) return;
    setPending(true);
    const result = await deleteClientContactAction(clientId, contact.id, contact.isPrimary);
    setPending(false);
    if (!result.ok) {
      window.alert(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <h2 className="text-sm font-semibold">Contacts</h2>
        <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="Add contact" onClick={openAdd}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500">
            <tr className="border-t border-line">
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Property</th>
              <th className="px-4 py-2 font-medium">Phone</th>
              <th className="px-4 py-2 font-medium">Email</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {contacts.map((contact) => {
              const name = contactName(contact, clientName);
              return (
                <tr key={contact.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <p className="font-semibold">
                      {name}
                      {contact.isPrimary ? <span className="ml-2 text-xs text-copper">Primary</span> : null}
                    </p>
                    {contact.roleTitle ? <p className="text-xs text-stone-500">{contact.roleTitle}</p> : null}
                  </td>
                  <td className="px-4 py-2">{propertyLabel}</td>
                  <td className="px-4 py-2">
                    {contact.phones[0] ? (
                      <a className="text-copper" href={`tel:${contact.phones[0].phone}`}>
                        {contact.phones[0].phone}
                      </a>
                    ) : (
                      "—"
                    )}
                    {contact.phones[0] ? <p className="text-xs text-stone-500">{phoneTypeLabel(contact.phones[0].type)}</p> : null}
                  </td>
                  <td className="px-4 py-2">
                    {contact.emails[0] ? (
                      <a className="break-all text-copper" href={`mailto:${contact.emails[0].email}`}>
                        {contact.emails[0].email}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button type="button" className="rounded-md p-2 text-stone-600 hover:bg-sand" aria-label={`Edit ${name}`} onClick={() => openEdit(contact)}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" className="rounded-md p-2 text-stone-600 hover:bg-sand" aria-label={`Delete ${name}`} disabled={pending} onClick={() => remove(contact)}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="md:hidden">
        {contacts.map((contact) => {
          const name = contactName(contact, clientName);
          return (
            <li key={contact.id} className="border-t border-line px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {name}
                    {contact.isPrimary ? <span className="ml-2 text-xs text-copper">Primary</span> : null}
                  </p>
                  <p className="text-xs text-stone-500">{propertyLabel}</p>
                  {contact.phones[0] ? (
                    <a className="mt-1 block text-sm text-copper" href={`tel:${contact.phones[0].phone}`}>
                      {contact.phones[0].phone}
                    </a>
                  ) : null}
                  {contact.emails[0] ? (
                    <a className="block break-all text-sm text-copper" href={`mailto:${contact.emails[0].email}`}>
                      {contact.emails[0].email}
                    </a>
                  ) : null}
                </div>
                <div className="flex shrink-0">
                  <button type="button" className="rounded-md p-2 text-stone-600" aria-label={`Edit ${name}`} onClick={() => openEdit(contact)}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className="rounded-md p-2 text-stone-600" aria-label={`Delete ${name}`} disabled={pending} onClick={() => remove(contact)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit contact" : "Add contact"}</DialogTitle>
            <DialogDescription>Name, role, emails, and phones for this person.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="contact-first">First name</Label>
                  <Input id="contact-first" value={draft.firstName} onChange={(event) => setDraft({ ...draft, firstName: event.target.value })} />
                </div>
                <div>
                  <Label htmlFor="contact-last">Last name</Label>
                  <Input id="contact-last" value={draft.lastName} onChange={(event) => setDraft({ ...draft, lastName: event.target.value })} />
                </div>
              </div>
              <div>
                <Label htmlFor="contact-role">Role</Label>
                <Input id="contact-role" value={draft.roleTitle} onChange={(event) => setDraft({ ...draft, roleTitle: event.target.value })} />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Emails</p>
                {draft.emails.map((item, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
                    <Input
                      placeholder="Label"
                      aria-label="Email label"
                      value={item.label}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          emails: draft.emails.map((email, i) => (i === index ? { ...email, label: event.target.value } : email)),
                        })
                      }
                    />
                    <Input
                      type="email"
                      placeholder="Email"
                      value={item.email}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          emails: draft.emails.map((email, i) => (i === index ? { ...email, email: event.target.value } : email)),
                        })
                      }
                    />
                  </div>
                ))}
                <button type="button" className="text-sm text-copper" onClick={() => setDraft({ ...draft, emails: [...draft.emails, { email: "", label: "" }] })}>
                  + Add email
                </button>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Phones</p>
                {draft.phones.map((item, index) => (
                  <div key={index} className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
                    <Input
                      placeholder="Phone"
                      value={item.phone}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          phones: draft.phones.map((phone, i) => (i === index ? { ...phone, phone: event.target.value } : phone)),
                        })
                      }
                    />
                    <select
                      className={selectClass}
                      aria-label="Phone label"
                      value={item.type}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          phones: draft.phones.map((phone, i) => (i === index ? { ...phone, type: event.target.value } : phone)),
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
                <button type="button" className="text-sm text-copper" onClick={() => setDraft({ ...draft, phones: [...draft.phones, { phone: "", type: "MOBILE" }] })}>
                  + Add phone
                </button>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.isPrimary}
                  disabled={draft.isPrimary && Boolean(draft.id) && contacts.find((contact) => contact.id === draft.id)?.isPrimary}
                  onChange={(event) => setDraft({ ...draft, isPrimary: event.target.checked })}
                />
                Make primary
              </label>
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                  Save contact
                </Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
