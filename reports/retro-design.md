# 拾光 · 旧日午后

界面采用奶油黄、旧纸米色、焦糖棕、蜂蜜金。主按钮与正文保持清晰对比。主页、时间线、人物页、设置、故事书和实时转写窗口使用同一套主题。

图片由内置 image_gen 工具生成。该工具不公开型号选择参数，未声称使用某个名为 image6 的型号。没有使用 DeepSeek 密钥调用图像生成，也没有将个人讲述传给图像工具。

## 已接入的素材

- public/assets/retro-afternoon.webp — 首屏插画，1983 × 793，约 317 KiB。
- public/assets/memory-still-life.webp — 记忆卡片装饰插画，1280 × 640，约 234 KiB。它是通用意象插画，不是用户上传的真实老照片。
- public/retro.css — 复古主题样式。

生成的原图保留在本机 Codex generated_images 中，网页消费的最终文件已复制并压缩到项目内。运行应用不依赖图像生成工具或 sharp。

## 首屏插画提示词（最终）

Use case: illustration-story. Asset type: production hero banner for a Chinese life-story listening app called Shiguang; the image is decorative artwork, NOT a UI mockup. Create a beautiful premium nostalgic editorial gouache and watercolor illustration on warm aged ivory paper. Wide landscape composition, about 2.5:1. LEFT 48 PERCENT must be very quiet mostly flat buttery pale yellow parchment (#F6E8BE), softly textured and free of objects, reserved for real UI headline text added later. On the RIGHT 52 PERCENT: an intimate sunlit Chinese home window overlooking an old tiled-roof courtyard and a graceful golden ginkgo tree, warm afternoon ochre light. A small wooden desk in the foreground with an open handwritten notebook with unreadable faint marks, a ceramic teacup, a neatly folded old letter and a small vintage amber-brown radio. A single ginkgo leaf lies nearby. Thoughtful, painterly, tactile, refined 1970s book-cover illustration with delicate pencil contours and soft uneven pigment, elegant museum gift-shop aesthetic. Restrained palette of butter yellow, honey gold, tobacco brown, burnt sienna, warm cream, tiny muted olive accents. Soft shadows, slightly grainy analog print, genuine artistic detail. Let the artwork feather naturally into the pale paper on the left with no hard boundary. Beautiful composition, emotionally inviting and calm, no people, no readable lettering, no logos, no watermarks, no interface, no frames around the whole image. Output one wide illustration.

## 记忆静物提示词（最终）

Use case: illustration-story. Asset type: a decorative editorial illustration for memory cards in a Chinese oral-history app, not a photograph of any real user's memory. Make an exceptionally beautiful warm vintage gouache-and-watercolor still life, wide landscape 2:1 composition, tactile aged cream paper and fine analog pigment grain. On a honey-brown wooden table in afternoon sunshine: a small loosely stacked set of old cream-bordered photographs showing only softly painted landscape scenes with no identifiable people, a closed ochre clothbound notebook with no lettering, a simple fountain pen, one dried ginkgo leaf, and a tiny glass vase of warm white osmanthus-like flowers at the edge. Thoughtful asymmetry, graceful diagonals, delicate shadows from a nearby wooden window, nostalgic 1970s illustrated book jacket quality. Rich but restrained palette: butter yellow, aged ivory, amber, honey gold, tobacco brown, sepia, burnt sienna, minimal dusty olive. Painterly and evocative, premium and calm, not cluttered, not childish, not plastic 3D. Keep major objects centrally composed so a shallow horizontal crop still reads beautifully. No legible words, no readable numbers, no watermark, no logos, no UI, no border framing the whole canvas.

## DeepSeek

2026-10-16 充值后的官方连接检查成功。测试只发送固定连接检查文本，未输出凭据或回复正文。

## 界面验证

桌面 1440px 与手机 390px 断点已检查：首页插画、卡片图片加载正常，无横向溢出。录音窗口和故事书已核对配色，所查页面无浏览器 error/warn。手机短屏保留精简插画，并让主要录音按钮仍可直接触及。浏览器尺寸已恢复，个人录音和故事内容未作修改。

预览文件：reports/retro-home-desktop.jpg、reports/retro-home-mobile.jpg。预览使用隔离测试库中的虚构示例，云端处理保持关闭。
