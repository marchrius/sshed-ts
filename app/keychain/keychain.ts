import * as fs from 'fs';
import { dirname } from 'path';
import { Database } from 'bun:sqlite';
import { decrypt, encrypt } from '@app/keychain/crypto';
import { ErrNotFound } from '@app/keychain/error';

export class Record {
    public password: string;
    public privateKey: string;

    public constructor(password: string = '', privateKey: string = '') {
        this.password = password;
        this.privateKey = privateKey;
    }
}

const META_ENCRYPTED_KEY = 'encrypted';
const META_BOOTSTRAPPED_KEY = 'bootstrapped';

export let Bootstrapped = false;
export let Encrypted = false;
export let Password = '';

let dbPath: string | undefined;
let instancedb: Database | undefined;

export function setPassword(pw: string): void {
    Password = pw;
}

function open(): void {
    if (dbPath === undefined) {
        throw new Error('Keychain path not defined');
    }
    const dir = dirname(dbPath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    instancedb = new Database(dbPath, { create: true });
    try {
        fs.chmodSync(dbPath, 0o600);
    } catch {
        // ignore chmod errors on unsupported filesystems
    }
}

function mustOpen(): Database {
    if (!instancedb) {
        open();
    }
    if (!instancedb) {
        throw new Error('Database not opened');
    }
    return instancedb;
}

export async function close(): Promise<void> {
    if (!instancedb) {
        return;
    }
    instancedb.close();
    instancedb = undefined;
}

export async function Open(p: string): Promise<void> {
    dbPath = p;
    const existed = fs.existsSync(p);
    const db = mustOpen();

    db.run(`CREATE TABLE IF NOT EXISTS keys (
        key TEXT PRIMARY KEY,
        password TEXT NOT NULL DEFAULT '',
        privatekey TEXT NOT NULL DEFAULT ''
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    )`);

    const bootstrappedRow = db
        .query<{ value: string }, [string]>(`SELECT value FROM meta WHERE key = ?`)
        .get(META_BOOTSTRAPPED_KEY);
    Bootstrapped = existed && bootstrappedRow?.value === 'true';

    if (!Bootstrapped) {
        db.run(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`, [
            META_BOOTSTRAPPED_KEY,
            'true',
        ]);
    }

    const encryptedRow = db
        .query<{ value: string }, [string]>(`SELECT value FROM meta WHERE key = ?`)
        .get(META_ENCRYPTED_KEY);
    Encrypted = Boolean(encryptedRow && encryptedRow.value !== 'plaintext');

    await close();
}

function marshalRecord(record: Record): { password: string; privateKey: string } {
    if (!Encrypted) {
        return { password: record.password, privateKey: record.privateKey };
    }
    return {
        password: record.password ? encrypt(record.password, Password) : '',
        privateKey: record.privateKey ? encrypt(record.privateKey, Password) : '',
    };
}

function unmarshalRecord(passwordVal: string, privateKeyVal: string): Record {
    if (!Encrypted) {
        return new Record(passwordVal, privateKeyVal);
    }
    return new Record(
        passwordVal ? decrypt(passwordVal, Password) : '',
        privateKeyVal ? decrypt(privateKeyVal, Password) : ''
    );
}

export async function Get(host: string): Promise<Record> {
    const db = mustOpen();
    try {
        const row = db
            .query<{ password: string; privatekey: string }, [string]>(
                `SELECT password, privatekey FROM keys WHERE key = ?`
            )
            .get(host);
        if (!row) {
            throw new ErrNotFound(host);
        }
        return unmarshalRecord(row.password, row.privatekey);
    } finally {
        await close();
    }
}

export async function Put(key: string, record: Record): Promise<void> {
    const db = mustOpen();
    try {
        const stored = marshalRecord(record);
        db.run(`INSERT OR REPLACE INTO keys (key, password, privatekey) VALUES (?, ?, ?)`, [
            key,
            stored.password,
            stored.privateKey,
        ]);
    } finally {
        await close();
    }
}

export async function Remove(key: string): Promise<void> {
    const db = mustOpen();
    try {
        db.run(`DELETE FROM keys WHERE key = ?`, [key]);
    } finally {
        await close();
    }
}

export async function list(): Promise<Map<string, Record>> {
    const db = mustOpen();
    try {
        const rows = db
            .query<{ key: string; password: string; privatekey: string }, []>(
                `SELECT key, password, privatekey FROM keys`
            )
            .all();
        const records = new Map<string, Record>();
        for (const row of rows) {
            records.set(row.key, unmarshalRecord(row.password, row.privatekey));
        }
        return records;
    } finally {
        await close();
    }
}

export async function EncryptDatabase(password: string): Promise<void> {
    const records = await list();

    Password = password;
    Encrypted = true;

    const db = mustOpen();
    try {
        const ciphertext = encrypt('plaintext', password);
        db.run(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`, [
            META_ENCRYPTED_KEY,
            ciphertext,
        ]);
        for (const [key, value] of records.entries()) {
            const stored = marshalRecord(value);
            db.run(`INSERT OR REPLACE INTO keys (key, password, privatekey) VALUES (?, ?, ?)`, [
                key,
                stored.password,
                stored.privateKey,
            ]);
        }
    } finally {
        await close();
    }
}
