# sshed-ts

`sshed` — SSH config editor and hosts manager, rewritten in TypeScript and compiled with Bun (inspired by [trntv/sshed](https://github.com/trntv/sshed)).

## Table of Contents

- [Installation](#installation)
  - [Quick Install (Linux / macOS)](#quick-install-linux--macos)
  - [Build from Source](#build-from-source)
- [Usage](#usage)
- [Global Options](#global-options)
- [Interactive Lists & Host Preview](#interactive-lists--host-preview)
- [Commands](#commands)
  - [`list`](#list)
  - [`show`](#show)
  - [`add`](#add)
  - [`remove`](#remove)
  - [`to`](#to)
  - [`at`](#at)
  - [`tunnel`](#tunnel)
  - [`encrypt`](#encrypt)
  - [`config`](#config)
  - [`completion`](#completion)
- [Multi-file SSH Config (`Include`, `config.d/`, `ssh.d/`)](#multi-file-ssh-config-include-configd-sshd)
- [Keychain & Encryption](#keychain--encryption)
- [Development](#development)
- [License](#license)

## Installation

### Quick Install (Linux / macOS)

```bash
curl -fsSL https://raw.githubusercontent.com/marchrius/sshed-ts/main/install.sh | bash
```

`install.sh` downloads the prebuilt standalone binary for your OS/architecture (`linux-x64`, `linux-arm64`, `darwin-x64`, `darwin-arm64`) and automatically installs Zsh and Bash completion files into system completion directories without modifying `~/.zshrc` or `~/.bashrc`.

Supported environment variables for `install.sh`:

| Variable | Description | Default |
| --- | --- | --- |
| `SSHED_INSTALL_DIR` | Target installation directory | `/usr/local/bin` |
| `SSHED_VERSION` | Release tag to install | `latest` |
| `SSHED_REPO` | GitHub repository (`owner/name`) | `marchrius/sshed-ts` |

### Build from Source

Requires [Bun](https://bun.sh/).

```bash
git clone https://github.com/marchrius/sshed-ts.git
cd sshed-ts
bun install
bun run build
```

The standalone binary is generated at `dist/sshed`. You can also cross-compile binaries for all supported platforms (`linux-x64`, `linux-arm64`, `darwin-x64`, `darwin-arm64`):

```bash
bun run build:all
```

## Usage

```bash
sshed help [global options] command [command options] [arguments...]
```

## Global Options

| Option | Env Var | Description | Default |
| --- | --- | --- | --- |
| `--keychain` | `SSHED_KEYCHAIN` | Path to keychain database | `~/.sshed` |
| `--config` | `SSHED_CONFIG_FILE` | Path to SSH config file | `~/.ssh/config` |
| `--bin` | `SSHED_BIN` / `SSHED_SSH_BIN` | Path to SSH binary | `ssh` |
| `--non-strict` | `SSHED_NON_STRICT` | Disable strict mode | `false` |
| `--help` | — | Show help | — |
| `--version` | — | Show version number | — |

Examples:

```bash
sshed --config ~/.ssh/work_config --keychain ~/.sshed-work list
SSHED_CONFIG_FILE=~/.ssh/work_config SSHED_KEYCHAIN=~/.sshed-work sshed to prod
sshed --bin /usr/local/bin/ssh to prod
```

## Interactive Lists & Host Preview

Whenever `[key]` is omitted in `show`, `remove`, `to`, `tunnel`, or `at`, `sshed` opens an interactive filterable list:

| Key | Action |
| --- | --- |
| Type any text | Filter hosts in real time |
| `↑` / `↓` | Move selection up / down |
| `PgUp` / `PgDn` | Scroll by page (16 items) |
| `Space` | Toggle host selection (multi-select in `at`) |
| `→` | Toggle fixed-height host info panel at the bottom |
| `Tab` | Toggle full-page view with all host details |
| `←` | Close host info view and return to list |
| `Enter` | Confirm selection |
| `Esc` | Close info view (if open), or exit cleanly |

## Commands

### `list`

Lists all configured host aliases (excluding wildcard patterns such as `*`, `!`, `?`).

```bash
sshed list
```

### `show`

Displays details for a host (`Hostname`, `Port`, `User`, `IdentityFile`, `LocalForward`, `RemoteForward`, `DynamicForward`, all extra SSH options, and `Source` if defined outside the main config file).

```bash
sshed show          # Choose host interactively
sshed show prod     # Show details for "prod"
```

### `add`

Interactively adds a new host or edits an existing one:
- Prompts for `Alias`, `Hostname`, `Port`, `User`, and optional `Password` (stored in keychain).
- `IdentityFile`: choose an existing key path discovered in your SSH config, enter a custom path, paste private key content via editor (stored in keychain), or leave empty.
- Optionally add extra SSH options (e.g. `ForwardAgent`, `IdentitiesOnly`, `ProxyJump`) and tunnel forwards (`LocalForward`, `RemoteForward`, `DynamicForward`).
- When multiple config files or `.d` directories exist, lets you choose which file to write to (or create a new `<alias>.conf` file inside `config.d/` or `ssh.d/`).

```bash
sshed add           # Add a new host interactively
sshed add prod      # Edit existing host "prod" (or create with alias "prod")
```

### `remove`

Removes a host from the exact SSH config file where it is defined.

```bash
sshed remove        # Choose host interactively
sshed remove prod   # Remove "prod"
```

### `to`

Connects interactively to a host using `ssh` (automatically using `sshpass` if a password is stored in the keychain, or a temporary `0600` key file if private key contents were stored in the keychain).

```bash
sshed to [key] [-v|--verbose]
```

| Option | Description |
| --- | --- |
| `-v`, `--verbose` | Print executed command and pass `-v` to `ssh` |

Examples:

```bash
sshed to            # Choose host interactively
sshed to prod       # Connect to "prod"
sshed to prod -v    # Connect with verbose SSH debug output
```

### `at`

Executes a command on one or multiple hosts in parallel.

```bash
sshed at [key] [cmd] [-s|--stream] [-l|--live] [-t|--tmux]
```

| Option | Description |
| --- | --- |
| `-s`, `--stream` | Stream `stdout`/`stderr` in real time prefixed with `[host]` |
| `-l`, `--live` | Show a live multi-panel ANSI dashboard in the terminal |
| `-t`, `--tmux` | Open tiled `tmux` panes for each host (with mouse support enabled) |

Without `-s`, `-l`, or `-t`, output is buffered per host and printed cleanly once each command finishes.

Examples:

```bash
sshed at                        # Interactive multi-select + command prompt
sshed at prod "uptime"          # Run on a single host
sshed at -s                     # Stream real-time prefixed output
sshed at -s prod "tail -n 20 /var/log/syslog"
sshed at -l                     # Live ANSI multi-panel dashboard
sshed at -t                     # Open tiled tmux panes
```

### `tunnel`

Opens an SSH tunnel (`-N` with `ExitOnForwardFailure=yes` and `ServerAliveInterval=30`) in foreground or background.

```bash
sshed tunnel [key] [-L <spec>] [-R <spec>] [-D <spec>] [-b|--background] [-v|--verbose]
sshed tunnel list
sshed tunnel stop [target]
```

| Subcommand / Option | Description |
| --- | --- |
| `-L`, `--local <spec>` | Local forward (`[bind:]localPort:remoteHost:remotePort`, repeatable) |
| `-R`, `--remote <spec>` | Remote forward (`[bind:]remotePort:localHost:localPort`, repeatable) |
| `-D`, `--dynamic <spec>` | Dynamic SOCKS5 proxy (`[bind:]localPort`, repeatable) |
| `-b`, `--background` | Run tunnel in background (tracked in `~/.sshed-tunnels.json`) |
| `-v`, `--verbose` | Verbose `ssh` output |
| `tunnel list` | List active background tunnels (PID, host, forwards, start time) |
| `tunnel stop [target]` | Stop a background tunnel by PID, host alias, `all`, or interactive prompt |

If `-L`, `-R`, and `-D` are omitted, `sshed tunnel` lets you use forwards saved in the host's SSH config or configure one interactively.

Examples:

```bash
sshed tunnel                                          # Interactive host & forward prompt
sshed tunnel prod -L 5432:127.0.0.1:5432              # Local forward (foreground)
sshed tunnel prod -L 5432:127.0.0.1:5432 -v           # Local forward with verbose output
sshed tunnel prod -R 9000:127.0.0.1:3000              # Remote forward (foreground)
sshed tunnel prod -L 8080:127.0.0.1:80 -L 6379:127.0.0.1:6379 -b   # Multiple forwards in background
sshed tunnel prod -D 1080 -b                          # SOCKS5 proxy in background
sshed tunnel list                                     # List active background tunnels
sshed tunnel stop prod                                # Stop tunnel(s) for "prod"
sshed tunnel stop 12345                               # Stop tunnel by PID
sshed tunnel stop all                                 # Stop all background tunnels
```

### `encrypt`

Encrypts the keychain database with a password (or re-encrypts it with a new password).

```bash
sshed encrypt
```

### `config`

Displays or edits the SSH config. When multiple files are loaded (`Include` / `config.d/` / `ssh.d/`), `config edit` lets you choose which file to edit.

```bash
sshed config
sshed config edit
```

### `completion`

Generates the shell completion script for Bash or Zsh (supports dynamic host alias completion for `show`, `add`, `remove`, `to`, `at`, and `tunnel`).

```bash
sshed completion
```

## Multi-file SSH Config (`Include`, `config.d/`, `ssh.d/`)

`sshed` discovers hosts across:
1. The main SSH config file (`--config`, default `~/.ssh/config`)
2. Any files matched by `Include` directives inside the main config (supporting `~/` and globs)
3. Any files inside `config.d/` and `ssh.d/` next to the main config file

When the same alias appears in multiple files, the first match wins (matching OpenSSH behavior). Edits and removals are written back to the exact file where the host is defined.

## Keychain & Encryption

- Credentials (optional passwords and pasted private key contents) are stored in a local SQLite database (`bun:sqlite`) at `~/.sshed` with `0600` permissions.
- On first run, `sshed` asks whether you want to protect the keychain with a password.
- You can encrypt an existing keychain at any time with `sshed encrypt` (uses `aes-256-ctr` with keys derived via `scryptSync`).

## Development

```bash
bun run start -- --help   # Run CLI from TypeScript source
bun run typecheck         # Run TypeScript type checking (tsc --noEmit)
bun run build             # Build standalone binary in dist/sshed
bun run build:all         # Cross-compile linux/darwin x64/arm64 binaries
```

## License

MIT
