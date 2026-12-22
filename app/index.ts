import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { join } from 'path';
import { homedir } from 'os';
import ansiColors from 'ansi-colors';
import showCommand from '@app/command/show';
import listCommand from '@app/command/list';
import addCommand from '@app/command/add';
import removeCommand from '@app/command/remove';
import toCommand from '@app/command/to';
import atCommand from '@app/command/at';
import encryptCommand from '@app/command/encrypt';
import configCommand from '@app/command/config';
import tunnelCommand from '@app/command/tunnel';
import SSH from '@app/model/config';

const SERVER_COMPLETION_COMMANDS = new Set(['show', 'add', 'remove', 'to', 'at', 'tunnel']);

(() => {
    const homeDir = homedir();

    yargs(hideBin(process.argv))
        .scriptName('sshed')
        .usage('$0 help [global options] command [command options] [arguments...]')
        .command(showCommand)
        .command(listCommand)
        .command(addCommand)
        .command(removeCommand)
        .command(toCommand)
        .command(atCommand)
        .command(encryptCommand)
        .command(configCommand)
        .command(tunnelCommand)
        .option('non-strict', {
            type: 'boolean',
            default: process.env.SSHED_NON_STRICT?.toLowerCase() === 'true' || process.env.SSHED_NON_STRICT === '1',
            description: 'disable strict mode, does not check the commented hosts only',
        })
        .option('keychain', {
            type: 'string',
            default: process.env.SSHED_KEYCHAIN ?? join(homeDir, '.sshed'),
            description: 'path to keychain database',
        })
        .option('config', {
            type: 'string',
            default: process.env.SSHED_CONFIG_FILE ?? join(homeDir, '.ssh', 'config'),
            description: 'path to SSH config file',
        })
        .option('bin', {
            type: 'string',
            default: process.env.SSHED_BIN ?? process.env.SSHED_SSH_BIN ?? 'ssh',
            description: 'path to SSH binary',
        })
        .demandCommand(1, '')
        .strict()
        .fail((msg, err) => {
            if (
                err &&
                (err.name === 'ExitPromptError' ||
                    err.name === 'AbortPromptError' ||
                    err.name === 'PromptCancelledError')
            ) {
                process.stdout.write('\x1B[?25h');
                process.exit(0);
            }
            const message = err ? err.message : msg;
            if (message) {
                console.error(ansiColors.red(`Error: ${message}`));
            }
            process.exit(1);
        })
        .completion('completion', 'generate completion script', (
            current: string,
            argv: { _: (string | number)[]; [key: string]: unknown },
            completionFilter: () => void,
            done: (completions: string[]) => void
        ) => {
            const cmdIndex = argv._.findIndex((a) => SERVER_COMPLETION_COMMANDS.has(String(a)));
            if (cmdIndex !== -1 && argv._.length <= cmdIndex + 2 && !current.startsWith('-')) {
                const configPath = (argv['config'] as string) ?? process.env.SSHED_CONFIG_FILE ?? join(homeDir, '.ssh', 'config');
                const config = new SSH().parse(configPath);
                const hosts = Array.from(config.getAll().keys()).filter((h) => h.startsWith(current));
                done(hosts);
                return;
            }
            completionFilter();
        })
        .parse();
})();
