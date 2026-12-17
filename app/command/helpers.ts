import * as fs from 'fs';
import { tmpdir, userInfo } from 'os';
import { join } from 'path';
import { spawn, spawnSync } from 'child_process';
import { ArgumentsCamelCase } from 'yargs';
import { checkbox, confirm, password } from '@inquirer/prompts';
import { searchableSelect } from '@app/command/searchPrompt';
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
    });
}

export async function askServersKeys(config: Config): Promise<string[]> {
    const hosts = Array.from(config.getAll().keys()).sort();
    if (hosts.length === 0) {
        throw new Error('Servers list is empty');
    }
    return checkbox({
        message: 'Choose servers:',
        choices: hosts.map((h) => ({ name: h, value: h })),
        pageSize: 16,
        required: true,
    });
}

export interface PreparedCommand {
    cmdLine: string;
    cleanup: () => void;
}

export async function prepareSshCommand(
    config: Config,
    bin: string,
    srv: Host,
    verbose: boolean,
    command: string
): Promise<PreparedCommand> {
    const username = srv.user !== '' ? srv.user : userInfo().username;
    const args: string[] = [];

    const pw = await srv.password();
    if (pw !== '') {
        args.push('sshpass', `-p ${pw}`);
    }

    const sshConfigFile =
        srv.sourceFile && !config.isIncludedByMain(srv.sourceFile)
            ? srv.sourceFile
            : config.path;
    args.push(bin, `-F ${sshConfigFile}`);

    let tempKeyFile: string | null = null;
    const pk = await srv.privateKey();
    if (pk !== '') {
        tempKeyFile = join(tmpdir(), `sshed-key-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
        fs.writeFileSync(tempKeyFile, pk, { mode: 0o600 });
        srv.identityFile = tempKeyFile;
    }

    if (srv.user !== '') {
        args.push(`${username}@${srv.hostname}`);
    } else {
        args.push(srv.hostname);
    }

    if (srv.port !== '') {
        args.push(`-p ${srv.port}`);
    }

    if (srv.identityFile !== '') {
        args.push(`-i ${srv.identityFile}`);
    }

    if (verbose) {
        args.push('-v');
    }

    if (command !== '') {
        args.push(command);
    }

    const cmdLine = args.join(' ');
    if (verbose) {
        process.stdout.write(`${ansiColors.green('Executing')}: ${cmdLine}\r\n`);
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

    return { cmdLine, cleanup };
}

export function runShellInteractive(cmdLine: string): Promise<number> {
    if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
        process.stdin.setRawMode(false);
    }
    process.stdin.pause();

    const isWindows = process.platform === 'win32';
    const shell = isWindows ? 'cmd' : 'sh';
    const shellArgs = isWindows ? ['/C', cmdLine] : ['-c', cmdLine];

    if (typeof Bun !== 'undefined') {
        const result = Bun.spawnSync([shell, ...shellArgs], {
            stdin: 'inherit',
            stdout: 'inherit',
            stderr: 'inherit',
        });
        return Promise.resolve(result.exitCode ?? 0);
    }

    const result = spawnSync(shell, shellArgs, { stdio: 'inherit' });
    if (result.error) {
        return Promise.reject(result.error);
    }
    return Promise.resolve(result.status ?? 0);
}

export function runShellCapture(cmdLine: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const isWindows = process.platform === 'win32';
        const shell = isWindows ? 'cmd' : 'sh';
        const shellArgs = isWindows ? ['/C', cmdLine] : ['-c', cmdLine];
        const child = spawn(shell, shellArgs, { stdio: ['inherit', 'pipe', 'inherit'] });
        const chunks: Buffer[] = [];
        child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
        child.on('error', reject);
        child.on('close', (code) => {
            if (code !== 0) {
                reject(new Error(`Command exited with code ${code}`));
            } else {
                resolve(Buffer.concat(chunks).toString('utf8'));
            }
        });
    });
}
