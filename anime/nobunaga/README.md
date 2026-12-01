# もしも織田信長が、ChatGPTで本能寺の変を先に知ったら

縦型（9:16）約30秒の3Dブロック歴史IFショートアニメの制作ソースです。
Three.jsで組んだ手のひらサイズの戦国ジオラマを、固定タイムラインで1コマずつ描画し、FFmpegで音声と合成します。
有料API・APIキーは使いません。メモアプリ本体（リポジトリ直下）とは独立したプロジェクトです。

- 完成品：`output/nobunaga_chatgpt.mp4`（1080×1920／30fps／H.264＋AAC／30秒）
- 人形の動きは15コマ/秒の「2コマ打ち」ストップモーション調。コマごとに人形へ手で動かしたような微小な揺れを入れています。

## ファイル構成

| パス | 内容 |
| --- | --- |
| `src/timeline.js` | カット割り・字幕・効果音キュー・BGM区間（映像と音声の共通定義） |
| `src/scene.js` | 人形（信長・光秀・家臣）、本能寺のセット、朝の野点、ライト、各カットの演出 |
| `src/screens.js` | スマホ／タブレット画面・掛け軸・障子の影・字幕を日本語フォントで描く2D合成 |
| `src/index.html` / `src/main.js` | ブラウザでの全編再生プレイヤー、書き出し用API |
| `scripts/make-audio.mjs` | 通知音・障子・ブロックの足音・琴風BGM・鳥の声などを合成 → `build/audio.wav` |
| `scripts/render.mjs` | ヘッドレスChromiumで全コマを描画し、FFmpegへパイプしてMP4化 |
| `scripts/serve.mjs` | 再生用の簡易サーバー |

## 再書き出し

Node.js 20以上、FFmpeg、Playwright（Chromium）が必要です。

```bash
cd anime/nobunaga
npm install
npm run audio      # build/audio.wav を作成
npm run preview    # 540x960 の軽量プレビュー → build/preview.mp4
npm run render     # 本番 1080x1920 → output/nobunaga_chatgpt.mp4
```

指定秒の静止画だけを確認したいとき：

```bash
node scripts/render.mjs --stills 0.5,2.7,6.0,19.0,29.9
```

ブラウザで全編を再生（音声付き・ループ）：

```bash
npm run serve      # http://127.0.0.1:5180/src/index.html を開く
```

### Windows（PowerShell）での書き出し

```powershell
winget install Gyan.FFmpeg OpenJS.NodeJS.LTS
cd anime\nobunaga
npm install
npm install --no-save playwright; npx playwright install chromium
npm run audio; npm run render
```

GPUがある環境ではChromiumのWebGLがそのまま使われます。

## 演出メモ

- 冒頭はタイトルなしでスマホ大写し＋通知音。最終カットは同じ通知音でスマホへ寄り、冒頭の画に戻ってループ。
- 必ず動きで見せる3点：信長の二度見（2.0〜3.0秒）、障子越しのスマホの光と兜の影（5.75〜6.35秒）、光秀が正座で律儀に待つ間（17〜21秒、BGM停止）。
- 字幕は大きく1行、画面中央やや左・下端と右端を避けた位置。画面上部に小さく「歴史IF」。
- スマホ内の文字は二重表示せず、画面そのものに寄って読ませる。
- セリフ音声は収録していません（実行環境に日本語音声合成がないため）。全セリフを焼き込み字幕で表示し、効果音と無音の間で見せます。
- 公式ロゴは使っていません（アプリアイコンは汎用の図形）。
