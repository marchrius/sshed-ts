import { ArgumentsCamelCase, CommandModule } from 'yargs';
import { askServerKey, initContext } from '@app/command/helpers';

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    const { config } = await initContext(args);

    let key = args['key'] as string | undefined;
    if (!key) {
        key = await askServerKey(config);
    }

    config.remove(key);
    config.save();
};

const remove: CommandModule = {
    command: 'remove [key]',
    describe: 'Removes host',
    builder: (y) => y.positional('key', { type: 'string', describe: 'Host alias' }),
    handler: action,
};

export default remove;
