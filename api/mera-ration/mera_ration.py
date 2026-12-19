#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Mera Ration — Aadhaar se ration card + family + entitlement details.

Port of V:\\Code Project\\Ration APIs\\mera_ration.py into the website's
api/mera-ration folder. Same endpoints, same crypto, same session flow.

Flow:
  1. POST /verifyAadharNumber  (Aadhaar token -> ration card + txnId + imeiNo)
  2. POST /verifyAadhaarOTP    (OTP -> appUserId)
  3. POST /generateAppToken    (auto session -> access + refresh token)
  4. GET  /getRationCardDetails/<rcn>
     GET  /getFamilyDetails/<rcn>
     GET  /getRationEntitlements?rationCardId=<rcn>&userId=<appUserId>

CLI (used by the web route):
  python mera_ration.py start <aadhaar>
  python mera_ration.py finish <aadhaar> --otp <code> --txn <txnId> --imei <imeiNo> [--rcn <card>]
  python mera_ration.py details --token <accessToken> --rcn <card> [--user-id <id>]
  python mera_ration.py tokenize <aadhaar>
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass

from aadhaar_codec import API_KEY_HEADER, encrypt_aadhaar

BASE_URL = "https://meraration.nic.in/onorc/v1"

USER_TYPE_BENEFICIARY = 2
USER_TYPE_NON_BENEFICIARY = 4

COMMON_HEADERS = {
    "Accept": "application/json",
    "Content-Type": "application/json",
    "language": "en",
    "key": API_KEY_HEADER,
    "authorization": "Bearer ",
    "userid": "",
    "User-Agent": "Dart/3.5 (dart:io)",
}


# --------------------------------------------------------------------------
# HTTP helper
# --------------------------------------------------------------------------
def _call(method: str, url: str, payload: dict | None = None,
          access_token: str | None = None, timeout: int = 30, retries: int = 1) -> dict:
    headers = dict(COMMON_HEADERS)
    if access_token:
        headers["authorization"] = f"Bearer {access_token}"
    data = None
    if payload is not None:
        data = json.dumps(payload, separators=(",", ":")).encode()
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", "replace")
                try:
                    return json.loads(raw)
                except json.JSONDecodeError:
                    return {"success": False, "raw": raw}
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")
            try:
                parsed = json.loads(body)
            except json.JSONDecodeError:
                parsed = {"raw": body}
            parsed.setdefault("httpStatus", exc.code)
            return parsed
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.5)
    return {"success": False, "error": f"{type(last_err).__name__}: {last_err}"}


def _data(payload: dict | None) -> dict:
    if isinstance(payload, dict) and isinstance(payload.get("data"), dict):
        return payload["data"]
    return {}


# --------------------------------------------------------------------------
# API steps
# --------------------------------------------------------------------------
def verify_aadhaar(token: str, force_update: str = "", timeout: int = 30) -> dict:
    return _call("POST", BASE_URL + "/verifyAadharNumber",
                 payload={"aadharNumber": token, "forceUpdate": force_update}, timeout=timeout)


def verify_aadhaar_otp(token: str, otp: str, txn_id: str, imei_no: str, timeout: int = 30) -> dict:
    return _call("POST", BASE_URL + "/verifyAadhaarOTP", payload={
        "aadharCardNumber": token,
        "otp": otp,
        "imeiNo": imei_no or "",
        "txnId": txn_id or "",
    }, timeout=timeout)


def generate_app_token(app_user_id: str, user_type: int, timeout: int = 30) -> dict:
    return _call("POST", BASE_URL + "/generateAppToken",
                 payload={"userId": app_user_id, "userType": user_type}, timeout=timeout)


def refresh_access_token(refresh_token: str, app_user_id: str, user_type: int, timeout: int = 30) -> dict:
    return _call("POST", BASE_URL + "/refreshToken", payload={
        "refreshToken": refresh_token, "userId": app_user_id, "userType": user_type,
    }, timeout=timeout)


def fetch_details(ration_card_number: str, access_token: str,
                  user_id: str = "", timeout: int = 30) -> dict[str, dict]:
    rcn = urllib.parse.quote(ration_card_number, safe="")
    uid = urllib.parse.quote(user_id, safe="")
    endpoints = {
        "ration_card_details": f"{BASE_URL}/getRationCardDetails/{rcn}",
        "family_details": f"{BASE_URL}/getFamilyDetails/{rcn}",
        "ration_entitlements": f"{BASE_URL}/getRationEntitlements?rationCardId={rcn}&userId={uid}",
    }
    return {name: _call("GET", url, access_token=access_token, timeout=timeout)
            for name, url in endpoints.items()}


def _find_access_token(payload: dict | None) -> str | None:
    data = _data(payload)
    for key in ("token", "accessToken", "access_token", "newAccessToken"):
        val = data.get(key)
        if isinstance(val, str) and val:
            return val
    return None


