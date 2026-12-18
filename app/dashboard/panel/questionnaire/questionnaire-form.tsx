"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Loader2,
  Save,
  CheckCircle2,
  AlertCircle,
  Search,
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

type KeyMapRow = {
  id: number;
  variable_name: string | null;
  question_text: string | null;
  code: string | number | null;
  label: string | null;
};

type QuestionField = {
  variable: string;
  question: string;
  options: { code: string; label: string }[];
  section: FormSection;
};

type FormSection =
  | "household"
  | "tv"
  | "internet"
  | "viewership"
  | "members"
  | "economic";

const SECTION_TABS: { key: FormSection; label: string }[] = [
  { key: "household", label: "1. Household & Location" },
  { key: "tv", label: "2. TVs & Equipment" },
  { key: "internet", label: "3. Internet" },
  { key: "viewership", label: "4. TV Viewership" },
  { key: "members", label: "5. Members (1–10)" },
  { key: "economic", label: "6. Economic & Income" },
];

function getFormSection(varName: string): FormSection {
  const v = varName.toLowerCase();
  if (v.startsWith("i_") || v === "q4_8" || v.startsWith("t_q4_9_")) {
    return "members";
  }
  if (v.startsWith("q1_")) return "household";
  if (
    v.startsWith("q2_23") ||
    v.startsWith("q2_24") ||
    v === "q2_25" ||
    v === "q_44_s" ||
    v === "q_45_s"
  ) {
    return "internet";
  }
  if (
    v.startsWith("q2_") ||
    v.startsWith("a_q2_") ||
    v.startsWith("t_q2_") ||
    v.startsWith("q_19") ||
    v.startsWith("q_20") ||
    v.startsWith("q_21") ||
    v.startsWith("q_22") ||
    v.startsWith("q_37")
  ) {
    return "tv";
  }
  if (v.startsWith("q3_") || v.startsWith("s_q3_") || v.startsWith("t_q3_")) {
    return "viewership";
  }
  return "economic";
}

