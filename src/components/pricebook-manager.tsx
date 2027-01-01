"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { money } from "@/lib/format";
import { priceFromCost } from "@/lib/pricebook-math";

type Item = {
  id: string;
  kind: "SERVICE" | "MATERIAL" | "LABOR";
  name: string;
  description: string;
  unitCostCents: number;
  markupPercent: number;
  unitPriceCents: number;
  taxable: boolean;
  archived: boolean;
};

type Preset = {
  id: string;
  name: string;
  title: string;
  description: string;
  items: { name: string; description: string; quantity: number; unitPriceCents: number; pricebookItemId: string | null }[];
};

export function PricebookManager({ items, presets }: { items: Item[]; presets: Preset[] }) {
  const [tab, setTab] = useState<"SERVICE" | "MATERIAL" | "LABOR" | "PRESETS">("SERVICE");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"active" | "archived" | "all">("active");
  const [sort, setSort] = useState<"name" | "price">("name");
  const [rows, setRows] = useState(items);
  const [presetRows, setPresetRows] = useState(presets);
  const visible = useMemo(() => {
    return rows
      .filter((item) => item.kind === tab)
      .filter((item) => (status === "all" ? true : status === "archived" ? item.archived : !item.archived))
      .filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => (sort === "price" ? a.unitPriceCents - b.unitPriceCents : a.name.localeCompare(b.name)));
  }, [rows, tab, status, query, sort]);

  async function saveItem(form: FormData) {
    const unitCostCents = Math.round((Number(form.get("unitCost")) || 0) * 100);
    const markupPercent = Number(form.get("markup")) || 0;
    const override = String(form.get("unitPrice") ?? "").trim();
    const response = await fetch("/api/pricebook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: tab === "PRESETS" ? "SERVICE" : tab,
        name: String(form.get("name") ?? ""),
        description: String(form.get("description") ?? ""),
        unitCostCents,
        markupPercent,
        unitPriceCents: override ? Math.round(Number(override) * 100) : null,
        taxable: form.get("taxable") === "on",
      }),
    });
    const payload = (await response.json()) as { item?: Item };
    if (payload.item) setRows((current) => [...current.filter((item) => item.id !== payload.item!.id), payload.item!]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["SERVICE", "MATERIAL", "LABOR"] as const).map((kind) => (
          <Button key={kind} type="button" variant={tab === kind ? "default" : "outline"} onClick={() => setTab(kind)}>
            {kind === "SERVICE" ? "Services" : kind === "MATERIAL" ? "Materials" : "Labor"}
          </Button>
        ))}
        <Button type="button" variant={tab === "PRESETS" ? "default" : "outline"} onClick={() => setTab("PRESETS")}>
          Preset services
        </Button>
        <a className="inline-flex h-10 items-center rounded-lg border border-line px-3 text-sm" href="/api/pricebook/export">
          Export CSV
        </a>
      </div>
      {tab !== "PRESETS" ? (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pricing guide" />
            <select className="h-10 rounded-lg border border-line px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </select>
            <select className="h-10 rounded-lg border border-line px-3 text-sm" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
              <option value="name">Sort by name</option>
              <option value="price">Sort by price</option>
            </select>
          </div>
          <form
            className="grid gap-2 rounded-2xl border border-line bg-paper p-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void saveItem(new FormData(event.currentTarget));
              event.currentTarget.reset();
            }}
          >
            <Input name="name" placeholder="Name" required />
            <Input name="description" placeholder="Description" />
            <Input name="unitCost" placeholder="Unit cost" inputMode="decimal" />
            <Input name="markup" placeholder="Markup %" inputMode="decimal" />
            <Input name="unitPrice" placeholder="Unit price override" inputMode="decimal" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="taxable" defaultChecked /> Taxable
            </label>
            <Button type="submit">Add item</Button>
          </form>
          <form
            className="rounded-2xl border border-line bg-paper p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const file = (event.currentTarget.elements.namedItem("csv") as HTMLInputElement).files?.[0];
              if (!file) return;
              void file.text().then((csv) =>
                fetch("/api/pricebook", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv }) }).then(() => window.location.reload()),
              );
            }}
          >
            <Label htmlFor="csv">Import CSV</Label>
            <Input id="csv" name="csv" type="file" accept=".csv,text/csv" />
            <Button className="mt-2" type="submit" variant="outline">
              Import
            </Button>
          </form>
          <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-stone-500">
                  <th className="px-4 py-2">Name</th>
                  <th className="px-4 py-2">Cost</th>
                  <th className="px-4 py-2">Markup</th>
                  <th className="px-4 py-2">Price</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id} className="border-t border-line">
                    <td className="px-4 py-2">
                      <p className="font-medium">{item.name}</p>
                      <p className="text-stone-500">{item.description}</p>
                    </td>
                    <td className="px-4 py-2">{money(item.unitCostCents)}</td>
                    <td className="px-4 py-2">{item.markupPercent}%</td>
                    <td className="px-4 py-2">{money(item.unitPriceCents)}</td>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        className="text-copper"
                        onClick={() => {
                          void fetch("/api/pricebook", {
                            method: "POST",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ ...item, archived: !item.archived }),
                          }).then(() => setRows((current) => current.map((row) => (row.id === item.id ? { ...row, archived: !row.archived } : row))));
                        }}
                      >
                        {item.archived ? "Archived" : "Active"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length === 0 ? <p className="px-4 py-6 text-sm text-stone-500">No pricing guide items in this view.</p> : null}
          </div>
        </>
      ) : (
        <PresetEditor
          items={rows.filter((item) => item.kind !== "SERVICE" && !item.archived)}
          presets={presetRows}
          onSaved={(preset) => setPresetRows((current) => [...current.filter((row) => row.id !== preset.id), preset])}
        />
      )}
      <p className="text-xs text-stone-500">Computed price uses cost plus markup, for example {money(priceFromCost(4000, 25))} from $40.00 at 25%.</p>
    </div>
  );
}

