import { ArgumentsCamelCase, CommandModule } from 'yargs';
import ansiColors from 'ansi-colors';
import * as keychain from '@app/keychain/keychain';
import { askPassword, initContext } from '@app/command/helpers';

const action = async (args: ArgumentsCamelCase): Promise<void> => {
    await initContext(args);

    if (keychain.Encrypted) {
        console.log(ansiColors.green('Keychain is already encrypted'));
    }

    const pw = await askPassword();
    await keychain.EncryptDatabase(pw);
};

const encrypt: CommandModule = {
    command: 'encrypt',
    describe: 'Encrypts keychain',
    handler: action,
};

export default encrypt;
