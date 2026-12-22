"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CreditCard,
  Loader2,
  Download,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Users,
  Wallet,
  Gift,
  Award,
  Pencil,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { RefreshControl } from "@/components/refresh-control";
import { TableSkeleton, ValueSkeleton } from "@/components/skeletons";
import { api } from "@/lib/api";
import { MonthlyIncentiveEntry } from "./incentive-entry";
import { IncentiveSummary } from "./incentive-summary";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/* ─── Types ─── */
export type PaymentRow = {
  id: string;
  hhid: string;
  name_surname: string | null;
  bank_acc_no: string | null;
  bank_acc_full_name: string | null;
  passport_number: string | null;
  created_at: string | null;
  updated_at: string | null;
  current_state: string | null;
  mode_of_payment: string | null;
  installation_date: string | null;
  incentive: number | string | null;
  one_time_bonus: number | string | null;
  quarterly_performance: number | string | null;
};

type SortField =
  | "hhid"
  | "name_surname"
  | "current_state"
  | "installation_date"
  | "incentive"
  | "one_time_bonus"
  | "quarterly_performance"
  | "created_at";

type SortDir = "asc" | "desc";

type EditDraft = {
  name_surname: string;
  mode_of_payment: string;
  bank_acc_no: string;
  passport_number: string;
  incentive: string;
  one_time_bonus: string;
  quarterly_performance: string;
};

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

/* ─── Helpers ─── */
function toNum(val: number | string | null | undefined): number {
  if (val === null || val === undefined || val === "") return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val);
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatDate(val: string | null | undefined): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getStateBadgeClass(state: string | null | undefined): string {
  const s = (state ?? "").trim().toUpperCase();
  if (s === "PRODUCTION" || s === "ACTIVE" || s === "PAID") {
    return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
  }
  if (s === "INSTALLED" || s === "PENDING") {
    return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
  }
  if (s.includes("TRAINING")) {
    return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  }
  if (s === "DEINSTALLED" || s === "RETIRED" || s === "INACTIVE") {
    return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
  }
  return "bg-muted text-muted-foreground border-border";
}

const CSV_COLUMNS: { key: keyof PaymentRow; label: string }[] = [
  { key: "hhid", label: "HHID" },
  { key: "name_surname", label: "Name & Surname" },
  { key: "current_state", label: "Current State" },
  { key: "mode_of_payment", label: "Mode of Transfer" },
  { key: "bank_acc_no", label: "Bank Account No" },
  { key: "bank_acc_full_name", label: "Bank Account Name" },
  { key: "passport_number", label: "Passport Number" },
  { key: "installation_date", label: "Installation Date" },
  { key: "incentive", label: "Incentive" },
  { key: "one_time_bonus", label: "One-Time Bonus" },
  { key: "quarterly_performance", label: "Quarterly Performance" },
  { key: "created_at", label: "Created At" },
  { key: "updated_at", label: "Updated At" },
];

function formatCsvDate(val: unknown): string {
  if (val === null || val === undefined || val === "") return "";
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().slice(0, 10);
}

