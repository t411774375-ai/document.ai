"use client";

// 模块四：制度问题整改台账（按严重程度、问题类别与关键词过滤搜索）。

import { useMemo } from "react";
import { CheckCircle2Icon, FilterXIcon, ListChecksIcon, SearchIcon } from "lucide-react";
import {
  filterGovernanceIssues,
  formatGovernanceCategory,
  SEVERITY_LABEL,
} from "@/lib/governance";
import type {
  EnterpriseKnowledgeBaseAuditReport,
  GovernanceIssueSeverity,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JsonCollapsible, Mono, ToneBadge, type Tone } from "@/components/common";

const SEVERITY_TONE: Record<GovernanceIssueSeverity, Tone> = {
  high: "bad",
  medium: "warn",
  low: "info",
};

const SEVERITY_OPTIONS: (GovernanceIssueSeverity | "all")[] = ["all", "high", "medium", "low"];

export function IssueLedger({
  report,
  severity,
  category,
  query,
  onSeverityChange,
  onCategoryChange,
  onQueryChange,
  onResetFilters,
}: {
  report: EnterpriseKnowledgeBaseAuditReport;
  severity: GovernanceIssueSeverity | "all";
  category: string;
  query: string;
  onSeverityChange: (v: GovernanceIssueSeverity | "all") => void;
  onCategoryChange: (v: string) => void;
  onQueryChange: (v: string) => void;
  onResetFilters: () => void;
}) {
  const counts = useMemo(() => {
    const map = { all: report.issues.length, high: 0, medium: 0, low: 0 };
    for (const issue of report.issues) map[issue.severity] += 1;
    return map;
  }, [report.issues]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const issue of report.issues) set.add(issue.category);
    if (category !== "all") set.add(category);
    return [...set];
  }, [report.issues, category]);

  const filtered = useMemo(
    () => filterGovernanceIssues(report.issues, { severity, category, query }),
    [report.issues, severity, category, query],
  );

  const hasFilter = severity !== "all" || category !== "all" || query.trim().length > 0;

  return (
    <Card id="governance-issue-ledger">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecksIcon className="size-4 text-muted-foreground" />
              制度问题整改台账（{report.issues.length}）
            </CardTitle>
            <CardDescription className="mt-1">
              逐项列明受影响制度、冲突版本、风险成因与可执行修复建议；整改完成后可重新拉取或导入巡检报告复核。
            </CardDescription>
          </div>
          {hasFilter && (
            <Button size="xs" variant="ghost" onClick={onResetFilters}>
              <FilterXIcon className="size-3.5" />
              清空筛选
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="按严重程度筛选">
            {SEVERITY_OPTIONS.map((opt) => {
              const label = opt === "all" ? "全部" : SEVERITY_LABEL[opt];
              const active = severity === opt;
              return (
                <Button
                  key={opt}
                  size="xs"
                  variant={active ? "secondary" : "outline"}
                  onClick={() => onSeverityChange(opt)}
                >
                  {label}（{counts[opt]}）
                </Button>
              );
            })}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <NativeSelect
              aria-label="按问题类别筛选"
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="h-8 min-w-40 text-xs"
            >
              <NativeSelectOption value="all">全部类别（{categories.length}）</NativeSelectOption>
              {categories.map((cat) => (
                <NativeSelectOption key={cat} value={cat}>
                  {formatGovernanceCategory(cat)}
                </NativeSelectOption>
              ))}
            </NativeSelect>

            <div className="relative min-w-56 flex-1 sm:flex-initial">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="搜索制度名、版本、编号或建议…"
                aria-label="搜索整改台账"
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {report.issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-10 text-center">
            <CheckCircle2Icon className="size-7 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm font-medium">当前巡检未发现待整改问题</p>
            <p className="text-xs text-muted-foreground">所有制度版本均满足上线治理门禁要求。</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-center">
            <p className="text-sm font-medium">没有符合当前筛选条件的问题项</p>
            <Button size="xs" variant="outline" onClick={onResetFilters}>
              重置筛选条件
            </Button>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">级别</TableHead>
                <TableHead className="w-36">编号 / 类别</TableHead>
                <TableHead className="w-48">制度名称与版本</TableHead>
                <TableHead>风险成因</TableHead>
                <TableHead>可执行修复建议</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((issue) => (
                <TableRow key={issue.issue_id}>
                  <TableCell className="align-top">
                    <ToneBadge tone={SEVERITY_TONE[issue.severity]}>
                      {SEVERITY_LABEL[issue.severity]}
                    </ToneBadge>
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <div className="grid gap-1">
                      <Mono className="text-muted-foreground">{issue.issue_id}</Mono>
                      <span className="text-xs font-medium">{formatGovernanceCategory(issue.category)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <div className="grid gap-1">
                      <span className="text-sm font-medium leading-snug">{issue.doc_title}</span>
                      <Mono className="text-muted-foreground">{issue.version_label || "—"}</Mono>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-md align-top whitespace-normal text-xs leading-relaxed text-muted-foreground">
                    {issue.detail}
                  </TableCell>
                  <TableCell className="max-w-md align-top whitespace-normal text-xs leading-relaxed">
                    {issue.action}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          显示 {filtered.length} / {report.issues.length} 条整改项
        </span>
        <JsonCollapsible label="查看当前巡检原始 JSON" value={report} />
      </CardFooter>
    </Card>
  );
}
