# PinchGraph

用一只手探索三维关系图谱。用摄像头识别拇指与食指的距离，捏合缩小、分开放大，张掌移动来旋转视角。也支持鼠标和键盘。

**One-hand 3D graph explorer.** Pinch to zoom out, spread to zoom in, and move an open palm to rotate. Hand tracking runs locally in a Web Worker. No account, server-side inference or API key required.

![PinchGraph 星空观测图谱](preview.png)

## 快速开始 · Quick start

安装 Node.js 22 或更高版本，推荐使用近期的 Chrome 或 Edge。

```sh
git clone https://github.com/Alex-Wang-88/PinchGraph.git
cd PinchGraph
npm start
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。不需要安装 npm 依赖。服务只监听本机，端口可通过环境变量 `PORT` 更改。按 Ctrl+C 停止。

首次启动从 Google 下载 [Hand Landmarker 模型](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)（约 7.8 MB），校验 SHA-256，之后可以离线启动。如果自动下载失败，可以手动把该文件保存为 `public/vendor/hand/hand_landmarker.task` 后再次运行。也可以在联网时提前运行 `npm run setup`。

Use Node.js 22+ and a recent Chromium browser. Run the commands above and open the loopback URL. The first launch downloads and verifies the model. Subsequent launches work offline.

## 操作

| 操作 | 效果 |
| --- | --- |
| 点击「手势操控」，允许摄像头 | 开启单手追踪和镜像预览 |
| 拇指和食指逐渐靠近 / 分开 | 缩小 / 放大，保持指距即停止缩放 |
| 张开手掌，稳定片刻后上下左右移动 | 旋转视角 |
| 握拳或移出画面 | 暂停手势输入 |
| 拖动、滚轮、方向键、加减键 | 旋转与缩放。使用键盘时先聚焦画布 |
| 点选节点、下拉菜单或关联按钮 | 查看该节点的关系 |
| 复位 | 恢复初始视角和倍率 |

预览用黄点标出拇指尖（4）和食指尖（8），青色十字表示掌心。相对指距用掌宽和掌长的均值校正，减轻手离镜头远近变化的影响。「全部编号」显示 21 个关键点。请让一只手完整入镜，保持光照充足。

**隐私**　摄像头默认关闭。视频帧只在浏览器内处理，不上传、不保存、不录音。「隐藏画面」只收起预览。点击「关闭手势」、切换到其他标签页或离开页面会释放摄像头。

## 更换数据

编辑 [public/graph.json](public/graph.json) 后刷新。至少保留一个节点，保证每个 `key` 唯一，关系的 `from` 和 `to` 引用已有节点。

```json
{
  "title": "示例",
  "nodes": [{"key":"a","name":"太阳系"},{"key":"b","name":"火星"}],
  "edges": [{"from":"a","to":"b","predicate":"包含"}]
}
```

## 实现与测试

- [三维布局与 Canvas 投影](public/pages/knowledge-space.js) 使用 d3-force-3d，在三维空间完成布局，再投影到二维画布。
- [手势控制](public/pages/hand-controls.js) 处理手势切换、防抖和可视化。[Worker](public/pages/hand-worker.js) 在后台识别手部并返回同一帧画面。
- `npm test` 运行手势逻辑和图谱布局测试，无需摄像头。实机体验需另行使用摄像头验证。
- 静态部署时先执行 `npm run setup`，仅部署 `public/` 内容。需使用 HTTPS，正确提供 `application/wasm`，并确认模型分发条款。不要直接双击 HTML 文件。

## 第三方资源

- [d3-force-3d](https://github.com/vasturiano/d3-force-3d) 和依赖的版本及许可声明保留在 [本地打包文件](public/vendor/d3-force-3d.js) 开头。
- [MediaPipe Tasks Vision](public/vendor/hand/README.md) 0.10.21 使用 [Apache-2.0](public/vendor/hand/LICENSE.txt)。模型由启动脚本从上游取得，未包含在 Git 仓库中。
