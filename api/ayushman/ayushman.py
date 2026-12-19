#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""PM-JAY "AM I ELIGIBLE?" / "क्या मैं पात्र हूँ?" client.

Port of V:\\Code Project\\Adhar Info APIs\\N1LUX.py (ayushman_api.py) into the
website's api/ayushman folder. Same crypto, same endpoints, same normalised
output. The web route calls search_clean() and gets one clean JSON object with
beneficiaries, photos as data URIs, and no secrets in the result.

Flow (no login / OTP):
  1. anonymous device identity -> IDMToken (POST /prodbis/configbis/bis/token/data)
  2. per-field encrypted POST /prodbis/sourcebissearch/V2/ben/checkEligibility
  3. decrypt reply -> normalise cards/beneficiaries/photo

Requires: pip install requests pycryptodome
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import random
import re
import sys
import time
import urllib.parse
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, Iterable, List, Optional, Tuple

import requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

# --------------------------------------------------------------------------- #
# Constants from the APK
# --------------------------------------------------------------------------- #
BASE_URL = "https://apisprod.nha.gov.in/pmjay"
PROD_PREFIX = "/prodbis"

TOKEN_PATH = "/configbis/bis/token/data"
ELIGIBILITY_PATH = "/sourcebissearch/V2/ben/checkEligibility"
ACTIVE_STATES_PATH = "/configbis/bis/get/activeStates/details/mob"
RELATIONS_PATH = "/configbis/bis/getRelations/mob?req=1"

JUMBLE = "JLX9WML7d/5tjjPT8OtpByeWs2rIU2tdN9nPgk+zYb49ncqm7hHUSFMNcltgrZOY"
JUMBLE1 = "bnHFiOtL8GYehNFcxfZ3JMHjU1CsG0wwnQt5AyxswZEP6h8PGHDElmOrFustMvhU"
JUMBLE3 = "9xHNYm+waAGvK9jYOQlsVNoWnvue5SVOUOgaGf7Y/+SJM0D0dfug3Jz1GKtP7vn0"

APP_NAME = "BIS"
APP_PACKAGE = "com.beneficiaryapp"
APP_VERSION = "5.1.3"
APP_OS = "Android"

ID_TYPE_CODES = {"U": "aadhaar", "R": "ration", "A": "abha", "P": "pmjay"}
ID_TYPE_ALIASES = {
    "aadhaar": "U", "aadhar": "U", "uid": "U", "u": "U",
    "ration": "R", "rationcard": "R", "rc": "R", "r": "R",
    "abha": "A", "abhaid": "A", "a": "A",
    "pmjay": "P", "pmjayid": "P", "card": "P", "p": "P",
}

STATES: Dict[str, str] = {
    "ANDAMAN AND NICOBAR ISLANDS": "35", "ANDHRA PRADESH": "28",
    "ARUNACHAL PRADESH": "12", "ASSAM": "18", "BIHAR": "10",
    "CHANDIGARH": "4", "CHHATTISGARH": "22", "DELHI": "7", "GOA": "30",
    "GUJARAT": "24", "HARYANA": "6", "HIMACHAL PRADESH": "2",
    "JAMMU AND KASHMIR": "1", "JHARKHAND": "20", "KARNATAKA": "29",
    "KERALA": "32", "LADAKH": "37", "LAKSHADWEEP": "31",
    "MADHYA PRADESH": "23", "MAHARASHTRA": "27", "MANIPUR": "14",
    "MEGHALAYA": "17", "MIZORAM": "15", "NAGALAND": "13", "ODISHA": "21",
    "PUDUCHERRY": "34", "PUNJAB": "3", "RAJASTHAN": "8", "SIKKIM": "11",
    "TAMILNADU": "33", "TELANGANA": "36",
    "THE DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "38", "TRIPURA": "16",
    "UTTAR PRADESH": "9", "UTTARAKHAND": "5",
}

HERE = os.path.dirname(os.path.abspath(__file__))
DEVICES_FILE = os.environ.get("AYUSHMAN_DEVICES_FILE", os.path.join(HERE, "ayushman_devices.json"))
TOKEN_FILE = os.environ.get("AYUSHMAN_TOKEN_FILE", os.path.join(HERE, "ayushman_token.json"))
TOKEN_TTL_SECONDS = 210


