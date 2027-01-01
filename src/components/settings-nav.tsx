import Link from "next/link";

export function SettingsNav({
  current,
  showTeam,
  spanish = false,
}: {
  current: "settings" | "forms" | "team";
  showTeam: boolean;
  spanish?: boolean;
}) {
  const items = [
    { id: "settings" as const, href: "/settings", label: spanish ? "Configuración" : "Settings" },
    { id: "forms" as const, href: "/settings/forms", label: spanish ? "Formularios" : "Forms" },
    ...(showTeam ? [{ id: "team" as const, href: "/settings/team", label: spanish ? "Equipo" : "Team" }] : []),
  ];
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label={spanish ? "Configuración" : "Settings"}>
      {items.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className={`rounded-lg px-3 py-2 text-sm ${current === item.id ? "bg-copper text-white" : "border border-line bg-paper"}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
