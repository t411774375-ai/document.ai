"""企业制度快照巡检。有效期采用与检索相同的左闭右开区间。"""
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timezone
from itertools import combinations
from typing import Literal

from eaer.domain.injection import suspicious


@dataclass
class Version:
    document_id: str
    doc_title: str
    version_id: str
    version_label: str
    status: Literal["searchable", "archived", "pending_review"]
    effective_from: date | None = None
    effective_until: date | None = None
    effective_from_grade: Literal["explicit", "inferred", "unknown"] = "explicit"
    text: str = ""


@dataclass
class Evidence:
    version_id: str
    evidence_id: str
    kind: Literal["paragraph", "table_cell", "figure"]
    text: str


CHECKS = {
    "missing_effective_date": ("medium", "生效日期", "核对原件并补录明确生效日。"),
    "expired_without_successor": ("high", "到期续版", "请制度负责人确认接替版本或记录终止原因。"),
    "version_conflict": ("high", "版本有效期", "核对新旧版本的交接日期。"),
    "table_heavy": ("low", "证据结构", "建议启用正文保底配额 0.35。"),
    "prompt_injection_risk": ("high", "指令型片段", "复核定位片段，确认来源后再发布。"),
}


def audit_knowledge_base(documents: list[Version], evidence: list[Evidence], *, tenant_id: str,
                         as_of: date | None = None, now: datetime | None = None) -> dict:
    """按版本清单和证据清单巡检。高、中、低风险每项扣 10、5、2 分，最低零分。"""
    now = now or datetime.now(timezone.utc)
    on = as_of or now.date()
    issues = []
    groups = defaultdict(list)
    versions = {}
    counts = Counter()
    distribution = Counter()
    per_version = defaultdict(Counter)

    def flag(category, version, detail):
        severity, _, action = CHECKS[category]
        counts[category] += 1
        issues.append(dict(issue_id=f"{category}-{counts[category]}", severity=severity, category=category,
                           doc_title=version.doc_title, version_label=version.version_label, detail=detail, action=action))

    def scan(version, location, text):
        risks = suspicious(text)
        if risks:
            flag("prompt_injection_risk", version, f"{location}命中{'、'.join(risks)}。")

    for v in sorted(documents, key=lambda v: v.version_id):
        if v.version_id in versions:
            raise ValueError("版本编号重复")
        if v.effective_from and v.effective_until and v.effective_from >= v.effective_until:
            raise ValueError("作废日必须晚于生效日")
        versions[v.version_id] = v
        groups[v.document_id].append(v)
        if v.status == "searchable" and (not v.effective_from or v.effective_from_grade != "explicit"):
            flag("missing_effective_date", v, "可检索版本缺少明确生效日期。")
        scan(v, "版本正文", v.text)

    for group in groups.values():
        searchable = [v for v in group if v.status == "searchable" and v.effective_from]
        expired = [v for v in group if v.status != "pending_review" and v.effective_until and v.effective_until <= on]
        if expired and not any(v.effective_from <= on and (not v.effective_until or on < v.effective_until)
                               for v in searchable):
            last = max(expired, key=lambda v: v.effective_until)
            flag("expired_without_successor", last, f"截至 {on} 无生效接替版本。")
        for a, b in combinations(searchable, 2):
            if ((not a.effective_until or b.effective_from < a.effective_until)
                    and (not b.effective_until or a.effective_from < b.effective_until)):
                flag("version_conflict", a, f"与 {b.version_label} 的有效期重叠。")

    seen = set()
    for item in sorted(evidence, key=lambda e: e.evidence_id):
        if item.version_id not in versions or item.evidence_id in seen:
            raise ValueError("证据引用未知版本或证据编号重复")
        seen.add(item.evidence_id)
        distribution[item.kind] += 1
        per_version[item.version_id][item.kind] += 1
        scan(versions[item.version_id], f"证据 {item.evidence_id} ", item.text)
    for vid, kinds in per_version.items():
        ratio = kinds["table_cell"] / kinds.total()
        if ratio > 0.65:
            flag("table_heavy", versions[vid], f"表格单元格占该版本证据的 {ratio:.1%}。")

    ratio = distribution["table_cell"] / max(1, distribution.total())
    score = max(0, 100 - sum({"high": 10, "medium": 5, "low": 2}[i["severity"]] for i in issues))
    checklist = []
    for category, (severity, title, _) in CHECKS.items():
        n = counts[category]
        status = ("fail" if severity == "high" else "warning") if n else "pass"
        checklist.append(dict(step=title, status=status, passed=not n, detail=f"发现 {n} 项问题。"))
    return dict(generated_at=now.isoformat(), tenant_id=tenant_id, readiness_score=score,
                readiness_grade="A" if score >= 90 else "B" if score >= 80 else "C" if score >= 60 else "D",
                summary=dict(total_documents=len(groups), total_versions=len(versions),
                             searchable_versions=sum(v.status == "searchable" for v in documents),
                             missing_effective_date_count=counts["missing_effective_date"],
                             expired_without_successor_count=counts["expired_without_successor"],
                             overlapping_version_conflict_count=counts["version_conflict"],
                             table_heavy_version_count=counts["table_heavy"],
                             prompt_injection_risk_count=counts["prompt_injection_risk"]),
                evidence_distribution=dict(paragraph=distribution["paragraph"], table_cell=distribution["table_cell"],
                                           figure=distribution["figure"], table_cell_ratio=ratio,
                                           quota_rebalance_recommended=bool(counts["table_heavy"]),
                                           recommended_min_prose_quota=0.35),
                issues=issues, checklist=checklist)