# --------------------------------------------------------------------------- #
# Crypto
# --------------------------------------------------------------------------- #
def _pbkdf2_sha1(password: str, salt: bytes, iterations: int, dklen: int) -> bytes:
    return hashlib.pbkdf2_hmac("sha1", password.encode("utf-8"), salt, iterations, dklen)


class AESUtil:
    """aesUtil from the Hermes bundle: PBKDF2 -> AES-256-CBC envelope."""

    key_size = 256
    iv_size = 128
    iteration_count = 1989

    @classmethod
    def encrypt(cls, passphrase: str, plaintext: str) -> str:
        key_hex = os.urandom(cls.key_size // 8).hex()
        iv_hex = os.urandom(cls.iv_size // 8).hex()
        key = _pbkdf2_sha1(passphrase, bytes.fromhex(key_hex), cls.iteration_count, cls.key_size // 8)
        cipher = AES.new(key, AES.MODE_CBC, bytes.fromhex(iv_hex))
        ct = cipher.encrypt(pad(plaintext.encode("utf-8"), AES.block_size))
        return key_hex + iv_hex + base64.b64encode(ct).decode("ascii")

    @classmethod
    def decrypt(cls, passphrase: str, blob: str) -> str:
        key_hex_len = cls.key_size // 4
        iv_hex_len = cls.iv_size // 4
        key = _pbkdf2_sha1(passphrase, bytes.fromhex(blob[:key_hex_len]), cls.iteration_count, cls.key_size // 8)
        cipher = AES.new(key, AES.MODE_CBC, bytes.fromhex(blob[key_hex_len:key_hex_len + iv_hex_len]))
        pt = unpad(cipher.decrypt(base64.b64decode(blob[key_hex_len + iv_hex_len:])), AES.block_size)
        return pt.decode("utf-8")


class BISEncrypt:
    """bisEncrypt from the Hermes bundle: SHA256 hex key -> AES-256-ECB."""

    @staticmethod
    def _key(key: str) -> bytes:
        return bytes.fromhex(hashlib.sha256(key.encode("utf-8")).hexdigest())

    @classmethod
    def encrypt(cls, key: str, plaintext: str) -> str:
        cipher = AES.new(cls._key(key), AES.MODE_ECB)
        return base64.b64encode(cipher.encrypt(pad(plaintext.encode("utf-8"), AES.block_size))).decode("ascii")

    @classmethod
    def decrypt(cls, key: str, blob: str) -> str:
        cipher = AES.new(cls._key(key), AES.MODE_ECB)
        return unpad(cipher.decrypt(base64.b64decode(blob)), AES.block_size).decode("utf-8")


# --------------------------------------------------------------------------- #
# Device + state helpers
# --------------------------------------------------------------------------- #
DEVICE_POOL = [
    ("Samsung", "SM-G998B"), ("Xiaomi", "2201122G"), ("Realme", "RMX3700"),
    ("OnePlus", "CPH2451"), ("OPPO", "CPH2611"), ("Vivo", "V2203"),
    ("Poco", "M2102J20SG"), ("Motorola", "XT2201-2"), ("Nothing", "A063"),
]


def generate_device_profile() -> Dict[str, Any]:
    brand, model = random.choice(DEVICE_POOL)
    return {
        "android_id": uuid.uuid4().hex[:16],
        "device_unique_id": f"Google|{uuid.uuid4()}",
        "brand": brand,
        "model": model,
        "created_at": int(time.time()),
    }


def load_or_create_device(path: str = DEVICES_FILE) -> Dict[str, Any]:
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and data.get("android_id"):
            return data
    except (OSError, ValueError):
        pass
    profile = generate_device_profile()
    try:
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(profile, fh, indent=2)
    except OSError:
        pass
    return profile


def _dayjs_nonce() -> str:
    now = datetime.now()
    return f"{now.strftime('%a')[:2]}{now.strftime('%m%Y%H%M%S')}{now.microsecond // 1000:03d}"


def resolve_state(value: Iterable[str] | str) -> Tuple[str, str]:
    if isinstance(value, (list, tuple)):
        value = " ".join(str(v) for v in value)
    raw = str(value).strip()
    if raw.isdigit():
        for name, code in STATES.items():
            if code == raw:
                return name, code
        raise ValueError(f"Unknown state code: {raw}")
    key = re.sub(r"\s+", " ", raw.upper().replace("_", " ")).strip()
    if key in STATES:
        return key, STATES[key]
    norm = re.sub(r"[^A-Z]", "", key)
    for name, code in STATES.items():
        if re.sub(r"[^A-Z]", "", name) == norm:
            return name, code
    raise ValueError(f"Unknown state {raw!r}")


def resolve_id_type(value: str) -> str:
    key = str(value).strip().lower()
    if key in ID_TYPE_ALIASES:
        return ID_TYPE_ALIASES[key]
    raise ValueError(f"Unknown id type {value!r}. Use aadhaar / ration / abha / pmjay.")


# --------------------------------------------------------------------------- #
# Client
# --------------------------------------------------------------------------- #
class AyushmanAPIError(RuntimeError):
    pass


@dataclass
class Beneficiary:
    name: str = ""
    pmjay_id: str = ""
    eligible: str = ""
    card_holder: str = ""
    abha_id: str = ""
    aadhaar_last_six: str = ""
    gender: str = ""
    age: Any = None
    year_of_birth: Any = None
    relation_with_head: str = ""
    family_id: str = ""
    address: str = ""
    scheme: str = ""
    photo_data_uri: str = ""
    photo_url: str = ""
    raw: Dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> Dict[str, Any]:
        out = dict(self.__dict__)
        out.pop("raw", None)
        return out


class AyushmanClient:
    """Standalone PM-JAY eligibility client (no login / OTP)."""

    def __init__(self, device: Optional[Dict[str, Any]] = None, timeout: float = 25.0,
                 session: Optional[requests.Session] = None) -> None:
        self.device = device or load_or_create_device()
        self.timeout = timeout
        self.idm_token: Optional[str] = None
        self.token_time: float = 0.0
        self.session = session or requests.Session()
        self.session.headers.update({"User-Agent": "okhttp/4.9.2"})
        self._restore_token()

    @property
    def android_id(self) -> str:
        return str(self.device["android_id"])

    def _base_headers(self, content_type: str) -> Dict[str, str]:
        return {
            "Accept": "application/json, text/plain, */*",
            "Content-Type": content_type,
            "Request-Agent": "mobile",
            "deviceUniqueId": AESUtil.encrypt(JUMBLE1, self.android_id),
            "appPackageName": AESUtil.encrypt(JUMBLE1, APP_PACKAGE),
            "appVersion": APP_VERSION,
            "appOS": APP_OS,
            "appname": APP_NAME,
        }

    def _auth_headers(self) -> Dict[str, str]:
        headers = self._base_headers("application/json; charset=UTF-8")
        if self.idm_token:
            headers["Authorization"] = f"Bearer {self.idm_token}"
        return headers

    def _token_valid(self) -> bool:
        return bool(self.idm_token) and (time.time() - self.token_time) < TOKEN_TTL_SECONDS

    def _restore_token(self) -> None:
        try:
            with open(TOKEN_FILE, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            if (isinstance(data, dict) and data.get("android_id") == self.android_id
                    and data.get("token")
                    and (time.time() - float(data.get("saved_at", 0))) < TOKEN_TTL_SECONDS):
                self.idm_token = str(data["token"])
                self.token_time = float(data.get("saved_at", 0))
        except (OSError, ValueError, TypeError):
            pass

    def _persist_token(self) -> None:
        try:
            with open(TOKEN_FILE, "w", encoding="utf-8") as fh:
                json.dump({"android_id": self.android_id, "token": self.idm_token,
                           "saved_at": self.token_time}, fh)
        except OSError:
            pass

    def refresh_token(self, force: bool = False) -> str:
        if not force and self._token_valid():
            return self.idm_token  # type: ignore[return-value]
        body = AESUtil.encrypt(JUMBLE, self.android_id + _dayjs_nonce())
        url = BASE_URL + PROD_PREFIX + TOKEN_PATH
        resp = self.session.post(url, data=body.encode("utf-8"),
                                 headers=self._base_headers("text/plain"), timeout=self.timeout)
        text = resp.text.strip()
        if resp.status_code >= 400:
            raise AyushmanAPIError(f"Token endpoint HTTP {resp.status_code}: {text[:300]}")
        token = text
        if text.startswith("{"):
            try:
                parsed = json.loads(text)
            except ValueError:
                parsed = None
            if isinstance(parsed, dict):
                token = str(parsed.get("data") or parsed.get("token") or parsed.get("IDMToken") or "")
        token = token.strip().strip('"')
        if not token:
            raise AyushmanAPIError("Empty IDMToken returned")
        self.idm_token = token
        self.token_time = time.time()
        self._persist_token()
        return token

    def get_states(self) -> Any:
        self.refresh_token()
        url = BASE_URL + PROD_PREFIX + ACTIVE_STATES_PATH
        resp = self.session.get(url, headers=self._auth_headers(), timeout=self.timeout)
        if resp.status_code >= 400:
            raise AyushmanAPIError(f"activeStates HTTP {resp.status_code}")
        try:
            return resp.json()
        except ValueError:
            return resp.text

    def _build_payload(self, id_code: str, identifier: str, state_code: str, mobile: str = "") -> Dict[str, str]:
        enc = lambda v: BISEncrypt.encrypt(JUMBLE3, v)
        return {
            "id_type": enc(id_code),
            "state_code": enc(state_code),
            "aadhaar_number": enc(identifier) if id_code == "U" else "",
            "rationcard_number": enc(identifier) if id_code == "R" else "",
            "mobile_number": mobile,
            "abha_id": enc(identifier) if id_code == "A" else "",
            "pmjay_id": enc(identifier) if id_code == "P" else "",
            "scheme": enc("PMJAY"),
        }

    def check_eligibility_raw(self, identifier: str, state: str | Iterable[str],
                              id_type: str = "aadhaar", mobile_number: str = "") -> str:
        state_name, state_code = resolve_state(state)
        id_code = resolve_id_type(id_type)
        identifier = str(identifier).strip()
        if id_code == "U" and not re.fullmatch(r"\d{12}", identifier):
            raise ValueError("Aadhaar must be 12 digits")
        if not identifier:
            raise ValueError("Empty identifier")
        body = json.dumps(self._build_payload(id_code, identifier, state_code, mobile_number),
                          separators=(",", ":"))
        url = BASE_URL + PROD_PREFIX + ELIGIBILITY_PATH
        self.refresh_token()
        for attempt in (1, 2):
            resp = self.session.post(url, data=body.encode("utf-8"),
                                     headers=self._auth_headers(), timeout=self.timeout)
            text = resp.text.strip()
            if resp.status_code in (401, 403) and attempt == 1:
                self.refresh_token(force=True)
                continue
            break
        if resp.status_code >= 400:
            raise AyushmanAPIError(f"checkEligibility HTTP {resp.status_code}: {text[:300]}")
        if not text:
            raise AyushmanAPIError("Empty checkEligibility response")
        blob = text
        try:
            unquoted = json.loads(text)
            if isinstance(unquoted, str):
                blob = unquoted
        except ValueError:
            pass
        try:
            return BISEncrypt.decrypt(JUMBLE3, blob)
        except Exception as exc:
            if blob.lstrip().startswith("{"):
                return blob
            raise AyushmanAPIError(f"Could not decrypt reply: {exc}") from exc

    def check_eligibility(self, identifier: str, state: str | Iterable[str],
                          id_type: str = "aadhaar", mobile_number: str = "") -> Dict[str, Any]:
        raw = self.check_eligibility_raw(identifier, state, id_type, mobile_number)
        try:
            return json.loads(raw)
        except ValueError as exc:
            raise AyushmanAPIError(f"Invalid JSON after decrypt: {raw[:300]!r}") from exc

    @staticmethod
    def _pick(d: Dict[str, Any], *keys: str) -> Any:
        for key in keys:
            if key in d and d[key] not in (None, ""):
                return d[key]
        return ""

    @staticmethod
    def _photo_uri(photo_b64: str) -> str:
        if not photo_b64:
            return ""
        if photo_b64.startswith("data:"):
            return photo_b64
        return "data:image/jpeg;base64," + photo_b64

    def parse_response(self, data: Dict[str, Any]) -> Dict[str, Any]:
        status = str(self._pick(data, "searchStatus", "status") or "").upper()
        result: Dict[str, Any] = {
            "search_status": status or "UNKNOWN",
            "error_code": self._pick(data, "error_code", "errorCode"),
            "error_desc": self._pick(data, "error_desc", "errorDesc", "message"),
            "transaction_id": self._pick(data, "transactionid", "transactionId", "txnId"),
            "cards": [],
            "beneficiaries": [],
        }
        for card in data.get("rationDetails") or []:
            if not isinstance(card, dict):
                continue
            card_out: Dict[str, Any] = {
                "ration_card_number": str(self._pick(
                    card, "rationCardNumber", "rationcardNumber", "ration_card_number")),
                "state_name": str(self._pick(card, "stateName")),
                "search_details": self._pick(card, "searchDetails", "search_details"),
                "beneficiaries": [],
            }
            members = card.get("beneficiaryDetails") or card.get("beneficiaries") or []
            for member in members:
                if not isinstance(member, dict):
                    continue
                photo_uri = self._photo_uri(str(self._pick(member, "photo", "benImage", "profilePhoto")))
                photo_url = (
                    "/api/ayushman/photo?data=" + urllib.parse.quote(photo_uri, safe="")
                    if photo_uri
                    else ""
                )
                ben = Beneficiary(
                    name=str(self._pick(member, "beneficiaryName", "name", "benName")),
                    pmjay_id=str(self._pick(member, "pmjaycardNumber", "pmjayCardNumber", "pmjayID")),
                    eligible=str(self._pick(member, "isPMJAYEligibleBenefeciary", "isPMJAYEligibleBeneficiary")),
                    card_holder=str(self._pick(member, "isPMJAYCardHolder")),
                    abha_id=str(self._pick(member, "abhaID", "abhaId", "abha_id")),
                    aadhaar_last_six=str(self._pick(member, "aadhaarlastsixdigit", "aadhaarLastSixDigit")),
                    gender=str(self._pick(member, "gender", "benGender")),
                    age=self._pick(member, "age", "benAge"),
                    year_of_birth=self._pick(member, "benYob", "yob", "yearOfBirth", "dob"),
                    relation_with_head=str(self._pick(member, "relationWithHead", "relation", "benRelation")),
                    family_id=str(self._pick(member, "familyID", "familyId")),
                    address=str(self._pick(member, "address")),
                    scheme=str(self._pick(member, "scheme", "benMasterScheme")),
                    photo_data_uri=photo_uri,
                    photo_url=photo_url,
                    raw=member,
                )
                card_out["beneficiaries"].append(ben.as_dict())
                result["beneficiaries"].append(ben.as_dict())
            result["cards"].append(card_out)
        return result

    def search_clean(self, identifier: str, state: str | Iterable[str] = "JHARKHAND",
                     id_type: str = "aadhaar", mobile_number: str = "") -> Dict[str, Any]:
        """One clean JSON dict, ready for the website API."""
        data = self.check_eligibility(identifier, state, id_type, mobile_number)
        parsed = self.parse_response(data)
        state_name, state_code = resolve_state(state)
        parsed["query"] = {
            "identifier": str(identifier),
            "id_type": id_type,
            "type_code": resolve_id_type(id_type),
            "state": state_name,
            "state_code": state_code,
        }
        parsed["ok"] = bool(parsed["beneficiaries"]) and parsed["search_status"] == "SUCCESS"
        return parsed


def _print(obj: Any) -> None:
    print(json.dumps(obj, indent=2, ensure_ascii=False, default=str))


def main(argv: Optional[List[str]] = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        _print({"error": "path se API call karein: GET /api/ayushman/pmjay?id=..."})
        return 0
    if args[0] == "states":
        _print([{"state": k, "code": v} for k, v in sorted(STATES.items())])
        return 0
    if args[0] == "search" and len(args) >= 2:
        identifier = args[1]
        state = args[args.index("--state") + 1] if "--state" in args else "JHARKHAND"
        id_type = args[args.index("--type") + 1] if "--type" in args else "aadhaar"
        try:
            _print(AyushmanClient().search_clean(identifier, state, id_type))
        except Exception as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 1
        return 0
    _print({"error": "unknown command"})
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
