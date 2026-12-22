"""Chromium QA for real cookie/CORS/redirect behavior with a synthetic issuer.
All canonical URLs are mapped to loopback; no production request is permitted.
"""
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile
import wave
import io
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

source = Path(__file__).resolve().parent.parent
hub = "https://game.nyaitter.jp"
api = "https://ne-api.nyaitter.jp"
consent = "https://nyaitter.jp"
trusted_hosts = {urlparse(v).hostname for v in [hub, api, consent]}
chromium_path = os.getenv("QA_BROWSER_PATH", "/tmp/chromium")
game = Path(os.getenv("QA_GAME", source.parent / "game-origin-013-62"))
hub_rev = subprocess.check_output(["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
game_rev = subprocess.check_output(["git", "-C", str(game), "rev-parse", "HEAD"], text=True).strip()
with tempfile.TemporaryDirectory(prefix="nhub-https-qa-") as temp:
    stage = Path(temp) / "site"
    subprocess.run(["node", str(source / "tools/assemble-ne-pages.mjs"), str(source / "web"),
                    str(game / "web-dist"), str(stage), hub_rev, game_rev], check=True,
                   env={**os.environ, "NE_NYAITTER_CONSENT_BASE": consent + "/"})
    subprocess.run(["node", str(source / "tools/ne-pages-smoke.mjs"), str(stage)], check=True)
    cert, key = Path(temp) / "cert.pem", Path(temp) / "key.pem"
    domains = ",".join("DNS:" + v for v in sorted(trusted_hosts))
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-sha256", "-nodes",
                    "-days", "1", "-subj", "/CN=NeHub QA loopback", "-addext", "subjectAltName=" + domains,
                    "-keyout", str(key), "-out", str(cert)], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    pub = subprocess.check_output(["openssl", "x509", "-in", str(cert), "-pubkey", "-noout"])
    der = subprocess.check_output(["openssl", "pkey", "-pubin", "-outform", "DER"], input=pub)
    spki = subprocess.check_output(["openssl", "base64", "-A"], input=subprocess.check_output(
        ["openssl", "dgst", "-sha256", "-binary"], input=der)).decode()
    process = subprocess.Popen(["node", str(source / "qa/oauth-preview.mjs"), str(stage),
                                str(cert), str(key)], text=True, stdout=subprocess.PIPE)
    try:
        port = int(process.stdout.readline())
        wav = io.BytesIO()
        with wave.open(wav, "wb") as w:
            w.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
            w.writeframes(b"".join(int(3000 * math.sin(i * .08)).to_bytes(2, "little", signed=True) for i in range(96000)))
        wavebytes = wav.getvalue()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=chromium_path, args=[
                "--proxy-server=http://127.0.0.1:" + str(port),
                "--ignore-certificate-errors-spki-list=" + spki,
            ])
            for width in [393, 1280]:
                context = browser.new_context(viewport={"width":width,"height":851 if width==393 else 720},
                                              reduced_motion="reduce")
                unexpected = []
                def route_request(route):
                    url = urlparse(route.request.url)
                    if url.scheme == "https" and url.hostname in trusted_hosts:
                        return route.continue_()
                    # Game smoke uses only a locally generated test recording.
                    if url.hostname == "assets.scratch.mit.edu" and re.fullmatch(
                            r"/internalapi/asset/[0-9a-f]{32}\.(?:wav|mp3)/get",url.path):
                        return route.fulfill(body=wavebytes,content_type="audio/wav",
                                             headers={"access-control-allow-origin":"*"})
                    unexpected.append(url.hostname)
                    route.abort()
                context.route("**/*", route_request)
                page = context.new_page()
                page.set_default_timeout(22000)
                observed = []
                page.on("request", lambda req: observed.append((req.url, req.method, req.post_data)))
                page.goto(hub + "/", wait_until="domcontentloaded")
                expect(page.get_by_role("link",name="ログイン",exact=True)).to_be_visible()
                assert not any(m=="POST" for _,m,_ in observed)
                page.get_by_role("link",name="ログイン",exact=True).click()
                expect(page.get_by_role("heading",name="アカウント",exact=True)).to_be_visible()
                page.get_by_role("button",name="Nyaitter でログイン",exact=True).click()
                page.wait_for_url(consent + "/#nyaitter-auth?request_id=req_" + "a"*48)
                expect(page.get_by_role("heading",name="テスト認可のみ")).to_be_visible()
                cookies = context.cookies()
                flow = next(c for c in cookies if c["name"]=="__Host-ne-flow")
                assert flow["domain"] == "ne-api.nyaitter.jp" and flow["httpOnly"] and flow["secure"] and flow["sameSite"]=="Lax"
                assert not any(c["name"]=="__Host-ne-session" for c in cookies)
                page.get_by_role("link",name="合成認可を続ける").click()
                page.wait_for_url(hub + "/")
                expect(page.get_by_role("link",name="アカウント",exact=True)).to_be_visible()
                cookies = context.cookies()
                c = next(c for c in cookies if c["name"]=="__Host-ne-session")
                assert c["domain"] == "ne-api.nyaitter.jp" and c["httpOnly"] and c["secure"]
                assert "ne-session" not in page.evaluate("document.cookie")
                assert "?code" not in page.url and "state=" not in page.url
                page.get_by_role("link",name="アカウント",exact=True).click()
                expect(page.get_by_text("合成テストアカウント",exact=False)).to_be_visible()
                page.get_by_role("button",name="ログアウト",exact=True).click()
                expect(page.get_by_text("ログアウトしました。",exact=True)).to_be_visible()
                assert not any(c["name"] in {"__Host-ne-session","__Host-ne-flow"} for c in context.cookies())
                assert [(u,body) for u,m,body in observed if m=="POST"] == [
                    (api+"/api/auth/nyaitter/start",None),(api+"/api/auth/nyaitter/logout",None)
                ]
                assert page.evaluate("document.documentElement.scrollWidth")==width
                if width==393:
                    page.get_by_role("link",name="プレイ",exact=True).click()
                    page.wait_for_url(hub+"/play/013/")
                    expect(page.get_by_role("heading",name="Ne:Laser",exact=True)).to_be_visible()
                    start=page.get_by_role("button",name="PRESS START",exact=True)
                    expect(start).to_be_enabled(timeout=45000)
                    start.click()
                    page.wait_for_function("document.body.dataset.phase === 'packs'",timeout=45000)
                    print("PASS staged Hub → /play/013/ → PRESS START → Packages; synthetic game audio, existing fixture build",flush=True)
                assert not unexpected,unexpected
                context.close()
                print(f"PASS OAuth browser width {width}: explicit start → exact consent → HttpOnly callback/session → logout",flush=True)
            denied = browser.new_context()
            denied.route("**/*",lambda r:r.continue_() if urlparse(r.request.url).hostname in trusted_hosts else r.abort())
            p2 = denied.new_page()
            p2.goto(hub+"/qa-set-deny")
            p2.goto(hub+"/#/account")
            p2.get_by_role("button",name="Nyaitter でログイン",exact=True).click()
            expect(p2.get_by_text("Nyaitter に接続できません",exact=False)).to_be_visible()
            assert p2.url==hub+"/#/account"
            denied.close()
            browser.close()
            print("PASS invalid issuer consent stayed on Hub and did not navigate",flush=True)
    finally:
        process.terminate()
        process.wait(timeout=6)
