import { AccountForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/db";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const viewer = await requireViewer();
  const user = await prisma.user.findUnique({ where: { id: viewer.userId } });
  if (!user) return null;
  return (
    <div className="max-w-lg">
      <PageHeader eyebrow="You" title="Account" description={user.email} />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <AccountForm name={user.name} phone={user.phone} />
      </div>
    </div>
  );
}
