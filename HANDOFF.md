# Ne: 開発引き継ぎ

2026年12月22日 JST。まず下表の3つの `dev` を同じ親ディレクトリに取得する。ゲームの固定先は [nelaser-source.json](nelaser-source.json)。この版の保存作業で、GitHub の `main`、Pages、DNS、本番API、利用者の保存データは変更していない。

## 組み合わせ

| 担当 | 今回の基準 | 引き継ぎ先 |
| --- | --- | --- |
| Ne:Hub | [8793518](https://github.com/nyantorusabu/NHub/commit/879351808804189719911a3e309df4befbc5c1c1) | この文書。ログイン、作品の投稿と審査、順位・リプレイ、配布用ファイルの組み立て |
| Ne:013 / Ne:Laser | [335aeef](https://github.com/nyantorusabu/NLaser/commit/335aeef90051a598552cabea0de592f5b6e2e4bf) | [ゲームの引き継ぎ](https://github.com/nyantorusabu/NLaser/blob/dev/HANDOFF.md)。選曲、音声、開始前4カウント、旧譜面、録画、旧サイト移行 |
| Ne:Server | [27c3b5e](https://github.com/nyantorusabu/NServer/commit/27c3b5e38070b381e629c866e8dc3190f3db1f83) | [サーバーの引き継ぎ](https://github.com/nyantorusabu/NServer/blob/dev/HANDOFF.md)。リレー、ゲーム設定、専用ストレージ、カタログ、再採点 |

### 優先して再開する作業

1. `playtest/` から作る既存の開発版と、`web/` ＋固定した NLaser から作る版のどちらを見ているか確認する。後者の `ne-build.json` には Hub とゲームのコミットが入る。開発版に試遊用の曲数制限を追加する要望はない。
2. 新しい組み合わせでタイトルBGM、選曲可能な譜面数、選曲左側の動き、Pack を経由する導線、設定タブのコントラストを確認する。今回の組み立てでカタログは19曲・29譜面。全曲の音声取得や実機でのプレイは未確認。
3. ゲームの旧取得経路を前提とする失敗4件を調べ、リレー経由の実通信とブラウザーでの音声を確認する。設定は旧16項目と新17項目の端末間で、片方の保存がもう片方の開始前カウントを消さないか調べる。
4. 認可、保存、投稿、審査、配信中の版と一致するリプレイ、権限撤回を接続環境で通す。静的ファイルだけでは API の疎通や利用許可を判定できない。

## 復元した内容と範囲

Dot の作業ツリーを直接取得できなかったため、保存された Git bundle、ソース一式、差分を使った。保存後のローカル編集、未保存の新規ファイルや削除は未照合。元の作業版を示す短い識別子は公開リポジトリから参照できない場合がある。

- Hub は保存版 `88919f5` → `6f97cc1` → `b1a7a37` の変更を、GitHub の `main`（`98cf7f6`）に重ねた。[復元コミット](https://github.com/nyantorusabu/NHub/commit/ea8871efd6778da64ed882a54ba1c33f14871d62) でゲーム参照を実際の GitHub 版に置き換えた。既存の `playtest/`、`tools/playtest/`、`publish-development.yml` は維持した。
- 統合時、旧013の書き出し専用ページが新サイトにもコピーされ、静的ファイルの検査が停止した。[組み立て処理](tools/assemble-ne-pages.mjs) でゲーム直下の `migration/` だけを除外した。旧サイトのエクスポートと新ゲームのインポートは維持し、[回帰テスト](tools/assemble-ne-pages.test.mjs) を追加した。
- 旧 `013.nyaitter.jp/migration/` は元のブラウザーの保存データを読む。新しい `game.nyaitter.jp/play/013/` とはオリジンが異なる。旧サイトで書き出し、新しい側で対象パッケージを取り込んでから設定と成績を復元する。

## ローカルでの再現

Node.js 24 と Rust 1.93.0 の `wasm32-unknown-unknown` ターゲットを使う。下記は3リポジトリが隣り合っており、ゲームの作業ツリーが参照先と一致する場合の手順。手元に照合済みの原典 JSON がある場合は `NE_RELASER_REFERENCE_FILE` に絶対パスを設定する。取得方法は [NLaser 側の説明](https://github.com/nyantorusabu/NLaser/blob/dev/HANDOFF.md) を参照。

```sh
cd NHub
set -eu
work=$(mktemp -d)
game=$(node -p "require('./nelaser-source.json').commit")
test "$(git -C ../NLaser rev-parse HEAD)" = "$game"
(cd ../NLaser && sh tools/fetch-original.sh "$work/project.json" && RELASER_REFERENCE="$work/project.json" sh build.sh)
node --test tools/*.test.mjs
node tools/assemble-ne-pages.mjs web ../NLaser/web-dist "$work/site" "$(git rev-parse HEAD)" "$game"
node tools/ne-pages-smoke.mjs "$work/site"
edition=$(node tools/ne-static-cohort.mjs seal "$work/site" "$work/store")
node tools/ne-static-cohort.mjs audit "$work/store" "$edition"
```

## 今回の確認結果

| 項目 | 結果 |
| --- | --- |
| Hub | 17件成功。組み立て、静的ファイルの世代管理、認可の入口、投稿など |
| Server | 37件成功。テスト用の新旧判定 WASM と隔離した HTTP・SQLite・NUS を使用 |
| ゲーム | 276件成功、4件失敗、213件スキップ。統合前の `9d6d3c2` でも同じ4件が失敗 |
| 組み合わせ | ルートと `/play/013/`、99モジュールの参照、カタログ、判定 WASM の一致を確認。静的ファイル170件の一覧生成と再検査に成功 |

ゲームの WASM は判定用の保存版とゲームの保存版で SHA-256 が `c444148ead947ad25ffe60594a62468831465e5b4eff1d8fefc66bbaa026efcc` に一致した。今回の検証では保存済み WASM とカタログを使用した。Rust の再ビルド、原典からの再抽出、ブラウザー・実機、実ユーザーのログイン、外部への配信は未実施。

## Nyaitter との接続点

Ne:Hub の専用権限には Nyaitter 側の発行処理と Client の許可画面が関係する。保存元 `Ne-EA-Five-Source-Candidate.zip` の `source/` に、下記の変更履歴と対応するソースがある。Ne:側の3リポジトリに Nyaitter のソースや資格情報は含めていない。

| 作業元 | 保存された変更 | 確認箇所 |
| --- | --- | --- |
| Nyaitter/Nyaitter | `12e88124` → `248bf9a`、`Nyaitter-base-to-candidate.mbox` | 専用スコープ、安定した利用者識別子、NUS、複数端末、カタログ権限 |
| nyantorusabu/Client | `a3aea73` → `bd10f5f`、`Client-base-to-candidate.mbox` | 連携アプリの権限編集と保存、各言語の表示 |

実接続前に、専用アプリの登録、コールバックURL、`app-storage:ne-hub` の同意と撤回、専用ストレージの読み戻しを確認する。以前の検証記録は [Tasks.md](Tasks.md) に残している。
