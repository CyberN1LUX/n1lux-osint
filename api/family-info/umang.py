#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""UMANG -> My Ration family info fetcher.

Port of V:\\Code Project\\Famliy info\\Main.py into the website's api/family-info
folder. Same envelope, same signing, same endpoints, same output shape.

Flow:
  lgv1 (mobile + MPIN) -> tkn
  rser (register session) -> department session
  onorcApi/ws1/getrationcard -> encrypted family payload

CLI (used by the web route):
  python umang.py lookup <card> [--mobile <number>] [--mpin <code>]
  python umang.py status
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import random
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

# --------------------------------------------------------------------------
# Constants from the UMANG web bundle
# --------------------------------------------------------------------------
RSA_PRIVATE_PEM = """-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCumCZKoi//fNgDGg0r/p4uqN4EQcWyIYkKJrnB1C6ELDnhx6DoTIpzmY+uQScrsJiBsnFJA7fsdudYhE4w3qRFCrFrWRkUVL7FA9n3Pgaz6ePKlfwc0pyx7b+RvBshfjLyRwIQ1VU5XxRErz7OcSy439QLMle/Y+DQogjmh9vzAC9g1eRnjgOFxafLE7omiFu4y+m3T3o0GR2ryVa1GtqmkvceqlMbgV3kfi/1vt8PysCEEHxwBuIzafIHPnVUOi9L9JmF4h6YqPAYsYwOIx41xAavI5NkBJf6PF7r02gVH1tDz7mM3/zzHmTndTNXx6f4dEptiOBQnNk5V+7d8v9ZAgMBAAECggEActY8iWZ4L5GL+y5Nb5x/qq0DqsUgJXQNURH7qFPJbMIyKCFH4sNFZZehe7n666+x/8zA2oeJmAz1SbFsRJSMc6T+4V6vMkIzYB6SZR71Ba1XWM6iDsswqY95K4AQUE1TcSvnXe8TqTKygCLMKrkh80+1hs/MC2TEYDXTqN2/e+qOBq6/RQ4A7E+Qd1R6/mFEHZJfmvMVl0lBmowHk060/JAgeSxE5VPnP2pQXad21w/nBtSoQDOKpAzbcSIgn4vLavtUlS87XYQ8bq3Mc4sPQe9RZ9o89aQrau0SmdgNeGYVi0tWhP2lm3b8C3XcgDQi6LwnZpzwCo9m5fEcJM4IyQKBgQD//t26TkBC2h4trvbOID2SN2hPiBySxjb3Eoaiy58ryF/d4Im56Xf61ksuy0od52vgNzW03As6vPjTJpqy/EeJrOZHLdZSOiFZzqcgXUcir2O6gM/WIU/0x/Ge7nnp0DfwTYgTNzpJA+csR9aDFhOu9e+xogJ0lV4eCEBjjC+Q+wKBgQCumOxDZkaH9uuXSbrGTsrEMO0439oLM+Er6L+Pdpy8qY0Q5ZYp2C1ZZBz8DwH6NwwKY/JcvrVVS5D90mmqsm39ubeIrmv7C04TWBQqYRp9dgRkUkVo9BGM6EqA2q/D2JT/sr/72h5FEsMblHSVEXbCo/QLYvCglxSs7jhx5tDIuwKBgQC/W2epJWc50cvvQDNzP3xm+Q37LXaWbJ6Xr/x+YpFX7A9lTrwFAbVTBq7qisGbeusTjpGR4U5vmOSzCc9n7dcX3evA102254cYl7YsJi3PiqWUu0cg/IPFKVS/BeqR0biO45XNL2JdRBKg8g4yrOUHywVilgUZ2rGg53AiOZ8w0wKBgQCpby/AjI0fvwiLrXo6nhX55H0hd2LTAkqe4OSdJX8fOu7xmctq2iXQHO5f0XSazDa8EpgNVukEWCvhlgMDKtrAoiyw0ItreWIQNaaEJe2eGRxT+t7u5gPuGTLL7u0pApI9vcq/bsF3SKjcp+mnC+aTJqZbMm3Pei4PT7KpHlQ4pwKBgDeLXCwO6cCa+4nV4t5ktCEzQPiu/yEMAL0hf3RwPr7WuckwyHm3cUt7DFCEf6+bJj+hpxVXGcdgVxDZjyh4s8YE8AAd+2iv8I61gF475KAOOMbkt21TzTI0y2R2BN3JvB1iTmf6CkV6C82b4UELlKjEOX342756ZWQbhB8Yld1T
-----END PRIVATE KEY-----"""

