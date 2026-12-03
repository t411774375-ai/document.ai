"use client";

// 模块三：证据分布可视化与交互式 Top-K 检索配额模拟器。

import { useMemo, useState } from "react";
import { BarChart3Icon, SlidersHorizontalIcon, SparklesIcon } from "lucide-react";
import {
  computeDistributionPercents,
  simulateRetrievalQuota,
  type QuotaSeatAllocation,
} from "@/lib/governance";
import type { GovernanceEvidenceDistribution } from "@/lib/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Code, ToneBadge } from "@/components/common";
import { cn } from "@/lib/utils";

const TOP_K_OPTIONS = [10, 20, 50] as const;

function SeatBar({
  label,
  allocation,
  highlightProse,
}: {
  label: string;
  allocation: QuotaSeatAllocation;
  highlightProse?: boolean;
}) {
  const total = Math.max(1, allocation.total);
  const pPct = (allocation.paragraph / total) * 100;
  const tPct = (allocation.table_cell / total) * 100;
  const fPct = (allocation.figure / total) * 100;

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          正文 <b className={cn(highlightProse && "text-emerald-700 dark:text-emerald-300")}>{allocation.paragraph}</b> ·
          表格 <b>{allocation.table_cell}</b> ·
          图表 <b>{allocation.figure}</b>（共 {allocation.total} 席）
        </span>
      </div>
      <div className="flex h-6 w-full overflow-hidden rounded-md border bg-muted">
        {allocation.paragraph > 0 && (
          <div
            style={{ width: `${pPct}%` }}
            title={`正文段落：${allocation.paragraph} 席（${pPct.toFixed(1)}%）`}
            className="flex items-center justify-center bg-emerald-600 text-[11px] font-medium text-white transition-all duration-300 dark:bg-emerald-500"
          >
            {pPct >= 14 ? `${allocation.paragraph}` : ""}
          </div>
        )}
        {allocation.table_cell > 0 && (
          <div
            style={{ width: `${tPct}%` }}
            title={`表格单元格：${allocation.table_cell} 席（${tPct.toFixed(1)}%）`}
            className="flex items-center justify-center bg-amber-500 text-[11px] font-medium text-white transition-all duration-300 dark:bg-amber-500/90"
          >
            {tPct >= 14 ? `${allocation.table_cell}` : ""}
          </div>
        )}
        {allocation.figure > 0 && (
          <div
            style={{ width: `${fPct}%` }}
            title={`图表：${allocation.figure} 席（${fPct.toFixed(1)}%）`}
            className="flex items-center justify-center bg-sky-600 text-[11px] font-medium text-white transition-all duration-300 dark:bg-sky-500"
          >
            {fPct >= 14 ? `${allocation.figure}` : ""}
          </div>
        )}
      </div>
    </div>
  );
}

function formatDelta(n: number): string {
  if (n > 0) return `+${n} 席`;
  if (n < 0) return `${n} 席`;
  return "不变";
}

