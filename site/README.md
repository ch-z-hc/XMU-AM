# XMU-AM 网页版

[在线查找](https://chzhc.cn/xmu-am/) · [课程目录](../README.md) · [构建脚本](build.py)

## 本地预览

在完整检出的仓库根目录运行以下命令。构建需要 Git 和 Python 3，只用标准库。

```sh
python3 site/test_build.py
python3 site/build.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory site/dist
```

打开 [127.0.0.1:8080](http://127.0.0.1:8080/)。单独启动时没有主站共享的图标、字体和项目导航样式，资源路径见[发布](#发布)。

构建会重建 `site/dist/`。目录、文件大小和 GitHub 链接取自 `HEAD`，页面与站内 PDF 从工作区复制。新增或更名的资料先提交再构建。

## 收录规则

只展示 `学期/课程/` 下的 PDF。分类取决于课程目录下的第一层文件夹，文件名中的「期末」等字样不改变分类。

| 目录 | 网页分类 |
| --- | --- |
| `期中/`、`期末/`、`考试资料（期次待核）/` | 试卷 |
| `教材/` | 教材 |
| `笔记/`、其他目录或直接放在课程目录下 | 笔记 |

试卷按期次分组，组内按文件名开头的年份降序排列，同系列的归档编号按 A、B、C 顺序排列。[源文件](../源文件/)和 [LaTeX 试卷](../源文件/LaTeX%20试卷/)不重复收录。

- 不超过 16 MiB 的 PDF 支持站内预览和下载。正式构建需要这些文件全部在本地，按 Git 对象去重后总量不得超过 900 MiB。
- 更大的 PDF 在 GitHub 查看，下载链接指向同一提交的原文件。

## 部分检出

可将当前提交的完整 GitHub 递归目录树保存为 JSON，再用它生成目录，避免为读取文件大小而下载全部资料。用 GitHub CLI 获取当前提交的目录树。该提交须已推送到 GitHub。

```sh
tree=$(mktemp)
gh api "repos/ch-z-hc/XMU-AM/git/trees/$(git rev-parse HEAD)?recursive=1" > "$tree"
python3 site/build.py --tree "$tree" --preview
```

`--preview` 只为本地已有的小文件创建软链接，缺失的 PDF 仍列在目录中并链接到 GitHub。不要发布这个预览目录。正式构建可保留 `--tree "$tree"`，去掉 `--preview`。

## 发布

推送到 `main` 或手动运行[构建工作流](../.github/workflows/build-site.yml)后，从成功的任务下载 `course-library`，将解压后的内容同步到独立的静态目录。也可使用本地正式构建的 `site/dist/`。工作流不会自动更新服务器。

站点可挂在 `/xmu-am/` 等子路径下。为目录入口补上末尾的 `/`，支持 PDF Range 请求，并在域名根路径提供以下共享资源。

- `/assets/logo.svg`
- `/shared/fonts.css` 及其引用的字体文件（霞鹜文楷和 Maple Mono）
- `/xcpc-vp/project-nav.css`
