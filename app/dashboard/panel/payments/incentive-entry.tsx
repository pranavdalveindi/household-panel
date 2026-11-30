"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronsUpDown,
  Loader2,
  Save,
  Search,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type HhidOption = {
  hhid: string;
  name_surname: string | null;
};

type IncentiveRow = {
  id?: string;
  hhid: string;
  year: number;
  jan?: number | string | null;
  feb?: number | string | null;
  mar?: number | string | null;
  apr?: number | string | null;
  may?: number | string | null;
  jun?: number | string | null;
  jul?: number | string | null;
  aug?: number | string | null;
  sep?: number | string | null;
  oct?: number | string | null;
  nov?: number | string | null;
  dec?: number | string | null;
  updated_at?: string | null;
};

const MONTHS = [
  { key: "jan", label: "January" },
  { key: "feb", label: "February" },
  { key: "mar", label: "March" },
  { key: "apr", label: "April" },
  { key: "may", label: "May" },
  { key: "jun", label: "June" },
  { key: "jul", label: "July" },
  { key: "aug", label: "August" },
  { key: "sep", label: "September" },
  { key: "oct", label: "October" },
  { key: "nov", label: "November" },
  { key: "dec", label: "December" },
] as const;

function formatVal(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function MonthlyIncentiveEntry() {
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear, currentYear + 1];

  const [hhids, setHhids] = useState<HhidOption[]>([]);
  const [loadingHhids, setLoadingHhids] = useState(true);

  // Searchable HHID dropdown state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [hhidSearch, setHhidSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Form state
  const [selectedHhid, setSelectedHhid] = useState("");
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<string>(
    MONTHS[new Date().getMonth()]?.key ?? "jan"
  );
  const [amount, setAmount] = useState("");

  // Save state
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Summary table state
  const [existingRows, setExistingRows] = useState<IncentiveRow[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(false);

  // Fetch HHIDs from hh_payment_info
  useEffect(() => {
    setLoadingHhids(true);
    api
      .getPaymentHhids()
      .then((data: HhidOption[]) => {
        setHhids(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        setHhids([]);
      })
      .finally(() => setLoadingHhids(false));
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch existing entries when selectedHhid changes — fetch ALL years for this hhid
  const fetchSummary = async (hhid: string) => {
    if (!hhid) {
      setExistingRows([]);
      return;
    }
    setLoadingSummary(true);
    try {
      // No year filter — fetch all rows for this hhid
      const data = (await api.getIncentivePayments(hhid)) as IncentiveRow[];
      const list = Array.isArray(data) ? data : [];
      setExistingRows(list);

      // Pre-fill month amount input from the row matching the currently selected year
      const rowForYear = list.find((r) => Number(r.year) === selectedYear);
      if (rowForYear) {
        const monthVal = rowForYear[selectedMonth as keyof IncentiveRow];
        setAmount(
          monthVal !== null && monthVal !== undefined ? String(monthVal) : ""
        );
      } else {
        setAmount("");
      }
    } catch {
      setExistingRows([]);
    } finally {
      setLoadingSummary(false);
    }
  };

  useEffect(() => {
    void fetchSummary(selectedHhid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedHhid]);

  // When year changes, re-prefill the month input from already-fetched rows
  useEffect(() => {
    const rowForYear = existingRows.find((r) => Number(r.year) === selectedYear);
    if (rowForYear) {
      const monthVal = rowForYear[selectedMonth as keyof IncentiveRow];
      setAmount(
        monthVal !== null && monthVal !== undefined ? String(monthVal) : ""
      );
    } else {
      setAmount("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, selectedMonth, existingRows]);

  const filteredHhids = useMemo(() => {
    const q = hhidSearch.trim().toLowerCase();
    if (!q) return hhids.slice(0, 100);
    return hhids
      .filter(
        (h) =>
          h.hhid.toLowerCase().includes(q) ||
          (h.name_surname ?? "").toLowerCase().includes(q)
      )
      .slice(0, 100);
  }, [hhids, hhidSearch]);

  const selectedHhidLabel = useMemo(() => {
    if (!selectedHhid) return "Select HHID...";
    const found = hhids.find((h) => h.hhid === selectedHhid);
    return found?.name_surname
      ? `${found.hhid} — ${found.name_surname}`
      : selectedHhid;
  }, [selectedHhid, hhids]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHhid) {
      setSaveMessage({ type: "error", text: "Please select an HHID first." });
      return;
    }

    const parseNum = (val: string): number | null => {
      const t = val.trim();
      if (t === "") return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };

    setSaving(true);
    setSaveMessage(null);
    try {
      const saved = (await api.upsertIncentivePayment({
        hhid: selectedHhid,
        year: selectedYear,
        month: selectedMonth,
        amount: parseNum(amount),
      })) as IncentiveRow;

      // Merge the saved row into existing rows (upsert by year)
      setExistingRows((prev) => {
        const without = prev.filter((r) => Number(r.year) !== Number(saved.year));
        return [saved, ...without].sort((a, b) => Number(b.year) - Number(a.year));
      });
      const monthLabel =
        MONTHS.find((m) => m.key === selectedMonth)?.label ?? selectedMonth;
      setSaveMessage({
        type: "success",
        text: `Saved ${monthLabel} ${selectedYear} incentive for ${selectedHhid}.`,
      });
    } catch (err: unknown) {
      setSaveMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to save incentive payment.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Entry Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Monthly Incentive Payment Entry
          </CardTitle>
          <CardDescription>
            Insert or update monthly incentive in{" "}
            <span className="font-mono text-xs">hh_incentive_payments</span>
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Searchable HHID Dropdown */}
              <div className="space-y-1.5" ref={dropdownRef}>
                <label className="text-xs font-medium text-muted-foreground">
                  HHID <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((o) => !o)}
                    className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <span className="truncate font-mono text-xs">
                      {loadingHhids ? "Loading HHIDs..." : selectedHhidLabel}
                    </span>
                    <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                  </button>

                  {dropdownOpen && (
                    <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover text-popover-foreground shadow-md">
                      <div className="flex items-center border-b px-2.5 py-2">
                        <Search className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
                        <input
                          type="text"
                          value={hhidSearch}
                          onChange={(e) => setHhidSearch(e.target.value)}
                          placeholder="Search HHID or name..."
                          className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                          autoFocus
                        />
                      </div>
                      <div className="max-h-60 overflow-y-auto p-1">
                        {filteredHhids.length === 0 ? (
                          <div className="py-4 text-center text-xs text-muted-foreground">
                            No matching HHID found.
                          </div>
                        ) : (
                          filteredHhids.map((item) => {
                            const isSelected = item.hhid === selectedHhid;
                            return (
                              <button
                                key={item.hhid}
                                type="button"
                                onClick={() => {
                                  setSelectedHhid(item.hhid);
                                  setDropdownOpen(false);
                                  setSaveMessage(null);
                                }}
                                className={`flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent ${
                                  isSelected ? "bg-accent font-medium" : ""
                                }`}
                              >
                                <span className="truncate">
                                  <span className="font-mono">{item.hhid}</span>
                                  {item.name_surname ? (
                                    <span className="ml-2 text-muted-foreground">
                                      {item.name_surname}
                                    </span>
                                  ) : null}
                                </span>
                                {isSelected && (
                                  <Check className="ml-2 size-3.5 shrink-0 text-primary" />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Year Dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Year <span className="text-destructive">*</span>
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Month Dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Month <span className="text-destructive">*</span>
                </label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {MONTHS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Monthly Incentive Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Amount for Month (
                  {MONTHS.find((m) => m.key === selectedMonth)?.label})
                </label>
                <Input
                  type="number"
                  step="any"
                  placeholder="e.g. 1000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div>
                {saveMessage && (
                  <p
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      saveMessage.type === "success"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-destructive"
                    }`}
                  >
                    {saveMessage.type === "success" ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : (
                      <AlertCircle className="size-3.5" />
                    )}
                    {saveMessage.text}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                disabled={saving || !selectedHhid}
                className="gap-1.5"
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {saving ? "Saving..." : "Save Incentive"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Summary Table for Selected HHID & Year */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Existing Entries{" "}
            {selectedHhid ? `for ${selectedHhid} (${selectedYear})` : ""}
          </CardTitle>
          <CardDescription>
            All monthly incentive values recorded for the selected household and
            year
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {!selectedHhid ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              Select an HHID above to view existing incentive entries.
            </div>
          ) : loadingSummary ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : existingRows.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              No incentive entries found for {selectedHhid} in {selectedYear}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Year
                    </th>
                    {MONTHS.map((m) => (
                      <th
                        key={m.key}
                        className={`whitespace-nowrap px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wide ${
                          m.key === selectedMonth
                            ? "text-primary"
                            : "text-muted-foreground"
                        }`}
                      >
                        {m.key}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {existingRows.map((row) => (
                    <tr
                      key={`${row.hhid}-${row.year}`}
                      className="border-b last:border-0 hover:bg-muted/30"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold">
                        {row.year}
                      </td>
                      {MONTHS.map((m) => (
                        <td
                          key={m.key}
                          className={`whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs ${
                            m.key === selectedMonth
                              ? "bg-primary/5 font-semibold text-primary"
                              : "text-foreground"
                          }`}
                        >
                          {formatVal(row[m.key as keyof IncentiveRow])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
