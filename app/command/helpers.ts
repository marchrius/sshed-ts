import * as fs from 'fs';
import { tmpdir, userInfo } from 'os';
import { join, resolve } from 'path';
import { spawn, spawnSync } from 'child_process';
import { ArgumentsCamelCase } from 'yargs';
import { confirm, password } from '@inquirer/prompts';
import { searchableCheckbox, searchableSelect } from '@app/command/searchPrompt';
import ansiColors from 'ansi-colors';
import SSH, { Config } from '@app/model/config';
import Host from '@app/model/host';
import * as keychain from '@app/keychain/keychain';

export interface CommandContext {
    config: Config;
    bin: string;
}

export async function askPassword(message: string = 'Please type your password:'): Promise<string> {
    return password({ message });
}

export async function initContext(args: ArgumentsCamelCase): Promise<CommandContext> {
    const configPath = args['config'] as string;
    const keychainPath = args['keychain'] as string;
    const bin = (args['bin'] as string) ?? 'ssh';

    const ssh = new SSH();
    const config = ssh.parse(configPath);

    await keychain.Open(keychainPath);

    if (!keychain.Bootstrapped) {
        console.log('Creating keychain...');
        const shouldEncrypt = await confirm({
            message: 'Protect keychain with password?',
            default: false,
        });
        if (shouldEncrypt) {
            const key = await askPassword();
            await keychain.EncryptDatabase(key);
        }
    } else if (keychain.Encrypted) {
        const key = await askPassword();
        keychain.setPassword(key);
    }

    return { config, bin };
}

function formatHostInfo(config: Config, key: string): string[] {
    const srv = config.get(key);
    if (!srv) return [];
    const lines: string[] = [];
    if (srv.hostname) lines.push(`${ansiColors.green('Hostname')}: ${srv.hostname}`);
    if (srv.port) lines.push(`${ansiColors.green('Port')}: ${srv.port}`);
    if (srv.user) lines.push(`${ansiColors.green('User')}: ${srv.user}`);
    if (srv.identityFile) lines.push(`${ansiColors.green('IdentityFile')}: ${srv.identityFile}`);
    for (const f of srv.localForward) lines.push(`${ansiColors.green('LocalForward')}: ${f}`);
    for (const f of srv.remoteForward) lines.push(`${ansiColors.green('RemoteForward')}: ${f}`);
    for (const f of srv.dynamicForward) lines.push(`${ansiColors.green('DynamicForward')}: ${f}`);
    for (const [optKey, optVal] of Object.entries(srv.options)) {
        if (optVal !== '') lines.push(`${ansiColors.green(optKey)}: ${optVal}`);
    }
    if (srv.sourceFile && resolve(srv.sourceFile) !== resolve(config.path)) {
        lines.push(`${ansiColors.green('Source')}: ${srv.sourceFile}`);
    }
    return lines;
}

export async function askServerKey(config: Config): Promise<string> {
    const hosts = Array.from(config.getAll().keys()).sort();
    if (hosts.length === 0) {
        throw new Error('Servers list is empty');
    }
    return searchableSelect({
        message: 'Choose server:',
        pageSize: 16,
        source: (term) => {
            const query = (term ?? '').toLowerCase();
            return hosts
                .filter((h) => h.toLowerCase().includes(query))
                .map((h) => ({ name: h, value: h }));
        },
        getInfo: (key) => formatHostInfo(config, key),
    });
}

export async function askServersKeys(config: Config): Promise<string[]> {
    const hosts = Array.from(config.getAll().keys()).sort();
    if (hosts.length === 0) {
        throw new Error('Servers list is empty');
    }
    return searchableCheckbox({
        message: 'Choose servers:',
        choices: hosts.map((h) => ({ name: h, value: h })),
        pageSize: 16,
        required: true,
        getInfo: (key) => formatHostInfo(config, key),
    });
}

export interface PreparedCommand {
    argv: string[];
    tempKeyFile: string | null;
    cleanup: () => void;
}

