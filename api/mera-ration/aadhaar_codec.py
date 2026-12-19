#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Mera Ration (com.nic.onenationonecard) Aadhaar codec.

Exact port of V:\\Code Project\\Ration APIs\\aadhaar_codec.py.
key = sha256(md5("nic@impds#dedup05613"))[:16], IV = first 16 chars of secret,
AES-128-CBC/PKCS7, token = base64(base64(ciphertext)).
"""

from __future__ import annotations

import base64
import hashlib

from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

SECRET = "nic@impds#dedup05613"
IV = SECRET[:16].encode()
MD5_HEX = hashlib.md5(SECRET.encode()).hexdigest()
KEY = hashlib.sha256(MD5_HEX.encode()).digest()[:16]

API_URL = "https://meraration.nic.in/onorc/v1/verifyAadharNumber"
API_KEY_HEADER = "1a7a78f970a7a6d0a5042aebc0fbf4a67c999a87c9fde871b17017c82b477396"

KNOWN_PAIRS = [
    ("RVRaMzVCYlhaRkpMMEEwZHQrWXp2Zz09", "847249580454"),
    ("aXBjNkhVaEdWOVNCNDlDRVExR2Y4QT09", "261230210375"),
    ("OUJSREw5S1JJWTBDeTNUSmtRaE1zUT09", "999999999999"),
]


def encrypt_aadhaar(aadhaar: str | int) -> str:
    plain = str(aadhaar).strip()
    if not (plain.isdigit() and len(plain) == 12):
        raise ValueError("Aadhaar must be exactly 12 digits")
    cipher = AES.new(KEY, AES.MODE_CBC, IV)
    ct = cipher.encrypt(pad(plain.encode(), AES.block_size))
    inner = base64.b64encode(ct)
    return base64.b64encode(inner).decode()


def decrypt_aadhaar(token: str) -> str:
    ct = base64.b64decode(base64.b64decode(token.strip()))
    if len(ct) != 16:
        raise ValueError(f"expected one 16-byte block, got {len(ct)} bytes")
    pt = unpad(AES.new(KEY, AES.MODE_CBC, IV).decrypt(ct), AES.block_size)
    return pt.decode()


def selftest() -> bool:
    ok = True
    for token, plain in KNOWN_PAIRS:
        good = encrypt_aadhaar(plain) == token and decrypt_aadhaar(token) == plain
        ok = ok and good
    return ok
