"""Run: PYTHONPATH=~/.agents python3 tests/playtest.py <url> <outdir>. Headless playtest: load, console errors, load time, play the 5 daily trips, screenshots. Usage: playtest.py <url> <outdir>"""
import json, sys, time
from tools.browser import get_browser
url, out = sys.argv[1], sys.argv[2]
report = {}
with get_browser() as b:
    p = b.page
    cdp = p.context.new_cdp_session(p)
    for name, vp in (("desktop", {"width": 1280, "height": 800}), ("mobile", {"width": 390, "height": 844})):
        errs = []
        p.on("console", lambda m, errs=errs: errs.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        p.on("pageerror", lambda e, errs=errs: errs.append(f"pageerror: {e}"))
        p.set_viewport_size(vp)
        p.goto("about:blank")
        p.evaluate("() => { try { localStorage.clear() } catch(e) {} }")
        b.navigate(url + ("&" if "?" in url else "?") + "t=" + str(time.time()))
        p.evaluate("() => localStorage.clear()"); p.reload(); p.wait_for_selector(".lane.ok")
        nav = p.evaluate("() => { const n = performance.getEntriesByType('navigation')[0]; return {dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), bytes: performance.getEntriesByType('resource').reduce((a,r)=>a+(r.transferSize||0), n.transferSize||0)} }")
        audio = p.evaluate("() => document.querySelectorAll('audio,video').length")
        p.screenshot(path=f"{out}/{name}-1-pick.png", full_page=True)
        trips = []
        for t in range(5):
            p.wait_for_selector(".store.pick .lane.ok")
            n = p.locator(".lane.ok").count()
            p.locator(".lane.ok").nth(t % n).evaluate("e => e.click()")
            if t == 0:
                time.sleep(2.2); p.screenshot(path=f"{out}/{name}-2-race.png", full_page=True)
            p.wait_for_selector("#result:not([hidden])", timeout=15000)
            if t == 0: p.screenshot(path=f"{out}/{name}-3-result.png", full_page=True)
            trips.append(p.locator("#result h2").inner_text() + " | " + p.locator("#result .why").inner_text())
            p.locator("#result .btn").evaluate("e => e.click()")
        p.wait_for_selector("#summary:not([hidden])")
        share = p.evaluate("() => window.__otherLine.shareText()")
        p.screenshot(path=f"{out}/{name}-4-summary.png", full_page=True)
        report[name] = {"nav": nav, "media_elements": audio, "errors": errs, "trips": trips, "share": share}
print(json.dumps(report, indent=1, ensure_ascii=False))
