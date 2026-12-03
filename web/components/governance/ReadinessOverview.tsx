"use client";

// 模块一：建库就绪度总览（评分环、等级、风险概览）与四阶段准入检查清单。

import { AlertTriangleIcon, CheckCircle2Icon, ClipboardCheckIcon, ShieldAlertIcon, XCircleIcon } from "lucide-react";
import { formatTime } from "@/lib/format";
import { CHECKLIST_STATUS_LABEL, READINESS_GRADE_META } from "@/lib/governance";
import type {
  EnterpriseKnowledgeBaseAuditReport,
  GovernanceChecklistStatus,
  ReadinessGrade,
} from "@/lib/types";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Mono, ToneBadge } from "@/components/common";
import { cn } from "@/lib/utils";

const GRADE_STROKE: Record<ReadinessGrade, string> = {
  A: "stroke-emerald-600 dark:stroke-emerald-400",
  B: "stroke-sky-600 dark:stroke-sky-400",
  C: "stroke-amber-500 dark:stroke-amber-400",
  D: "stroke-red-600 dark:stroke-red-400",
};

const GRADE_TEXT: Record<ReadinessGrade, string> = {
  A: "text-emerald-700 dark:text-emerald-300",
  B: "text-sky-700 dark:text-sky-300",
  C: "text-amber-700 dark:text-amber-300",
  D: "text-red-700 dark:text-red-300",
};

const CHECKLIST_TONE: Record<GovernanceChecklistStatus, "good" | "warn" | "bad"> = {
  pass: "good",
  warning: "warn",
  fail: "bad",
};

function ChecklistIcon({ status }: { status: GovernanceChecklistStatus }) {
  if (status === "pass") {
    return <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
  }
  if (status === "warning") {
    return <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />;
  }
  return <XCircleIcon className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />;
}

export function ReadinessOverview({ report }: { report: EnterpriseKnowledgeBaseAuditReport }) {
  const score = Math.max(0, Math.min(100, report.readiness_score));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - score / 100);
  const gradeMeta = READINESS_GRADE_META[report.readiness_grade];

  const highCount = report.issues.filter((i) => i.severity === "high").length;
  const mediumCount = report.issues.filter((i) => i.severity === "medium").length;
  const lowCount = report.issues.filter((i) => i.severity === "low").length;

  const passedSteps = report.checklist.filter((c) => c.passed).length;
  const totalSteps = report.checklist.length;
  const hasFail = report.checklist.some((c) => c.status === "fail" || !c.passed);

  const coveragePct =
    report.summary.total_versions > 0
      ? Math.round((report.summary.searchable_versions / report.summary.total_versions) * 100)
      : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between gap-2 text-base">
            <span className="flex items-center gap-2">
              <ShieldAlertIcon className="size-4 text-muted-foreground" />
              建库就绪度评分
            </span>
            <ToneBadge tone={gradeMeta.tone}>{gradeMeta.label}</ToneBadge>
          </CardTitle>
          <CardDescription>{gradeMeta.summary}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex items-center gap-5">
            <div className="relative flex size-32 shrink-0 items-center justify-center">
              <svg className="size-32 -rotate-90" viewBox="0 0 128 128" role="img" aria-label={`建库就绪度 ${score} 分`}>
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  fill="none"
                  strokeWidth="10"
                  className="stroke-muted"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  fill="none"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className={cn("transition-all duration-500", GRADE_STROKE[report.readiness_grade])}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={cn("font-heading text-3xl font-bold tabular-nums", GRADE_TEXT[report.readiness_grade])}>
                  {score}
                </span>
                <span className="text-[11px] text-muted-foreground">/ 100 分</span>
              </div>
            </div>

            <div className="grid flex-1 gap-2 text-xs">
              <div className="flex items-center justify-between border-b pb-1.5">
                <span className="text-muted-foreground">租户标识</span>
                <Mono>{report.tenant_id}</Mono>
              </div>
              <div className="flex items-center justify-between border-b pb-1.5">
                <span className="text-muted-foreground">可检索覆盖</span>
                <span className="font-medium tabular-nums">
                  {report.summary.searchable_versions}/{report.summary.total_versions}（{coveragePct}%）
                </span>
              </div>
              <div className="flex items-center justify-between border-b pb-1.5">
                <span className="text-muted-foreground">制度总数</span>
                <span className="font-medium tabular-nums">{report.summary.total_documents} 份</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">巡检时间</span>
                <span className="text-right tabular-nums text-muted-foreground">{formatTime(report.generated_at)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs">
            <span className="text-muted-foreground">待整改项分布：</span>
            <ToneBadge tone={highCount > 0 ? "bad" : "good"}>高危 {highCount}</ToneBadge>
            <ToneBadge tone={mediumCount > 0 ? "warn" : "neutral"}>中危 {mediumCount}</ToneBadge>
            <ToneBadge tone={lowCount > 0 ? "info" : "neutral"}>提示 {lowCount}</ToneBadge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardCheckIcon className="size-4 text-muted-foreground" />
                四阶段建库准入清单
              </CardTitle>
              <CardDescription className="mt-1">
                覆盖制度盘点与权限、解析与多层表头、时效与注入拦截、配额与验证准入四个关口。
              </CardDescription>
            </div>
            <ToneBadge tone={hasFail ? (report.readiness_grade === "D" ? "bad" : "warn") : "good"}>
              通过 {passedSteps} / {totalSteps} 阶段
            </ToneBadge>
          </div>
        </CardHeader>
        <CardContent>
          {report.checklist.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无准入清单记录。</p>
          ) : (
            <ol className="grid gap-2.5">
              {report.checklist.map((item, idx) => (
                <li
                  key={`${item.step}-${idx}`}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                    item.status === "fail"
                      ? "border-red-200/80 bg-red-50/40 dark:border-red-900/60 dark:bg-red-950/20"
                      : item.status === "warning"
                        ? "border-amber-200/80 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20"
                        : "bg-card",
                  )}
                >
                  <ChecklistIcon status={item.status} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium leading-snug">{item.step}</p>
                      <div className="flex items-center gap-1.5">
                        <ToneBadge tone={CHECKLIST_TONE[item.status]}>
                          {CHECKLIST_STATUS_LABEL[item.status]}
                        </ToneBadge>
                        {!item.passed && item.status !== "fail" && (
                          <ToneBadge tone="warn">待门禁复核</ToneBadge>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
