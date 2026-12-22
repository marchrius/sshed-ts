import * as fs from 'fs';
import { homedir, tmpdir } from 'os';
import { join } from 'path';
import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { confirm, input, select } from '@inquirer/prompts';
import ansiColors from 'ansi-colors';
import {
    askServerKey,
    initContext,
    prepareSshCommand,
    runShellBackground,
    runShellInteractive,
} from '@app/command/helpers';

interface TunnelRecord {
    pid: number;
    host: string;
    forwards: string[];
    startedAt: string;
    logFile: string;
    tempKeyFile: string | null;
}

const STATE_FILE = join(homedir(), '.sshed-tunnels.json');

function isProcessAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

function cleanupTempFile(filePath: string | null): void {
    if (filePath && fs.existsSync(filePath)) {
        try {
            fs.unlinkSync(filePath);
        } catch {
            // ignore
        }
    }
}

function loadActiveTunnels(): TunnelRecord[] {
    if (!fs.existsSync(STATE_FILE)) {
        return [];
    }
    try {
        const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as TunnelRecord[];
        const alive: TunnelRecord[] = [];
        let changed = false;
        for (const rec of raw) {
            if (isProcessAlive(rec.pid)) {
                alive.push(rec);
            } else {
                cleanupTempFile(rec.tempKeyFile);
                changed = true;
            }
        }
        if (changed) {
            saveTunnels(alive);
        }
        return alive;
    } catch {
        return [];
    }
}

function saveTunnels(records: TunnelRecord[]): void {
    fs.writeFileSync(STATE_FILE, JSON.stringify(records, null, 2), { mode: 0o600 });
}

function normalizeLocalSpec(spec: string): string {
    const parts = spec.split(':');
    if (parts.length === 3) {
        return `127.0.0.1:${spec}`;
    }
    return spec;
}

function normalizeDynamicSpec(spec: string): string {
    return spec.includes(':') ? spec : `127.0.0.1:${spec}`;
}

async function promptForTunnelSpecs(hasSavedForwards: boolean): Promise<{
    local: string[];
    remote: string[];
    dynamic: string[];
    useSaved: boolean;
}> {
    if (hasSavedForwards) {
        const useSaved = await confirm({
            message: 'Use tunnel forwards saved in SSH config?',
            default: true,
        });
        if (useSaved) {
            return { local: [], remote: [], dynamic: [], useSaved: true };
        }
    }

    const type = await select<'local' | 'remote' | 'dynamic'>({
        message: 'Tunnel type:',
        choices: [
            { name: 'Local forward (-L: local port -> remote host:port)', value: 'local' },
            { name: 'Remote forward (-R: remote port -> local host:port)', value: 'remote' },
            { name: 'Dynamic SOCKS5 proxy (-D: local port)', value: 'dynamic' },
        ],
    });

    if (type === 'local') {
        const localPort = await input({
            message: 'Local port (or bind_addr:port):',
            validate: (v) => (v.trim() === '' ? 'Local port is required' : true),
        });
        const remoteTarget = await input({
            message: 'Remote target (host:port):',
            default: '127.0.0.1:80',
            validate: (v) => (v.includes(':') ? true : 'Use host:port format'),
        });
        return { local: [`${localPort.trim()}:${remoteTarget.trim()}`], remote: [], dynamic: [], useSaved: false };
    }

    if (type === 'remote') {
        const remotePort = await input({
            message: 'Remote port (or bind_addr:port):',
            validate: (v) => (v.trim() === '' ? 'Remote port is required' : true),
        });
        const localTarget = await input({
            message: 'Local target (host:port):',
            default: '127.0.0.1:80',
            validate: (v) => (v.includes(':') ? true : 'Use host:port format'),
        });
        return { local: [], remote: [`${remotePort.trim()}:${localTarget.trim()}`], dynamic: [], useSaved: false };
    }

    const socksPort = await input({
        message: 'Local SOCKS5 port (or bind_addr:port):',
        default: '1080',
        validate: (v) => (v.trim() === '' ? 'Port is required' : true),
    });
    return { local: [], remote: [], dynamic: [socksPort.trim()], useSaved: false };
}

