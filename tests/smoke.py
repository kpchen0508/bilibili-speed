"""在本地模拟播放器中运行真实用户脚本。传入 --screenshots 可重新生成菜单截图。"""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = (ROOT / "bilibili-speed.user.js").read_text(encoding="utf-8")
PLAYER = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<style>
  .bpx-player-video-area { position: relative; width: 640px; height: 360px }
  .bpx-player-ctrl-playbackrate { position: absolute; bottom: 12px; right: 140px }
</style>
<div id="bilibili-player">
  <div class="bpx-player-video-area">
    <div class="bpx-player-video-wrap"></div>
    <div class="bpx-player-ctrl-playbackrate" role="button" tabindex="0">
      <div class="bpx-player-ctrl-playbackrate-result">倍速</div>
      <div class="bpx-player-ctrl-playbackrate-menu">原生菜单</div>
    </div>
  </div>
</div>
<video id="preview"></video>
<input id="danmu"><textarea id="search"></textarea><div id="comment" contenteditable>评论</div>
</html>"""


def check(page, screenshots):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("http://localhost/player", lambda route: route.fulfill(body=PLAYER, content_type="text/html"))
    page.goto("http://localhost/player")
    page.evaluate(SCRIPT)
    wrap = page.locator(".bpx-player-video-wrap")
    video = wrap.locator("video")
    trigger = page.locator(".bpx-player-ctrl-playbackrate")
    native = page.locator(".bpx-player-ctrl-playbackrate-menu")
    panel = page.locator("#bili-speed-panel")
    field = panel.locator("input")
    memory = panel.locator("#memory")

    def new_video():
        wrap.evaluate("el => el.replaceChildren(document.createElement('video'))")
        # 等待脚本在下一帧处理视频元素替换。
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => resolve()))")
        expect(panel).to_be_attached()

    def rate(value):
        expect(video).to_have_js_property("playbackRate", value)

    def capture(filename):
        if screenshots:
            target = ROOT / "screenshots" / filename
            target.parent.mkdir(exist_ok=True)
            panel.locator("section").screenshot(path=target, omit_background=True)

    # 播放器异步挂载，未就绪时应保留原生菜单。
    expect(native).to_be_visible()
    new_video()
    expect(native).to_be_hidden()
    trigger.hover()
    expect(panel.locator("[data-rate]")).to_have_count(12)
    panel.locator('[data-rate="1.75"]').click()
    rate(1.75)
    trigger.click()
    expect(memory).to_have_attribute("aria-checked", "true")
    capture("presets.png")

    for invalid in ("0.24", "4.01", "1.234", "hello"):
        field.fill(invalid)
        field.press("Enter")
        rate(1.75)
        expect(panel.locator("#error")).to_be_visible()
    field.fill("1.36")
    field.press("Escape")
    rate(1.75)
    trigger.click()
    field.fill("2.35")
    field.press("Enter")
    rate(2.35)

    # 换节点、临时快进、复用节点换源和刷新。
    new_video()
    rate(2.35)
    expect(page.locator("#preview")).to_have_js_property("playbackRate", 1)
    video.evaluate("el => { el.playbackRate = 3; el.dispatchEvent(new Event('ratechange')); }")
    rate(3)
    video.dispatch_event("loadedmetadata")
    rate(2.35)
    page.reload()
    page.evaluate(SCRIPT)
    new_video()
    rate(2.35)

    trigger.click()
    memory.click()
    expect(memory).to_have_attribute("aria-checked", "false")
    rate(2.35)
    trigger.hover()
    capture("custom.png")
    video.click()
    expect(panel).to_be_hidden()
    new_video()
    expect(video).to_have_js_property("defaultPlaybackRate", 1)
    rate(1)
    for key, expected in (("BracketLeft", 0.9), ("BracketRight", 1), ("BracketRight", 1.1), ("Backslash", 1)):
        page.keyboard.press(key)
        rate(expected)
    for selector in ("#danmu", "#search", "#comment"):
        page.locator(selector).focus()
        page.keyboard.press("BracketRight")
        rate(1)
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screenshots", action="store_true", help="同时覆盖 screenshots 里的两张截图")
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            check(browser.new_page(offline=True, device_scale_factor=2), args.screenshots)
        finally:
            browser.close()
    print("通过：菜单、输入校验、换集、倍速记忆、快捷键和输入框保护")
