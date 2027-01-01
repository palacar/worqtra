import Link from "next/link";
import { CopyTextButton } from "@/components/copy-text-button";
import { PageHeader } from "@/components/page-header";
import { SettingsNav } from "@/components/settings-nav";
import { Button } from "@/components/ui/button";
import { accessRole } from "@/lib/guards";
import { langOf } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { createFormAction, deleteFormAction, duplicateFormAction, setDefaultFormAction } from "@/server/form-actions";
import { listForms } from "@/server/forms";
import { appBaseUrl } from "@/server/url";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  return { title: langOf(viewer) === "es" ? "Formularios" : "Forms" };
}

export default async function SettingsFormsPage() {
  const viewer = await requireViewer();
  const forms = await listForms(viewer);
  const baseUrl = await appBaseUrl();
  const spanish = langOf(viewer) === "es";
  const role = accessRole(viewer);
  return (
    <div>
      <SettingsNav current="forms" showTeam={can(role, "team.manage")} spanish={spanish} />
      <PageHeader
        eyebrow={spanish ? "Configuración" : "Settings"}
        title={spanish ? "Formularios" : "Forms"}
        description={
          spanish
            ? "Formularios de reserva y solicitud para su sitio web. Los envíos se convierten en clientes y solicitudes."
            : "Booking and request forms for your website. Submissions become clients and requests."
        }
        actions={
          <form action={createFormAction}>
            <Button type="submit">{spanish ? "+ Nuevo formulario" : "+ Add new form"}</Button>
          </form>
        }
      />
      <div className="overflow-hidden rounded-2xl border border-line bg-paper">
        {forms.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-stone-500">
            {spanish ? "Aún no hay formularios. Agregue uno para recibir solicitudes desde su sitio web." : "No forms yet. Add one to collect requests from your website."}
          </p>
        ) : null}
        <ul>
          {forms.map((form) => (
            <li key={form.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
              <div>
                <Link className="font-medium text-copper" href={`/settings/forms/${form.id}`}>
                  {form.name}
                </Link>
                <p className="text-sm text-stone-500">{form._count.submissions} submissions</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <form action={setDefaultFormAction.bind(null, form.id)}>
                  <Button type="submit" variant={form.isDefault ? "default" : "outline"}>
                    {form.isDefault ? "Default" : "Make default"}
                  </Button>
                </form>
                <details className="relative">
                  <summary className="cursor-pointer rounded-lg border border-line px-3 py-2 text-sm">...</summary>
                  <div className="absolute right-0 z-10 mt-1 w-44 rounded-lg border border-line bg-white p-2 shadow-sm">
                    <Link className="block px-2 py-1 text-sm" href={`/settings/forms/${form.id}`}>
                      Edit
                    </Link>
                    <form action={duplicateFormAction.bind(null, form.id)}>
                      <button className="block w-full px-2 py-1 text-left text-sm" type="submit">
                        Duplicate
                      </button>
                    </form>
                    <CopyTextButton value={`${baseUrl}/p/forms/${form.id}`} label="Copy link" />
                    <Link className="block px-2 py-1 text-sm" href={`/settings/forms/${form.id}#share`}>
                      Embed code
                    </Link>
                    <form action={deleteFormAction.bind(null, form.id)}>
                      <button className="block w-full px-2 py-1 text-left text-sm text-red-700" type="submit">
                        Delete
                      </button>
                    </form>
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