function downloadCSV(rows: PaymentRow[]) {
  const DATE_KEYS = new Set<keyof PaymentRow>([
    "installation_date",
    "created_at",
    "updated_at",
  ]);
  const header = CSV_COLUMNS.map((c) => c.label).join(",");
  const lines = rows.map((row) =>
    CSV_COLUMNS.map((col) => {
      const raw = row[col.key];
      const val =
        raw === null || raw === undefined
          ? ""
          : DATE_KEYS.has(col.key)
          ? formatCsvDate(raw)
          : String(raw);
      const escaped = val.replace(/"/g, '""');
      return /[,"\n]/.test(escaped) ? `"${escaped}"` : escaped;
    }).join(",")
  );
  const csv = [header, ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "household_payments.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function HouseholdPaymentsPage() {
  const [activeTab, setActiveTab] = useState<"overview" | "entry" | "summary">("overview");
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState<string>("ALL");
  const [modeFilter, setModeFilter] = useState<string>("ALL");
  const [sortField, setSortField] = useState<SortField>("hhid");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Pagination state
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft>({
    name_surname: "",
    mode_of_payment: "",
    bank_acc_no: "",
    passport_number: "",
    incentive: "",
    one_time_bonus: "",
    quarterly_performance: "",
  });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const requestId = useRef(0);
  const loadPayments = useCallback(async (silent = false) => {
    const id = ++requestId.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await api.getPanelPayments();
      if (id !== requestId.current) return;
      setRows(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err: unknown) {
      if (id !== requestId.current) return;
      if (silent) throw err;
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      // A save can supersede a manual refresh, which must still end its loading state.
      if (!silent || id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const distinctStates = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.current_state) set.add(r.current_state);
    }
    return Array.from(set).sort();
  }, [rows]);

  const distinctModes = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const m = (r.mode_of_payment ?? "").trim();
      if (m) set.add(m);
    }
    return Array.from(set).sort();
  }, [rows]);

  const nullModeCount = useMemo(() => {
    return rows.filter((r) => !(r.mode_of_payment ?? "").trim()).length;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = rows.filter((r) => {
      if (stateFilter !== "ALL" && (r.current_state ?? "") !== stateFilter) {
        return false;
      }
      if (modeFilter === "__NULL__") {
        if ((r.mode_of_payment ?? "").trim() !== "") return false;
      } else if (modeFilter !== "ALL") {
        if ((r.mode_of_payment ?? "").trim() !== modeFilter) return false;
      }
      if (!q) return true;
      return (
        (r.hhid ?? "").toLowerCase().includes(q) ||
        (r.name_surname ?? "").toLowerCase().includes(q) ||
        (r.bank_acc_no ?? "").toLowerCase().includes(q) ||
        (r.bank_acc_full_name ?? "").toLowerCase().includes(q) ||
        (r.passport_number ?? "").toLowerCase().includes(q) ||
        (r.current_state ?? "").toLowerCase().includes(q) ||
        (r.mode_of_payment ?? "").toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (
        sortField === "incentive" ||
        sortField === "one_time_bonus" ||
        sortField === "quarterly_performance"
      ) {
        cmp = toNum(a[sortField]) - toNum(b[sortField]);
      } else if (sortField === "installation_date" || sortField === "created_at") {
        const ta = a[sortField] ? new Date(a[sortField] as string).getTime() : 0;
        const tb = b[sortField] ? new Date(b[sortField] as string).getTime() : 0;
        cmp = ta - tb;
      } else {
        const sa = String(a[sortField] ?? "");
        const sb = String(b[sortField] ?? "");
        cmp = sa.localeCompare(sb);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return sorted;
  }, [rows, search, stateFilter, modeFilter, sortField, sortDir]);

  // Reset to page 1 when filters or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, stateFilter, modeFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.incentive += toNum(r.incentive);
        acc.oneTimeBonus += toNum(r.one_time_bonus);
        acc.quarterly += toNum(r.quarterly_performance);
        return acc;
      },
      { incentive: 0, oneTimeBonus: 0, quarterly: 0 }
    );
  }, [filteredRows]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const startEdit = (row: PaymentRow) => {
    const rowKey = row.id || row.hhid;
    setSaveError(null);
    setEditingId(rowKey);
    setDraft({
      name_surname: row.name_surname ?? "",
      mode_of_payment: row.mode_of_payment ?? "",
      bank_acc_no: row.bank_acc_no ?? "",
      passport_number: row.passport_number ?? "",
      incentive:
        row.incentive !== null && row.incentive !== undefined
          ? String(row.incentive)
          : "",
      one_time_bonus:
        row.one_time_bonus !== null && row.one_time_bonus !== undefined
          ? String(row.one_time_bonus)
          : "",
      quarterly_performance:
        row.quarterly_performance !== null &&
        row.quarterly_performance !== undefined
          ? String(row.quarterly_performance)
          : "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setSaveError(null);
  };

  const saveEdit = async (id: string) => {
    setSavingId(id);
    setSaveError(null);
    const parseInput = (val: string): number | null => {
      const trimmed = val.trim();
      if (trimmed === "") return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    };

    const parseText = (val: string): string | null => {
      const trimmed = val.trim();
      return trimmed === "" ? null : trimmed;
    };

    const nameVal = parseText(draft.name_surname);
    const modeVal = parseText(draft.mode_of_payment);
    const bankAccVal = parseText(draft.bank_acc_no);
    const passportVal = parseText(draft.passport_number);
    const incentiveVal = parseInput(draft.incentive);
    const bonusVal = parseInput(draft.one_time_bonus);
    const quarterlyVal = parseInput(draft.quarterly_performance);

    try {
      await api.updatePanelPayment(id, {
        name_surname: nameVal,
        mode_of_payment: modeVal,
        bank_acc_no: bankAccVal,
        passport_number: passportVal,
        incentive: incentiveVal,
        one_time_bonus: bonusVal,
        quarterly_performance: quarterlyVal,
      });

      // Drop any refresh that started before this save; its rows are out of date.
      requestId.current++;

      // Patch local display state using the values we sent (the response is from
      // hh_incentive_payments and has different column names, so we use draft directly)
      setRows((prev) =>
        prev.map((r) =>
          (r.id || r.hhid) === id
            ? {
                ...r,
                name_surname: nameVal,
                mode_of_payment: modeVal,
                bank_acc_no: bankAccVal,
                passport_number: passportVal,
                incentive: incentiveVal,
                one_time_bonus: bonusVal,
                quarterly_performance: quarterlyVal,
              }
            : r
        )
      );
      setEditingId(null);
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save payment values"
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleEditKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    id: string
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void saveEdit(id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return <ArrowUpDown className="size-3 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="size-3 text-primary" />
    ) : (
      <ArrowDown className="size-3 text-primary" />
    );
  };

  const startIndex = filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, filteredRows.length);

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CreditCard className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Household Payments
            </h1>
            <p className="text-sm text-muted-foreground">
              Payment details, bank accounts, and incentives from{" "}
              <span className="font-mono text-xs">hh_payment_info</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "overview" && !loading && filteredRows.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => downloadCSV(filteredRows)}
            >
              <Download className="size-3.5" />
              CSV
            </Button>
          )}
          {activeTab === "overview" && (
            <RefreshControl
              id="payments"
              onRefresh={loadPayments}
              loading={loading}
              paused={editingId !== null || savingId !== null}
            />
          )}
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="inline-flex rounded-lg border bg-muted/40 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === "overview"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Payment Overview
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("entry")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === "entry"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Monthly Incentive Entry
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("summary")}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === "summary"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Incentive Summary
        </button>
      </div>

      {activeTab === "entry" ? (
        <MonthlyIncentiveEntry />
      ) : activeTab === "summary" ? (
        <IncentiveSummary />
      ) : (
        <>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Households
            </CardTitle>
            <Users className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? <ValueSkeleton /> : filteredRows.length.toLocaleString()}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {rows.length !== filteredRows.length
                ? `Filtered from ${rows.length.toLocaleString()} total`
                : "Total records"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total Incentive
            </CardTitle>
            <Wallet className="size-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? <ValueSkeleton /> : formatMoney(totals.incentive)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sum of incentive
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              One-Time Bonus
            </CardTitle>
            <Gift className="size-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? <ValueSkeleton /> : formatMoney(totals.oneTimeBonus)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sum of one-time bonus
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Quarterly Performance
            </CardTitle>
            <Award className="size-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? <ValueSkeleton /> : formatMoney(totals.quarterly)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sum of quarterly performance
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Table */}
      <Card>
        <CardHeader className="border-b pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search HHID, name, bank account, passport..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={stateFilter === "ALL" ? "default" : "outline"}
                size="sm"
                onClick={() => setStateFilter("ALL")}
              >
                All ({rows.length})
              </Button>
              {distinctStates.map((st) => (
                <Button
                  key={st}
                  variant={stateFilter === st ? "default" : "outline"}
                  size="sm"
                  onClick={() => setStateFilter(st)}
                >
                  {st}
                </Button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted-foreground">
              Mode of Transfer:
            </span>
            <Button
              variant={modeFilter === "ALL" ? "default" : "outline"}
              size="sm"
              onClick={() => setModeFilter("ALL")}
            >
              All
            </Button>
            <Button
              variant={modeFilter === "__NULL__" ? "default" : "outline"}
              size="sm"
              onClick={() => setModeFilter("__NULL__")}
            >
              Null / Empty ({nullModeCount})
            </Button>
            {distinctModes.map((mode) => (
              <Button
                key={mode}
                variant={modeFilter === mode ? "default" : "outline"}
                size="sm"
                onClick={() => setModeFilter(mode)}
              >
                {mode}
              </Button>
            ))}
          </div>

          {saveError && (
            <p className="mt-2 text-xs text-destructive">{saveError}</p>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton columns={10} />
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-2 py-20 text-destructive">
              <p className="text-sm font-medium">Failed to load data</p>
              <p className="text-xs text-muted-foreground">{error}</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
              No payment records match your filters.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("hhid")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          HHID <SortIcon field="hhid" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("name_surname")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Name &amp; Surname <SortIcon field="name_surname" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("current_state")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          State <SortIcon field="current_state" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Mode of Transfer
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Bank Account No
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Bank Account Name
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Passport No
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("installation_date")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Installed <SortIcon field="installation_date" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("incentive")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Incentive <SortIcon field="incentive" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("one_time_bonus")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          One-Time Bonus <SortIcon field="one_time_bonus" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => toggleSort("quarterly_performance")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Quarterly Perf.{" "}
                          <SortIcon field="quarterly_performance" />
                        </button>
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRows.map((row) => {
                      const rowKey = row.id || row.hhid;
                      const isEditing = editingId !== null && editingId === rowKey;
                      const isSaving = savingId !== null && savingId === rowKey;

                      return (
                        <tr
                          key={row.id || row.hhid}
                          className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-foreground">
                            {row.hhid}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-xs text-foreground">
                            {isEditing ? (
                              <Input
                                type="text"
                                value={draft.name_surname}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    name_surname: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="h-7 w-36 text-xs"
                                disabled={isSaving}
                                placeholder="Name & Surname"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 text-left hover:bg-muted"
                                title="Click to edit"
                              >
                                {row.name_surname || "—"}
                              </button>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                            {row.current_state ? (
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${getStateBadgeClass(
                                  row.current_state
                                )}`}
                              >
                                {row.current_state}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-xs text-foreground">
                            {isEditing ? (
                              <Input
                                type="text"
                                value={draft.mode_of_payment}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    mode_of_payment: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="h-7 w-28 text-xs"
                                disabled={isSaving}
                                placeholder="Mode"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 text-left hover:bg-muted"
                                title="Click to edit"
                              >
                                {row.mode_of_payment || "—"}
                              </button>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-muted-foreground">
                            {isEditing ? (
                              <Input
                                type="text"
                                value={draft.bank_acc_no}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    bank_acc_no: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="h-7 w-36 font-mono text-xs"
                                disabled={isSaving}
                                placeholder="Bank Account No"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 text-left hover:bg-muted"
                                title="Click to edit"
                              >
                                {row.bank_acc_no || "—"}
                              </button>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-xs text-foreground">
                            {row.bank_acc_full_name || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-muted-foreground">
                            {isEditing ? (
                              <Input
                                type="text"
                                value={draft.passport_number}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    passport_number: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="h-7 w-28 font-mono text-xs"
                                disabled={isSaving}
                                placeholder="Passport No"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 text-left hover:bg-muted"
                                title="Click to edit"
                              >
                                {row.passport_number || "—"}
                              </button>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                            {formatDate(row.installation_date)}
                          </td>

                          {/* Incentive */}
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-xs font-medium text-foreground">
                            {isEditing ? (
                              <Input
                                type="number"
                                step="any"
                                value={draft.incentive}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    incentive: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="ml-auto h-7 w-24 text-right font-mono text-xs"
                                disabled={isSaving}
                                placeholder="0"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 hover:bg-muted"
                                title="Click to edit"
                              >
                                {formatMoney(row.incentive)}
                              </button>
                            )}
                          </td>

                          {/* One-Time Bonus */}
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-xs font-medium text-foreground">
                            {isEditing ? (
                              <Input
                                type="number"
                                step="any"
                                value={draft.one_time_bonus}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    one_time_bonus: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="ml-auto h-7 w-24 text-right font-mono text-xs"
                                disabled={isSaving}
                                placeholder="0"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 hover:bg-muted"
                                title="Click to edit"
                              >
                                {formatMoney(row.one_time_bonus)}
                              </button>
                            )}
                          </td>

                          {/* Quarterly Performance */}
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-xs font-medium text-foreground">
                            {isEditing ? (
                              <Input
                                type="number"
                                step="any"
                                value={draft.quarterly_performance}
                                onChange={(e) =>
                                  setDraft((d) => ({
                                    ...d,
                                    quarterly_performance: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => handleEditKeyDown(e, rowKey)}
                                className="ml-auto h-7 w-24 text-right font-mono text-xs"
                                disabled={isSaving}
                                placeholder="0"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                className="rounded px-1.5 py-0.5 hover:bg-muted"
                                title="Click to edit"
                              >
                                {formatMoney(row.quarterly_performance)}
                              </button>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="whitespace-nowrap px-4 py-2 text-right">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-7 text-emerald-600 hover:text-emerald-700"
                                  onClick={() => void saveEdit(rowKey)}
                                  disabled={isSaving}
                                  title="Save"
                                >
                                  {isSaving ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <Check className="size-3.5" />
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-7 text-muted-foreground hover:text-destructive"
                                  onClick={cancelEdit}
                                  disabled={isSaving}
                                  title="Cancel"
                                >
                                  <X className="size-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-foreground"
                                onClick={() => startEdit(row)}
                                title="Edit payment values"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Showing{" "}
                    <span className="font-medium text-foreground">
                      {startIndex}–{endIndex}
                    </span>{" "}
                    of{" "}
                    <span className="font-medium text-foreground">
                      {filteredRows.length.toLocaleString()}
                    </span>{" "}
                    records
                  </span>

                  <div className="flex items-center gap-1.5">
                    <span>Rows per page:</span>
                    <div className="inline-flex rounded-md border bg-background p-0.5">
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setPageSize(size)}
                          className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                            pageSize === size
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    Page{" "}
                    <span className="font-medium text-foreground">
                      {safePage}
                    </span>{" "}
                    of{" "}
                    <span className="font-medium text-foreground">
                      {totalPages}
                    </span>
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 px-2 text-xs"
                      onClick={() =>
                        setCurrentPage((p) => Math.max(1, p - 1))
                      }
                      disabled={safePage <= 1}
                    >
                      <ChevronLeft className="size-3.5" />
                      Prev
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 px-2 text-xs"
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={safePage >= totalPages}
                    >
                      Next
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
        </>
      )}
    </div>
  );
}
