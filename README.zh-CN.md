# NoteRelay

[English README](README.md)

![Obsidian](https://img.shields.io/badge/Obsidian-Desktop-7C3AED?logo=obsidian&logoColor=white)
![Version](https://img.shields.io/badge/version-0.1.10-blue)
![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-green)

NoteRelay（文递）是一款面向内容创作者的 Obsidian 桌面插件。它只负责把当前 Markdown 笔记转换成适合不同平台的预览和剪贴板内容，不登录平台、不保存发布凭据，也不会自动发送文章。

## 功能概览

| 平台    | 预览与排版                                        | 输出方式                          |
| ----- | -------------------------------------------- | ----------------------------- |
| 微信公众号 | 6 套内置主题、经校验的 AI JSON 自定义主题、Markdown 富文本、账号变量、图片和代码块 | 复制带内联样式的 HTML，同时提供纯文本后备       |
| 头条号   | 参考官方编辑器的固定原生预览、账号变量与文末签名                    | 复制结构化 HTML，同时提供纯文本后备             |
| 小红书   | 3:4 高清卡片、自动分页、11 套内置主题、可复用的自定义主题、可调日期、背景图与图片样式 | 复制或下载当前页 PNG，全部页面导出 ZIP     |
| X     | 长文富文本预览、标题处理、表格转列表、媒体位置提示与媒体清单               | 复制富文本和纯文本；图片、GIF、视频需在 X 中原生上传 |

四个平台均支持配置多个账号。账号资料只用于预览、署名和 `{{变量名}}` 替换。

## 设计边界

- 不提供一键发布、定时发布或自动登录。
- 不读取或保存平台密码、Cookie、Token。
- 不调用微信公众号、头条号、小红书或 X 的发布接口。
- 不尝试绕过平台风控。
- 所有发布动作均由用户在目标平台编辑器中检查并完成。

## 界面预览

**公众号 · 摸鱼绿主题**

![NoteRelay 公众号选项卡与排版后的文章预览](assets/screenshots/wechat-preview.png)

**头条号 · 原生排版预览**

![NoteRelay 头条号选项卡与原生风格文章预览](assets/screenshots/toutiao-preview.png)

**小红书 · 森林清晨主题**

![NoteRelay 小红书选项卡，展示卡片预览、主题设置与图片导出](assets/screenshots/xiaohongshu-editor.png)

**X · 长文预览与媒体清单**

![NoteRelay X 选项卡，展示长文预览与媒体清单](assets/screenshots/x-preview.png)

## 安装

### 手动安装

1. 下载或构建 `main.js`、`manifest.json` 和 `styles.css`。

2. 在 Vault 中创建目录：

   ```text
   .obsidian/plugins/noterelay/
   ```

3. 将三个文件放入该目录。

4. 打开 Obsidian → 设置 → 第三方插件，启用 NoteRelay。

NoteRelay 当前仅支持桌面版 Obsidian。

## 使用方法

1. 在 Obsidian 中打开一篇 Markdown 笔记。
2. 点击左侧栏的纸飞机图标打开 NoteRelay。
3. 选择公众号、头条号、小红书或 X。
4. 选择账号、主题或模板并检查预览。
5. 复制或导出内容。
6. 前往目标平台编辑器粘贴内容或上传导出的 PNG，完成发布前检查。

### 微信公众号

- 点击“一键复制公众号文章”复制富文本。
- 粘贴后重点检查图片、代码块、长链接和表格。
- 样式以行内 CSS 输出，降低公众号编辑器过滤样式的影响。

### 头条号

- 顶部只选择账号，不提供主题选择；插件预览固定参考头条号官方编辑器。
- 标题、引用、列表、任务项、代码块和表格会转换成适合头条号 ProseMirror 编辑器粘贴的富文本。
- 不依赖容易被平台过滤的外部主题颜色、复杂卡片、渐变或定位布局。
- 账号签名以普通正文段落追加到文末，避免微信号、二维码或站外导流信息。
- 点击“一键复制头条号文章”，再粘贴到头条号正文编辑器中并完成最终检查。

### 小红书

1. 选择账号和默认或备忘录模板。默认模板右上角的日期支持显示今天、隐藏或选择指定日期。
2. 选择 11 套内置主题之一，统一应用字体、字号、文字颜色、卡片背景、图片边框与圆角。打开 **管理主题** 可新建或编辑自定义主题，实时查看效果和低对比度提示，保存后可重复选用。
3. 展开 **单项调整**，可按账号覆盖字体、字号、颜色或背景图。背景图可调显色强度，便于保持文字清晰。点击 **全部跟随主题** 可清除这些覆盖。预览下方可调整单张正文图片的宽度与圆角。
4. 检查 3:4 卡片预览后，在底部复制或下载当前页 PNG，也可以把全部页面导出为 ZIP。笔记支持按一级或二级标题分节，超出单页的内容会自动续页。

账号设置支持头像和简介。选择本地头像后，插件会校验图片并自动居中裁剪为 `256 × 256`。默认模板的页脚显示账号签名，填写博主 ID 后也会一并显示。

### X

- 复制内容包含富文本和纯文本后备。
- Markdown 表格会转换成更适合 X 编辑器的列表。
- 图片、GIF、视频和 X 帖子会生成媒体清单及插入位置提示。
- X 编辑器无法稳定地把 HTML 图片转换为已上传媒体，因此媒体仍需通过 X 的原生上传功能添加。

## 账号与变量

每个平台都可以配置多个账号，并只显示实际参与该平台渲染的资料：

- 公众号：账号名称、账号介绍/签名、自定义变量。
- 头条号：账号名称、账号介绍/签名、自定义变量。
- 小红书：博主名称、博主 ID、头像、简介/宣传语、自定义变量。
- X：昵称、用户名/ID、文末签名、自定义变量。

在设置中每行填写一个变量：

```text
栏目=AI 观察
作者称呼=NoteRelay
文末引导=关注我，持续分享 AI 实战
话题=#AI #Obsidian
```

在 Markdown 中使用：

```markdown
# {{栏目}}

作者：{{作者称呼}}

{{文末引导}}
```

没有配置的变量会原样保留为 `{{变量名}}`，方便在预览中发现遗漏。

## 支持的 Markdown

- 标题、段落、粗体、斜体和删除线
- 有序列表和无序列表
- 引用、代码块和行内代码
- 链接、图片和分隔线
- 表格
- YAML Frontmatter
- Obsidian 本地图片链接

不同平台会根据编辑器能力采用不同的兼容处理，最终粘贴结果应以目标平台编辑器为准。

## 本地开发

需要 Node.js 和 npm。

```bash
npm install
npm run dev
```

发布前执行：

```bash
npm run check
node --check main.js
```

构建产物：

```text
main.js
manifest.json
styles.css
```

推荐使用独立测试 Vault，并通过软链接将构建产物映射到 `.obsidian/plugins/noterelay/`，以缩短调试循环。

## ☕ 赞助与支持

如果 NoteRelay 对你有帮助，并且希望支持项目持续维护与迭代，可以通过微信扫码打赏。

<p align="center">
  <strong>微信扫码打赏</strong><br><br>
  <img src="assets/wechat-sponsor-qr.png" alt="NoteRelay 微信打赏二维码" width="320">
</p>

- [查看打赏名单](docs/Support.zh-CN.md)

## 发布版本

仓库不提交编译生成的 `main.js`。当维护者推送与 `manifest.json`、`package.json` 一致的语义化版本标签时，GitHub Actions 会自动执行检查和构建，并在 GitHub Release 中提供：

- `main.js`
- `manifest.json`
- `styles.css`

例如发布 `0.1.10`：

```bash
git tag 0.1.10
git push origin 0.1.10
```

## 项目结构

```text
src/
├── core/                  # 账号变量、图片、剪贴板和平台公共能力
├── platforms/
│   ├── wechat/           # 公众号解析、主题与兼容输出
│   ├── toutiao/          # 头条号富文本渲染与兼容输出
│   ├── rednote/          # 小红书模板、主题、分页与图片导出
│   └── x/                # X 长文预览、媒体清单与复制
├── themes/               # 内置主题注册与查询
├── ui/                   # Obsidian 视图、设置页和弹窗
├── defaults.ts           # 默认设置
├── main.ts               # 插件装配与生命周期
└── types.ts              # 公共领域模型
```

## 参考项目与版权说明

NoteRelay 使用或参考了以下开源项目：

- [gzh-design-skill](https://github.com/isjiamu/gzh-design-skill)：公众号六套主题及部分兼容排版结构的主要来源，许可证为 `AGPL-3.0-or-later`。
- [Note to RED](https://github.com/Yeban8090/note-to-red)：小红书模板、主题、分页和预览交互的主要来源，许可证为 MIT。
- [Spider Media](https://github.com/ivanzwb/spider-media)：头条号结构、样式与 ProseMirror 粘贴兼容策略的参考来源，许可证为 MIT。
- [ximen-notetomp](https://github.com/ximencuisu/ximen-notetomp)：参考其多平台产品组织方式；NoteRelay 未直接复制其源码。
- [md-to-x-article-skill](https://github.com/shaom/md-to-x-article-skill)：参考其 X 长文“富文本复制 + 原生媒体上传”工作流；NoteRelay 未直接复制其源码。

完整版权、修改说明和第三方许可文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

运行依赖 `markdown-it`、`html-to-image` 和 `fflate` 均采用与本项目兼容的开源许可证。

## 开源协议

NoteRelay 采用 [GNU Affero General Public License v3.0 or later](LICENSE)。

由于项目包含对 AGPL-3.0-or-later 组件和主题结构的修改与适配，NoteRelay 不再采用 MIT 作为整体项目协议。分发修改版或将修改版作为网络服务提供时，需要按照 AGPL-3.0-or-later 提供对应源代码，并保留版权及许可证声明。

MIT 许可的第三方部分仍保留其原始 MIT 版权声明；详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 关注作者

### 个人微信：

<img src="https://blog-oss.x-qu.com/blog/20260723181509936.png" alt="个人微信二维码" width="224">

### 公众号：

<img src="https://raw.githubusercontent.com/x-supermeng/noterelay/main/assets/wechat-official-account.png" alt="超级猛微信公众号二维码" width="720">