API_BASE = "https://apigw.umangapp.in"
CORE_WS1 = f"{API_BASE}/core-profile/ws1"
ONORC_WS1 = f"{API_BASE}/onorcApi/ws1"

LOGIN_URL = f"{CORE_WS1}/lgv1"
PROFILE_URL = f"{CORE_WS1}/fetchprofile"
RSER_URL = f"{CORE_WS1}/rser"
RATION_URL = f"{ONORC_WS1}/getrationcard"

X_API_KEY = "VKE9PnbY5k1ZYapR5PyYQ33I26sXTX569Ed7eqyg"
MPIN_SALT = "56$f@D8H2x^"
CHECKSUM_SALT = "R%d&Wst676#(Na"
CONTROL_SALT = "$f%GY#JX^9H@"

DEPT_ID = "317"
SRV_ID = "1519"

DEFAULT_MOBILE = os.environ.get("UMANG_MOBILE", "9334120372")
DEFAULT_MPIN = os.environ.get("UMANG_MPIN", "032511")

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE_FILE = Path(os.environ.get("UMANG_CACHE_FILE", os.path.join(HERE, "umang_session.json")))

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36")


# --------------------------------------------------------------------------
# Crypto
# --------------------------------------------------------------------------
_PRIV_KEY = serialization.load_pem_private_key(RSA_PRIVATE_PEM.encode(), None)
_PUB_KEY = _PRIV_KEY.public_key()


def _oaep_encrypt(data: bytes) -> bytes:
    return _PUB_KEY.encrypt(data, padding.OAEP(
        mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))


def _oaep_decrypt(data: bytes) -> bytes:
    for pad in (
        padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None),
        padding.OAEP(mgf=padding.MGF1(hashes.SHA1()), algorithm=hashes.SHA1(), label=None),
        padding.PKCS1v15(),
    ):
        try:
            return _PRIV_KEY.decrypt(data, pad)
        except Exception:
            continue
    raise ValueError("RSA decrypt failed with every padding scheme")


def _pkcs7_pad(data: bytes, block: int = 16) -> bytes:
    n = block - (len(data) % block)
    return data + bytes([n]) * n


def _pkcs7_unpad(data: bytes) -> bytes:
    if not data:
        return data
    n = data[-1]
    if 1 <= n <= 16 and data[-n:] == bytes([n]) * n:
        return data[:-n]
    return data


def envelope_encrypt(plaintext: str) -> str:
    aes_key = os.urandom(32)
    iv = os.urandom(16)
    enc = Cipher(algorithms.AES(aes_key), modes.CBC(iv)).encryptor()
    cipher = enc.update(_pkcs7_pad(plaintext.encode("utf-8"))) + enc.finalize()
    return ":".join((
        base64.b64encode(_oaep_encrypt(aes_key)).decode(),
        base64.b64encode(_oaep_encrypt(iv)).decode(),
        base64.b64encode(cipher).decode(),
    ))


def envelope_decrypt(body: str) -> str:
    parts = body.strip().split(":")
    if len(parts) != 3:
        raise ValueError(f"unexpected envelope: {len(parts)} part(s)")
    aes_key = _oaep_decrypt(base64.b64decode(parts[0]))
    iv = _oaep_decrypt(base64.b64decode(parts[1]))
    dec = Cipher(algorithms.AES(aes_key), modes.CBC(iv)).decryptor()
    plain = dec.update(base64.b64decode(parts[2])) + dec.finalize()
    return _pkcs7_unpad(plain).decode("utf-8")


def mpin_hash(mpin: str) -> str:
    return hashlib.sha256(f"|{mpin}|{MPIN_SALT}|".encode()).hexdigest()


def utc_stamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")


