"use client";

import { DEFAULT_MASTER_PERMISSIONS, MASTER_ABILITIES, MASTER_ABILITY_LABELS, type MasterPermissions } from "@/lib/master-permissions";

export function MasterPermissionToggles({
  value,
  onChange,
}: {
  value: MasterPermissions;
  onChange: (next: MasterPermissions) => void;
}) {
  return (
    <div className="space-y-2">
      {MASTER_ABILITIES.map((ability) => (
        <label key={ability} className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={value[ability]}
            onChange={(event) => onChange({ ...value, [ability]: event.target.checked })}
          />
          <span>{MASTER_ABILITY_LABELS[ability]}</span>
        </label>
      ))}
    </div>
  );
}

export function defaultMasterPermissionState() {
  return { ...DEFAULT_MASTER_PERMISSIONS };
}
