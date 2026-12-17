import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { askServerKey, initContext, prepareSshCommand, runShellInteractive } from '@app/command/helpers';

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config, bin } = await initContext(args);

    let key = args['key'] as string | undefined;
    if (!key) {
        key = await askServerKey(config);
    }

    const srv = config.get(key);
    if (!srv) {
        throw new Error('host not found');
    }

    const verbose = Boolean(args['verbose']);
    const { cmdLine, cleanup } = await prepareSshCommand(config, bin, srv, verbose, '');
    try {
        const code = await runShellInteractive(cmdLine);
        if (code !== 0) {
            process.exitCode = code;
        }
    } finally {
        cleanup();
    }
};

const to: CommandModule = {
    command: 'to [key]',
    describe: 'Connects to host',
    builder: (y) =>
        y
            .positional('key', { type: 'string', describe: 'Host alias' })
            .option('verbose', {
                alias: 'v',
                type: 'boolean',
                default: false,
                describe: 'verbose ssh output',
            }),
    handler: action,
};

export default to;