export function QuestionnaireForm({
  existingHhids,
  onSaved,
}: {
  existingHhids: string[];
  onSaved?: (hhid: string) => void;
}) {
  const [keyMap, setKeyMap] = useState<KeyMapRow[]>([]);
  const [loadingSchema, setLoadingSchema] = useState(true);

  const [hhid, setHhid] = useState("");
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [activeSection, setActiveSection] = useState<FormSection>("household");
  const [fieldSearch, setFieldSearch] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setLoadingSchema(true);
    api
      .getQuestionnaireKeyMap()
      .then((rows: KeyMapRow[]) => {
        setKeyMap(Array.isArray(rows) ? rows : []);
      })
      .catch(() => setKeyMap([]))
      .finally(() => setLoadingSchema(false));
  }, []);

  // Build form fields from keyMap
  const fieldsBySection = useMemo(() => {
    const map = new Map<string, QuestionField>();
    const SKIP_META = new Set(["hhcode", "codeim", "instdate", "connectiontype"]);

    for (const km of keyMap) {
      const rawVar = (km.variable_name ?? "").trim();
      if (!rawVar) continue;
      const variable = rawVar.endsWith("_") ? rawVar.slice(0, -1) : rawVar;
      if (SKIP_META.has(variable.toLowerCase())) continue;

      if (!map.has(variable)) {
        map.set(variable, {
          variable,
          question: km.question_text || variable,
          options: [],
          section: getFormSection(variable),
        });
      }
      const field = map.get(variable)!;
      if (km.question_text && field.question === variable) {
        field.question = km.question_text;
      }
      if (km.code !== null && km.code !== undefined && km.code !== "") {
        const codeStr = String(km.code).trim();
        if (!field.options.some((o) => o.code === codeStr)) {
          field.options.push({
            code: codeStr,
            label: km.label ?? codeStr,
          });
        }
      }
    }

    const grouped: Record<FormSection, QuestionField[]> = {
      household: [],
      tv: [],
      internet: [],
      viewership: [],
      members: [],
      economic: [],
    };
    for (const f of map.values()) {
      grouped[f.section].push(f);
    }
    return grouped;
  }, [keyMap]);

  const handleLoadExisting = async (targetHhid: string) => {
    const trimmed = targetHhid.trim();
    if (!trimmed) return;
    setLoadingExisting(true);
    setSaveMessage(null);
    try {
      const res = (await api.getQuestionnaireByHhid(trimmed)) as {
        raw: Record<string, unknown> | null;
      };
      if (res?.raw) {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.raw)) {
          if (k !== "hhid" && v !== null && v !== undefined) {
            next[k] = String(v);
          }
        }
        setResponses(next);
      } else {
        setResponses({});
      }
    } catch {
      // ignore
    } finally {
      setLoadingExisting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedHhid = hhid.trim();
    if (!trimmedHhid) {
      setSaveMessage({ type: "error", text: "Please enter or select an HHID." });
      return;
    }

    setSaving(true);
    setSaveMessage(null);
    try {
      await api.saveQuestionnaire({
        hhid: trimmedHhid,
        responses,
      });
      setSaveMessage({
        type: "success",
        text: `Saved questionnaire for ${trimmedHhid}.`,
      });
      onSaved?.(trimmedHhid);
    } catch (err: unknown) {
      setSaveMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to save questionnaire.",
      });
    } finally {
      setSaving(false);
    }
  };

  const currentFields = useMemo(() => {
    const list = fieldsBySection[activeSection] ?? [];
    const q = fieldSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (f) =>
        f.variable.toLowerCase().includes(q) ||
        f.question.toLowerCase().includes(q)
    );
  }, [fieldsBySection, activeSection, fieldSearch]);

  if (loadingSchema) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-20">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* HHID & Section Selector */}
      <Card>
        <CardHeader className="border-b pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Fill Questionnaire</CardTitle>
              <CardDescription>
                Enter a new or existing HHID to insert or update responses in{" "}
                <span className="font-mono text-xs">questionnaire_raw</span>
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                list="existing-hhids-list"
                placeholder="Enter or select HHID (e.g. HH1014)"
                value={hhid}
                onChange={(e) => setHhid(e.target.value)}
                className="w-56 font-mono text-xs"
              />
              <datalist id="existing-hhids-list">
                {existingHhids.map((id) => (
                  <option key={id} value={id} />
                ))}
              </datalist>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleLoadExisting(hhid)}
                disabled={!hhid.trim() || loadingExisting}
              >
                {loadingExisting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  "Load Existing"
                )}
              </Button>
            </div>
          </div>

          {/* Section Tabs */}
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {SECTION_TABS.map((sec) => (
              <Button
                key={sec.key}
                type="button"
                variant={activeSection === sec.key ? "default" : "outline"}
                size="sm"
                onClick={() => setActiveSection(sec.key)}
              >
                {sec.label}
              </Button>
            ))}
          </div>

          <div className="mt-3 relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Filter questions in this section..."
              value={fieldSearch}
              onChange={(e) => setFieldSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {currentFields.map((field) => (
              <div key={field.variable} className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                    [{field.variable}]
                  </span>
                  {field.question}
                </label>
                {field.options.length > 0 ? (
                  <select
                    value={responses[field.variable] ?? ""}
                    onChange={(e) =>
                      setResponses((prev) => ({
                        ...prev,
                        [field.variable]: e.target.value,
                      }))
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">— Select —</option>
                    {field.options.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.code}: {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    type="text"
                    value={responses[field.variable] ?? ""}
                    onChange={(e) =>
                      setResponses((prev) => ({
                        ...prev,
                        [field.variable]: e.target.value,
                      }))
                    }
                    placeholder="Enter value..."
                    className="h-9 text-xs"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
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
              disabled={saving || !hhid.trim()}
              className="gap-1.5"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? "Saving..." : "Save Questionnaire"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
