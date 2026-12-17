import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { editor, select } from '@inquirer/prompts';
import { initContext } from '@app/command/helpers';

const configAction = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config } = await initContext(args);
    process.stdout.write(config.content);
};

const configEditAction = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config } = await initContext(args);
    const targetFile =
        config.files.length > 1
            ? await select({
                  message: 'Choose config file to edit:',
                  choices: config.files.map((f) => ({ name: f.path, value: f.path })),
              })
            : config.path;

    const entry = config.files.find((f) => f.path === targetFile);
    const updated = await editor({
        message: 'Edit SSH config:',
        default: entry ? entry.cfg.toString() : config.toString(),
    });
    config.saveContent(updated, targetFile);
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
