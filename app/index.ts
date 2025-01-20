import yargs from 'yargs';
import {hideBin} from "yargs/helpers";
import showCommand from '@app/command/show';
import listCommand from '@app/command/list';
import { join } from "path";
import { homedir } from "os";

// .author("Matteo Gaggiano")
// .email("m.gaggiano@lunapartner.it")

(() => {
    const homeDir = homedir();

    const argv = yargs(hideBin(process.argv))
        .scriptName("sshed")
        .usage('$0 help [global options] command [command options] [arguments...]')
        .command(showCommand)
        .command(listCommand)
        .command('add', 'Add or edit host')
        .command('remove', 'Removes host')
        .command('to', 'Connects to host')
        .command('at', 'Executes commands')
        .command('encrypt', 'Encrypts keychain')
        .command('config', '')
        .option('non-strict', {
            type: 'boolean',
            default: process.env.SSHED_NON_STRICT?.toLowerCase() === 'true' || process.env.SSHED_NON_STRICT === '1',
            description: 'disable strict mode, does not check the commented hosts only'
        })
        .option('keychain', {
            type: 'string',
            default: process.env.SSHED_KEYCHAIN ?? join(homeDir, ".sshed"),
            description: 'path to keychain database'
        })
        .option('config', {
            type: 'string',
            default: process.env.SSHED_CONFIG_FILE ?? join(homeDir, ".ssh", "config"),
            description: 'path to SSH config file'
        })
        .option('bin', {
            type: 'string',
            default: process.env.SSHED_SSH_BIN ?? 'ssh',
            description: 'path to SSH binary'
        })
        .completion()
        .parse();
})();