export async function prepareSshCommand(
    config: Config,
    bin: string,
    srv: Host,
    verbose: boolean,
    command: string,
    extraArgs: string[] = []
): Promise<PreparedCommand> {
    const username = srv.user !== '' ? srv.user : userInfo().username;
    const argv: string[] = [];

    const pw = await srv.password();
    if (pw !== '') {
        argv.push('sshpass', '-p', pw);
    }

    const sshConfigFile =
        srv.sourceFile && !config.isIncludedByMain(srv.sourceFile)
            ? srv.sourceFile
            : config.path;
    argv.push(bin, '-F', sshConfigFile);

    let tempKeyFile: string | null = null;
    const pk = await srv.privateKey();
    if (pk !== '') {
        tempKeyFile = join(tmpdir(), `sshed-key-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
        fs.writeFileSync(tempKeyFile, pk, { mode: 0o600 });
        srv.identityFile = tempKeyFile;
    }

    if (srv.port !== '') {
        argv.push('-p', srv.port);
    }

    if (srv.identityFile !== '') {
        argv.push('-i', srv.identityFile);
    }

    if (verbose) {
        argv.push('-v');
    }

    if (extraArgs.length > 0) {
        argv.push(...extraArgs);
    }

    if (srv.user !== '') {
        argv.push(`${username}@${srv.hostname}`);
    } else {
        argv.push(srv.hostname);
    }

    if (command !== '') {
        argv.push(command);
    }

    if (verbose) {
        process.stdout.write(`${ansiColors.green('Executing')}: ${argv.join(' ')}\r\n`);
    }

    const cleanup = () => {
        if (tempKeyFile && fs.existsSync(tempKeyFile)) {
            try {
                fs.unlinkSync(tempKeyFile);
            } catch {
                // ignore cleanup errors
            }
        }
    };

    return { argv, tempKeyFile, cleanup };
}

export function runShellInteractive(argv: string[]): Promise<number> {
    if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
        process.stdin.setRawMode(false);
    }
    process.stdin.pause();

    if (typeof Bun !== 'undefined') {
        const result = Bun.spawnSync(argv, {
            stdin: 'inherit',
            stdout: 'inherit',
            stderr: 'inherit',
        });
        return Promise.resolve(result.exitCode ?? 0);
    }

    const result = spawnSync(argv[0], argv.slice(1), { stdio: 'inherit' });
    if (result.error) {
        return Promise.reject(result.error);
    }
    return Promise.resolve(result.status ?? 0);
}

export function runShellCapture(argv: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn(argv[0], argv.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] });
        const outChunks: Buffer[] = [];
        const errChunks: Buffer[] = [];
        child.stdout?.on('data', (chunk: Buffer) => outChunks.push(chunk));
        child.stderr?.on('data', (chunk: Buffer) => errChunks.push(chunk));
        child.on('error', reject);
        child.on('close', (code) => {
            if (code !== 0) {
                const errText = Buffer.concat(errChunks).toString('utf8').trim();
                reject(new Error(errText || `Command exited with code ${code}`));
            } else {
                resolve(Buffer.concat(outChunks).toString('utf8'));
            }
        });
    });
}

export function runShellStream(
    argv: string[],
    onLine: (line: string, isStderr: boolean) => void
): Promise<number> {
    return new Promise((resolve, reject) => {
        const child = spawn(argv[0], argv.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] });
        const flushLines = (buf: string, isStderr: boolean): string => {
            const parts = buf.split(/\r?\n/);
            const remainder = parts.pop() ?? '';
            for (const line of parts) {
                onLine(line, isStderr);
            }
            return remainder;
        };

        let outBuf = '';
        let errBuf = '';
        child.stdout?.on('data', (chunk: Buffer) => {
            outBuf = flushLines(outBuf + chunk.toString('utf8'), false);
        });
        child.stderr?.on('data', (chunk: Buffer) => {
            errBuf = flushLines(errBuf + chunk.toString('utf8'), true);
        });
        child.on('error', reject);
        child.on('close', (code) => {
            if (outBuf.length > 0) onLine(outBuf, false);
            if (errBuf.length > 0) onLine(errBuf, true);
            resolve(code ?? 0);
        });
    });
}

export function runShellBackground(argv: string[], logFile: string): number {
    const outFd = fs.openSync(logFile, 'a');
    try {
        const child = spawn(argv[0], argv.slice(1), {
            detached: true,
            stdio: ['ignore', outFd, outFd],
        });
        child.unref();
        if (!child.pid) {
            throw new Error('Failed to start background process');
        }
        return child.pid;
    } finally {
        fs.closeSync(outFd);
    }
}
