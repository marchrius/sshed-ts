import { spawnSync } from 'child_process';
import { input } from '@inquirer/prompts';
import { ArgumentsCamelCase, CommandModule } from 'yargs';
import ansiColors from 'ansi-colors';
import {
    askServersKeys,
    initContext,
    prepareSshCommand,
    runShellCapture,
    runShellStream,
} from '@app/command/helpers';
import { LiveDashboard } from '@app/command/liveView';

function shellQuote(arg: string): string {
    return `'${arg.replace(/'/g, `'\\''`)}'`;
}

function runTmux(args: string[]): void {
    const res = spawnSync('tmux', args, { stdio: 'inherit' });
    if (res.error) {
        throw res.error;
    }
    if (res.status !== 0) {
        throw new Error(`tmux exited with code ${res.status}`);
    }
}

async function runTmuxMode(
    items: { key: string; argv: string[]; cleanup: () => void }[]
): Promise<void> {
    const check = spawnSync('tmux', ['-V'], { stdio: 'ignore' });
    if (check.error || check.status !== 0) {
        throw new Error('tmux is not installed or not available in PATH');
    }

    const sessionName = `sshed-${process.pid}`;
    const inTmux = Boolean(process.env.TMUX);

    const buildPaneCmd = (item: { argv: string[] }): string => {
        const quoted = item.argv.map(shellQuote).join(' ');
        return `${quoted}; echo ""; echo "[Press Enter to close]"; read _`;
    };

    try {
        if (inTmux) {
            runTmux(['new-window', '-n', sessionName, buildPaneCmd(items[0])]);
            for (let i = 1; i < items.length; i++) {
                runTmux(['split-window', '-t', sessionName, buildPaneCmd(items[i])]);
                runTmux(['select-layout', '-t', sessionName, 'tiled']);
            }
            runTmux(['set-option', 'mouse', 'on']);
        } else {
            runTmux(['new-session', '-d', '-s', sessionName, buildPaneCmd(items[0])]);
            runTmux(['set-option', '-t', sessionName, 'mouse', 'on']);
            for (let i = 1; i < items.length; i++) {
                runTmux(['split-window', '-t', sessionName, buildPaneCmd(items[i])]);
                runTmux(['select-layout', '-t', sessionName, 'tiled']);
            }
            runTmux(['attach-session', '-t', sessionName]);
        }
    } finally {
        for (const item of items) {
            item.cleanup();
        }
    }
}

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config, bin } = await initContext(args);

    const keyArg = args['key'] as string | undefined;
    const keys = keyArg ? [keyArg] : await askServersKeys(config);

    let command = args['cmd'] as string | undefined;
    if (!command) {
        command = await input({ message: 'Command:' });
        console.log('');
    }

    const useStream = Boolean(args['stream']);
    const useLive = Boolean(args['live']);
    const useTmux = Boolean(args['tmux']);

    if (useTmux) {
        const prepared = await Promise.all(
            keys.map(async (key) => {
                const srv = config.get(key);
                if (!srv) throw new Error('host not found');
                const { argv, cleanup } = await prepareSshCommand(config, bin, srv, false, command!);
                return { key: srv.key, argv, cleanup };
            })
        );
        await runTmuxMode(prepared);
        return;
    }

    if (useLive) {
        const dashboard = new LiveDashboard(keys);
        dashboard.start();
        try {
            await Promise.all(
                keys.map(async (key) => {
                    const srv = config.get(key);
                    if (!srv) throw new Error('host not found');
                    const { argv, cleanup } = await prepareSshCommand(config, bin, srv, false, command!);
                    try {
                        const code = await runShellStream(argv, (line, isStderr) => {
                            dashboard.appendLine(srv.key, line, isStderr);
                        });
                        dashboard.finish(srv.key, code);
                    } finally {
                        cleanup();
                    }
                })
            );
        } finally {
            dashboard.stop();
        }
        return;
    }

    await Promise.all(
        keys.map(async (key) => {
            const srv = config.get(key);
            if (!srv) {
                throw new Error('host not found');
            }
            const { argv, cleanup } = await prepareSshCommand(config, bin, srv, false, command!);
            try {
                if (useStream) {
                    const prefix = ansiColors.yellow(`[${srv.key}]`);
                    const code = await runShellStream(argv, (line, isStderr) => {
                        const text = isStderr ? ansiColors.red(line) : line;
                        process.stdout.write(`${prefix} ${text}\n`);
                    });
                    if (code !== 0) {
                        process.stdout.write(`${prefix} ${ansiColors.red(`exited with code ${code}`)}\n`);
                    }
                } else {
                    const output = await runShellCapture(argv);
                    process.stdout.write(`${ansiColors.yellow(srv.key)}:\r\n`);
                    console.log(output);
                }
            } finally {
                cleanup();
            }
        })
    );
};

const at: CommandModule = {
    command: 'at [key] [cmd]',
    describe: 'Executes commands',
    builder: (y) =>
        y
            .positional('key', { type: 'string', describe: 'Host alias' })
            .positional('cmd', { type: 'string', describe: 'Command to execute' })
            .option('stream', {
                alias: 's',
                type: 'boolean',
                default: false,
                describe: 'stream output in real-time with host prefix',
            })
            .option('live', {
                alias: 'l',
                type: 'boolean',
                default: false,
                describe: 'show live multi-panel output in terminal',
            })
            .option('tmux', {
                alias: 't',
                type: 'boolean',
                default: false,
                describe: 'open tiled tmux panes for each host',
            }),
    handler: action,
};

export default at;
