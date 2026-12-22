# Ne:Hub / フルEA配信前確認 (2026-12-22 JST)

## 2026-12-22 JST の dev 復元

[HANDOFF.md](HANDOFF.md) に固定した3リポジトリ、再現手順、未確認事項を記載。以下の公開状況や版番号は各作業時点の記録。

## 確認済み
- [x] 公開ブラウザー: 02:39 JST に game.nyaitter.jp/ と /play/013/ はGitHub Pagesの404。旧013.nyaitter.jpはNe:Laserのロード画面を返した。ne-api.nyaitter.jp の直アクセスはHTTP/2接続エラー。
- [x] Cloudflare担当のread-only照合: gameのCNAMEはDNS-onlyでnyantorusabu.github.io、ne-apiのレコードは0。旧ホストのDNSレコード種別はこの作業木では再取得できず、旧サイト継続のみ確認。名前解決とPages割当・配備は別。
- [x] 現行NHub main 678a950acaed17d6ea8ecf9cab683b9477eecc0f の GitHub Actions run 50852574099 は build/静的smoke成功、artifact uploadとdeployはskipped。固定ゲーム 5be4214ea90ca39b14b48af3b0146e9f381320ea。NHub GitHub Pages設定値/承認環境は現在の接続では確認できず。
- [x] 隔離差分: Hubの明示ログイン／ログアウト、厳密に構成されたNyaitter認可URL、固定APIへのcredentialed/bodyless POST、callback後のセッション再読、ログアウトの再確認、Hubからのゲーム導線。ランキング・投稿・リプレイは削らない。
- [x] 隔離差分: 本番workflowのfull-release interlockは維持。実API JSON、exact-origin CORS/preflight、公開後のHub/Game実SHAとWASMを検証。未設定・合成APIで公開成功とはしない。/readyz・/healthz は内部のみ。公開プローブは実利用の読み取り契約と担当者のEA承認を分けて検査する。
- [x] 12/12 Nodeテスト。実Chromium 393px/1280px のloopback TLS/CORS＋実Ne:Server OAuth broker＋合成issuerで明示ログイン→コールバック→HttpOnly Cookie→ログアウトと削除。認可先不一致は遷移なし。Hub→ /play/013/ → PRESS START → Packages、実WASM/内蔵カタログ。ゲームは手元のgame-origin-013-62ビルド、音源は合成。現行Game pinの実Actionsビルドとは区別する。

## フルEAの承認条件（未達）
- [ ] 配信担当: 新NHubのActions Pages、カスタムドメイン、HTTPSと保護環境を確認。旧013の設定は不変。公開404のまま配信済みとしない。
- [ ] 運用担当: ne-apiのDNS/TLS、正しいAPI Origin、通常のアプリ登録とcallback、共通ストレージの保存権限とアプリ枠、審査と楽曲の権利承認。合成ログインを本番認証とみなさない。
- [ ] 認証・QA: 実Nyaitterのauth_urlと同一のNE_NYAITTER_CONSENT_BASE。許可された実アカウントでlogin→callback→session→logout。非対象Originの拒否。
- [ ] 通しQA: 実音源でのゲーム開始、アセット利用条件、ランキング提出と元リプレイ、譜面/Pluginの投稿・審査・NUS版保持とダウンロード、旧保存の取込。実物理端末とWebKit確認。Note v2は別差分でnoteIds/linkIdsをレーンに誤投影しない。
- [ ] 配備承認: 全条件を通してからtarget/READYを承認し初回手動。失敗時は自動公開停止・同じ新ホストで直前Hub/Gameペアに戻す。旧サイト変更なし。

- [x] 次候補のGame pinは a7b3f9265d032dc6dd838774da3361cad3c30bf4 に更新。上の公開Actions記録は旧pinの確認。main/publishは触っていない。

- [x] プローブ変更後の組立・認証・公開ゲート回帰は13/13。ヘルスパスが404でも公開契約を検証可。EA承認なしのネットアクセスは0件。

## Publication and public result, local release candidate
- [ ] EA04: Editor exports and submits the same native archive through the shared Ne:Hub publication client. Explicit rights, actual signed-in account bound at confirmation/server, non-exportable audio disables submission, and pending is not public. Hub supports exact version, upload for Map/Pack/Plugin, and an independent role-checked review queue. This is not an assertion that the production NUS read/write grants or public review provider are in place.
- [ ] EA06/12: Browser's result center is the only share point and submits an actual input replay. Source is selected by exact released work/version/ordinal and resolved by independent live permission plus chart/audio/archive fingerprints. Two works with identical bytes keep provenance, but don't split a difficulty's board by Pack; an ambiguous local archive does not guess. Missing replay or withdrawn/altered source is rejected.
