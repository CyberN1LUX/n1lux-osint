#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Truecaller caller-id API.

Taken only from the main.py He gave (HITEK / ICMR Data Gateway):
TRUECALLER_* constants, normalize_phone,
_http_json, truecaller_search and truecaller_bulk. No DuckDB / ICMR code here.

CLI (used by the web route):
  python truecaller.py search 9334120373 [--country IN]
  python truecaller.py bulk 9334120373,9876543210 [--country IN]
  python truecaller.py status
"""

from __future__ import annotations

import gzip
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

# ---------------------------------------------------------------------------
# Configuration (from main.py)
# ---------------------------------------------------------------------------
TRUECALLER_TOKEN = os.environ.get("TRUECALLER_TOKEN") or (
    "a2i0t-00hOQFmkjVZGi6EMnIRnYIQUQmQORbwoqUXrfMNB1rCTQZnFN6e8Pb_zn5"
)
TRUECALLER_UA = "Truecaller/26.43.5 (Android;10)"
TRUECALLER_CLIENT_SECRET = "lvc22mp3l1sfv6ujg83rd17btt"
TRUECALLER_SEARCH_URL = "https://search5-noneu.truecaller.com/v2/search"
TRUECALLER_BULK_URL = "https://search5-noneu.truecaller.com/v2/bulk"
TRUECALLER_ACCOUNT = "https://account-asia-south1.truecaller.com"
TRUECALLER_TIMEOUT = int(os.environ.get("TRUECALLER_TIMEOUT", "25"))
TRUECALLER_ENABLED = os.environ.get("TRUECALLER_ENABLED", "1") == "1"

# iso2 -> (dialing code, typical national length)
COUNTRY_DIAL: dict[str, tuple[str, int]] = {
    "IN": ("91", 10), "US": ("1", 10), "CA": ("1", 10), "GB": ("44", 10),
    "AE": ("971", 9), "SA": ("966", 9), "QA": ("974", 8), "KW": ("965", 8),
    "OM": ("968", 8), "BH": ("973", 8), "PK": ("92", 10), "BD": ("880", 10),
    "NP": ("977", 10), "LK": ("94", 9), "MY": ("60", 9), "SG": ("65", 8),
    "ID": ("62", 10), "PH": ("63", 10), "TH": ("66", 9), "VN": ("84", 9),
    "CN": ("86", 11), "JP": ("81", 10), "KR": ("82", 10), "HK": ("852", 8),
    "TW": ("886", 9), "AU": ("61", 9), "NZ": ("64", 9), "DE": ("49", 11),
    "FR": ("33", 9), "IT": ("39", 10), "ES": ("34", 9), "PT": ("351", 9),
    "NL": ("31", 9), "BE": ("32", 9), "CH": ("41", 9), "AT": ("43", 10),
    "SE": ("46", 9), "NO": ("47", 8), "DK": ("45", 8), "FI": ("358", 10),
    "PL": ("48", 9), "CZ": ("420", 9), "RO": ("40", 9), "HU": ("36", 9),
    "GR": ("30", 10), "TR": ("90", 10), "RU": ("7", 10), "UA": ("380", 9),
    "IL": ("972", 9), "EG": ("20", 10), "NG": ("234", 10), "KE": ("254", 9),
    "ZA": ("27", 9), "MA": ("212", 9), "BR": ("55", 11), "MX": ("52", 10),
    "AR": ("54", 10), "CL": ("56", 9), "CO": ("57", 10), "PE": ("51", 9),
    "VE": ("58", 10), "IR": ("98", 10), "IQ": ("964", 10), "AF": ("93", 9),
    "MM": ("95", 10), "KH": ("855", 9), "LA": ("856", 10), "MN": ("976", 8),
    "KZ": ("7", 10), "UZ": ("998", 9), "AZ": ("994", 9), "GE": ("995", 9),
    "AM": ("374", 8), "BY": ("375", 9), "MD": ("373", 8), "BG": ("359", 9),
    "RS": ("381", 9), "HR": ("385", 9), "SI": ("386", 8), "SK": ("421", 9),
    "LT": ("370", 8), "LV": ("371", 8), "EE": ("372", 8), "IE": ("353", 9),
    "IS": ("354", 7), "LU": ("352", 9), "MT": ("356", 8), "CY": ("357", 8),
    "JO": ("962", 9), "LB": ("961", 8), "SY": ("963", 9), "YE": ("967", 9),
    "TZ": ("255", 9), "UG": ("256", 9), "GH": ("233", 9), "ET": ("251", 9),
}


# ---------------------------------------------------------------------------
# HTTP client
# ---------------------------------------------------------------------------
def _http_json(url: str, method: str = "GET", headers: dict[str, str] | None = None,
               payload: Any = None, timeout: int = 25) -> tuple[int, Any]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("User-Agent", TRUECALLER_UA)
    req.add_header("Accept-Encoding", "gzip")
    for key, value in (headers or {}).items():
        req.add_header(key, value)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            encoding = (resp.headers.get("Content-Encoding") or "").lower()
            status = resp.status
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        encoding = (exc.headers.get("Content-Encoding") or "").lower()
        status = exc.code
    if "gzip" in encoding:
        try:
            raw = gzip.decompress(raw)
        except Exception:
            pass
    text = raw.decode("utf-8", "replace")
    try:
        body = json.loads(text) if text else None
    except Exception:
        body = text
    return status, body


def normalize_phone(raw: str, iso2: str = "IN") -> dict[str, Any]:
    code = (iso2 or "IN").upper()
    country = COUNTRY_DIAL.get(code)
    digits = re.sub(r"\D", "", str(raw or ""))
    if not digits:
        raise ValueError("Invalid phone number: no digits found")
    national = re.sub(r"^0+", "", digits) or digits
    if country:
        dial, length = country
        if national.startswith(dial) and len(national) == len(dial) + length:
            national = national[len(dial):]
    return {
        "countryCode": code,
        "dialingCode": int(country[0]) if country else None,
        "national": national,
        "e164": "+" + (country[0] if country else "") + national,
    }


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------
def truecaller_search(number: str, country_code: str = "IN", search_type: int = 4) -> dict[str, Any]:
    if not TRUECALLER_ENABLED:
        return {"ok": False, "status": 0, "error": "Truecaller disabled (TRUECALLER_ENABLED=0)"}
    try:
        pn = normalize_phone(number, country_code)
    except ValueError as exc:
        return {"ok": False, "status": 400, "error": str(exc)}

    query = urllib.parse.urlencode({
        "q": pn["national"],
        "countryCode": pn["countryCode"],
        "type": str(search_type),
        "locAddr": "",
        "placement": "SEARCHRESULTS,HISTORY,DETAILS",
        "encoding": "json",
    })
    try:
        status, body = _http_json(
            f"{TRUECALLER_SEARCH_URL}?{query}",
            headers={"Authorization": f"Bearer {TRUECALLER_TOKEN}", "Accept": "application/json"},
            timeout=TRUECALLER_TIMEOUT,
        )
    except Exception as exc:
        return {"ok": False, "status": 0, "error": f"Truecaller request failed: {exc}"}
    if status in (401, 403):
        return {
            "ok": False,
            "status": status,
            "error": "Truecaller token invalid/expired. Update TRUECALLER_TOKEN (fresh OTP login required).",
            "data": body,
        }
    if status != 200:
        return {"ok": False, "status": status, "error": "Truecaller search failed", "data": body}
    return {"ok": True, "status": status, "data": body}


def truecaller_bulk(numbers: list[str], country_code: str = "IN") -> dict[str, Any]:
    if not TRUECALLER_ENABLED:
        return {"ok": False, "status": 0, "error": "Truecaller disabled (TRUECALLER_ENABLED=0)"}
    clean = [n.strip() for n in numbers if n and n.strip()]
    if not clean:
        return {"ok": False, "status": 400, "error": "No numbers supplied"}
    if len(clean) > 10:
        return {"ok": False, "status": 400, "error": "Max 10 numbers per request"}
    try:
        normalized = [normalize_phone(n, country_code) for n in clean]
    except ValueError as exc:
        return {"ok": False, "status": 400, "error": str(exc)}
    query = urllib.parse.urlencode({
        "q": ",".join(p["e164"] for p in normalized),
        "countryCode": normalized[0]["countryCode"],
        "type": "14",
        "placement": "SEARCHRESULTS,HISTORY,DETAILS",
        "encoding": "json",
    })
    try:
        status, body = _http_json(
            f"{TRUECALLER_BULK_URL}?{query}",
            headers={"Authorization": f"Bearer {TRUECALLER_TOKEN}", "Accept": "application/json"},
            timeout=TRUECALLER_TIMEOUT,
        )
    except Exception as exc:
        return {"ok": False, "status": 0, "error": f"Truecaller request failed: {exc}"}
    if status in (401, 403):
        return {"ok": False, "status": status,
                "error": "Truecaller token invalid/expired. Update TRUECALLER_TOKEN.", "data": body}
    if status != 200:
        return {"ok": False, "status": status, "error": "Truecaller bulk search failed", "data": body}
    return {"ok": True, "status": status, "data": body}


def _print(obj: Any) -> None:
    print(json.dumps(obj, indent=2, ensure_ascii=False, default=str))


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        _print({"error": "commands: search <number> | bulk <n1,n2> | status"})
        return 0
    cmd = args[0]
    if cmd == "status":
        _print({"ok": True, "enabled": TRUECALLER_ENABLED, "token_set": bool(TRUECALLER_TOKEN),
                "countries": len(COUNTRY_DIAL)})
        return 0
    if cmd == "normalize" and len(args) > 1:
        country = args[args.index("--country") + 1] if "--country" in args and args.index("--country") + 1 < len(args) else "IN"
        try:
            _print({"ok": True, "data": normalize_phone(args[1], country.upper())})
        except ValueError as exc:
            _print({"ok": False, "error": str(exc)})
            return 2
        return 0
    if cmd == "search" and len(args) > 1:
        country = args[args.index("--country") + 1] if "--country" in args and args.index("--country") + 1 < len(args) else "IN"
        _print(truecaller_search(args[1], country.upper()))
        return 0
    if cmd == "bulk" and len(args) > 1:
        country = args[args.index("--country") + 1] if "--country" in args and args.index("--country") + 1 < len(args) else "IN"
        _print(truecaller_bulk(args[1].split(","), country.upper()))
        return 0
    _print({"error": "unknown command"})
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