export function QuotaSimulator({
  distribution,
  minProseRatio,
  onChangeMinProseRatio,
}: {
  distribution: GovernanceEvidenceDistribution;
  minProseRatio: number;
  onChangeMinProseRatio: (ratio: number) => void;
}) {
  const [topK, setTopK] = useState<number>(20);

  const percents = useMemo(() => computeDistributionPercents(distribution), [distribution]);
  const sim = useMemo(
    () => simulateRetrievalQuota(distribution, topK, minProseRatio),
    [distribution, topK, minProseRatio],
  );

  const ratioPercent = Math.round(minProseRatio * 100);
  const recommendedPercent = Math.round(distribution.recommended_min_prose_quota * 100);
  const tableRatioPercent = (distribution.table_cell_ratio * 100).toFixed(1);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3Icon className="size-4 text-muted-foreground" />
              语料证据模态分布
            </CardTitle>
            <ToneBadge tone={distribution.quota_rebalance_recommended ? "warn" : "good"}>
              表格占比 {tableRatioPercent}%
            </ToneBadge>
          </div>
          <CardDescription>
            统计已索引版本的正文段落（paragraph）、表格单元格（table_cell）与图表（figure）证据占比。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted">
              <div
                style={{ width: `${percents.paragraphPct}%` }}
                className="bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                title={`正文段落：${percents.paragraphPct.toFixed(1)}%`}
              />
              <div
                style={{ width: `${percents.tableCellPct}%` }}
                className="bg-amber-500 transition-all duration-300"
                title={`表格单元格：${percents.tableCellPct.toFixed(1)}%`}
              />
              <div
                style={{ width: `${percents.figurePct}%` }}
                className="bg-sky-600 transition-all duration-300 dark:bg-sky-500"
                title={`图表：${percents.figurePct.toFixed(1)}%`}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div className="rounded-lg border p-2.5">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2.5 rounded-full bg-emerald-600 dark:bg-emerald-500" />
                  正文段落
                </div>
                <div className="mt-1 font-heading text-lg font-semibold tabular-nums">
                  {distribution.paragraph.toLocaleString("zh-CN")}
                </div>
                <div className="text-muted-foreground tabular-nums">{percents.paragraphPct.toFixed(1)}%</div>
              </div>
              <div className="rounded-lg border p-2.5">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2.5 rounded-full bg-amber-500" />
                  表格单元格
                </div>
                <div className="mt-1 font-heading text-lg font-semibold tabular-nums">
                  {distribution.table_cell.toLocaleString("zh-CN")}
                </div>
                <div className="text-muted-foreground tabular-nums">{percents.tableCellPct.toFixed(1)}%</div>
              </div>
              <div className="rounded-lg border p-2.5">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2.5 rounded-full bg-sky-600 dark:bg-sky-500" />
                  图表证据
                </div>
                <div className="mt-1 font-heading text-lg font-semibold tabular-nums">
                  {distribution.figure.toLocaleString("zh-CN")}
                </div>
                <div className="text-muted-foreground tabular-nums">{percents.figurePct.toFixed(1)}%</div>
              </div>
            </div>
          </div>

          <Alert className={distribution.quota_rebalance_recommended ? "border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20" : undefined}>
            <SparklesIcon className="size-4" />
            <AlertTitle>
              {distribution.quota_rebalance_recommended ? "建议开启检索证据配额均衡" : "证据结构较为均衡"}
            </AlertTitle>
            <AlertDescription className="grid gap-2">
              <p>
                {distribution.quota_rebalance_recommended
                  ? `当前表格单元格占全部证据的 ${tableRatioPercent}%，高密度费率/明细表容易在向量 Top-K 召回中挤出审批条件与例外说明正文。推荐将正文保底配额设置为 ${recommendedPercent}%。`
                  : `当前表格单元格占比 ${tableRatioPercent}% 未触发拥挤阈值，可维持默认检索配额或在右侧模拟器验证极端查询场景。`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => onChangeMinProseRatio(distribution.recommended_min_prose_quota)}
                >
                  应用推荐配额（{recommendedPercent}%）
                </Button>
                <span className="text-xs text-muted-foreground">
                  总证据数：{percents.total.toLocaleString("zh-CN")} 条
                </span>
              </div>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <SlidersHorizontalIcon className="size-4 text-muted-foreground" />
              检索配额均衡模拟器
            </CardTitle>
            <div className="flex items-center gap-1" role="group" aria-label="选择检索 Top-K 窗口">
              {TOP_K_OPTIONS.map((k) => (
                <Button
                  key={k}
                  size="xs"
                  variant={topK === k ? "secondary" : "outline"}
                  onClick={() => setTopK(k)}
                >
                  Top-{k}
                </Button>
              ))}
            </div>
          </div>
          <CardDescription>
            调节 <Code>min_prose_ratio</Code> 正文保底配额，实时预览 Top-{topK} 候选池在均衡前后的席位分配变化。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2 rounded-lg border bg-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor="min-prose-ratio-slider" className="font-medium">
                正文保底配额比例（<Code>min_prose_ratio</Code>）
              </label>
              <span className="font-heading text-sm font-semibold tabular-nums">
                {ratioPercent}%（至少保留 {sim.targetProseSeats} 席正文）
              </span>
            </div>
            <input
              id="min-prose-ratio-slider"
              type="range"
              min={0}
              max={80}
              step={5}
              value={ratioPercent}
              onChange={(e) => onChangeMinProseRatio(Number(e.target.value) / 100)}
              className="h-2 w-full cursor-pointer accent-primary"
              aria-label="正文保底配额比例"
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>0%（关闭保底）</span>
              <span>推荐值 {recommendedPercent}%</span>
              <span>80%</span>
            </div>
          </div>

          <div className="grid gap-3">
            <SeatBar label={`开启前 · 原始 Top-${sim.effectiveK} 召回席位`} allocation={sim.baseline} />
            <SeatBar
              label={`开启后 · 配额均衡 Top-${sim.effectiveK} 召回席位`}
              allocation={sim.rebalanced}
              highlightProse={sim.changed}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">席位净变化：</span>
              <ToneBadge tone={sim.delta.paragraph > 0 ? "good" : "neutral"}>
                正文段落 {formatDelta(sim.delta.paragraph)}
              </ToneBadge>
              <ToneBadge tone={sim.delta.table_cell < 0 ? "warn" : "neutral"}>
                表格单元格 {formatDelta(sim.delta.table_cell)}
              </ToneBadge>
              <ToneBadge tone="neutral">图表 {formatDelta(sim.delta.figure)}</ToneBadge>
            </div>
            <span className="text-muted-foreground">
              {sim.changed
                ? `已从高密度表格中释放 ${sim.delta.paragraph} 个正文席位，降低条款漏检风险`
                : "原始正文席位已满足当前保底比例，无需重排配额"}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