def signed_headers(plaintext: str) -> dict:
    tstamp = utc_stamp()
    return {
        "X-REQUEST-TSTAMP": tstamp,
        "X-REQUEST-CONTROL": hashlib.sha256(f"|{tstamp}|{CONTROL_SALT}|".encode()).hexdigest(),
        "X-REQUEST-VALUE": hashlib.md5((plaintext + "|" + CHECKSUM_SALT).encode()).hexdigest(),
    }


def random_session_id() -> str:
    return "".join(str(random.randint(0, 9)) for _ in range(15))


# --------------------------------------------------------------------------
# Client
# --------------------------------------------------------------------------
class UmangError(RuntimeError):
    pass


class UmangClient:
    def __init__(self, mobile: str = DEFAULT_MOBILE, mpin: str | None = None,
                 cache_file: Path = CACHE_FILE):
        self.mobile = mobile
        self.mpin = mpin
        self.cache_file = Path(cache_file)
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": UA,
            "Origin": "https://web.umang.gov.in",
            "Referer": "https://web.umang.gov.in/",
            "Accept-Encoding": "gzip, deflate",
            "Accept-Language": "en-GB,en;q=0.9",
        })
        self.tkn: str | None = None
        self.uid: str | None = None
        self.lid: str | None = None
        self.profile: dict = {}

    def load_cache(self) -> bool:
        if not self.cache_file.exists():
            return False
        try:
            data = json.loads(self.cache_file.read_text(encoding="utf-8"))
        except Exception:
            return False
        if data.get("mobile") != self.mobile:
            return False
        self.tkn = data.get("tkn")
        self.uid = data.get("uid")
        self.lid = data.get("lid")
        self.profile = data.get("profile") or {}
        return bool(self.tkn)

    def save_cache(self) -> None:
        try:
            self.cache_file.write_text(json.dumps({
                "mobile": self.mobile, "lid": self.lid, "tkn": self.tkn,
                "uid": self.uid, "profile": self.profile,
                "saved_at": int(time.time()),
                "saved_at_iso": datetime.now().isoformat(timespec="seconds"),
            }, indent=2), encoding="utf-8")
        except OSError:
            pass

    def _post(self, url: str, plaintext: str, headers: dict) -> dict:
        body = envelope_encrypt(plaintext)
        hdrs = {
            "Accept": "text/plain",
            "Content-Type": "text/plain",
            "x-api-key": X_API_KEY,
        }
        hdrs.update(headers)
        resp = self.session.post(url, data=body.encode(), headers=hdrs, timeout=45)
        if resp.status_code >= 400:
            raise UmangError(f"HTTP {resp.status_code} from {url}: {resp.text[:200]}")
        raw = resp.text.strip()
        if not raw:
            raise UmangError(f"empty response from {url}")
        if raw[0] in "{[":
            try:
                return json.loads(raw)
            except json.JSONDecodeError:
                pass
        try:
            return json.loads(envelope_decrypt(raw))
        except Exception as exc:
            raise UmangError(f"could not decode response from {url}: {exc}") from exc

    def login(self, mpin: str | None = None) -> dict:
        if mpin:
            self.mpin = mpin
        if not self.mpin and not self.lid:
            raise UmangError("no MPIN and no cached lid available")
        self.lid = mpin_hash(self.mpin) if self.mpin else self.lid
        payload = {
            "tkn": None, "hmd": "Windows", "os": "", "mcc": "", "imei": "",
            "pkg": "", "clid": "", "lat": "", "lon": "", "hmk": "Chrome",
            "ver": "", "mnc": "", "acc": "", "lac": "", "peml": "", "did": "",
            "imsi": "", "mod": "web", "lang": "en", "rot": "", "ccode": "",
            "node": None, "type": "mobm", "mno": self.mobile, "lid": self.lid,
        }
        plaintext = json.dumps(payload, separators=(",", ":"))
        data = self._post(LOGIN_URL, plaintext, signed_headers(plaintext))
        if data.get("rs") != "S":
            raise UmangError(f"login failed: rc={data.get('rc')} rd={data.get('rd')}")
        pd = data.get("pd") or {}
        token = pd.get("tkn")
        if not token:
            raise UmangError("login response carried no token")
        self.tkn = token
        gp = pd.get("generalpd") or {}
        self.uid = gp.get("uid") or self.uid
        self.profile = gp
        self.save_cache()
        return data

    def fetch_profile(self) -> dict:
        plaintext = json.dumps({"tkn": self.tkn, "lang": "en", "mod": "web"}, separators=(",", ":"))
        return self._post(PROFILE_URL, plaintext, signed_headers(plaintext))

    def validate(self) -> bool:
        try:
            data = self.fetch_profile()
        except Exception:
            return False
        if data.get("rs") != "S":
            return False
        gp = (data.get("pd") or {}).get("generalpd") or {}
        if gp:
            self.profile = gp
            self.uid = gp.get("uid") or self.uid
            self.save_cache()
        return True

    def ensure_session(self, force_login: bool = False) -> None:
        if not force_login and not self.tkn:
            self.load_cache()
        if force_login or not self.tkn:
            self.login()
            return
        if not self.validate():
            self.login()

    def rser(self, sid: str = DEPT_ID) -> dict:
        payload = {"uid": self.uid, "tkn": self.tkn, "lang": "en", "sid": sid,
                   "udf1": "", "udf": "", "mod": "web"}
        plaintext = json.dumps(payload, separators=(",", ":"))
        return self._post(RSER_URL, plaintext, signed_headers(plaintext))

    def get_ration_card(self, card_number: str, retry: bool = True) -> dict:
        card_number = str(card_number).strip()
        if not card_number:
            raise UmangError("empty ration card number")
        payload = {
            "tkn": self.tkn, "trkr": "213132", "lang": "en", "lat": "21", "lon": "90",
            "lac": "90", "usag": "90", "apitrkr": "123234", "usrid": self.uid,
            "mode": "web", "pltfrm": "windows", "did": "123234", "deptid": DEPT_ID,
            "formtrkr": "0", "srvid": SRV_ID, "subsid": "0", "subsid2": "0",
            "id": card_number, "sessionId": random_session_id(), "userName": "umang",
            "idType": "R", "token": "Um@93259@",
        }
        plaintext = json.dumps(payload, separators=(",", ":"))
        headers = {
            "Accept": "application/json", "Content-Type": "application/json",
            "x-api-key": X_API_KEY, "deptid": DEPT_ID, "srvid": SRV_ID,
            "formtrkr": "0", "subsid": "0", "subsid2": "0", "tenantId": "",
        }
        data = self._post(RATION_URL, plaintext, headers)
        if data.get("rs") != "S":
            rc = str(data.get("rc", ""))
            rd = str(data.get("rd", ""))
            session_dead = any(k in rc.upper() for k in ("PE00", "SE00", "TOKEN", "SESSION")) \
                or "session" in rd.lower() or "token" in rd.lower()
            if retry and session_dead:
                self.login()
                self.rser()
                return self.get_ration_card(card_number, retry=False)
            raise UmangError(f"ration lookup failed: rc={rc} rd={rd}")
        return data


