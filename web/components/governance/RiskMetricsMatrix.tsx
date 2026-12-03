"use client";

// 模块二：治理风险指标矩阵。点击任意风险项可联动筛选下方整改台账。

import {
  AlertOctagonIcon,
  BookOpenCheckIcon,
  CalendarOffIcon,
  ClockAlertIcon,
  GitCompareArrowsIcon,
  TablePropertiesIcon,
} from "lucide-react";
import type { GovernanceSummary } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { ToneBadge, type Tone } from "@/components/common";
import { cn } from "@/lib/utils";

interface MetricCardSpec {
  id: string;
  label: string;
  value: number;
  unit: string;
  hint: string;
  tone: Tone;
  statusText: string;
  categoryFilter: string | null;
  icon: typeof BookOpenCheckIcon;
}

export function RiskMetricsMatrix({
  summary,
  activeCategory,
  onSelectCategory,
}: {
  summary: GovernanceSummary;
  activeCategory: string;
  onSelectCategory: (category: string) => void;
}) {
  const unsearchable = Math.max(0, summary.total_versions - summary.searchable_versions);

  const cards: MetricCardSpec[] = [
    {
      id: "searchable_versions",
      label: "可检索制度版本",
      value: summary.searchable_versions,
      unit: `/ ${summary.total_versions} 版`,
      hint: `共 ${summary.total_documents} 份制度，${unsearchable > 0 ? `另有 ${unsearchable} 版待审核或归档` : "全部版本均已可检索"}`,
      tone: unsearchable === 0 ? "good" : "info",
      statusText: unsearchable === 0 ? "全部就绪" : `${unsearchable} 版未上线`,
      categoryFilter: null,
      icon: BookOpenCheckIcon,
    },
    {
      id: "missing_effective_date",
      label: "缺失生效期版本",
      value: summary.missing_effective_date_count,
      unit: "个版本",
      hint: "缺少明确生效日会导致时效核验降级为未验证（unknown）",
      tone: summary.missing_effective_date_count === 0 ? "good" : "warn",
      statusText: summary.missing_effective_date_count === 0 ? "完整" : "需补录",
      categoryFilter: "missing_effective_date",
      icon: CalendarOffIcon,
    },
    {
      id: "expired_without_successor",
      label: "制度过期断档",
      value: summary.expired_without_successor_count,
      unit: "份制度",
      hint: "制度已过作废日且无接续版本，当前时点提问将触发拒答",
      tone: summary.expired_without_successor_count === 0 ? "good" : "warn",
      statusText: summary.expired_without_successor_count === 0 ? "无断档" : "存在断档",
      categoryFilter: "expired_without_successor",
      icon: ClockAlertIcon,
    },
    {
      id: "overlapping_version_conflict",
      label: "多版本时效重叠",
      value: summary.overlapping_version_conflict_count,
      unit: "处冲突",
      hint: "新旧版本有效期重叠且未建替代链，检索易混用旧口径",
      tone: summary.overlapping_version_conflict_count === 0 ? "good" : "bad",
      statusText: summary.overlapping_version_conflict_count === 0 ? "零冲突" : "高危阻断",
      categoryFilter: "overlapping_version_conflict",
      icon: GitCompareArrowsIcon,
    },
    {
      id: "table_heavy_version",
      label: "表格主导版本",
      value: summary.table_heavy_version_count,
      unit: "个版本",
      hint: "大量费率/明细单元格在向量检索中易挤占正文审批条款",
      tone: summary.table_heavy_version_count <= 1 ? "good" : "warn",
      statusText: summary.table_heavy_version_count <= 1 ? "结构均衡" : "建议配额均衡",
      categoryFilter: "table_heavy_version",
      icon: TablePropertiesIcon,
    },
    {
      id: "prompt_injection_risk",
      label: "疑似提示注入风险",
      value: summary.prompt_injection_risk_count,
      unit: "处告警",
      hint: "文档内嵌指令型语句，须人工核查并在引用时强制 Verified",
      tone: summary.prompt_injection_risk_count === 0 ? "good" : "bad",
      statusText: summary.prompt_injection_risk_count === 0 ? "安全" : "高危告警",
      categoryFilter: "prompt_injection_risk",
      icon: AlertOctagonIcon,
    },
  ];

  return (
    <section aria-label="治理风险指标矩阵" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((item) => {
        const Icon = item.icon;
        const isSelected = item.categoryFilter !== null && activeCategory === item.categoryFilter;
        const clickable = item.categoryFilter !== null;
        return (
          <Card
            key={item.id}
            size="sm"
            role={clickable ? "button" : undefined}
            tabIndex={clickable ? 0 : undefined}
            onClick={() => {
              if (!clickable || !item.categoryFilter) return;
              onSelectCategory(isSelected ? "all" : item.categoryFilter);
            }}
            onKeyDown={(e) => {
              if (!clickable || !item.categoryFilter) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectCategory(isSelected ? "all" : item.categoryFilter);
              }
            }}
            className={cn(
              "transition-all",
              clickable && "cursor-pointer hover:border-foreground/30 hover:shadow-xs",
              isSelected && "ring-2 ring-primary/50 border-primary/50",
            )}
          >
            <CardContent className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Icon className="size-3.5" />
                  {item.label}
                </span>
                <ToneBadge tone={item.tone}>{item.statusText}</ToneBadge>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-heading text-2xl font-bold tabular-nums">{item.value}</span>
                <span className="text-xs text-muted-foreground">{item.unit}</span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {item.hint}
                {clickable && (
                  <span className="ml-1 text-foreground/70">
                    {isSelected ? "（已筛选台账，再次点击取消）" : "（点击筛选台账）"}
                  </span>
                )}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
