# 测试和发布

发布文件为 [bilibili-speed.user.js](bilibili-speed.user.js)。源码、样式和 MIT 许可文本都包含在这一个文件里，无须打包或压缩。下列命令从项目根目录运行。

## 发布前检查

1. 用 `node --check bilibili-speed.user.js` 检查语法。核对脚本头的版本号和 [更新记录](CHANGELOG.md)，首次发布使用 `1.0.0`。
2. 运行下方的离线测试。它在模拟播放器中执行真实用户脚本，覆盖菜单、输入校验、快捷键、视频节点替换、切源和记忆开关。
3. 用油猴在独立浏览器配置中安装候选脚本，在 B 站普通视频和番剧中检查菜单。输入 2.35 并按回车，刷新或切集后确认速度仍为 2.35×。进入全屏，确认菜单可见。关闭记忆并切换分 P，确认脚本不再主动恢复速度。

### 离线测试

测试使用 Python 3 和 Playwright。仅维护者运行测试时需要安装它们。以下命令适用于 macOS 和 Linux，首次安装依赖和浏览器需要联网。

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

界面改动后可运行 `python tests/smoke.py --screenshots`，重新生成 [预设档位](screenshots/presets.png) 和 [自定义倍速](screenshots/custom.png) 两张图。截图直接取自脚本渲染的菜单，不含视频画面或账号信息。

## 首次发布到 Greasy Fork

1. 登录并按提示验证账号，打开[发布新脚本](https://greasyfork.org/zh-CN/script_versions/new)。首次看到用途选择时，选择分享自己编写的脚本。
2. 选择「公开用户脚本」，语言选简体中文。上传 `bilibili-speed.user.js`，或粘贴完整源码。确认预览显示「哔哩哔哩 · 倍速增强」。
3. 将 [GREASYFORK.md](GREASYFORK.md) 全文复制到附加说明，格式选 Markdown。通过页面的截图上传功能添加 `screenshots/` 中的两张 PNG。预览说明和快捷键后，核对 [Greasy Fork 发布规则](https://greasyfork.org/zh-CN/help/code-rules) 并提交。
4. 发布成功后，用干净的油猴配置从公开页面安装一次并复测。把脚本详情页链接补到 README 的安装部分，在 CHANGELOG 里将「待发布」改为实际发布日期。

## 后续版本

- 保持 `@name` 和 `@namespace` 稳定。当前命名空间为 `kpchen/bilibili-speed`。早期本地版使用 `local.bilibili.speed`，换装时请先停用它。
- 修改代码后递增 `@version`，更新 CHANGELOG，在原脚本页面点「发布新版本」。不要重复创建脚本。
- Greasy Fork 会处理更新地址，无需在源码中手写 `@updateURL` 或 `@downloadURL`。详见[元信息字段](https://greasyfork.org/zh-CN/help/meta-keys)和[脚本改写说明](https://greasyfork.org/zh-CN/help/rewriting)。
