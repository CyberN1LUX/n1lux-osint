import CryptoJS from "crypto-js";

/** Web-compatible crypto helpers for the Python clients' wire formats. */

type WordArray = CryptoJS.lib.WordArray;

function hexToWords(hex: string): WordArray {
  return CryptoJS.enc.Hex.parse(hex);
}

function bytesToWords(bytes: Uint8Array): WordArray {
  const values: number[] = [];
  for (const byte of bytes) values.push(byte);
  return CryptoJS.lib.WordArray.create(values);
}

function wordsToBytes(words: WordArray): Uint8Array {
  const out = new Uint8Array(words.sigBytes);
  for (let index = 0; index < words.sigBytes; index += 1) {
    const wordIndex = index >>> 2;
    const shift = (3 - (index % 4)) * 8;
    out[index] = (words.words[wordIndex] ?? 0) >>> shift & 0xff;
  }
  return out;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** aesUtil from the Ayushman bundle: PBKDF2-SHA1 -> AES-256-CBC envelope. */
export function aesUtilEncrypt(passphrase: string, plaintext: string): string {
  const keyHex = randomHex(32);
  const ivHex = randomHex(16);
  const key = CryptoJS.PBKDF2(passphrase, hexToWords(keyHex), {
    keySize: 8,
    iterations: 1989,
    hasher: CryptoJS.algo.SHA1,
  });
  const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(plaintext), key, {
    iv: hexToWords(ivHex),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return keyHex + ivHex + encrypted.ciphertext.toString(CryptoJS.enc.Base64);
}

export function aesUtilDecrypt(passphrase: string, blob: string): string {
  const key = CryptoJS.PBKDF2(passphrase, hexToWords(blob.slice(0, 64)), {
    keySize: 8,
    iterations: 1989,
    hasher: CryptoJS.algo.SHA1,
  });
  const iv = hexToWords(blob.slice(64, 96));
  const ciphertext = CryptoJS.enc.Base64.parse(blob.slice(96));
  const params = CryptoJS.lib.CipherParams.create({ ciphertext });
  const decrypted = CryptoJS.AES.decrypt(params, key, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return decrypted.toString(CryptoJS.enc.Utf8);
}

/** bisEncrypt from the Ayushman bundle: SHA256 hex key -> AES-256-ECB. */
function bisKey(key: string): WordArray {
  return CryptoJS.SHA256(CryptoJS.enc.Utf8.parse(key));
}

export function bisEncrypt(key: string, plaintext: string): string {
  const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(plaintext), bisKey(key), {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  });
  return encrypted.ciphertext.toString(CryptoJS.enc.Base64);
}

export function bisDecrypt(key: string, blob: string): string {
  const params = CryptoJS.lib.CipherParams.create({ ciphertext: CryptoJS.enc.Base64.parse(blob) });
  const decrypted = CryptoJS.AES.decrypt(params, bisKey(key), {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  });
  return decrypted.toString(CryptoJS.enc.Utf8);
}

const RATION_SECRET = "nic@impds#dedup05613";

/** Mera Ration Aadhaar token: AES-128-CBC, base64 twice. */
export function rationAadhaarToken(aadhaar: string): string {
  const md5Hex = CryptoJS.MD5(CryptoJS.enc.Utf8.parse(RATION_SECRET)).toString(CryptoJS.enc.Hex);
  const key = CryptoJS.SHA256(CryptoJS.enc.Utf8.parse(md5Hex)).clone();
  key.sigBytes = 16;
  key.words = key.words.slice(0, 4);
  const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(aadhaar), key, {
    iv: CryptoJS.enc.Utf8.parse(RATION_SECRET.slice(0, 16)),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  const inner = encrypted.ciphertext.toString(CryptoJS.enc.Base64);
  return CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(inner));
}

/** UMANG envelope: AES-256-CBC with the key and IV wrapped by RSA-OAEP/SHA-256. */
export type Envelope = { encryptedKey: string; encryptedIv: string; ciphertext: string };

export function umangEnvelope(plaintext: string, publicKey: CryptoKey): Promise<Envelope> {
  const keyBytes = new Uint8Array(32);
  const ivBytes = new Uint8Array(16);
  crypto.getRandomValues(keyBytes);
  crypto.getRandomValues(ivBytes);
  return Promise.all([
    crypto.subtle.encrypt({ name: "RSA-OAEP" }, publicKey, toArrayBuffer(keyBytes)),
    crypto.subtle.encrypt({ name: "RSA-OAEP" }, publicKey, toArrayBuffer(ivBytes)),
  ]).then(([wrappedKey, wrappedIv]) => {
    const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(plaintext), bytesToWords(keyBytes), {
      iv: bytesToWords(ivBytes),
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    });
    return {
      encryptedKey: bytesToBase64(new Uint8Array(wrappedKey)),
      encryptedIv: bytesToBase64(new Uint8Array(wrappedIv)),
      ciphertext: encrypted.ciphertext.toString(CryptoJS.enc.Base64),
    };
  });
}

export async function importUmangPrivateKeys(pem: string): Promise<CryptoKey[]> {
  const der = toArrayBuffer(pemToBytes(pem));
  const specs: Array<AlgorithmIdentifier | RsaHashedImportParams> = [
    { name: "RSA-OAEP", hash: "SHA-256" },
    { name: "RSA-OAEP", hash: "SHA-1" },
    { name: "RSAES-PKCS1-v1_5" },
  ];
  const results = await Promise.allSettled(
    specs.map((spec) => crypto.subtle.importKey("pkcs8", der, spec, true, ["decrypt"])),
  );
  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

export async function publicKeyFromPrivate(privateKey: CryptoKey): Promise<CryptoKey> {
  const jwk = await crypto.subtle.exportKey("jwk", privateKey);
  const { kty, n, e } = jwk;
  if (kty === undefined || n === undefined || e === undefined) {
    throw new Error("UMANG RSA public key is incomplete");
  }
  const encryptionJwk: JsonWebKey = {
    kty,
    n,
    e,
    use: "enc",
    key_ops: ["encrypt"],
  };
  return crypto.subtle.importKey(
    "jwk",
    encryptionJwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
}

async function unsealWith(envelope: Envelope, privateKey: CryptoKey): Promise<string> {
  const algorithm =
    privateKey.algorithm.name === "RSA-OAEP" ? { name: "RSA-OAEP" } : { name: "RSAES-PKCS1-v1_5" };
  const [keyBuffer, ivBuffer] = await Promise.all([
    crypto.subtle.decrypt(algorithm, privateKey, toArrayBuffer(base64ToBytes(envelope.encryptedKey))),
    crypto.subtle.decrypt(algorithm, privateKey, toArrayBuffer(base64ToBytes(envelope.encryptedIv))),
  ]);
  const params = CryptoJS.lib.CipherParams.create({
    ciphertext: CryptoJS.enc.Base64.parse(envelope.ciphertext),
  });
  const decrypted = CryptoJS.AES.decrypt(params, bytesToWords(new Uint8Array(keyBuffer)), {
    iv: bytesToWords(new Uint8Array(ivBuffer)),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return decrypted.toString(CryptoJS.enc.Utf8);
}

export async function umangUnseal(envelope: Envelope, privateKeys: CryptoKey[]): Promise<string> {
  for (const key of privateKeys) {
    try {
      return await unsealWith(envelope, key);
    } catch {
      // Try the next RSA padding scheme.
    }
  }
  throw new Error("Could not unseal UMANG response");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function pemToBytes(pem: string): Uint8Array {
  return base64ToBytes(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""));
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    out[index] = binary.charCodeAt(index);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export function sha256Hex(value: string): string {
  return CryptoJS.SHA256(CryptoJS.enc.Utf8.parse(value)).toString(CryptoJS.enc.Hex);
}

export function md5Hex(value: string): string {
  return CryptoJS.MD5(CryptoJS.enc.Utf8.parse(value)).toString(CryptoJS.enc.Hex);
}

export function wordArrayBytes(value: WordArray): Uint8Array {
  return wordsToBytes(value);
}
