"""Run offline Chromium and axe-core checks. See python tests/visual.py --help."""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
TEMP = Path.home() / "AppData/Local/Temp"
SKILL = Path.home() / ".codex/skills/light-frontend-design/scripts"
WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]


def audit(browser, skill, html, out, axe, name, size):
    page = browser.new_page(viewport=size, offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append({"code": "PAGE_ERROR", "detail": str(e)}))
    page.on("console", lambda m: errors.append({"code": "CONSOLE_ERROR", "detail": m.text})
            if m.type == "error" else None)
    try:
        page.goto(html.as_uri(), wait_until="load")
        page.evaluate("document.fonts.ready")
        # Use the unchanged skill audit before injecting axe into this page.
        image = out / f"{name}.png"
        result = skill._audit_loaded_page(page, name, image)
        if image.is_relative_to(ROOT):
            result["screenshot"] = image.relative_to(ROOT).as_posix()
        page.evaluate("() => {\n" + axe + "\n}")
        result["axe"] = page.evaluate("""async tags => {
          const check = await axe.run(document, {
            runOnly: { type: "tag", values: tags }, resultTypes: ["violations", "incomplete"]
          });
          const issues = list => list.map(({id, impact, help, nodes}) => ({
            id, impact, help,
            nodes: nodes.map(({target, failureSummary}) => ({target, failureSummary}))
          }));
          return {version: axe.version, tags, passed: check.passes.map(r => r.id),
                  violations: issues(check.violations), incomplete: issues(check.incomplete)};
        }""", WCAG)
        result["failures"].extend(errors)
        for key, group in [("violations", "failures"), ("incomplete", "warnings")]:
            for issue in result["axe"][key]:
                result[group].append({"code": "AXE_" + key.upper(), "detail": issue["id"]})
        result["status"] = "FAIL" if result["failures"] else "WARN" if result["warnings"] else "PASS"
        return result
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html", type=Path, default=ROOT / "SensMatch.html")
    parser.add_argument("--out", type=Path, default=ROOT / "qa")
    parser.add_argument("--channel", default="msedge", choices=["msedge", "chrome", "chromium"])
    parser.add_argument("--skill", type=Path, default=SKILL, help="Directory containing browser_qa.py")
    parser.add_argument("--modules", type=Path, default=TEMP / "sensmatch-checks-py",
                        help="Additional Python module directory for Playwright")
    parser.add_argument("--axe", type=Path,
                        default=TEMP / "sensmatch-checks-js/node_modules/axe-core/axe.min.js")
    args = parser.parse_args()
    html, out = args.html.resolve(), args.out.resolve()
    for path in (html, args.axe, args.skill / "browser_qa.py"):
        if not path.is_file():
            parser.error(f"Missing file: {path}")
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(args.skill), str(args.modules)]
    try:
        import browser_qa as skill
        from playwright.sync_api import Error, sync_playwright
    except ImportError as exc:
        parser.error(f"{exc}. Check --modules and --skill.")

    out.mkdir(parents=True, exist_ok=True)
    axe = args.axe.read_text(encoding="utf-8")
    results, errors = [], []
    with sync_playwright() as playwright:
        try:
            browser = playwright.chromium.launch(channel=args.channel, headless=True)
        except Error as exc:
            parser.error(f"{args.channel}: {str(exc).splitlines()[0]}. No report generated.")
        version = browser.version
        for name, size in skill.VIEWPORTS.items():
            try:
                result = audit(browser, skill, html, out, axe, name, size)
                results.append(result)
                issues = result["failures"] + result["warnings"]
                codes = [i["detail"] if i["code"].startswith("AXE_") else i["code"] for i in issues]
                print(name, result["status"], ", ".join(codes))
            except Exception as exc:
                errors.append({"viewport": name, "error": str(exc)})
                print(name, "ERROR", str(exc).splitlines()[0][:200])
        browser.close()
    states = {result["status"] for result in results}
    status = "ERROR" if errors else "FAIL" if "FAIL" in states else "WARN" if "WARN" in states else "PASS"
    report = {
        "schema": skill.SCHEMA_ID, "target": html.as_uri(), "status": status,
        "viewports": results, "runtime_errors": errors,
        "coverage": {
            "real_chromium": True, "channel": args.channel, "version": version, "offline": True,
            "checks": ["console/page errors", "overflow", "accessible names", "alt", "keyboard",
                       "focus heuristic", "mobile target size", "screenshots", "axe-core WCAG A/AA"],
            "not_checked": ["full WCAG conformance", "screen reader", "visual review"],
        },
    }
    path = out / "browser.json"
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(status, path)
    return 0 if status in {"PASS", "WARN"} else 1


if __name__ == "__main__":
    raise SystemExit(main())
