"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { removeCompanyLogoAction, saveCompanyLogoAction } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LogoForm({ logoUrl, companyName }: { logoUrl: string | null; companyName: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-serif text-2xl">Company logo</h2>
        <p className="mt-1 text-sm text-stone-600">This logo shows on estimates, invoices, PDFs, and the client portal.</p>
      </div>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={companyName} className="h-16 w-auto max-w-full object-contain" />
      ) : (
        <p className="text-sm text-stone-500">No logo yet. The company name is shown until you upload one.</p>
      )}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          void saveCompanyLogoAction(new FormData(event.currentTarget)).then((result) => {
            setPending(false);
            if (!result.ok) {
              setError(result.error ?? "The logo could not be saved.");
              return;
            }
            router.refresh();
          });
        }}
      >
        <div>
          <Label htmlFor="logo">{logoUrl ? "Replace logo" : "Upload logo"}</Label>
          <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" required />
        </div>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <Button disabled={pending}>{pending ? "Saving…" : logoUrl ? "Replace logo" : "Upload logo"}</Button>
      </form>
      {logoUrl ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            setPending(true);
            setError(null);
            void removeCompanyLogoAction().then((result) => {
              setPending(false);
              if (!result.ok) {
                setError(result.error ?? "The logo could not be removed.");
                return;
              }
              router.refresh();
            });
          }}
        >
          Remove logo
        </Button>
      ) : null}
    </div>
  );
}
