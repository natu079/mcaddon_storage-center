# Storage Center v1.0.0 公開手順（MCPEDL / CurseForge）

## 公開状況

- GitHub Releases: **公開済み** — https://github.com/natu079/mcaddon_storage-center/releases/tag/v1.0.0
- GitHub リポジトリ: **公開** — https://github.com/natu079/mcaddon_storage-center
- CurseForge: **公開済み** — https://www.curseforge.com/minecraft-bedrock/addons/storage-center （管理画面: https://authors.curseforge.com/#/projects/1884045）
  - ファイル: `Storage Center v1.0.0`（Release / 26.70 / Approved）
  - ライセンス: MIT / Allow distribution to 3rd party
- MCPEDL: **公開済み** — https://mcpedl.com/storage-center/ （CurseForge Import 実行済み・同期確認済み）
- クラフターズコロニー: **公開済み** — https://minecraft-mcworld.com/283122/ （v1.0.0 ファイルに更新済み）
- AORIN: **公開済み** — https://aorin.net/v/Storage-Center-fVuG/ （v1.0.0 ファイルに更新済み）

## 用意するファイル

| 用途 | ファイル |
| --- | --- |
| プロジェクト画像（アバター） | `art/pack_icon_512.png` |
| MCPEDL サムネイル 720×340 | `art/mcpedl_thumbnail_720x340.png` |
| アドオンファイル | `storage-center_v1.0.0.mcaddon` |
| BP / RP 単体 | `storage-center_v1.0.0_BP.mcpack` / `storage-center_v1.0.0_RP.mcpack` |
| スクリーンショット 7枚 | `screenshots/01〜07` |
| 説明文 | `description-ja.txt` / `description-en.txt` |
| ライセンス | MIT（ルートの `LICENSE`） |

## スクリーンショット（この順で並べる）

1. `01-blocks.jpg` — チェスト・ネットワークコネクタ・ストレージターミナル
2. `02-chest-items.jpg` — 接続したチェストにアイテムを入れた状態
3. `03-terminal-list.jpg` — ターミナルの一覧画面（使用中／空きスロット表示）
4. `04-item-actions.jpg` — アイテム選択後の画面（戻る・取り出し・数量詳細）
5. `05-quantity-details.jpg` — 数量詳細画面
6. `06-sample-network-line.jpg` — サンプル: チェストとコネクタを並べた構成
7. `07-sample-network-wall.jpg` — サンプル: 大量のチェストを接続した構成

MCPEDL 同期用に、ギャラリー内の1枚（`mcpedl_thumbnail_720x340.png`）はタイトルを **`MCPEDL`** にしてください（最初の20枚以内）。

## プロジェクト設定（コピペ用）

| 項目 | 値 |
| --- | --- |
| Project name | `Storage Center` |
| Slug | `storage-center` |
| Summary | 下の「短い説明」 |
| Game | `Minecraft Bedrock` |
| Project class | `Addons` |
| Categories | `Utility`（なければ `Technology`） |
| License | `MIT` |
| Project Distribution | **allow 3rd party distribution を有効** |
| Version | `1.0.0` |

### 短い説明（英語）

```
Connect vanilla chests with Network Connectors and manage them from one Storage Terminal. Search, browse, and withdraw items with icons and slot counts.
```

### 短い説明（日本語）

```
ネットワークコネクタでつないだバニラのチェストを、ストレージターミナルからまとめて検索・取り出しできるアドオン。
```

## 説明文（英語・HTML）

```html
<h2>Storage Center</h2>
<p>Connect vanilla chests, barrels, trapped chests, and shulker boxes to a storage network with Network Connectors, then browse, search, and withdraw items from a Storage Terminal.</p>

<h2>Features</h2>
<ul>
  <li>Storage Terminal block: opens directly to an icon-and-name item list with search and pagination</li>
  <li>Storage Network Connector block: connects adjacent vanilla chests, trapped chests, barrels, and shulker boxes to the network</li>
  <li>Place items directly into connected chests — no separate deposit screen is needed</li>
  <li>Overall slot display on the terminal: used slots / total items and empty slots / total slots</li>
  <li>Select an item to open Back (with the item icon), Take 1 stack, and Quantity details</li>
  <li>Quantity details: Take 1, Take 1 stack, Take all, or Custom amount</li>
  <li>A chime sound plays when items are withdrawn successfully</li>
  <li>Works even when the terminal is not connected to a connector (shows a guidance message)</li>
  <li>The connector is a passive connection block and does nothing when clicked</li>
  <li>Displays automatically in Japanese or English based on the player's client language</li>
</ul>

<h2>How to use</h2>
<ol>
  <li>Craft a Storage Network Connector and place it next to chests, barrels, trapped chests, or shulker boxes.</li>
  <li>Place a Storage Terminal next to the connector (connected terminals and connectors form one network).</li>
  <li>Put items into the connected chests — they become part of the storage network automatically.</li>
  <li>Tap or right-click the Storage Terminal to browse, search, and withdraw items.</li>
</ol>

<h2>Recipes</h2>
<p>Storage Terminal (x1):</p>
<pre><code>GGG
GDG
IRI</code></pre>
<p>G = Glass x5, D = Diamond x1, I = Iron Ingot x2, R = Redstone Dust x1</p>

<p>Storage Network Connector (x2):</p>
<pre><code>IRI
R R
IRI</code></pre>
<p>I = Iron Ingot x4, R = Redstone Dust x4</p>

<h2>Notes</h2>
<ul>
  <li>Adjacent Storage Terminals and Network Connectors form one storage network; up to 512 network blocks per network.</li>
  <li>Only vanilla containers adjacent to a Network Connector join the network.</li>
  <li>Container contents are read from and written to the real containers.</li>
  <li>Items that do not fit in your inventory are dropped at your feet.</li>
  <li>No digital rack capacity, auto-compression, power, or crafting features in this version.</li>
  <li>Requires Minecraft Bedrock 1.26.70 or newer. No experimental toggles required.</li>
</ul>

<h2>License</h2>
<p>MIT</p>
```

