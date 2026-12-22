"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Search } from "lucide-react";
import { RefreshControl } from "@/components/refresh-control";
import { TableSkeleton } from "@/components/skeletons";
import { api } from "@/lib/api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type RawIncentiveRow = {
  id?: string;
  hhid: string;
  year: number;
  one_time_bonus?: number | string | null;
  quarterly_performance?: number | string | null;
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
};

const MONTHS = [
  { key: "jan", label: "Jan" },
  { key: "feb", label: "Feb" },
  { key: "mar", label: "Mar" },
  { key: "apr", label: "Apr" },
  { key: "may", label: "May" },
  { key: "jun", label: "Jun" },
  { key: "jul", label: "Jul" },
  { key: "aug", label: "Aug" },
  { key: "sep", label: "Sep" },
  { key: "oct", label: "Oct" },
  { key: "nov", label: "Nov" },
  { key: "dec", label: "Dec" },
] as const;

function formatAmount(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function IncentiveSummary() {
  const [rawRows, setRawRows] = useState<RawIncentiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("ALL");

  const requestId = useRef(0);
  const loadIncentives = useCallback(async (silent = false) => {
    const id = ++requestId.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await api.getIncentivePayments();
      if (id !== requestId.current) return;
      setRawRows(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err: unknown) {
      if (id !== requestId.current) return;
      if (silent) throw err;
      setError(err instanceof Error ? err.message : "Failed to load incentive summary");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIncentives();
  }, [loadIncentives]);

  const distinctYears = useMemo(() => {
    const set = new Set<number>();
    for (const r of rawRows) {
      if (r.year) set.add(Number(r.year));
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [rawRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawRows.filter((r) => {
      if (yearFilter !== "ALL" && String(r.year) !== yearFilter) return false;
      if (q && !(r.hhid ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rawRows, search, yearFilter]);

  // Only show month columns that have at least one non-null value in the filtered rows
  const activeMonths = useMemo(() => {
    return MONTHS.filter((m) =>
      filteredRows.some((r) => {
        const val = r[m.key as keyof RawIncentiveRow];
        return val !== null && val !== undefined && val !== "";
      })
    );
  }, [filteredRows]);

  const handleDownloadCSV = () => {
    const headers = [
      "HHID",
      "Year",
      "One-Time Bonus",
      ...activeMonths.map((m) => m.label),
    ];
    const lines = filteredRows.map((row) =>
      [
        row.hhid,
        row.year,
        row.one_time_bonus ?? "",
        ...activeMonths.map(
          (m) => row[m.key as keyof RawIncentiveRow] ?? ""
        ),
      ]
        .map((v) => {
          const s = String(v).replace(/"/g, '""');
          return /[,"\n]/.test(s) ? `"${s}"` : s;
        })
        .join(",")
    );
    const csv = [headers.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "incentive_summary.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader className="border-b pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Incentive Summary</CardTitle>
            <CardDescription>
              Households with recorded incentives and one-time bonuses from{" "}
              <span className="font-mono text-xs">hh_incentive_payments</span>
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-44 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search HHID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>

            {!loading && filteredRows.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={handleDownloadCSV}
              >
                <Download className="size-3.5" />
                CSV
              </Button>
            )}

            <RefreshControl
              id="incentive-summary"
              onRefresh={loadIncentives}
              loading={loading}
            />
          </div>
        </div>

        {/* Year filter pills */}
        {distinctYears.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted-foreground">
              Year:
            </span>
            <Button
              variant={yearFilter === "ALL" ? "default" : "outline"}
              size="sm"
              onClick={() => setYearFilter("ALL")}
            >
              All ({rawRows.length})
            </Button>
            {distinctYears.map((yr) => (
              <Button
                key={yr}
                variant={yearFilter === String(yr) ? "default" : "outline"}
                size="sm"
                onClick={() => setYearFilter(String(yr))}
              >
                {yr}
              </Button>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {loading ? (
          <TableSkeleton columns={8} />
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-destructive">
            <p className="text-sm font-medium">Failed to load data</p>
            <p className="text-xs text-muted-foreground">{error}</p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
            No incentive records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    HHID
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Year
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    One-Time Bonus
                  </th>
                  {activeMonths.map((m) => (
                    <th
                      key={m.key}
                      className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={`${row.hhid}-${row.year}`}
                    className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-foreground">
                      {row.hhid}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {row.year}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs font-medium text-foreground">
                      {formatAmount(row.one_time_bonus)}
                    </td>
                    {activeMonths.map((m) => (
                      <td
                        key={m.key}
                        className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs font-medium text-foreground"
                      >
                        {formatAmount(row[m.key as keyof RawIncentiveRow])}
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
  );
}
