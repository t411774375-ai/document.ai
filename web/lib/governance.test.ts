// 企业知识库治理中心前端逻辑单元测试：覆盖 JSON 契约校验、证据配额模拟与问题台账筛选。

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeDistributionPercents,
  DEMO_GOVERNANCE_PRESETS,
  filterGovernanceIssues,
  formatGovernanceCategory,
  parseGovernanceReport,
  simulateRetrievalQuota,
} from "./governance.ts";

describe("parseGovernanceReport 契约校验", () => {
  it("所有内置示范语料均应通过共享 JSON 契约校验", () => {
    assert.ok(DEMO_GOVERNANCE_PRESETS.length >= 2);
    for (const preset of DEMO_GOVERNANCE_PRESETS) {
      const res = parseGovernanceReport(preset.report);
      assert.equal(res.ok, true, `示范语料 ${preset.id} 应校验通过`);
      if (res.ok) {
        assert.equal(res.report.tenant_id, preset.report.tenant_id);
        assert.equal(res.report.readiness_grade, preset.report.readiness_grade);
        assert.equal(res.report.issues.length, preset.report.issues.length);
        assert.equal(res.report.checklist.length, preset.report.checklist.length);
      }
    }
  });

  it("缺失必填字段或非法枚举值时应返回可读的中文报错", () => {
    const base = structuredClone(DEMO_GOVERNANCE_PRESETS[0].report) as unknown as Record<string, unknown>;
    assert.equal(parseGovernanceReport(null).ok, false);

    assert.equal(parseGovernanceReport({ ...base, readiness_score: 63.5 }).ok, false);
    const issue = DEMO_GOVERNANCE_PRESETS[0].report.issues[0];
    assert.equal(parseGovernanceReport({ ...base, issues: [{ ...issue, category: "非法类别" }] }).ok, false);

    const badGrade = { ...base, readiness_grade: "E" };
    const r1 = parseGovernanceReport(badGrade);
    assert.equal(r1.ok, false);
    if (!r1.ok) assert.match(r1.error, /readiness_grade/);

    const badScore = { ...base, readiness_score: 120 };
    const r2 = parseGovernanceReport(badScore);
    assert.equal(r2.ok, false);
    if (!r2.ok) assert.match(r2.error, /readiness_score/);

    const badSeverity = {
      ...base,
      issues: [{ ...DEMO_GOVERNANCE_PRESETS[0].report.issues[0], severity: "critical" }],
    };
    const r3 = parseGovernanceReport(badSeverity);
    assert.equal(r3.ok, false);
    if (!r3.ok) assert.match(r3.error, /issues\[0\]/);
  });
});

describe("simulateRetrievalQuota 证据配额模拟器", () => {
  it("在表格占主导的语料中提高正文保底比例应释放正文席位并保持总席位守恒", () => {
    const dist = DEMO_GOVERNANCE_PRESETS[0].report.evidence_distribution;
    const sim = simulateRetrievalQuota(dist, 20, 0.35);

    assert.equal(sim.effectiveK, 20);
    assert.equal(sim.baseline.total, 20);
    assert.equal(sim.rebalanced.total, 20);
    assert.ok(sim.baseline.table_cell > sim.baseline.paragraph);
    assert.equal(sim.rebalanced.paragraph, 7); // ceil(20 * 0.35) = 7
    assert.ok(sim.delta.paragraph > 0);
    assert.ok(sim.delta.table_cell < 0);
    assert.equal(sim.delta.paragraph + sim.delta.table_cell + sim.delta.figure, 0);
    assert.equal(sim.changed, true);
  });

  it("保留图表席位，并支持空的检索窗口", () => {
    const dist = { ...DEMO_GOVERNANCE_PRESETS[0].report.evidence_distribution,
      paragraph: 5, table_cell: 5, figure: 90 };
    const sim = simulateRetrievalQuota(dist, 20, 0.5);
    assert.equal(sim.rebalanced.figure, sim.baseline.figure);
    assert.equal(sim.delta.paragraph, 1);
    assert.equal(simulateRetrievalQuota(dist, 0, 0.5).effectiveK, 0);
  });

  it("当原始正文席位已达到保底比例时不触发配额重排", () => {
    const readyDist = DEMO_GOVERNANCE_PRESETS[1].report.evidence_distribution;
    const sim = simulateRetrievalQuota(readyDist, 20, 0.3);

    assert.equal(sim.changed, false);
    assert.deepEqual(sim.rebalanced, sim.baseline);
    assert.equal(sim.delta.paragraph, 0);
  });

  it("语料证据总数小于 Top-K 时有效席位不超过语料上限", () => {
    const small = {
      paragraph: 4,
      table_cell: 8,
      figure: 0,
      table_cell_ratio: 0.67,
      quota_rebalance_recommended: true,
      recommended_min_prose_quota: 0.5,
    };
    const sim = simulateRetrievalQuota(small, 50, 0.5);
    assert.equal(sim.effectiveK, 12);
    assert.equal(sim.rebalanced.total, 12);
    assert.equal(sim.rebalanced.paragraph, 4); // 受限于语料实际正文段落上限
    assert.equal(sim.rebalanced.table_cell, 8);
  });
});

describe("filterGovernanceIssues 与占比计算", () => {
  it("支持按严重程度、类别与关键词组合过滤", () => {
    const issues = DEMO_GOVERNANCE_PRESETS[0].report.issues;

    const highOnly = filterGovernanceIssues(issues, { severity: "high" });
    assert.ok(highOnly.length > 0);
    assert.ok(highOnly.every((i) => i.severity === "high"));

    const byCat = filterGovernanceIssues(issues, { category: "prompt_injection_risk" });
    assert.equal(byCat.length, 1);
    assert.equal(byCat[0].issue_id, "GOV-002");

    const byQuery = filterGovernanceIssues(issues, { query: "差旅费" });
    assert.ok(byQuery.some((i) => i.doc_title.includes("差旅费")));

    assert.equal(formatGovernanceCategory("prompt_injection_risk"), "疑似提示注入");
    assert.equal(formatGovernanceCategory("自定义类别"), "自定义类别");
  });

  it("证据分布百分比之和应为 100%", () => {
    const pct = computeDistributionPercents(DEMO_GOVERNANCE_PRESETS[0].report.evidence_distribution);
    assert.equal(pct.total, 342 + 1218 + 64);
    assert.ok(Math.abs(pct.paragraphPct + pct.tableCellPct + pct.figurePct - 100) < 1e-9);
  });
});