def _needs_refresh(details: dict[str, dict]) -> bool:
    for payload in details.values():
        if payload.get("httpStatus") in (401, 403):
            return True
        if payload.get("success") is False and "token" in str(payload.get("message", "")).lower():
            return True
    return False


@dataclass
class Session:
    aadhaar: str = ""
    token: str = ""
    ration_card_number: str | None = None
    txn_id: str | None = None
    imei_no: str | None = None
    app_user_id: str | None = None
    user_type: int = USER_TYPE_BENEFICIARY
    access_token: str | None = None
    refresh_token: str | None = None
    name: str | None = None


# --------------------------------------------------------------------------
# CLI commands used by the web route
# --------------------------------------------------------------------------
def cmd_tokenize(aadhaar: str) -> dict:
    return {"aadhaar": aadhaar, "token": encrypt_aadhaar(aadhaar)}


def cmd_start(aadhaar: str) -> dict:
    """Step 1 only: encrypt Aadhaar, trigger OTP, return txn info."""
    token = encrypt_aadhaar(aadhaar)
    resp = verify_aadhaar(token)
    d = _data(resp)
    return {
        "ok": bool(resp.get("success")),
        "step": "verifyAadharNumber",
        "token": token,
        "response": resp,
        "rationCardNumber": d.get("rationCardNumber"),
        "txnId": d.get("txnId"),
        "imeiNo": d.get("imeiNo"),
        "message": resp.get("message"),
    }


def cmd_finish(aadhaar: str, otp: str, txn_id: str, imei_no: str,
               rcn: str | None = None, with_details: bool = True) -> dict:
    """Steps 2-4: OTP -> session -> details."""
    token = encrypt_aadhaar(aadhaar)
    otp_resp = verify_aadhaar_otp(token, otp, txn_id, imei_no)
    out: dict = {"ok": False, "step": "verifyAadhaarOTP", "response": otp_resp}
    if not otp_resp.get("success"):
        return out
    od = _data(otp_resp)
    app_user_id = od.get("appUserId")
    ration_card = rcn or od.get("rationCardNumber")
    out["appUserId"] = app_user_id
    out["rationCardNumber"] = ration_card

    tok_resp = generate_app_token(str(app_user_id), USER_TYPE_BENEFICIARY)
    out["token_response"] = tok_resp
    if not tok_resp.get("success"):
        out["step"] = "generateAppToken"
        return out
    td = _data(tok_resp)
    access = _find_access_token(tok_resp)
    refresh = td.get("refreshToken")
    out["session"] = {
        "accessToken": access,
        "refreshToken": refresh,
        "name": td.get("name"),
        "role": td.get("role"),
        "statecode": td.get("statecode"),
        "distcode": td.get("distcode"),
    }
    if with_details and access and ration_card:
        details = fetch_details(str(ration_card), access, str(app_user_id or ""))
        if _needs_refresh(details) and refresh and app_user_id:
            renewed = refresh_access_token(str(refresh), str(app_user_id), USER_TYPE_BENEFICIARY)
            new_tok = _find_access_token(renewed)
            if new_tok:
                access = new_tok
                details = fetch_details(str(ration_card), access, str(app_user_id or ""))
        out["details"] = details
    out["ok"] = True
    out["step"] = "done"
    return out


def cmd_details(token: str, rcn: str, user_id: str = "") -> dict:
    details = fetch_details(rcn, token, user_id)
    return {"ok": any(p.get("success") for p in details.values()), "details": details}


def _print(obj: dict) -> None:
    print(json.dumps(obj, indent=2, ensure_ascii=False, default=str))


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        _print({"error": "commands: tokenize | start | finish | details"})
        return 0
    cmd = args[0]
    if cmd == "tokenize" and len(args) > 1:
        _print(cmd_tokenize(args[1]))
        return 0
    if cmd == "start" and len(args) > 1:
        _print(cmd_start(args[1]))
        return 0
    if cmd == "finish" and len(args) > 1:
        def flag(name: str, default: str = "") -> str:
            return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default
        otp = flag("--otp")
        txn = flag("--txn")
        imei = flag("--imei")
        rcn = flag("--rcn") or None
        if not otp or not txn:
            _print({"ok": False, "error": "--otp and --txn are required"})
            return 2
        _print(cmd_finish(args[1], otp, txn, imei, rcn))
        return 0
    if cmd == "details":
        def flag(name: str, default: str = "") -> str:
            return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default
        token = flag("--token")
        rcn = flag("--rcn")
        if not token or not rcn:
            _print({"ok": False, "error": "--token and --rcn are required"})
            return 2
        _print(cmd_details(token, rcn, flag("--user-id")))
        return 0
    _print({"error": "unknown command"})
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