function PresetEditor({
  items,
  presets,
  onSaved,
}: {
  items: Item[];
  presets: Preset[];
  onSaved: (preset: Preset) => void;
}) {
  const [name, setName] = useState("Electric water heater replacement");
  const [lines, setLines] = useState([{ name: "", description: "", quantity: "1", unitPrice: "", pricebookItemId: "" }]);
  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {presets.length === 0 ? <li className="text-sm text-stone-500">No preset services yet. Build one from pricing guide materials and labor.</li> : null}
        {presets.map((preset) => (
          <li key={preset.id} className="rounded-xl border border-line bg-paper p-3 text-sm">
            <p className="font-medium">{preset.name}</p>
            <p className="text-stone-500">
              {preset.items.map((item) => `${item.name} ${item.quantity} x ${money(item.unitPriceCents)}`).join(" + ")}
            </p>
          </li>
        ))}
      </ul>
      <div className="space-y-2 rounded-2xl border border-line bg-paper p-4">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Preset name" />
        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-4">
            <select
              className="h-10 rounded-lg border border-line px-2 text-sm"
              value={line.pricebookItemId}
              onChange={(event) => {
                const item = items.find((row) => row.id === event.target.value);
                setLines((current) =>
                  current.map((row, rowIndex) =>
                    rowIndex === index
                      ? { ...row, pricebookItemId: event.target.value, name: item?.name ?? row.name, description: item?.description ?? row.description, unitPrice: item ? (item.unitPriceCents / 100).toFixed(2) : row.unitPrice }
                      : row,
                  ),
                );
              }}
            >
              <option value="">From materials or labor</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <Input value={line.name} onChange={(event) => setLines((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, name: event.target.value } : row)))} placeholder="Line name" />
            <Input value={line.quantity} onChange={(event) => setLines((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, quantity: event.target.value } : row)))} />
            <Input value={line.unitPrice} onChange={(event) => setLines((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, unitPrice: event.target.value } : row)))} />
          </div>
        ))}
        <Button type="button" variant="outline" onClick={() => setLines((current) => [...current, { name: "", description: "", quantity: "1", unitPrice: "", pricebookItemId: "" }])}>
          Add preset line
        </Button>
        <Button
          type="button"
          onClick={() => {
            void fetch("/api/pricebook/presets", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                name,
                title: name,
                description: name,
                items: lines.map((line) => ({
                  name: line.name,
                  description: line.description,
                  quantity: Number(line.quantity) || 1,
                  unitPriceCents: Math.round((Number(line.unitPrice) || 0) * 100),
                  pricebookItemId: line.pricebookItemId || null,
                })),
              }),
            })
              .then((response) => response.json())
              .then((payload: { preset?: Preset }) => {
                if (payload.preset) onSaved(payload.preset);
              });
          }}
        >
          Save preset
        </Button>
      </div>
    </div>
  );
}
