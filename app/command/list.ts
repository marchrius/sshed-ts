import { ArgumentsCamelCase, CommandModule } from 'yargs';
import ansiColors from 'ansi-colors';
import { ConsolePrinter } from '@app/printer';
import { initContext } from '@app/command/helpers';

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const printer = new ConsolePrinter();
    const { config } = await initContext(args);
    const hosts = config.getAll();

    if (hosts.size === 0) {
        console.log(ansiColors.red('Servers list is empty'));
        return;
    }

    for (const key of hosts.keys()) {
        printer.printf('%s\r\n', ansiColors.cyan(key));
    }
};

const list: CommandModule = {
    command: 'list',
    describe: 'Lists all hosts',
    handler: action,
};

export default list;
