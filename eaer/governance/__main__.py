"""输出内置样例的中文巡检报告。"""
import argparse
import json
from pathlib import Path

from .demo_corpus import demo_audit


def markdown(report):
    lines = ["# 企业知识库治理巡检报告", "", f"健康度：{report['readiness_score']} 分（{report['readiness_grade']} 级）",
             "", f"制度 {report['summary']['total_documents']} 份，版本 {report['summary']['total_versions']} 个。",
             f"全库表格单元格占比：{report['evidence_distribution']['table_cell_ratio']:.1%}。", "", "## 巡检发现", ""]
    for issue in report["issues"]:
        lines.append(f"- 《{issue['doc_title']}》{issue['version_label']}：{issue['detail']}{issue['action']}")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", required=True, action="store_true", help="巡检内置企业制度样例")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    parser.add_argument("--output-md", type=Path, help="保存中文 Markdown 报告")
    args = parser.parse_args()
    report = demo_audit()
    if args.output_md:
        args.output_md.write_text(markdown(report), encoding="utf-8")
    if args.json:
        print(json.dumps(report, ensure_ascii=False))
    elif not args.output_md:
        print(markdown(report), end="")


if __name__ == "__main__":
    main()