## 説明文（日本語・HTML）

```html
<h2>Storage Center — ストレージセンター</h2>
<p>ネットワークコネクタでバニラのチェストや樽、シュルカーボックスをつなぎ、ストレージターミナルからアイテムをまとめて検索・取り出しできるアドオンです。</p>

<h2>特徴</h2>
<ul>
  <li>ストレージターミナル: アイコン＋名前の一覧、検索、ページ送りに対応</li>
  <li>ストレージネットワークコネクタ: 隣接したチェスト・トラップチェスト・樽・シュルカーボックスをネットワークに接続</li>
  <li>接続したチェストにアイテムを入れるだけで、そのままストレージとして利用可能（預け入れ画面は不要）</li>
  <li>ターミナルに全体の使用中スロット数（使用スロット数 / アイテム総数）と空きスロット数（残りスロット数 / 総スロット数）を表示</li>
  <li>アイテム選択後は「戻る（アイテムアイコン付き）」「取り出し（1スタック）」「数量詳細」を表示</li>
  <li>数量詳細では 1個 / 1スタック / 全部 / 任意の数 から選択可能</li>
  <li>取り出し成功時にチンという効果音が鳴る</li>
  <li>ターミナルはコネクタ未接続でも開ける（未接続時は案内を表示）</li>
  <li>コネクタは接続専用のパッシブブロック（クリックしても何も起きない）</li>
  <li>クライアント言語に合わせて日本語／英語を自動切替</li>
</ul>

<h2>使い方</h2>
<ol>
  <li>ストレージネットワークコネクタを作成し、チェスト・樽・トラップチェスト・シュルカーボックスの隣に設置</li>
  <li>コネクタの隣にストレージターミナルを設置（隣接するターミナル／コネクタが1つのネットワークになります）</li>
  <li>つないだチェストにアイテムを入れると、自動的にストレージとして扱われます</li>
  <li>ストレージターミナルをタップ／右クリックして一覧・検索・取り出しを利用</li>
</ol>

<h2>レシピ</h2>
<p>ストレージターミナル（1個）:</p>
<pre><code>GGG
GDG
IRI</code></pre>
<p>G = ガラス×5、D = ダイヤモンド×1、I = 鉄インゴット×2、R = レッドストーン×1</p>

<p>ストレージネットワークコネクタ（2個）:</p>
<pre><code>IRI
R R
IRI</code></pre>
<p>I = 鉄インゴット×4、R = レッドストーン×4</p>

<h2>注意</h2>
<ul>
  <li>隣接するターミナル／コネクタのまとまりが1つのネットワークになります（最大512ブロック）</li>
  <li>バニラコンテナはネットワークコネクタに隣接したものだけが参加します</li>
  <li>チェスト類の中身は実際のチェストから読み書きします</li>
  <li>インベントリに入りきらない取り出し分は足元にドロップします</li>
  <li>デジタルラック容量・自動圧縮・電力・クラフト機能はありません</li>
  <li>Minecraft 統合版 1.26.70 以降が必要です。実験的機能の有効化は不要です</li>
</ul>

<h2>ライセンス</h2>
<p>MIT</p>
```

## 投稿手順

1. CurseForge で Minecraft Bedrock / Addons のプロジェクトを作成（slug: `storage-center`）
2. アバターに `pack_icon_512.png`、ギャラリーにスクリーンショット 01〜07、`mcpedl_thumbnail_720x340.png`（タイトル `MCPEDL`）を追加
3. `storage-center_v1.0.0.mcaddon` をアップロード（Display name: `Storage Center v1.0.0`, Release / 26.70, Changelog: `First public release.`）
4. ライセンスは MIT、Project Distribution の 3rd party distribution を有効化
5. ファイル承認後、MCPEDL のダッシュボードから CurseForge Import で同期
6. クラフターズコロニー・AORIN にも投稿
7. 公開 URL を `site.json` に追加し、公式サイトを更新
