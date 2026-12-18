"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Download,
  Loader2,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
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

type RawRow = Record<string, unknown>;
type KeyMapRow = {
  id: number;
  variable_name: string | null;
  question_text: string | null;
  code: string | number | null;
  label: string | null;
};

type QuestionMeta = {
  variable: string;
  questionText: string;
  options: { code: string; label: string }[];
};

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

export function QuestionnaireRawTable() {
  const [rows, setRows] = useState<RawRow[]>([]);
  const [keyMap, setKeyMap] = useState<KeyMapRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Dialog state
  const [editingHhid, setEditingHhid] = useState<string | null>(null);
  const [draftResponses, setDraftResponses] = useState<Record<string, string>>({});
  const [dialogSearch, setDialogSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([api.getAllQuestionnaires(), api.getQuestionnaireKeyMap()])
      .then(([rawData, mapData]) => {
        setRows(Array.isArray(rawData) ? rawData : []);
        setKeyMap(Array.isArray(mapData) ? mapData : []);
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load questionnaire data"
        );
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const columns = useMemo(() => {
    if (rows.length === 0) return [];
    const keys = Object.keys(rows[0]);
    return ["hhid", ...keys.filter((k) => k !== "hhid")];
  }, [rows]);

  // Build question metadata map from keyMap
  const questionMetaMap = useMemo(() => {
    const map = new Map<string, QuestionMeta>();

    for (const km of keyMap) {
      const rawVar = (km.variable_name ?? "").trim();
      if (!rawVar) continue;
      const normalized = rawVar.endsWith("_") ? rawVar.slice(0, -1) : rawVar;

      for (const v of [rawVar, normalized]) {
        if (!map.has(v)) {
          map.set(v, {
            variable: v,
            questionText: km.question_text || v,
            options: [],
          });
        }
        const meta = map.get(v)!;
        if (km.question_text && meta.questionText === v) {
          meta.questionText = km.question_text;
        }
        if (km.code !== null && km.code !== undefined && km.code !== "") {
          const codeStr = String(km.code).trim();
          if (!meta.options.some((o) => o.code === codeStr)) {
            meta.options.push({
              code: codeStr,
              label: km.label ?? codeStr,
            });
          }
        }
      }
    }
    return map;
  }, [keyMap]);

  // All questions to show in the dialog (every column in questionnaire_raw except hhid)
  const allQuestions = useMemo(() => {
    const cols = columns.filter((c) => c !== "hhid");
    return cols.map((col) => {
      const direct = questionMetaMap.get(col);
      if (direct) return direct;

      // Fallback for i_2..i_10 member fields using i_1_* template
      const memberMatch = col.match(/^i_(\d+)_(q3_\d+)$/);
      if (memberMatch) {
        const template = questionMetaMap.get(`i_1_${memberMatch[2]}`);
        if (template) {
          return {
            variable: col,
            questionText: template.questionText.replace(
              /^\(1\.\s*respondent\)/i,
              `(Member ${memberMatch[1]})`
            ),
            options: template.options,
          };
        }
      }

      return {
        variable: col,
        questionText: col,
        options: [],
      };
    });
  }, [columns, questionMetaMap]);

  const filteredDialogQuestions = useMemo(() => {
    const q = dialogSearch.trim().toLowerCase();
    if (!q) return allQuestions;
    return allQuestions.filter(
      (item) =>
        item.variable.toLowerCase().includes(q) ||
        item.questionText.toLowerCase().includes(q)
    );
  }, [allQuestions, dialogSearch]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      String(r.hhid ?? "")
        .toLowerCase()
        .includes(q)
    );
  }, [rows, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const openEditDialog = (row: RawRow) => {
    const hhid = String(row.hhid ?? "");
    const draft: Record<string, string> = {};
    for (const col of columns) {
      if (col === "hhid") continue;
      const val = row[col];
      draft[col] = val === null || val === undefined ? "" : String(val);
    }
    setDraftResponses(draft);
    setDialogSearch("");
    setSaveMessage(null);
    setEditingHhid(hhid);
  };

  const handleSaveDialog = async () => {
    if (!editingHhid) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const updated = (await api.saveQuestionnaire({
        hhid: editingHhid,
        responses: draftResponses,
      })) as RawRow;

      setRows((prev) =>
        prev.map((r) =>
          String(r.hhid) === editingHhid ? { ...r, ...updated } : r
        )
      );
      setSaveMessage({
        type: "success",
        text: `Updated questionnaire answers for ${editingHhid}.`,
      });
    } catch (err: unknown) {
      setSaveMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to update answers.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCSV = () => {
    if (columns.length === 0) return;
    const header = columns.join(",");
    const lines = filteredRows.map((row) =>
      columns
        .map((col) => {
          const val = row[col];
          const str = val === null || val === undefined ? "" : String(val);
          const escaped = str.replace(/"/g, '""');
          return /[,"\n]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(",")
    );
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "manage_households_questionnaire.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const startIndex =
    filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, filteredRows.length);

  return (
    <>
      <Card>
        <CardHeader className="border-b pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Manage Households</CardTitle>
              <CardDescription>
                Click any HHID to view and update all questionnaire answers in{" "}
                <span className="font-mono text-xs">questionnaire_raw</span>
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48 sm:w-56">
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

              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setRefreshKey((k) => k + 1)}
                disabled={loading}
              >
                <RefreshCw
                  className={`size-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center gap-2 py-20 text-destructive">
              <p className="text-sm font-medium">Failed to load data</p>
              <p className="text-xs text-muted-foreground">{error}</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
              No household records found.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      {columns.map((col) => {
                        const headerLabel =
                          col === "hhid"
                            ? "HHID"
                            : questionMetaMap.get(col)?.questionText || col;
                        return (
                          <th
                            key={col}
                            title={col}
                            className="max-w-[240px] truncate whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-semibold tracking-wide text-muted-foreground"
                          >
                            {headerLabel}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRows.map((row, idx) => {
                      const hhid = String(row.hhid ?? idx);
                      return (
                        <tr
                          key={hhid}
                          className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                        >
                          {columns.map((col) => {
                            const val = row[col];
                            const display =
                              val === null || val === undefined || val === ""
                                ? "null"
                                : String(val);

                            if (col === "hhid") {
                              return (
                                <td
                                  key={col}
                                  className="whitespace-nowrap px-3 py-2 font-mono text-xs font-semibold"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openEditDialog(row)}
                                    className="text-primary hover:underline"
                                    title="Click to view & edit all questions"
                                  >
                                    {display}
                                  </button>
                                </td>
                              );
                            }

                            return (
                              <td
                                key={col}
                                className={`whitespace-nowrap px-3 py-2 font-mono text-xs ${
                                  display === "null"
                                    ? "text-muted-foreground/60 italic"
                                    : "text-foreground"
                                }`}
                              >
                                {display}
                              </td>
                            );
                          })}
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

      {/* Edit Household Questionnaire Dialog */}
      {editingHhid && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => !saving && setEditingHhid(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border bg-background shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Dialog Header */}
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold">
                  Manage Household —{" "}
                  <span className="font-mono text-primary">{editingHhid}</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  All {allQuestions.length} questions from{" "}
                  <span className="font-mono">questionnaire_raw</span>. Update
                  any answer below and save.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditingHhid(null)}
                disabled={saving}
              >
                <X className="size-4" />
              </Button>
            </div>

            {/* Dialog Search */}
            <div className="border-b px-6 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                <Input
                  placeholder="Search questions..."
                  value={dialogSearch}
                  onChange={(e) => setDialogSearch(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            {/* Dialog Body (All Questions) */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredDialogQuestions.map((q) => {
                  const val = draftResponses[q.variable] ?? "";
                  return (
                    <div
                      key={q.variable}
                      className="space-y-1.5 rounded-lg border bg-card p-3"
                    >
                      <label className="block text-xs font-medium text-foreground">
                        {q.questionText}
                      </label>
                      {q.options.length > 0 ? (
                        <select
                          value={val}
                          onChange={(e) =>
                            setDraftResponses((prev) => ({
                              ...prev,
                              [q.variable]: e.target.value,
                            }))
                          }
                          disabled={saving}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        >
                          <option value="">null</option>
                          {q.options.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setDraftResponses((prev) => ({
                              ...prev,
                              [q.variable]: e.target.value,
                            }))
                          }
                          disabled={saving}
                          placeholder="null"
                          className="h-9 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Dialog Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4">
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

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingHhid(null)}
                  disabled={saving}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSaveDialog()}
                  disabled={saving}
                  className="gap-1.5"
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Save className="size-4" />
                  )}
                  {saving ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
