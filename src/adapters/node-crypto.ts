import {
  createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman,
  generateKeyPairSync, hkdfSync, randomBytes, sign, verify, type KeyObject,
} from 'node:crypto';
import type { Cryptography } from '../app/ports.ts';

const toText = (data: Buffer) => data.toString('base64');
const toBytes = (text: string) => Buffer.from(text, 'base64');
const exportPublic = (key: KeyObject) => key.export({ type: 'spki', format: 'der' });
const loadPublic = (key: string) => createPublicKey({ key: toBytes(key), type: 'spki', format: 'der' });
const loadPrivate = (key: string) => createPrivateKey({ key: toBytes(key), type: 'pkcs8', format: 'der' });

function exportPair(pair: { publicKey: KeyObject; privateKey: KeyObject }) {
  return { publicKey: toText(exportPublic(pair.publicKey)), privateKey: toText(pair.privateKey.export({ type: 'pkcs8', format: 'der' })) };
}

function sharedKey(privateKey: KeyObject, publicKey: KeyObject, salt: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', diffieHellman({ privateKey, publicKey }), salt, 'claude-team-sync v1', 32));
}

function seal(key: Buffer, data: Buffer, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(context));
  return toText(Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]));
}

function unseal(key: Buffer, sealed: string, context: string): Buffer {
  const data = toBytes(sealed);
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(context)).setAuthTag(data.subarray(-16));
  return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
}

/** X25519 with AES-256-GCM for privacy, Ed25519 for signatures. */
export const nodeCrypto: Cryptography = {
  createKeys: () => ({
    encryption: exportPair(generateKeyPairSync('x25519')),
    signing: exportPair(generateKeyPairSync('ed25519')),
  }),

  encrypt(text, recipients, context) {
    const messageKey = randomBytes(32);
    const oneTime = generateKeyPairSync('x25519');
    const from = exportPublic(oneTime.publicKey);
    const keys: Record<string, string> = {};
    for (const { login, encryptionKey } of recipients) {
      keys[login] = seal(sharedKey(oneTime.privateKey, loadPublic(encryptionKey), from), messageKey, context);
    }
    return { from: toText(from), keys, data: seal(messageKey, Buffer.from(text, 'utf8'), context) };
  },

  decrypt(box, login, privateKey, context) {
    const own = box.keys[login];
    if (!own) return null;
    try {
      const shared = sharedKey(loadPrivate(privateKey), loadPublic(box.from), toBytes(box.from));
      return unseal(unseal(shared, own, context), box.data, context).toString('utf8');
    } catch {
      return null;
    }
  },

  sign: (content, privateKey) => toText(sign(null, Buffer.from(content), loadPrivate(privateKey))),

  verify(content, signature, publicKey) {
    try {
      return verify(null, Buffer.from(content), loadPublic(publicKey), toBytes(signature));
    } catch {
      return false;
    }
  },
};
