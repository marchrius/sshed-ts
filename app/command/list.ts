import {ArgumentsCamelCase, CommandModule} from "yargs";
import SSH from "@app/model/config";
import {ConsolePrinter} from "@app/printer";
import ansiColors from "ansi-colors";

// package commands
//
// import (
//     "fmt"
// "github.com/mgutz/ansi"
// "github.com/trntv/sshed/ssh"
// "github.com/urfave/cli"
// )

// func (cmds *Commands) listAction(ctx *cli.Context) error {
//     hosts := ssh.Config.GetAll()
//     if len(hosts) == 0 {
//         fmt.Println(ansi.Color("Servers list is empty", "red"))
//         return nil
//     }
//
//     blueColorFunc := ansi.ColorFunc("cyan")
//     for key := range hosts {
//         fmt.Printf("%s\r\n", blueColorFunc(key))
//     }
//
//     return nil
// }
const action = (args: ArgumentsCamelCase): void | Promise<void> => {

    const printer = new ConsolePrinter();
    const ssh = new SSH();
    const config = ssh.parse(args['config'] as string);

//     hosts := ssh.Config.GetAll()
//     if len(hosts) == 0 {
//         fmt.Println(ansi.Color("Servers list is empty", "red"))
//         return nil
//     }

    console.log(args);

    if (config.hosts?.length === 0) {
        printer.printf(ansiColors.red("Servers list is empty"));
        return;
    }

//     blueColorFunc := ansi.ColorFunc("cyan")
//     for key := range hosts {
//         fmt.Printf("%s\r\n", blueColorFunc(key))
//     }
    for (const key of config.hosts) {
        printer.printf("%s\r\n", ansiColors.cyan(key));
    }

    return;
}

// func (cmds *Commands) newListCommand() cli.Command {
//     return cli.Command{
//         Name:   "list",
//             Usage:  "Lists all hosts",
//             Action: cmds.listAction,
//     }
// }

const list: CommandModule = {
    command: 'list',
    describe: "Lists all hosts",
    handler: action,
}

export default list;