def lookup(card: str, mobile: str = DEFAULT_MOBILE, mpin: str | None = None,
           refresh: bool = False) -> dict:
    client = UmangClient(mobile=mobile, mpin=mpin)
    client.ensure_session(force_login=refresh)
    client.rser()
    return client.get_ration_card(card)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="UMANG ration family info")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("status")
    p = sub.add_parser("lookup")
    p.add_argument("card")
    p.add_argument("--mobile", default=DEFAULT_MOBILE)
    p.add_argument("--mpin", default=DEFAULT_MPIN)
    p.add_argument("--refresh", action="store_true")
    args = ap.parse_args(sys.argv[1:] if argv is None else argv)
    if args.cmd == "status":
        print(json.dumps({"ok": True, "api": API_BASE, "cache": str(CACHE_FILE),
                          "mobile_default": DEFAULT_MOBILE}))
        return 0
    if args.cmd == "lookup":
        try:
            data = lookup(args.card, args.mobile, args.mpin, args.refresh)
            print(json.dumps({"ok": data.get("rs") == "S", "data": data},
                             indent=2, ensure_ascii=False, default=str))
        except Exception as exc:
            print(json.dumps({"ok": False, "error": str(exc)}))
            return 1
        return 0
    print(json.dumps({"error": "commands: status | lookup <card>"}))
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
