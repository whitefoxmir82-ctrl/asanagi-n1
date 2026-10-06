# 朝凪日本語学院｜N1 乙女 VN

日語 N1 練習遊戲：讀台詞＝讀解、聽台詞＝聴解、選回應＝文法題；經營語言學校與推理案件推進劇情。

工單與規格：`docs/工單-v1.3.md`（前一版 `docs/工單-v1.2.md`）；目前進度與下一步：`docs/交接.md`。

## 怎麼跑

引擎用 `fetch` 載入 `content/`，所以**必須用 http 伺服器開，直接雙擊 `engine/index.html` 會被瀏覽器擋下**。

```
python -m http.server 8000
# 然後開 http://127.0.0.1:8000/engine/index.html
```

## 目錄

| 路徑 | 內容 |
|---|---|
| `engine/index.html` | 引擎單檔。不含劇本、題目、角色身分資料或任何劇情字串；留有 SVG 立繪回退素材（三組 `style` 配色與幾何），W5 接上 PNG 後只在缺圖時使用 |
| `content/` | 全部內容：`config.json`（設計值）、`characters.json`、`grammar.json`、`bank.json`、`script/chNN.json`、`cases/chNN.json` |
| `gen/` | 產線：`validate.py`（結構＋交叉引用守門）、`coverage.py`（文法覆蓋報表） |
| `tools/` | `p0_to_content.py`（P0 → ch00 的一次性轉換，**W2a 起退役**，ch00 以 `content/` 為正本）、`gen_grammar_doc.py`（文法一覧生成） |
| `p0/` | P0 v3.1 原型，已凍結保留，不再修改 |
| `docs/` | 工單、交接、W0 勘查、驗證紀錄、coverage 報表 |

改內容不必動程式：改完 `content/` 跑一次 `python gen/validate.py`（exit 0 才算過），再跑 `python gen/coverage.py` 看文法覆蓋。

## 製作

whitefoxmir82（個人製作、以個人名義發布）

## 資料與授權

### 文法分級

`content/grammar.json` 的 `form`（句型）與 `level`（級別）兩欄，範圍參照
[maitodesu/jlpt-grammar-enhanced](https://github.com/maitodesu/jlpt-grammar-enhanced)（**CC BY-SA 4.0**），
屬該來源的衍生。骨架固定在該 repo 的 commit `864ee13`：`src/n1` 書頁與 `docs/syllabus.json` 的 N1 名單取聯集，
共 258 項（`skeleton: true`），每項的 `source_url` 連回對應書頁或 syllabus。另有 2 項是範例章 ch00 承襲、
該來源列為 N2 的句型，標 `skeleton: false`，不計入覆蓋率。
`content/grammar.json` 整份是該來源的衍生作品，依 CC BY-SA 4.0 相同方式分享：`zh`（繁中解說）與 `example_ja`（例句）改寫自來源，部分句子與來源相近。

**N1 分級非官方。** JLPT 官方自 2010 年改制後已不再公開《出題基準》（逐項的詞彙／漢字／文法清單），
理由見官方 FAQ：<https://www.jlpt.jp/faq/>。因此本專案（以及市面上任何 N1 文法清單）的分級
都是第三方整理，**不得視為官方 N1 出題範圍**，僅供練習參考。

### 語音

角色語音以 [VOICEVOX](https://voicevox.hiroshiba.jp/) 在本機預錄。
依規約，遊戲內「內容與授權」頁會標示 `VOICEVOX:角色名`。
引擎與軟體規約：<https://voicevox.hiroshiba.jp/term/>

使用的聲庫（與 `content/config.json` 的 `meta.credits.voicevox.speakers` 一致；角色對應見 `gen/voice_map.json`）：

VOICEVOX:青山龍星、VOICEVOX:雀松朱司、VOICEVOX:玄野武宏、VOICEVOX:麒ヶ島宗麟、VOICEVOX:春日部つむぎ、VOICEVOX:冥鳴ひまり、
VOICEVOX:九州そら、VOICEVOX:白上虎太郎、VOICEVOX:中部つるぎ、VOICEVOX:剣崎雌雄、VOICEVOX:離途、VOICEVOX:WhiteCUL、VOICEVOX:雨晴はう

（雨晴はう＝答錯後重唸正解的範讀，音檔 `audio/ans_<題id>.m4a`。）

各聲庫的規約全文存於 `docs/W0-勘查素材/G-VOICEVOX規約全文.md`。
本作為個人製作、以個人名義發布，非企業或事業體的作品。

### 台詞、題目、案件

全為本專案原創。**未取自任何真題、教材、出版品或既有遊戲。**

### 音檔保存

`audio/` 不進版控（見 `.gitignore`），由產線重建：

```
vv-engine/run.exe --host 127.0.0.1 --port 50021   # VOICEVOX 引擎（本機）
python gen/tts_render.py                           # 劇本 → audio/<句id>.wav（快取鍵含台詞雜湊，只重算有改的句子）
python gen/tts_render.py --chapters study          # 自習室的句子（不在 config.chapters 裡，要另外指定）
python gen/audio_pack.py                           # .wav → .m4a（AAC-LC 單聲道 48 kbps，iOS Safari 可播）
python gen/audio_pack.py --check                   # 核對每個 .wav 都有最新且 >0 bytes 的 .m4a
```

引擎讀的是 `config.assets.audioPath` 指的 `.m4a`；`.wav` 只是渲染快取。格式依據：MDN〈Web audio codec guide〉列 Safari 支援 MP4 容器的 AAC 與 MP3、不支援 Vorbis。

## 驗證

```
python gen/validate.py              # content/ 的結構與交叉引用，exit 0 才算過
python gen/validate.py --selftest   # 用畸形資料自測每條規則都抓得到
python gen/coverage.py              # 文法覆蓋報表
```
