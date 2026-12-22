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

ライブAPI・CORSと合意したデプロイ先の未確認状態では公開を有効にしません。

## 完全版EAの公開・切り戻し
- 公開先は NHub の GitHub Pages と game.nyaitter.jp のみ。旧 013.nyaitter.jp の Pages、配信先、自動公開、サインイン、保存は触らない。新NHubのSettings → Pagesで Source: GitHub Actions、Custom domain: game.nyaitter.jp、Enforce HTTPS を確認する。gameのDNS-only CNAMEは既に nyantorusabu.github.io 向き。名前解決だけではPageの割当や配備成功を意味しない。
- ne-api.nyaitter.jp の実TLS/APIを用意。Nyaitterの専用アプリ登録・正しいcallback・認可先、対象ユーザーの権限、NyaitterUserStorageのアプリ専用バイナリ枠、公開スコア/リプレイ、譜面・Plugin投稿、配布審査と楽曲取得を実サービスで通す。音源・UI素材の配布条件も確認する。外部試験用の認証情報を静的ファイルに置かない。
- NE_NYAITTER_CONSENT_BASE は公開のHTTPS URLだけ。NyaitterAuthManager は実サーバーの設定/リクエストを getPublicUrl() で解決して /#nyaitter-auth?request_id=… を返す。期待値は https://nyaitter.jp/ だが、実際の承認済みURLとNe:Serverの consentBase を照合してから設定する。API応答の任意URLや入力された戻り先は信用しない。認可先を確認できない環境のログインは無効。
- 非公開の本物の通し試験でログイン・ログアウト、譜面/Plugin投稿・承認、版別ダウンロード、ゲーム開始・スコア提出・リプレイ読取、旧データ取込を確認してから NE_PAGES_RELEASE_READY=true。NE_PAGES_AUTOPUBLISH は最初の配信を確認するまで空にしておく。
- 公開前は承認済み main、固定のHubとGameのSHA、公開セッション/カタログ/ランキングのJSON、exact-Origin CORSを確認する。NE_PAGES_RELEASE_READY は担当者が非公開の健全性と実アカウントでのログイン・ランキング・投稿を確認済みであるという宣言。/readyz と /healthz は非公開のまま。公開前プローブはそれらを要求せず、実アカウント操作・音源・権利確認を代替しない。
- 公開後は二つのコミット、Hubとゲームの入口、WASM形式、内蔵カタログを照合。明示承認された実アカウントでランク/投稿/実Cookieを確認する。
- 切り戻し: NHubのみ自動公開を止め、直前の配信済み /ne-build.json のHub/Game SHAを保全。通過済みのペアをレビューして同じ新ホストへ手動配備し再照合。初回で安全な前版がない場合はNHubの新サイトだけ停止/保留。旧サイトのDNSや配備を変更せず、NUS既存データを削除しない。
