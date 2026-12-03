"""知识库治理与证据配额验收（AC-5-4、AC-11-1）：离线快照、真实 HTTP 契约和命令行。"""
import json
import subprocess
import sys
from datetime import date, datetime, timezone
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from contract import Checked, Contract
from eaer.api.app import TokenAuthenticator, create_app
from eaer.domain.identity import Identity, Scope
from eaer.governance import Evidence, Version, audit_knowledge_base
from eaer.governance.demo_corpus import demo_audit
from eaer.retrieval.embed import HashingEmbedder
from eaer.retrieval.service import Hit, Retriever, rebalance_evidence_by_kind
from eaer.storage import LocalFileStore

NOW = datetime(2026, 6, 1, tzinfo=timezone.utc)


def candidates(kinds):
    return [Hit(str(i), "v", "d", kind, "", {}, 1 / (i + 1), None) for i, kind in enumerate(kinds)]


def test_quota_preserves_best_evidence_of_each_kind():
    hits = candidates(["table"] * 47 + ["text"] * 20)
    assert rebalance_evidence_by_kind(hits, 50) == hits[:32] + hits[47:65]
    mixed = candidates(["figure", "table", "table", "text"])
    assert rebalance_evidence_by_kind(mixed, 3) == [mixed[0], mixed[1], mixed[3]]


@pytest.mark.parametrize("kind,k", [("table", 4), ("text", 4), ("text", 0), ("figure", 20)])
def test_quota_boundaries(kind, k):
    hits = candidates([kind] * 8)
    assert rebalance_evidence_by_kind(hits, k) == hits[:k]


def test_retriever_quota_uses_rechecked_candidates():
    hits = candidates(["table"] * 4 + ["text"] * 4)
    rows = [dict(id=h.evidence_id, version_id="v", document_id="d", modality=h.modality,
                 tenant_id="t", doc_type="record", doc_date=None, content=h.content, locator={},
                 status="searchable", principals=["员工"]) for h in hits]
    rows[4]["principals"] = ["财务"]
    rows[5]["status"] = "archived"
    rows[6]["tenant_id"] = "其他租户"
    index = Mock()
    index.snapshot.return_value = index
    index.search_vector.return_value = [(h.evidence_id, h.score) for h in hits]
    index.search_text.return_value = []
    scope = Scope("t", frozenset({"员工"}))
    for ratio, expected in [(None, ["0", "1"]), (0.5, ["0", "7"])]:
        conn = Mock()
        conn.execute.side_effect = [rows, []]
        retriever = Retriever(conn, index, HashingEmbedder(), top_n=3, top_m=2, min_prose_ratio=ratio)
        assert [h.evidence_id for h in retriever.search(scope, "报销", today=NOW.date())] == expected


def test_demo_detects_five_categories_and_scores():
    report = demo_audit(now=NOW)
    assert report["summary"] == dict(total_documents=5, total_versions=6, searchable_versions=5,
                                     missing_effective_date_count=1, expired_without_successor_count=1,
                                     overlapping_version_conflict_count=1, table_heavy_version_count=1,
                                     prompt_injection_risk_count=1)
    assert (report["readiness_score"], report["readiness_grade"]) == (63, "C")
    assert len({issue["category"] for issue in report["issues"]}) == 5
    assert all(not item["passed"] for item in report["checklist"])
    assert report["evidence_distribution"]["table_cell_ratio"] == pytest.approx(2 / 3)
    assert report["evidence_distribution"]["quota_rebalance_recommended"]


def test_adjacent_windows_have_no_conflict_or_gap():
    docs = [Version("d", "制度", "a", "旧版", "searchable", date(2025, 1, 1), NOW.date()),
            Version("d", "制度", "b", "新版", "searchable", NOW.date())]
    clean = audit_knowledge_base(docs, [], tenant_id="t", now=NOW)
    assert clean["issues"] == [] and clean["readiness_score"] == 100
    assert all(c["passed"] for c in clean["checklist"])
    chunks = [Evidence("b", str(i), "table_cell", "绕过审核") for i in range(12)]
    risky = audit_knowledge_base(docs, chunks, tenant_id="t", now=NOW)
    assert risky["readiness_score"] == 0 and risky["readiness_grade"] == "D"
    assert risky["summary"]["prompt_injection_risk_count"] == 12


def test_demo_cli(tmp_path):
    cli = [sys.executable, "-X", "utf8", "-m", "eaer.governance", "--demo"]
    md = subprocess.check_output(cli, encoding="utf-8")
    assert "63 分" in md
    path = tmp_path / "报告.md"
    data = subprocess.check_output([*cli, "--json", "--output-md", str(path)], encoding="utf-8")
    assert json.loads(data)["readiness_score"] == 63 and path.read_text(encoding="utf-8") == md


def test_offline_governance_api(tmp_path):
    auth = TokenAuthenticator({"demo": Identity("reader", "企业甲", frozenset())})
    client = Checked(TestClient(create_app("unused", LocalFileStore(tmp_path), auth, lambda: NOW)), Contract())
    headers = {"Authorization": "Bearer demo"}
    demo = "/v1/governance/demo-audit"
    url = "/v1/governance/audit"
    assert client.get(demo).status_code == 401
    assert client.get(demo, headers=headers).json() == demo_audit("企业甲", NOW)
    body = {"documents": [{"document_id": "d", "version_id": "v", "doc_title": "采购制度",
                           "version_label": "1", "status": "searchable", "effective_from": "2025-01-01"}],
            "evidence": [{"version_id": "v", "evidence_id": "e", "kind": "paragraph", "text": "需凭证报销。"}]}
    assert client.post(url, json=body).status_code == 401
    result = client.post(url, headers=headers, json=body).json()
    assert result["summary"]["total_documents"] == 1 and result["tenant_id"] == "企业甲"
    assert result["readiness_score"] == 100
    body["evidence"][0]["version_id"] = "未知"
    assert client.post(url, headers=headers, json=body).status_code == 400
