import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-ctr';
const KEY_LENGTH = 32;
const IV_LENGTH = 16;

function makeCipherKey(data: string): Buffer {
    const hash = crypto.createHash('md5').update(data).digest('hex');
    return crypto.scryptSync(data, hash, KEY_LENGTH);
}

export function encrypt(plaintext: string | Buffer, password: string): string {
    const cKey = makeCipherKey(password);
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, cKey, iv);
    const input = typeof plaintext === 'string' ? Buffer.from(plaintext, 'utf-8') : plaintext;
    return Buffer.concat([cipher.update(input), cipher.final()]).toString('hex') + iv.toString('hex');
}

export function decrypt(ciphertext: string | Buffer, password: string): string {
    const cipherBuffer = typeof ciphertext === 'string'
        ? Buffer.from(ciphertext, 'hex')
        : Buffer.from(ciphertext);

    if (cipherBuffer.length < IV_LENGTH) {
        throw new Error(`Ciphertext too short: ${cipherBuffer.length}`);
    }

    const cKey = makeCipherKey(password);
    const iv = cipherBuffer.subarray(-IV_LENGTH);
    const content = cipherBuffer.subarray(0, -IV_LENGTH);
    const decipher = crypto.createDecipheriv(ALGORITHM, cKey, iv);
    return decipher.update(content, undefined, 'utf-8') + decipher.final('utf-8');
}
