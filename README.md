# SSHED

```bash
NAME:
    sshed - SSH config editor and hosts manager

USAGE:
    help [global options] command [command options] [arguments...]

AUTHOR:
    Eugene Terentev <eugene@terentev.net>

COMMANDS:
    show     Shows host
    list     Lists all hosts
    add      Add or edit host
    remove   Removes host
    to       Connects to host
    at       Executes commands
    encrypt  Encrypts keychain
    config   Shows SSH config
    help, h  Shows a list of commands or help for one command

GLOBAL OPTIONS:
    --non-strict      disable strict mode, does not check the commented hosts only [$SSHED_NON_STRICT]
    --keychain value  path to keychain database (default: "/home/luna/.sshed") [$SSHED_KEYCHAIN]
    --config value    path to SSH config file (default: "/home/luna/.ssh/config") [$SSHED_CONFIG_FILE]
    --bin value       path to SSH binary (default: "ssh") [$SSHED_BIN]
    --help, -h        show help
