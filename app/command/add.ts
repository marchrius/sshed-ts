import { userInfo } from 'os';
import { join } from 'path';
import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { confirm, editor, input, password, select } from '@inquirer/prompts';
import Host from '@app/model/host';
import { Config } from '@app/model/config';
import * as keychain from '@app/keychain/keychain';
import { initContext } from '@app/command/helpers';

const OPTION_SKIP = 'Leave empty';
const OPTION_SELECT = 'Select known key';
const OPTION_INPUT = 'Input custom path';
const OPTION_EDITOR = 'Paste file contents';

async function askForIdentityFile(config: Config, srv: Host): Promise<{ keyFile: string; keyFileContent: string }> {
    let keyFile = srv.identityFile;
    let keyFileContent = '';

    if (srv.identityFile !== '') {
        const change = await confirm({
            message: 'Do you want to change key information?',
            default: false,
        });
        if (!change) {
            return { keyFile: srv.identityFile, keyFileContent: '' };
        }
    }

    const options = [OPTION_INPUT, OPTION_EDITOR, OPTION_SKIP];
    if (config.keys.length > 0) {
        options.push(OPTION_SELECT);
    }

    const choice = await select({
        message: 'How do you want to provide key file?',
        choices: options.map((opt) => ({ name: opt, value: opt })),
    });

    switch (choice) {
        case OPTION_SKIP:
            keyFile = srv.identityFile;
            break;
        case OPTION_SELECT:
            keyFile = await select({
                message: 'Choose private key:',
                choices: config.keys.map((k) => ({ name: k, value: k })),
                default: srv.identityFile || undefined,
            });
            break;
        case OPTION_INPUT:
            keyFile = await input({
                message: 'Private key path:',
                default: srv.identityFile,
            });
            break;
        case OPTION_EDITOR:
            keyFileContent = await editor({
                message: 'Private key content:',
            });
            keyFile = '';
            break;
    }

    return { keyFile, keyFileContent };
}

async function askTargetFile(config: Config, defaultAlias: string): Promise<string> {
    if (config.files.length <= 1 && config.extraDirs.length === 0) {
        return config.path;
    }

    const NEW_FILE_PREFIX = '__new__:';
    const choices = config.files.map((f) => ({
        name: f.path,
        value: f.path,
    }));

    for (const dir of config.extraDirs) {
        choices.push({
            name: `Create new file in ${dir}/`,
            value: `${NEW_FILE_PREFIX}${dir}`,
        });
    }

    const selected = await select({
        message: 'Target config file:',
        choices,
        default: config.path,
    });

    if (selected.startsWith(NEW_FILE_PREFIX)) {
        const dir = selected.slice(NEW_FILE_PREFIX.length);
        const filename = await input({
            message: 'New config filename:',
            default: `${defaultAlias}.conf`,
            validate: (v) => (v.trim() === '' ? 'Filename is required' : true),
        });
        return join(dir, filename.trim());
    }

    return selected;
}

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config } = await initContext(args);
    const keyArg = (args['key'] as string | undefined) ?? '';

    const existingHost = keyArg !== '' ? config.get(keyArg) : null;
    let h = existingHost;
    if (!h) {
        h = new Host();
        h.key = keyArg;
        h.port = '22';
        h.user = userInfo().username;
    }

    const alias = await input({
        message: 'Alias:',
        default: h.key,
        validate: (v) => (v.trim() === '' ? 'Alias is required' : true),
    });

    const hostname = (await input({
        message: 'Hostname:',
        default: h.hostname,
        validate: (v) => (v.trim() === '' ? 'Hostname is required' : true),
    })).toLowerCase();

    const port = (await input({
        message: 'Port:',
        default: h.port,
    })).toLowerCase();

    const user = await input({
        message: 'User (leave empty to use active user when connecting):',
        default: h.user,
    });

    const pw = await password({
        message: 'Password (optional):',
    });

    const { keyFile, keyFileContent } = await askForIdentityFile(config, h);

    const newHost = new Host();
    newHost.key = alias;
    newHost.hostname = hostname;
    newHost.port = port;
    newHost.user = user.trim() === '' ? '' : user;
    newHost.identityFile = keyFile;

    while (true) {
        const addMore = await confirm({
            message: 'Add additional SSH options?',
            default: false,
        });
        if (!addMore) {
            break;
        }
        const optKey = await input({
            message: 'Option:',
            validate: (v) => (v.trim() === '' ? 'Option is required' : true),
        });
        const optVal = await input({
            message: 'Value:',
            validate: (v) => (v.trim() === '' ? 'Value is required' : true),
        });
        newHost.options[optKey] = optVal;
    }

    while (true) {
        const addTunnel = await confirm({
            message: 'Add SSH tunnel forward?',
            default: false,
        });
        if (!addTunnel) {
            break;
        }
        const fwdType = await select<'local' | 'remote' | 'dynamic'>({
            message: 'Forward type:',
            choices: [
                { name: 'LocalForward', value: 'local' },
                { name: 'RemoteForward', value: 'remote' },
                { name: 'DynamicForward', value: 'dynamic' },
            ],
        });
        const fwdValue = await input({
            message:
                fwdType === 'dynamic'
                    ? 'Value (e.g. 127.0.0.1:1080):'
                    : 'Value (e.g. 127.0.0.1:8080 127.0.0.1:80):',
            validate: (v) => (v.trim() === '' ? 'Value is required' : true),
        });
        if (fwdType === 'local') newHost.localForward.push(fwdValue.trim());
        else if (fwdType === 'remote') newHost.remoteForward.push(fwdValue.trim());
        else newHost.dynamicForward.push(fwdValue.trim());
    }

    const targetFile = existingHost?.sourceFile || (await askTargetFile(config, newHost.key));

    await keychain.Put(newHost.key, new keychain.Record(pw, keyFileContent));
    config.add(newHost, targetFile);
    config.save();
};

const add: CommandModule = {
    command: 'add [key]',
    describe: 'Add or edit host',
    builder: (y) => y.positional('key', { type: 'string', describe: 'Host alias' }),
    handler: action,
};

export default add;
