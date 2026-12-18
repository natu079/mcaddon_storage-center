# Storage Center v1.0.0 共有用キット

Minecraft のアドオン共有サイトにアップロードするための一式です。

## ファイル

- `storage-center_v1.0.0.mcaddon` — これをアップロードするのが基本
- `storage-center_v1.0.0_BP.mcpack` — BP 単体
- `storage-center_v1.0.0_RP.mcpack` — RP 単体
- `pack_icon_512.png` — サイトのプロジェクト画像用（チェスト入りドット絵アイコン）
- `mcpedl_thumbnail_720x340.png` — MCPEDL 同期用サムネイル（画像タイトルを `MCPEDL` にする）
- `description-ja.txt` / `description-en.txt` — 説明文
- `submission.md` — CurseForge / MCPEDL の投稿手順とコピペ用テキスト
- `screenshots/` — 掲載用スクリーンショット7枚（番号順に並べる）

## バージョン

- 公開版: **v1.0.0**
- GitHub Releases / CurseForge / MCPEDL / クラフターズコロニー / AORIN のバージョンは v1.0.0

## スクリーンショット

1. `01-blocks.jpg` — チェスト・ネットワークコネクタ・ストレージターミナル
2. `02-chest-items.jpg` — 接続したチェストにアイテムを入れた状態
3. `03-terminal-list.jpg` — ターミナルの一覧画面（使用中／空きスロット表示）
4. `04-item-actions.jpg` — アイテム選択後の画面（戻る・取り出し・数量詳細）
5. `05-quantity-details.jpg` — 数量詳細画面
6. `06-sample-network-line.jpg` — サンプル: チェストとコネクタを並べた構成
7. `07-sample-network-wall.jpg` — サンプル: 大量のチェストを接続した構成

## おすすめの公開先

1. **CurseForge** — Minecraft Bedrock / Addons。MCPEDL は CurseForge から同期されるため、まず CurseForge でプロジェクトを作成します
2. **MCPEDL** — CurseForge 側で 3rd party distribution を許可し、サムネイルのタイトルを `MCPEDL` にすると同期対象になります
3. **GitHub Releases** — `mcaddon_storage-center` の v1.0.0 に `.mcaddon` / `.mcpack` を添付
4. **クラフターズコロニー / AORIN** — 日本語向け共有サイト
5. **公式サイト** — `site.json` を更新して `./update-site.sh storage-center`

## プロジェクト情報

### タイトル

- 日本語: `Storage Center — ストレージセンター`
- English: `Storage Center`

### 短い説明

- 日本語: `ネットワークコネクタでつないだバニラのチェストを、ストレージターミナルからまとめて検索・取り出しできるアドオン。`
- English: `Connect vanilla chests with Network Connectors and manage them from one Storage Terminal. Search, browse, and withdraw items with icons and slot counts.`

### カテゴリ

- CurseForge: Minecraft Bedrock / Addons / Utility（必要なら Technology も）
- MCPEDL: Addons / Utility

## ライセンス

MIT（`LICENSE`）。CurseForge の Project Distribution は **allow 3rd party distribution を有効**にしてください。
