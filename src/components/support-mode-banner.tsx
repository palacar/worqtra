import { exitSupportModeAction } from "@/server/actions";
import { Button } from "@/components/ui/button";

export function SupportModeBanner({ companyId, companyName }: { companyId: string; companyName: string }) {
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#9a3412] bg-[#9a3412] px-4 py-2 text-sm text-white sm:px-8">
      <p className="font-medium">Master Support Mode — Viewing {companyName}</p>
      <form action={exitSupportModeAction.bind(null, companyId)}>
        <Button type="submit" size="sm" variant="outline" className="border-white/40 bg-white text-[#9a3412] hover:bg-[#f8fafc]">
          Return to Master Console
        </Button>
      </form>
    </div>
  );
}
