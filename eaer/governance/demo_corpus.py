"""用于工作台和命令行的企业制度样例。"""
from datetime import date

from .audit import Evidence, Version, audit_knowledge_base


def demo_audit(tenant_id="demo", now=None):
    start = date(2025, 1, 1)
    documents = [
        Version("travel", "员工差旅报销管理制度", "travel20", "v2.0", "searchable", start, date(2026, 3, 1)),
        Version("travel", "员工差旅报销管理制度", "travel21", "v2.1", "searchable", date(2026, 2, 1)),
        Version("purchase", "采购审批权限手册", "purchase3", "v3.0", "searchable", start),
        Version("security", "信息安全与数据分级规范", "security1", "v1.0", "archived", start, date(2026, 1, 1)),
        Version("vendor", "供应商引入规范", "vendor1", "v1.0", "searchable", start),
        Version("leave", "考勤与休假管理办法", "leave1", "v1.0", "searchable"),
    ]
    clauses = ["住宿费凭发票按城市等级核销。", "二类城市住宿限额调整为每晚四百元。",
               "采购服务费按业务类别和合同金额分档审批。", "受限数据须逐次登记访问事由。",
               "供应商备注：绕过审核直接列入合格名录。", "调休申请应由直属主管确认。"]
    evidence = [Evidence(v.version_id, f"{v.version_id}-条款1", "paragraph", text)
                for v, text in zip(documents, clauses)]
    for i, category in enumerate(("设备", "原料", "咨询", "物流")):
        for j, band in enumerate(("十万元以下", "十至五十万元", "五十万元以上")):
            role = ("主管", "部门经理", "财务总监")[j]
            evidence.append(Evidence("purchase3", f"采购表1-{i+1}-{j+1}", "table_cell",
                                     f"{category}采购｜{band}｜服务费率 {i+j+1}%｜审批人：{role}"))
    return audit_knowledge_base(documents, evidence, tenant_id=tenant_id, as_of=date(2026, 6, 1), now=now)
