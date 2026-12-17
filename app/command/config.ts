import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { editor } from '@inquirer/prompts';
import { initContext } from '@app/command/helpers';

const configAction = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config } = await initContext(args);
    process.stdout.write(config.content);
};

const configEditAction = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config } = await initContext(args);
    const updated = await editor({
        message: 'Edit SSH config:',
        default: config.toString(),
    });
    config.saveContent(updated);
};

const config: CommandModule = {
    command: 'config',
    describe: 'Shows SSH config',
    builder: (y) =>
        y.command({
            command: 'edit',
            describe: 'edit SSH config',
            handler: configEditAction,
        }),
    handler: configAction,
};

export default config;
