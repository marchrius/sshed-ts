import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { input } from '@inquirer/prompts';
import ansiColors from 'ansi-colors';
import { askServersKeys, initContext, prepareSshCommand, runShellCapture } from '@app/command/helpers';

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config, bin } = await initContext(args);

    const keyArg = args['key'] as string | undefined;
    const keys = keyArg ? [keyArg] : await askServersKeys(config);

    let command = args['cmd'] as string | undefined;
    if (!command) {
        command = await input({ message: 'Command:' });
        console.log('');
    }

    await Promise.all(
        keys.map(async (key) => {
            const srv = config.get(key);
            if (!srv) {
                throw new Error('host not found');
            }
            const { cmdLine, cleanup } = await prepareSshCommand(config, bin, srv, false, command!);
            try {
                const output = await runShellCapture(cmdLine);
                process.stdout.write(`${ansiColors.yellow(srv.key)}:\r\n`);
                console.log(output);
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
            .positional('cmd', { type: 'string', describe: 'Command to execute' }),
    handler: action,
};

export default at;
