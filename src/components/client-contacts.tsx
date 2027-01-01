"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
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
}: {
  clientId: string;
  clientName: string;
  contacts: ClientContactView[];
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
    <section className="rounded-2xl border border-line bg-paper p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-2xl">Contact info</h2>
        <Button type="button" variant="outline" onClick={openAdd}>
          + Add contact
        </Button>
      </div>
      <ul className="mt-3 grid gap-3">
        {contacts.map((contact) => {
          const name = contactName(contact, clientName);
          return (
            <li key={contact.id} className="rounded-xl border border-line p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {name}
                    {contact.isPrimary ? <span className="ml-2 text-xs text-copper">Primary</span> : null}
                  </p>
                  {contact.roleTitle ? <p className="text-sm text-stone-500">{contact.roleTitle}</p> : null}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="rounded-md p-2 text-stone-600 hover:bg-sand" aria-label={`Edit ${name}`} onClick={() => openEdit(contact)}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="rounded-md p-2 text-stone-600 hover:bg-sand"
                    aria-label={`Delete ${name}`}
                    disabled={pending}
                    onClick={() => remove(contact)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {contact.emails.map((email) => (
                  <li key={email.id} className="min-w-0">
                    <span className="text-xs uppercase tracking-wide text-stone-500">{email.label || "Email"}</span>
                    <a className="mt-0.5 block break-all text-copper" href={`mailto:${email.email}`}>
                      {email.email}
                    </a>
                  </li>
                ))}
                {contact.phones.map((phone) => (
                  <li key={phone.id} className="min-w-0">
                    <span className="text-xs uppercase tracking-wide text-stone-500">{phoneTypeLabel(phone.type)}</span>
                    <a className="mt-0.5 block break-all text-copper" href={`tel:${phone.phone}`}>
                      {phone.phone}
                    </a>
                  </li>
                ))}
              </ul>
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
