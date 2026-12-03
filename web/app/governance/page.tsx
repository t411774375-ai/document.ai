"use client";

// 企业知识库建设与治理中心工作台。
// 优先请求 GET /v1/governance/demo-audit；当后端未启动或离线预览时，自动无缝回退到内置同构示范语料，
// 同时支持切换示范语料、导入/导出符合 EnterpriseKnowledgeBaseAuditReport 契约的巡检 JSON。

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CloudDownloadIcon,
  DownloadIcon,
  FileJsonIcon,
  InfoIcon,
  RefreshCwIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { call } from "@/lib/api";
import { useIdentity } from "@/lib/identity";
import {
  DEMO_GOVERNANCE_PRESETS,
  getDefaultDemoPreset,
  parseGovernanceReport,
} from "@/lib/governance";
import type {
  EnterpriseKnowledgeBaseAuditReport,
  GovernanceIssueSeverity,
} from "@/lib/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { Code, PageTitle, TONE, ToneBadge } from "@/components/common";
import { ReadinessOverview } from "@/components/governance/ReadinessOverview";
import { RiskMetricsMatrix } from "@/components/governance/RiskMetricsMatrix";
import { QuotaSimulator } from "@/components/governance/QuotaSimulator";
import { IssueLedger } from "@/components/governance/IssueLedger";

type SourceMode = "live" | "demo" | "imported";

const SOURCE_META: Record<SourceMode, { label: string; tone: "good" | "info" | "warn" }> = {
  live: { label: "在线后端巡检", tone: "good" },
  demo: { label: "内置示范语料", tone: "info" },
  imported: { label: "已导入巡检 JSON", tone: "warn" },
};

