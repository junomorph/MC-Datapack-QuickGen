# MC Datapack QuickGen
案だけ出してAIにつくらせたAI Slop だという自戒をもって公開している。  
Minecraft データパック作成を支援する VS Code 拡張機能です。

## 主な機能

### 1. ソース指定からリソースファイルを自動作成
`.mcfunction` や `.json` 内で記述されたリソース指定を選択（またはカーソルを合わせた行で）してコマンドを実行すると、対応するデータパックファイルを空ファイルとして自動作成します。

- **構文からの種別自動判別**
  - `.mcfunction`: `function`, `schedule`, `execute if/unless predicate|function|items|block|biome|dimension`, `execute in`, セレクター（`predicate=`, `advancements={}`, `type=#...`）, `clear`, `fill ... replace`, `clone ... filtered`, `loot`, `item modify`, `advancement`, `recipe`, `dialog`, `damage`, `enchant`, `place`, `locate` など
  - `.json`: タグファイル（`tags/...` の `values`）、`advancement` の `parent` / `rewards`、`loot_table` / `predicate` / `item_modifier` の `minecraft:reference` や `#` タグ指定（`items`, `blocks`, `type`, `biomes`, `structures`, `fluid` 等）、`recipe` のアイテムタグなど
  - 判別できないリソース指定は QuickPick でリソース種別を選択可能
- **複数指定への対応**: 1 行や選択範囲に複数ヒットした場合は QuickPick で対象選択（すべて作成も選択可能）
- **1.21+ / 1.20.6 以前の両対応**: `pack.mcmeta` の `pack_format`（および `min_format` / `max_format`）や `spyglass.json` から単数形 / 複数形ディレクトリを自動判別
- **安全確認（モーダル警告）**
  - ファイルが既に存在する場合は警告を出して何もしません
  - 名前空間（`data/<namespace>`）が存在しない場合は警告ダイアログを表示し、続行時に名前空間と配下ディレクトリをまとめて作成します
  - 名前空間は存在するが配下のディレクトリが存在しない場合は、ディレクトリを作成して続行するか確認します

### 2. Scoreboard Objective の定義コマンド
`.mcfunction` 内のスコアボード Objective 文字列にカーソルを合わせている（または選択している）状態で実行すると、設定した `.mcfunction` ファイルの末尾に `scoreboard objectives add ...` を追記します。

- **認識対象**:
  - `scoreboard` コマンド（`objectives` / `players` / `operation` の両 Objective 含む）
  - `execute` サブコマンド（`if|unless score`, `store result|success score`）
  - ターゲットセレクターの `scores={...}`
  - `trigger` コマンド
  - `tellraw` 等の JSON / SNBT テキスト内の `score.objective`
- **2 種類のコマンド**:
  1. **Scoreboard Objective を定義 (dummy)** — 確認なしで即座に `scoreboard objectives add <name> dummy` を追記
  2. **Scoreboard Objective を定義 (criteria 指定)** — 定番候補＋自由入力 UI で `criteria` を指定し、続けて任意の `displayName`（空 Enter でスキップ）を入力して追記
- **重複防止**: 出力先ファイルに既に同名の `scoreboard objectives add <name>` が存在する場合は警告してスキップします

### 3. 呼び出し導線
- コマンドパレット（`MC QuickGen: ...`）
- エディタの右クリックメニュー（`.mcfunction` / `.json` 編集時）
- コードアクション（電球アイコン / `Ctrl+.` の Quick Fix）

---

## 設定（`settings.json`）

| 設定キー | 型 | デフォルト | 説明 |
| --- | --- | --- | --- |
| `mcDatapackQuickGen.datapackRoot` | `string` | `""` | データパックルート（`data/` の親）の明示パス。空の場合は `pack.mcmeta` / `data/` から自動検出 |
| `mcDatapackQuickGen.folderConvention` | `"auto" \| "singular" \| "plural"` | `"auto"` | リソースフォルダの命名規約（`auto` は `pack.mcmeta` / `spyglass.json` から自動判別） |
| `mcDatapackQuickGen.openCreatedFile` | `boolean` | `false` | 新規作成したリソースファイルを自動でエディタで開くかどうか |
| `mcDatapackQuickGen.scoreboardTargetFile` | `string` | `""` | Scoreboard Objective の書き込み先 `.mcfunction`（リソースID形式 `my_ns:load` または相対パス `data/my_ns/function/load.mcfunction`） |
| `mcDatapackQuickGen.scoreboardInsertPosition` | `"end" \| "start" \| "line"` | `"end"` | Scoreboard Objective 定義の挿入位置（`end`: 最後の行、`start`: 先頭行、`line`: 指定行） |
| `mcDatapackQuickGen.scoreboardInsertLine` | `integer` | `1` | `scoreboardInsertPosition` が `"line"` のときに使用する 1 始まりの行番号（総行数を超える場合は末尾へ追記） |

### 設定例（`.vscode/settings.json`）

```json
{
  "mcDatapackQuickGen.scoreboardTargetFile": "my_ns:load",
  "mcDatapackQuickGen.scoreboardInsertPosition": "end",
  "mcDatapackQuickGen.scoreboardInsertLine": 1,
  "mcDatapackQuickGen.folderConvention": "auto",
  "mcDatapackQuickGen.openCreatedFile": false
}
```

---

## 開発・デバッグ手順

```bash
npm install
npm run compile
npm test
```

VS Code でこのフォルダを開き、`F5` を押すと Extension Development Host が起動して動作を確認できます。
