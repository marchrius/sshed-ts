import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { input } from '@inquirer/prompts';
import ansiColors from 'ansi-colors';
import {
    askServersKeys,
    initContext,
    prepareSshCommand,
    runShellCapture,
    runShellStream,
} from '@app/command/helpers';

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
            }),
    handler: action,
};

export default at;
