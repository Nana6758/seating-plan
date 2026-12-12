
const ENCRYPTION_VERSION = 1;
const PBKDF2_ITERATIONS = 310000;

interface EncryptedFile {
  version: number;
  algorithm: "AES-GCM";
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const passwordBytes = new TextEncoder().encode(password);

  const passwordKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(passwordBytes),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(salt),
      iterations,
      hash: "SHA-256",
    },
    passwordKey,
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptData(
  data: unknown,
  password: string,
): Promise<string> {
  if (!password) {
    throw new Error("An encryption password is required.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const key = await deriveKey(
    password,
    salt,
    PBKDF2_ITERATIONS,
  );

  const plaintext = new TextEncoder().encode(
    JSON.stringify(data),
  );

  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
    },
    key,
    toArrayBuffer(plaintext),
  );

  const file: EncryptedFile = {
    version: ENCRYPTION_VERSION,
    algorithm: "AES-GCM",
    kdf: "PBKDF2-SHA-256",
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };

  return JSON.stringify(file);
}

export async function decryptData<T>(
  encryptedText: string,
  password: string,
): Promise<T> {
  if (!password) {
    throw new Error("An encryption password is required.");
  }

  const file = JSON.parse(encryptedText) as EncryptedFile;

  if (
    file.version !== ENCRYPTION_VERSION ||
    file.algorithm !== "AES-GCM" ||
    file.kdf !== "PBKDF2-SHA-256" ||
    !Number.isInteger(file.iterations) ||
    file.iterations < 100000 ||
    file.iterations > 1000000
  ) {
    throw new Error("This encrypted file is not supported.");
  }

  const salt = fromBase64(file.salt);
  const iv = fromBase64(file.iv);
  const ciphertext = fromBase64(file.ciphertext);

  if (salt.length !== 16 || iv.length !== 12) {
    throw new Error("The encrypted file is invalid.");
  }

  const key = await deriveKey(
    password,
    salt,
    file.iterations,
  );

  try {
    const decrypted = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
      },
      key,
      toArrayBuffer(ciphertext),
    );

    const plaintext = new TextDecoder().decode(decrypted);

    return JSON.parse(plaintext) as T;
  } catch {
    throw new Error(
      "Unable to decrypt this file. Check your password or file integrity.",
    );
  }
}
