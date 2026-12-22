import { resolve } from 'path';
import { ArgumentsCamelCase, CommandModule } from 'yargs';
import ansiColors from 'ansi-colors';
import { ConsolePrinter } from '@app/printer';
import { askServerKey, initContext } from '@app/command/helpers';

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const printer = new ConsolePrinter();
    const { config } = await initContext(args);

    let key = args['key'] as string | undefined;
    if (!key) {
        key = await askServerKey(config);
    }

    const srv = config.get(key);
    if (!srv) {
        throw new Error('host not found');
    }

    const f = '%s: %s\r\n';
    printer.printf(f, ansiColors.green('Hostname'), ansiColors.white(srv.hostname));
    printer.printf(f, ansiColors.green('Port'), ansiColors.white(srv.port));
    printer.printf(f, ansiColors.green('User'), ansiColors.white(srv.user));
    if (srv.identityFile !== '') {
        printer.printf(f, ansiColors.green('IdentityFile'), ansiColors.white(srv.identityFile));
    }
    for (const fwd of srv.localForward) {
        printer.printf(f, ansiColors.green('LocalForward'), ansiColors.white(fwd));
    }
    for (const fwd of srv.remoteForward) {
        printer.printf(f, ansiColors.green('RemoteForward'), ansiColors.white(fwd));
    }
    for (const fwd of srv.dynamicForward) {
        printer.printf(f, ansiColors.green('DynamicForward'), ansiColors.white(fwd));
    }
    for (const [optKey, optVal] of Object.entries(srv.options)) {
        if (optVal !== '') {
            printer.printf(f, ansiColors.green(optKey), ansiColors.white(optVal));
        }
    }
    if (srv.sourceFile !== '' && resolve(srv.sourceFile) !== resolve(config.path)) {
        printer.printf(f, ansiColors.green('Source'), ansiColors.white(srv.sourceFile));
    }
};

const show: CommandModule = {
    command: 'show [key]',
    describe: 'Shows host',
    builder: (y) => y.positional('key', { type: 'string', describe: 'Host alias' }),
    handler: action,
};

export default show;
