import {ArgumentsCamelCase, CommandModule} from "yargs";
import {Section} from 'ssh-config';
import Host from "@app/model/host";
import ansiColors from "ansi-colors";
import SSH from "@app/model/config";
import { encrypt, decrypt } from "@app/keychain/crypto";
import {ConsolePrinter} from "@app/printer";

/**
 * func (cmds *Commands) showAction(c *cli.Context) (err error) {
 *    var key string
 *
 *    if c.NArg() == 0 {
 *        key, err = cmds.askServerKey()
 *        if err != nil {
 *            return err
 *        }
 *    } else {
 *        key = c.Args().First()
 *    }
 *
 *    srv := ssh.Config.Get(key)
 *    if srv == nil {
 *        return errors.New("host not found")
 *    }
 *
 *    f := "%s: %s\r\n"
 *
 *    fmt.Printf(f, ansi.Color("Hostname", "green"), ansi.Color(srv.Hostname, "white"))
 *    fmt.Printf(f, ansi.Color("Port", "green"), ansi.Color(srv.Port, "white"))
 *    fmt.Printf(f, ansi.Color("User", "green"), ansi.Color(srv.User, "white"))
 *    if srv.IdentityFile != "" {
 *        fmt.Printf(f, ansi.Color("IdentityFile", "green"), ansi.Color(srv.IdentityFile, "white"))
 *    }
 *
 *    return nil
 * }
 * @param args
 */
const action = (args: ArgumentsCamelCase): void | Promise<void> => {

    const printer = new ConsolePrinter();

    const ssh = new SSH();
    const config = ssh.parse(args['config'] as string);

    printer.success("Show command");
    printer.info("Args:");
    printer.warn("Config:");
    printer.error("Hosts:");

    const key: string = args._.slice(1).pop() as string;

    // if c.NArg() == 0 {
    //     key, err = cmds.askServerKey()
    //     if err != nil {
    //         return err
    //     }
    // } else {
    //     key = c.Args().First()
    // }
    if (typeof key === 'undefined') {
        // ask server key
        printer.printf("Key will be asked...");
        console.warn("Key will be asked...");
        return;
    }

    const host = config.cfg.find({Host: key}) as Section;

    // srv := ssh.Config.Get(key)
    // if srv == nil {
    //     return errors.New("host not found")
    // }
    if (typeof host === 'undefined') {
        console.error("Host not found");
        return;
    }

    const srv = Host.createFromConfig(host);

    // f := "%s: %s\r\n"
    //
    // fmt.Printf(f, ansi.Color("Hostname", "green"), ansi.Color(srv.Hostname, "white"))
    // fmt.Printf(f, ansi.Color("Port", "green"), ansi.Color(srv.Port, "white"))
    // fmt.Printf(f, ansi.Color("User", "green"), ansi.Color(srv.User, "white"))
    // if srv.IdentityFile != "" {
    //     fmt.Printf(f, ansi.Color("IdentityFile", "green"), ansi.Color(srv.IdentityFile, "white"))
    // }
    const f = "%s: %s\r\n";

    printer.printf(f, ansiColors.green("Hostname"), ansiColors.white(srv.hostname));
    printer.printf(f, ansiColors.green("Port"), ansiColors.white(srv.port));
    printer.printf(f, ansiColors.green("User"), ansiColors.white(srv.user));
    if (srv.identityFile !== '') {
        printer.printf(f, ansiColors.green("IdentityFile"), ansiColors.white(srv.identityFile));
    }

}

const show: CommandModule = {
    command: 'show',
    describe: "Shows host",
    handler: action,
    // bashComplete: func(c *cli.Context) {
    //     // This will complete if no args are passed
    //     if c.NArg() > 0 {
    //         return
    //     }
    //     cmds.completeWithServers()
    // }
}

export default show;
// func (cmds *Commands) newShowCommand() cli.Command {
//     return cli.Command{
//         ,
//     }
// }