export default function GovernancePage() {
  const { active, ready } = useIdentity();
  const token = active?.token ?? null;
  const defaultPreset = getDefaultDemoPreset();

  const [report, setReport] = useState<EnterpriseKnowledgeBaseAuditReport>(defaultPreset.report);
  const [sourceMode, setSourceMode] = useState<SourceMode>("demo");
  const [presetId, setPresetId] = useState<string>(defaultPreset.id);
  const [sourceDetail, setSourceDetail] = useState<string>(
    "正在尝试连接后端 GET /v1/governance/demo-audit，离线时将自动使用内置示范语料。",
  );
  const [fetching, setFetching] = useState<boolean>(false);

  // 配额模拟器受控比例：切换报告时自动同步为报告推荐值
  const [minProseRatio, setMinProseRatio] = useState<number>(
    defaultPreset.report.evidence_distribution.recommended_min_prose_quota,
  );

  // 整改台账筛选状态
  const [severityFilter, setSeverityFilter] = useState<GovernanceIssueSeverity | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // 导入 JSON 面板状态
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>("");
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyReport = useCallback(
    (next: EnterpriseKnowledgeBaseAuditReport, mode: SourceMode, detail: string) => {
      setReport(next);
      setSourceMode(mode);
      setSourceDetail(detail);
      setMinProseRatio(next.evidence_distribution.recommended_min_prose_quota);
      setSeverityFilter("all");
      setCategoryFilter("all");
      setSearchQuery("");
    },
    [],
  );

  const fetchLiveAudit = useCallback(
    async (silentFallback: boolean) => {
      setFetching(true);
      const res = await call<unknown>(token, "GET", "/v1/governance/demo-audit");
      setFetching(false);

      if (res.ok) {
        const parsed = parseGovernanceReport(res.data);
        if (parsed.ok) {
          applyReport(
            parsed.report,
            "live",
            `已从后端接口 GET /v1/governance/demo-audit 拉取最新巡检结果（租户 ${parsed.report.tenant_id}）。`,
          );
          return;
        }
        setSourceMode("demo");
        setSourceDetail(`后端返回数据未通过契约校验（${parsed.error}），已回退至内置示范语料。`);
        return;
      }

      const reason =
        res.status === 0
          ? "未检测到运行中的后端接口进程"
          : `接口返回 HTTP ${res.status}${res.error?.message ? `（${res.error.message}）` : ""}`;

      if (silentFallback) {
        const preset = DEMO_GOVERNANCE_PRESETS.find((p) => p.id === presetId) ?? getDefaultDemoPreset();
        applyReport(
          preset.report,
          "demo",
          `${reason}，已自动无缝回退至内置示范语料「${preset.name}」，所有图表、配额模拟与台账筛选均可离线完整体验。`,
        );
      } else {
        setSourceDetail(`在线拉取失败：${reason}。当前继续展示现有巡检数据。`);
      }
    },
    [token, presetId, applyReport],
  );

  // 首次加载时自动尝试在线拉取，失败则无缝回退到内置示范语料
  const initialTriedRef = useRef(false);
  useEffect(() => {
    if (!ready || initialTriedRef.current) return;
    initialTriedRef.current = true;
    void fetchLiveAudit(true);
  }, [ready, fetchLiveAudit]);

  const handleSelectPreset = (nextId: string) => {
    setPresetId(nextId);
    const found = DEMO_GOVERNANCE_PRESETS.find((p) => p.id === nextId);
    if (!found) return;
    applyReport(found.report, "demo", `已切换至内置示范语料「${found.name}」：${found.description}`);
  };

  const handleImportSubmit = () => {
    setImportError(null);
    const trimmed = importText.trim();
    if (!trimmed) {
      setImportError("请先粘贴巡检 JSON 或选择本地 .json 文件。");
      return;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(trimmed);
    } catch (e) {
      setImportError(`JSON 语法解析失败：${(e as Error).message}`);
      return;
    }
    const parsed = parseGovernanceReport(raw);
    if (!parsed.ok) {
      setImportError(`巡检报告契约校验未通过：${parsed.error}`);
      return;
    }
    applyReport(
      parsed.report,
      "imported",
      `已载入本地巡检 JSON（租户 ${parsed.report.tenant_id}，共 ${parsed.report.issues.length} 条整改项）。`,
    );
    setImportOpen(false);
    setImportText("");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setImportText(content);
      const raw: unknown = JSON.parse(content);
      const parsed = parseGovernanceReport(raw);
      if (!parsed.ok) {
        setImportError(`文件 ${file.name} 未通过契约校验：${parsed.error}`);
        return;
      }
      applyReport(
        parsed.report,
        "imported",
        `已导入本地文件 ${file.name}（租户 ${parsed.report.tenant_id}，共 ${parsed.report.issues.length} 条整改项）。`,
      );
      setImportOpen(false);
      setImportText("");
    } catch (err) {
      setImportError(`读取或解析文件 ${file.name} 失败：${(err as Error).message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eaer-governance-audit-${report.tenant_id}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleMatrixCategoryClick = (category: string) => {
    setCategoryFilter(category);
    if (category !== "all") {
      document.getElementById("governance-issue-ledger")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const resetFilters = () => {
    setSeverityFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  };

  const sourceMeta = SOURCE_META[sourceMode];

  return (
    <div className="grid gap-4">
      <PageTitle
        title="企业知识库建设与治理中心"
        description="建库上线前体检、四阶段准入评估、检索证据配额模拟与制度问题整改台账。"
      >
        <Button size="sm" variant="default" disabled={fetching} onClick={() => fetchLiveAudit(false)}>
          {fetching ? <Spinner /> : <CloudDownloadIcon />}
          在线拉取后端巡检
        </Button>
        <Button size="sm" variant="outline" onClick={() => { setImportOpen((v) => !v); setImportError(null); }}>
          <UploadIcon />
          导入巡检 JSON
        </Button>
        <Button size="sm" variant="outline" onClick={handleExportJson}>
          <DownloadIcon />
          导出 JSON
        </Button>
      </PageTitle>

      {/* 数据源与示范语料切换操作栏 */}
      <Card size="sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <ToneBadge tone={sourceMeta.tone}>{sourceMeta.label}</ToneBadge>
            <span className="text-muted-foreground">{sourceDetail}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="governance-preset-select" className="text-xs text-muted-foreground">
              内置示范语料
            </label>
            <NativeSelect
              id="governance-preset-select"
              value={presetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="h-8 min-w-52 text-xs"
            >
              {DEMO_GOVERNANCE_PRESETS.map((preset) => (
                <NativeSelectOption key={preset.id} value={preset.id}>
                  {preset.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button
              size="xs"
              variant="ghost"
              title="重新载入当前示范语料"
              onClick={() => handleSelectPreset(presetId)}
            >
              <RefreshCwIcon className="size-3.5" />
              重置示范
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 导入巡检 JSON 面板 */}
      {importOpen && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileJsonIcon className="size-4 text-muted-foreground" />
                导入巡检报告 JSON
              </CardTitle>
              <Button size="xs" variant="ghost" onClick={() => setImportOpen(false)} aria-label="关闭导入面板">
                <XIcon className="size-4" />
              </Button>
            </div>
            <CardDescription>
              支持直接导入 <Code>python -m eaer.governance --demo --json</Code> 或 <Code>GET /v1/governance/demo-audit</Code> 输出的
              <Code>EnterpriseKnowledgeBaseAuditReport</Code> JSON 文件。
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="text-xs file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-muted"
              />
              <span className="text-xs text-muted-foreground">或直接在下方粘贴完整 JSON 文本</span>
            </div>
            <Textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={6}
              className="font-mono text-xs"
              placeholder='{"generated_at": "...", "tenant_id": "t1", "readiness_score": 82, "readiness_grade": "B", ...}'
              aria-label="巡检 JSON 内容"
            />
            {importError && (
              <Alert className={TONE.bad}>
                <InfoIcon />
                <AlertTitle>导入校验失败</AlertTitle>
                <AlertDescription className="text-current/90">{importError}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => { setImportOpen(false); setImportError(null); }}>
              取消
            </Button>
            <Button size="sm" onClick={handleImportSubmit}>
              校验并载入报告
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* 模块一：建库就绪度总览与四阶段准入清单 */}
      <ReadinessOverview report={report} />

      {/* 模块二：治理风险指标矩阵 */}
      <RiskMetricsMatrix
        summary={report.summary}
        activeCategory={categoryFilter}
        onSelectCategory={handleMatrixCategoryClick}
      />

      {/* 模块三：证据分布与检索配额模拟器 */}
      <QuotaSimulator
        distribution={report.evidence_distribution}
        minProseRatio={minProseRatio}
        onChangeMinProseRatio={setMinProseRatio}
      />

      {/* 模块四：制度问题整改台账 */}
      <IssueLedger
        report={report}
        severity={severityFilter}
        category={categoryFilter}
        query={searchQuery}
        onSeverityChange={setSeverityFilter}
        onCategoryChange={setCategoryFilter}
        onQueryChange={setSearchQuery}
        onResetFilters={resetFilters}
      />
    </div>
  );
}
