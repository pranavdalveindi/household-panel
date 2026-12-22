"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Save,
  Search,
  Tv,
  UserCheck,
  Users,
  Wallet,
  X,
  ArrowLeftRight,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { FormSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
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

type QuestionnaireResponse = {
  raw: Record<string, unknown> | null;
  keyMap: KeyMapRow[];
};

type QuestionMeta = {
  variable: string;
  questionText: string;
  options: { code: string; label: string }[];
  section: SectionKey;
};

type SectionKey =
  | "household"
  | "tv"
  | "internet"
  | "viewership"
  | "members"
  | "economic"
  | "other";

const QUESTIONNAIRE_SECTIONS: { key: SectionKey; title: string }[] = [
  { key: "household", title: "1. Household & Location" },
  { key: "tv", title: "2. Televisions & Equipment" },
  { key: "internet", title: "3. Internet & Connectivity" },
  { key: "viewership", title: "4. TV Viewership & Channels" },
  { key: "members", title: "5. Household Members (1–10)" },
  { key: "economic", title: "6. Economic & Socio-Economic" },
  { key: "other", title: "7. Additional Fields" },
];

function classifySection(varName: string): SectionKey {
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
  if (
    v === "q4_1" ||
    v === "q4_2" ||
    v === "q4_3" ||
    v === "q4_3_97" ||
    v === "q_63_s" ||
    v === "q4_10" ||
    v === "q4_11" ||
    v === "q4_12"
  ) {
    return "economic";
  }
  return "other";
}

export default function ManageHouseholdPage() {
  const [hhids, setHhids] = useState<string[]>([]);
  const [loadingHhids, setLoadingHhids] = useState(true);
  const [hhidSearch, setHhidSearch] = useState("");
  const [showSelector, setShowSelector] = useState(true);

  const [selectedHhid, setSelectedHhid] = useState<string>("");
  const [data, setData] = useState<QuestionnaireResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editing state
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Card extend state
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  // Questionnaire filter & collapse state
  const [questionSearch, setQuestionSearch] = useState("");
  const [onlyUnanswered, setOnlyUnanswered] = useState(false);
  const [expandedSections, setExpandedSections] = useState<
    Record<SectionKey, boolean>
  >({
    household: true,
    tv: true,
    internet: true,
    viewership: false,
    members: false,
    economic: true,
    other: false,
  });

  // Load available HHIDs
  useEffect(() => {
    setLoadingHhids(true);
    api
      .getQuestionnaireHhids()
      .then((res: string[]) => {
        setHhids(Array.isArray(res) ? res : []);
      })
      .catch(() => setHhids([]))
      .finally(() => setLoadingHhids(false));
  }, []);

  // Load selected household data
  useEffect(() => {
    if (!selectedHhid) {
      setData(null);
      return;
    }
    setLoadingData(true);
    setError(null);
    setIsEditing(false);
    setSaveFeedback(null);

    api
      .getQuestionnaireByHhid(selectedHhid)
      .then((res: QuestionnaireResponse) => {
        setData(res);
        if (res?.raw) {
          const nextDraft: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.raw)) {
            if (k !== "hhid") {
              nextDraft[k] = v === null || v === undefined ? "" : String(v);
            }
          }
          setDraft(nextDraft);
        } else {
          setDraft({});
        }
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error ? err.message : "Failed to load household data"
        );
      })
      .finally(() => setLoadingData(false));
  }, [selectedHhid]);

  const filteredHhids = useMemo(() => {
    const q = hhidSearch.trim().toLowerCase();
    if (!q) return hhids;
    return hhids.filter((id) => id.toLowerCase().includes(q));
  }, [hhids, hhidSearch]);

  const handleSelectHhid = (id: string) => {
    setSelectedHhid(id);
    setShowSelector(false);
    setHhidSearch("");
  };

  // Build question metadata map from keyMap
  const questionMetaMap = useMemo(() => {
    const map = new Map<string, QuestionMeta>();
    for (const km of data?.keyMap ?? []) {
      const rawVar = (km.variable_name ?? "").trim();
      if (!rawVar) continue;
      const normalized = rawVar.endsWith("_") ? rawVar.slice(0, -1) : rawVar;

      for (const v of [rawVar, normalized]) {
        if (!map.has(v)) {
          map.set(v, {
            variable: v,
            questionText: km.question_text || v,
            options: [],
            section: classifySection(v),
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
  }, [data?.keyMap]);

  const decode = (varName: string, rawVal: unknown): string => {
    if (rawVal === null || rawVal === undefined || rawVal === "") return "—";
    const strVal = String(rawVal).trim();
    const meta = questionMetaMap.get(varName);
    if (meta) {
      const opt = meta.options.find((o) => o.code === strVal);
      if (opt) return opt.label;
    }
    const memberMatch = varName.match(/^i_\d+_(q3_\d+)$/);
    if (memberMatch) {
      const template = questionMetaMap.get(`i_1_${memberMatch[1]}`);
      const opt = template?.options.find((o) => o.code === strVal);
      if (opt) return opt.label;
    }
    return strVal;
  };

  // Extract structured operator-first information
  const { overview, members, allQuestionsBySection } = useMemo(() => {
    const raw = data?.raw ?? {};

    const memberList: {
      index: number;
      gender: string;
      age: string;
      birthdate: string;
      relationship: string;
      frequency: string;
      duration: string;
    }[] = [];

    for (let i = 1; i <= 10; i++) {
      const g = raw[`i_${i}_q3_70`];
      const a = raw[`i_${i}_q3_71`];
      const dob =
        raw[`i_${i}_dob`] ??
        raw[`i_${i}_birthdate`] ??
        raw[`dob_${i}`] ??
        raw[`member_${i}_dob`];
      const r = raw[`i_${i}_q3_72`];
      const f = raw[`i_${i}_q3_7`];
      const d = raw[`i_${i}_q3_8`];

      const hasAny =
        (g !== null && g !== undefined && g !== "" && String(g) !== "0") ||
        (a !== null && a !== undefined && a !== "" && String(a) !== "0") ||
        (r !== null && r !== undefined && r !== "");

      if (hasAny) {
        const ageNum =
          a !== null && a !== undefined && a !== "" ? Number(a) : NaN;
        const estimatedDob =
          dob !== null && dob !== undefined && dob !== ""
            ? String(dob)
            : Number.isFinite(ageNum) && ageNum >= 0
            ? `01/01/${new Date().getFullYear() - ageNum}`
            : "—";

        memberList.push({
          index: i,
          gender: decode(`i_${i}_q3_70`, g),
          age: a !== null && a !== undefined && a !== "" ? String(a) : "—",
          birthdate: estimatedDob,
          relationship: decode(`i_${i}_q3_72`, r),
          frequency: decode(`i_${i}_q3_7`, f),
          duration: decode(`i_${i}_q3_8`, d),
        });
      }
    }

    const overviewData = {
      hhid: selectedHhid,
      respondentName:
        (raw.name_surname as string) ||
        (raw.respondent_name as string) ||
        "Not recorded",
      primaryContact:
        (raw.phone as string) ||
        (raw.contact_no as string) ||
        (raw.primary_contact as string) ||
        "Not recorded",
      alternateContact:
        (raw.alt_phone as string) ||
        (raw.alternate_contact as string) ||
        "Not recorded",
      householdSize: raw.q4_8
        ? String(raw.q4_8)
        : memberList.length > 0
        ? String(memberList.length)
        : "—",
      city: decode("q1_3", raw.q1_3),
      district: decode("q1_3_1", raw.q1_3_1),
      economicStatus: decode("q4_12", raw.q4_12),
      householdStatus: data?.raw ? "Questionnaire Recorded" : "No Record",
      respondentAge: raw.q1_4 ? String(raw.q1_4) : "—",
      respondentGender: decode("q1_2", raw.q1_2),
      decisionMaker: decode("q1_7", raw.q1_7),
      decisionMakerRel: decode("q1_8", raw.q1_8),
      education: decode("q4_1", raw.q4_1),
      maritalStatus: decode("q4_2", raw.q4_2),
      employment: decode("q4_3", raw.q4_3),
      salary: decode("q4_10", raw.q4_10),
      hhIncome: decode("q4_11", raw.q4_11),
      tvCount: decode("q2_1", raw.q2_1),
      mainTvBrand: raw.q2_3 ? String(raw.q2_3) : decode("q_21_s", raw.q_21_s),
      internetType: decode("q2_23", raw.q2_23),
      internetSpeed: decode("q2_24", raw.q2_24),
      internetStable: decode("q2_25", raw.q2_25),
    };

    const grouped: Record<SectionKey, QuestionMeta[]> = {
      household: [],
      tv: [],
      internet: [],
      viewership: [],
      members: [],
      economic: [],
      other: [],
    };

    for (const col of Object.keys(raw)) {
      if (col === "hhid") continue;
      let meta = questionMetaMap.get(col);
      if (!meta) {
        const memberMatch = col.match(/^i_(\d+)_(q3_\d+)$/);
        if (memberMatch) {
          const template = questionMetaMap.get(`i_1_${memberMatch[2]}`);
          if (template) {
            meta = {
              variable: col,
              questionText: template.questionText.replace(
                /^\(1\.\s*respondent\)/i,
                `(Member ${memberMatch[1]})`
              ),
              options: template.options,
              section: "members",
            };
          }
        }
      }
      if (!meta) {
        meta = {
          variable: col,
          questionText: col,
          options: [],
          section: classifySection(col),
        };
      }
      grouped[meta.section].push(meta);
    }

    return {
      overview: overviewData,
      members: memberList,
      allQuestionsBySection: grouped,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, selectedHhid, questionMetaMap]);

  const handleSave = async () => {
    if (!selectedHhid) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const updated = (await api.saveQuestionnaire({
        hhid: selectedHhid,
        responses: draft,
      })) as Record<string, unknown>;

      setData((prev) =>
        prev ? { ...prev, raw: { ...(prev.raw ?? {}), ...updated } } : prev
      );
      setIsEditing(false);
      setSaveFeedback({
        type: "success",
        text: `Saved changes for ${selectedHhid}.`,
      });
    } catch (err: unknown) {
      setSaveFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (data?.raw) {
      const reset: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.raw)) {
        if (k !== "hhid") {
          reset[k] = v === null || v === undefined ? "" : String(v);
        }
      }
      setDraft(reset);
    }
    setIsEditing(false);
    setSaveFeedback(null);
  };

  const toggleSection = (key: SectionKey) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderCardField = (
    varName: string,
    label: string,
    displayValue: string
  ) => {
    const meta = questionMetaMap.get(varName);
    const val = draft[varName] ?? "";

    return (
      <div>
        <span className="text-muted-foreground">{label}</span>
        {isEditing ? (
          meta && meta.options.length > 0 ? (
            <select
              value={val}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, [varName]: e.target.value }))
              }
              disabled={saving}
              className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">null</option>
              {meta.options.map((opt) => (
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
                setDraft((prev) => ({ ...prev, [varName]: e.target.value }))
              }
              disabled={saving}
              placeholder="null"
              className="mt-1 h-8 text-xs"
            />
          )
        ) : (
          <div className="mt-1 rounded-md border bg-muted/20 px-2.5 py-1.5 font-medium text-foreground">
            {displayValue}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ClipboardList className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Manage Household
            </h1>
            <p className="text-sm text-muted-foreground">
              Call centre workspace for household background, member profiles,
              and questionnaire updates
            </p>
          </div>
        </div>

        {selectedHhid && !showSelector && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-lg border border-primary/30 bg-primary/10 px-4 py-1.5 font-mono text-xl font-bold tracking-wide text-primary shadow-xs">
              {selectedHhid}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setShowSelector(true)}
            >
              <ArrowLeftRight className="size-3.5" />
              Switch Household
            </Button>
          </div>
        )}
      </div>

      {/* 1. Household Selection (Hidden once HHID is selected) */}
      {showSelector && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Select Household</CardTitle>
                <CardDescription>
                  Search by HHID to open the household record
                </CardDescription>
              </div>
              {selectedHhid && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowSelector(false)}
                >
                  <X className="mr-1 size-3.5" />
                  Close
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search HHID (e.g. HH1014, HH4002)..."
                value={hhidSearch}
                onChange={(e) => setHhidSearch(e.target.value)}
                className="pl-8"
                autoFocus
              />
            </div>

            {loadingHhids ? (
              <div
                role="status"
                aria-label="Loading households"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8"
              >
                {Array.from({ length: 40 }, (_, i) => (
                  <Skeleton key={i} className="h-[34px]" />
                ))}
              </div>
            ) : filteredHhids.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No matching HHIDs found.
              </p>
            ) : (
              <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                {filteredHhids.slice(0, 120).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectHhid(id)}
                    className={`rounded-md border px-2.5 py-2 text-left font-mono text-xs transition-colors hover:border-primary hover:bg-primary/5 ${
                      id === selectedHhid
                        ? "border-primary bg-primary/10 font-semibold text-primary"
                        : "bg-card text-foreground"
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Selected Household Workspace */}
      {selectedHhid && (
        <>
          {loadingData ? (
            <FormSkeleton />
          ) : error ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-2 py-16 text-destructive">
                <p className="text-sm font-medium">Failed to load household</p>
                <p className="text-xs text-muted-foreground">{error}</p>
              </CardContent>
            </Card>
          ) : !data?.raw ? (
            <Card>
              <CardContent className="py-16 text-center text-sm text-muted-foreground">
                No questionnaire record found for {selectedHhid}.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Action Bar for Editing */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
                <div className="flex items-center gap-2">
                  {saveFeedback && (
                    <p
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        saveFeedback.type === "success"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-destructive"
                      }`}
                    >
                      {saveFeedback.type === "success" ? (
                        <CheckCircle2 className="size-4" />
                      ) : (
                        <AlertCircle className="size-4" />
                      )}
                      {saveFeedback.text}
                    </p>
                  )}
                  {!saveFeedback && (
                    <span className="text-xs text-muted-foreground">
                      {isEditing
                        ? "Editing mode enabled — update fields below and click Save Changes."
                        : "Reviewing household profile and questionnaire responses."}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isEditing ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleCancelEdit}
                        disabled={saving}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        className="gap-1.5"
                        onClick={() => void handleSave()}
                        disabled={saving}
                      >
                        {saving ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Save className="size-3.5" />
                        )}
                        {saving ? "Saving..." : "Save Changes"}
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => {
                        setIsEditing(true);
                        setSaveFeedback(null);
                      }}
                    >
                      <Pencil className="size-3.5" />
                      Edit Household
                    </Button>
                  )}
                </div>
              </div>

              {/* 2. Prominent Selected HHID Banner (replaces stat cards) */}
              <Card>
                <CardContent className="flex flex-col gap-2 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Selected Household
                    </span>
                    <div className="font-mono text-3xl font-bold tracking-wide text-primary">
                      {overview.hhid}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="rounded-md border bg-muted/30 px-2.5 py-1">
                      {overview.city}
                    </span>
                    <span className="rounded-md border bg-muted/30 px-2.5 py-1">
                      Size: {overview.householdSize}
                    </span>
                    <span className="rounded-md border bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-600 dark:text-emerald-400">
                      {overview.householdStatus}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* 3. Important Household Information (All 5 Cards in One Line, Compact) */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                {/* 1. Respondent Information */}
                <Card
                  className={
                    expandedCard === "respondent"
                      ? "md:col-span-2 xl:col-span-5"
                      : ""
                  }
                >
                  <CardHeader className="p-3 pb-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <UserCheck className="size-3.5 text-sky-500 shrink-0" />
                        <CardTitle className="text-xs font-semibold">
                          Respondent Info
                        </CardTitle>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCard((c) =>
                            c === "respondent" ? null : "respondent"
                          )
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={
                          expandedCard === "respondent" ? "Collapse" : "Extend"
                        }
                      >
                        {expandedCard === "respondent" ? (
                          <Minimize2 className="size-3.5" />
                        ) : (
                          <Maximize2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 p-3 pt-0 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">Name</span>
                      <div className="mt-0.5 rounded-md border bg-muted/20 px-2 py-1 font-medium text-foreground">
                        {overview.respondentName}
                      </div>
                    </div>
                    {renderCardField("q1_4", "Age", overview.respondentAge)}
                    {renderCardField("q1_2", "Gender", overview.respondentGender)}
                    {renderCardField("q1_7", "Decision Maker", overview.decisionMaker)}
                    {renderCardField("q1_8", "Relationship", overview.decisionMakerRel)}
                    {renderCardField("q4_1", "Education", overview.education)}
                    {renderCardField("q4_2", "Marital Status", overview.maritalStatus)}
                  </CardContent>
                </Card>

                {/* 2. Contact & Location */}
                <Card
                  className={
                    expandedCard === "contact"
                      ? "md:col-span-2 xl:col-span-5"
                      : ""
                  }
                >
                  <CardHeader className="p-3 pb-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Phone className="size-3.5 text-indigo-500 shrink-0" />
                        <CardTitle className="text-xs font-semibold">
                          Contact &amp; Location
                        </CardTitle>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCard((c) =>
                            c === "contact" ? null : "contact"
                          )
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={
                          expandedCard === "contact" ? "Collapse" : "Extend"
                        }
                      >
                        {expandedCard === "contact" ? (
                          <Minimize2 className="size-3.5" />
                        ) : (
                          <Maximize2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 p-3 pt-0 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">
                        Primary Contact
                      </span>
                      <div className="mt-0.5 rounded-md border bg-muted/20 px-2 py-1 font-medium text-foreground">
                        {overview.primaryContact}
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        Alternate Contact
                      </span>
                      <div className="mt-0.5 rounded-md border bg-muted/20 px-2 py-1 font-medium text-foreground">
                        {overview.alternateContact}
                      </div>
                    </div>
                    {renderCardField("q1_3", "City / Region", overview.city)}
                    {renderCardField("q1_3_1", "District", overview.district)}
                  </CardContent>
                </Card>

                {/* 3. Member Details */}
                <Card
                  className={
                    expandedCard === "members"
                      ? "md:col-span-2 xl:col-span-5"
                      : ""
                  }
                >
                  <CardHeader className="p-3 pb-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Users className="size-3.5 text-emerald-500 shrink-0" />
                        <CardTitle className="text-xs font-semibold">
                          Member Details ({members.length})
                        </CardTitle>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCard((c) =>
                            c === "members" ? null : "members"
                          )
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={
                          expandedCard === "members" ? "Collapse" : "Extend"
                        }
                      >
                        {expandedCard === "members" ? (
                          <Minimize2 className="size-3.5" />
                        ) : (
                          <Maximize2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    {members.length === 0 ? (
                      <p className="px-3 pb-3 text-[11px] text-muted-foreground">
                        No individual member details recorded.
                      </p>
                    ) : (
                      <div className="max-h-60 overflow-auto border-t">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="border-b bg-muted/40">
                              <th className="whitespace-nowrap px-2 py-1 text-left font-semibold uppercase text-muted-foreground">
                                Code
                              </th>
                              <th className="whitespace-nowrap px-2 py-1 text-left font-semibold uppercase text-muted-foreground">
                                Gender
                              </th>
                              <th className="whitespace-nowrap px-2 py-1 text-left font-semibold uppercase text-muted-foreground">
                                Age
                              </th>
                              <th className="whitespace-nowrap px-2 py-1 text-left font-semibold uppercase text-muted-foreground">
                                DOB
                              </th>
                              <th className="whitespace-nowrap px-2 py-1 text-left font-semibold uppercase text-muted-foreground">
                                Rel.
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {members.map((m) => (
                              <tr
                                key={m.index}
                                className="border-b last:border-0 hover:bg-muted/30"
                              >
                                <td className="whitespace-nowrap px-2 py-1 font-mono font-semibold text-primary">
                                  M{m.index}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1">
                                  {m.gender}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1 font-mono">
                                  {m.age}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1 font-mono">
                                  {m.birthdate}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1">
                                  {m.relationship}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* 4. Economic Information */}
                <Card
                  className={
                    expandedCard === "economic"
                      ? "md:col-span-2 xl:col-span-5"
                      : ""
                  }
                >
                  <CardHeader className="p-3 pb-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Wallet className="size-3.5 text-amber-500 shrink-0" />
                        <CardTitle className="text-xs font-semibold">
                          Economic Info
                        </CardTitle>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCard((c) =>
                            c === "economic" ? null : "economic"
                          )
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={
                          expandedCard === "economic" ? "Collapse" : "Extend"
                        }
                      >
                        {expandedCard === "economic" ? (
                          <Minimize2 className="size-3.5" />
                        ) : (
                          <Maximize2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 p-3 pt-0 text-[11px]">
                    {renderCardField("q4_12", "Economic Status", overview.economicStatus)}
                    {renderCardField("q4_3", "Employment", overview.employment)}
                    {renderCardField("q4_10", "Monthly Salary", overview.salary)}
                    {renderCardField("q4_11", "Total HH Income", overview.hhIncome)}
                  </CardContent>
                </Card>

                {/* 5. Television & Internet */}
                <Card
                  className={
                    expandedCard === "tv" ? "md:col-span-2 xl:col-span-5" : ""
                  }
                >
                  <CardHeader className="p-3 pb-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <Tv className="size-3.5 text-rose-500 shrink-0" />
                        <CardTitle className="text-xs font-semibold">
                          TV &amp; Internet
                        </CardTitle>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCard((c) => (c === "tv" ? null : "tv"))
                        }
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        title={expandedCard === "tv" ? "Collapse" : "Extend"}
                      >
                        {expandedCard === "tv" ? (
                          <Minimize2 className="size-3.5" />
                        ) : (
                          <Maximize2 className="size-3.5" />
                        )}
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 p-3 pt-0 text-[11px]">
                    {renderCardField("q2_1", "Number of TVs", overview.tvCount)}
                    {renderCardField("q2_3", "Main TV Brand", overview.mainTvBrand)}
                    {renderCardField("q2_23", "Internet Type", overview.internetType)}
                    {renderCardField("q2_24", "Internet Speed", overview.internetSpeed)}
                    {renderCardField("q2_25", "Internet Stability", overview.internetStable)}
                  </CardContent>
                </Card>
              </div>

              {/* 4. Complete Household Questionnaire (Below Overview & Info) */}
              <Card>
                <CardHeader className="border-b pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-base">
                        Complete Household Questionnaire
                      </CardTitle>
                      <CardDescription>
                        All questionnaire sections and responses for{" "}
                        <span className="font-mono">{selectedHhid}</span>
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-56">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                        <Input
                          placeholder="Search questions..."
                          value={questionSearch}
                          onChange={(e) => setQuestionSearch(e.target.value)}
                          className="pl-8"
                        />
                      </div>
                      <Button
                        variant={onlyUnanswered ? "default" : "outline"}
                        size="sm"
                        onClick={() => setOnlyUnanswered((v) => !v)}
                      >
                        Unanswered Only
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="divide-y p-0">
                  {QUESTIONNAIRE_SECTIONS.map((sec) => {
                    const items = (
                      allQuestionsBySection[sec.key] ?? []
                    ).filter((q) => {
                      const val = draft[q.variable] ?? "";
                      if (onlyUnanswered && val !== "") return false;
                      const search = questionSearch.trim().toLowerCase();
                      if (!search) return true;
                      return (
                        q.questionText.toLowerCase().includes(search) ||
                        q.variable.toLowerCase().includes(search)
                      );
                    });

                    if (items.length === 0) return null;
                    const isOpen = expandedSections[sec.key];

                    return (
                      <div key={sec.key}>
                        <button
                          type="button"
                          onClick={() => toggleSection(sec.key)}
                          className="flex w-full items-center justify-between px-6 py-3.5 text-left hover:bg-muted/30"
                        >
                          <span className="text-sm font-semibold">
                            {sec.title}{" "}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                              ({items.length})
                            </span>
                          </span>
                          {isOpen ? (
                            <ChevronDown className="size-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="size-4 text-muted-foreground" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="space-y-3 bg-muted/10 px-6 pb-5 pt-2">
                            {items.map((q) => {
                              const val = draft[q.variable] ?? "";
                              const isUnanswered = val === "";
                              const displayAnswer = isUnanswered
                                ? "Unanswered"
                                : decode(q.variable, val);

                              return (
                                <div
                                  key={q.variable}
                                  className="rounded-lg border bg-background p-3"
                                >
                                  <div className="mb-1.5 flex items-start justify-between gap-2">
                                    <span className="text-xs font-medium text-foreground">
                                      {q.questionText}
                                    </span>
                                    {isUnanswered && (
                                      <span className="shrink-0 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                        Unanswered
                                      </span>
                                    )}
                                  </div>

                                  {isEditing ? (
                                    q.options.length > 0 ? (
                                      <select
                                        value={val}
                                        onChange={(e) =>
                                          setDraft((prev) => ({
                                            ...prev,
                                            [q.variable]: e.target.value,
                                          }))
                                        }
                                        disabled={saving}
                                        className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                      >
                                        <option value="">null</option>
                                        {q.options.map((opt) => (
                                          <option
                                            key={opt.code}
                                            value={opt.code}
                                          >
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <Input
                                        type="text"
                                        value={val}
                                        onChange={(e) =>
                                          setDraft((prev) => ({
                                            ...prev,
                                            [q.variable]: e.target.value,
                                          }))
                                        }
                                        disabled={saving}
                                        placeholder="null"
                                        className="h-8 text-xs"
                                      />
                                    )
                                  ) : (
                                    <p
                                      className={`text-xs ${
                                        isUnanswered
                                          ? "italic text-muted-foreground"
                                          : "font-semibold text-primary"
                                      }`}
                                    >
                                      {displayAnswer}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