const tunnelStartAction = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config, bin } = await initContext(args);

    let key = args['key'] as string | undefined;
    if (!key) {
        key = await askServerKey(config);
    }

    const srv = config.get(key);
    if (!srv) {
        throw new Error('host not found');
    }

    let localSpecs = ((args['local'] as string[] | undefined) ?? []).map(String);
    let remoteSpecs = ((args['remote'] as string[] | undefined) ?? []).map(String);
    let dynamicSpecs = ((args['dynamic'] as string[] | undefined) ?? []).map(String);

    const hasSavedForwards =
        srv.localForward.length > 0 || srv.remoteForward.length > 0 || srv.dynamicForward.length > 0;

    if (localSpecs.length === 0 && remoteSpecs.length === 0 && dynamicSpecs.length === 0) {
        const res = await promptForTunnelSpecs(hasSavedForwards);
        localSpecs = res.local;
        remoteSpecs = res.remote;
        dynamicSpecs = res.dynamic;
    }

    const extraArgs: string[] = [
        '-N',
        '-o',
        'ExitOnForwardFailure=yes',
        '-o',
        'ServerAliveInterval=30',
    ];
    const forwardLabels: string[] = [];

    for (const spec of localSpecs) {
        const normalized = normalizeLocalSpec(spec);
        extraArgs.push('-L', normalized);
        forwardLabels.push(`-L ${normalized}`);
    }
    for (const spec of remoteSpecs) {
        extraArgs.push('-R', spec);
        forwardLabels.push(`-R ${spec}`);
    }
    for (const spec of dynamicSpecs) {
        const normalized = normalizeDynamicSpec(spec);
        extraArgs.push('-D', normalized);
        forwardLabels.push(`-D ${normalized}`);
    }

    if (forwardLabels.length === 0 && hasSavedForwards) {
        for (const f of srv.localForward) forwardLabels.push(`LocalForward ${f}`);
        for (const f of srv.remoteForward) forwardLabels.push(`RemoteForward ${f}`);
        for (const f of srv.dynamicForward) forwardLabels.push(`DynamicForward ${f}`);
    }

    const verbose = Boolean(args['verbose']);
    const background = Boolean(args['background']);
    const { argv, tempKeyFile, cleanup } = await prepareSshCommand(config, bin, srv, verbose, '', extraArgs);

    if (background) {
        const logFile = join(tmpdir(), `sshed-tunnel-${srv.key.replace(/[^a-zA-Z0-9._-]/g, '_')}-${Date.now()}.log`);
        const pid = runShellBackground(argv, logFile);

        await new Promise((r) => setTimeout(r, 400));
        if (!isProcessAlive(pid)) {
            cleanup();
            const errLog = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim() : '';
            throw new Error(errLog || `Tunnel failed to start for ${srv.key}`);
        }

        const active = loadActiveTunnels();
        active.push({
            pid,
            host: srv.key,
            forwards: forwardLabels,
            startedAt: new Date().toISOString(),
            logFile,
            tempKeyFile,
        });
        saveTunnels(active);

        console.log(
            `${ansiColors.green('Tunnel started in background')} (PID ${ansiColors.bold(String(pid))}) for ${ansiColors.cyan(srv.key)} [${forwardLabels.join(', ')}]`
        );
        return;
    }

    console.log(
        `${ansiColors.green('Starting tunnel')} for ${ansiColors.cyan(srv.key)} [${forwardLabels.join(', ')}] — press Ctrl+C to stop`
    );
    try {
        const code = await runShellInteractive(argv);
        if (code !== 0 && code !== 130) {
            process.exitCode = code;
        }
    } finally {
        cleanup();
    }
};

const tunnelListAction = async (): Promise<void> => {
    const active = loadActiveTunnels();
    if (active.length === 0) {
        console.log(ansiColors.yellow('No active background tunnels'));
        return;
    }
    for (const t of active) {
        console.log(
            `${ansiColors.bold(String(t.pid))}  ${ansiColors.cyan(t.host)}  [${t.forwards.join(', ')}]  (${t.startedAt})`
        );
    }
};

const tunnelStopAction = async (args: ArgumentsCamelCase): Promise<void> => {
    const active = loadActiveTunnels();
    if (active.length === 0) {
        console.log(ansiColors.yellow('No active background tunnels'));
        return;
    }

    let target = args['target'] as string | undefined;
    if (!target) {
        target = await select({
            message: 'Select tunnel to stop:',
            choices: [
                ...active.map((t) => ({
                    name: `${t.pid} — ${t.host} [${t.forwards.join(', ')}]`,
                    value: String(t.pid),
                })),
                { name: 'Stop all tunnels', value: 'all' },
            ],
        });
    }

    const toStop =
        target === 'all'
            ? active
            : active.filter((t) => String(t.pid) === target || t.host === target);

    if (toStop.length === 0) {
        throw new Error(`No active tunnel matching "${target}"`);
    }

    const stoppedPids = new Set<number>();
    for (const t of toStop) {
        try {
            process.kill(t.pid, 'SIGTERM');
        } catch {
            // already exited
        }
        cleanupTempFile(t.tempKeyFile);
        stoppedPids.add(t.pid);
        console.log(`Stopped tunnel ${ansiColors.bold(String(t.pid))} (${ansiColors.cyan(t.host)})`);
    }

    saveTunnels(active.filter((t) => !stoppedPids.has(t.pid)));
};

const tunnel: CommandModule = {
    command: 'tunnel [key]',
    describe: 'Opens an SSH tunnel (-L, -R, -D)',
    builder: (y) =>
        y
            .command({
                command: 'list',
                describe: 'Lists active background tunnels',
                handler: tunnelListAction,
            })
            .command({
                command: 'stop [target]',
                describe: 'Stops a background tunnel (by PID, host alias, or "all")',
                builder: (sy) => sy.positional('target', { type: 'string', describe: 'PID, host alias, or "all"' }),
                handler: tunnelStopAction,
            })
            .positional('key', { type: 'string', describe: 'Host alias' })
            .option('local', {
                alias: 'L',
                type: 'array',
                describe: 'Local forward ([bind:]localPort:remoteHost:remotePort)',
            })
            .option('remote', {
                alias: 'R',
                type: 'array',
                describe: 'Remote forward ([bind:]remotePort:localHost:localPort)',
            })
            .option('dynamic', {
                alias: 'D',
                type: 'array',
                describe: 'Dynamic SOCKS5 forward ([bind:]localPort)',
            })
            .option('background', {
                alias: 'b',
                type: 'boolean',
                default: false,
                describe: 'Run tunnel in background',
            })
            .option('verbose', {
                alias: 'v',
                type: 'boolean',
                default: false,
                describe: 'verbose ssh output',
            }),
    handler: tunnelStartAction,
};

export default tunnel;
