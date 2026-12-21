# Ne:Hub / Ne:Laser の自動ビルドと移行
GitHub Actionsが同一コミットから静的サイトを構築。/ に Ne:Hub、/play/013/ に Ne:Laser。
現行013.nyaitter.jpの公開は別。既存のPagesのCNAMEや自動配信を書き換えない。

- migration/game-pages-* のpushおよびPRでは、実build＋ローカルHTTP試験だけ。公開可能な成果物の送信/Pagesデプロイは禁止状態。
- 本番対象は game.nyaitter.jp を割り当て済みの独立Pagesサイト。NE_PAGES_TARGET=game.nyaitter.jp、NE_PAGES_RELEASE_READY=true が必要。承認した初回をmain workflow_dispatchのdeployで出し、確認後にNE_PAGES_AUTOPUBLISH=trueでmain pushを自動公開。configure-pagesのhostが旧013.nyaitter.jpならdeployしない。旧repoの同名Pages workflowは新しい配備専用checkoutへ持ち込まない。
- Pagesは静的のみ。公開Hubは https://game.nyaitter.jp に限定し、API originは https://ne-api.nyaitter.jp に固定する。Workersは使わない。APIは正確な許可Origin、Vary: Originとcredentials/CSRF、APIホスト限定Cookieを設定。ゲーム側は対応する別差分を結合して同じoriginを使う。/play/013/api/original-catalogue等のゲームが必要とする静的ファイルはPages側を維持する。APIが無い/未認証時に空成功にしない。仮の合成APIやアカウント資格情報は静的配信に含めない。
- 新URLの実端末プレイ/フォント/音、旧originのローカル保存から明示的な引き継ぎ・失敗/競合/バックアウト、アカウントとNe:Serverの接続、素材の配布条件が公開ゲート。DNSを変えるまで旧URLは継続。元のIndexedDB・譜面・Replayは移行結果の確認後も任意削除のみ。
- 確認箇所: /と/play/013/、WASM、元譜面カタログ、commitの証明。静的スモークは実バックエンド・公開CORS・実機の代用ではない。

## Ne:Hubを配備ホストにする版
Hubのフロントソースを `web/` に置き、このテンプレートのビルドヘルパーとworkflowを使う。NLaserのソースはコピーせず、`nelaser-source.json` に上流の確認済み不変commitを記録。現行サンプルSHAは配備許可ではない。旧オリジンの保存データ・CNAME・認証が維持されることを検証した上で、deploy varsを有効化する。新しいゲーム版が出るたびにHub側の固定SHAをレビュー済み自動PRで上げる案は別工程。

現時点の `main` は公開候補のビルドと検証のみです。旧013.nyaitter.jpの稼働版と保存データを変更しません。

`/ne-build.json` はNHubの `commit` と、実ビルドに使ったNLaserの `gameCommit` を別に識別します。新URL配信時は二つとも照合します。
\nライブAPI・CORSと合意したデプロイ先の未確認状態では公開を有効にしません。\n