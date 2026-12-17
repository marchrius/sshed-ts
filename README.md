# sshed-ts

`sshed` — SSH config editor and hosts manager, rewritten in TypeScript and compiled with Bun (inspired by [trntv/sshed](https://github.com/trntv/sshed)).

## Table of Contents

- [Installation](#installation)
  - [Quick Install (Linux / macOS)](#quick-install-linux--macos)
  - [Build from Source](#build-from-source)
- [Usage](#usage)
- [Global Options](#global-options)
- [Commands](#commands)
- [Keychain & Encryption](#keychain--encryption)
- [Shell Completion](#shell-completion)
- [Development](#development)
- [License](#license)

## Installation

### Quick Install (Linux / macOS)

```bash
curl -fsSL https://raw.githubusercontent.com/marchrius/sshed-ts/main/install.sh | bash
```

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

## Commands

| Command | Description |
| --- | --- |
| `sshed show [key]` | Shows host details (`Hostname`, `Port`, `User`, `IdentityFile`) |
| `sshed list` | Lists all configured hosts |
| `sshed add [key]` | Adds or edits a host interactively (including credentials and extra SSH options) |
| `sshed remove [key]` | Removes a host from SSH config |
| `sshed to [key] [-v\|--verbose]` | Connects to a host via `ssh` (and `sshpass` if a password is stored) |
| `sshed at [key] [cmd]` | Executes a command on one or multiple hosts in parallel |
| `sshed encrypt` | Encrypts the keychain database with a password |
| `sshed config` | Prints the current SSH config file |
| `sshed config edit` | Opens the SSH config file in your default editor |
| `sshed completion` | Generates shell completion script |

When `[key]` is omitted in `show`, `remove`, `to`, or `at`, `sshed` opens an interactive filterable list of hosts.

## Keychain & Encryption

- Credentials (optional passwords and pasted private key contents) are stored in a local SQLite database (`bun:sqlite`) at `~/.sshed` with `0600` permissions.
- On first run, `sshed` asks whether you want to protect the keychain with a password.
- You can also encrypt an existing keychain at any time with `sshed encrypt` (uses `aes-256-ctr` with keys derived via `scryptSync`).

## Shell Completion

Generate and load the completion script for bash/zsh (supports host alias completion for `show`, `add`, `remove`, `to`, and `at`):

```bash
sshed completion >> ~/.bashrc   # or ~/.zshrc
```

## Development

```bash
bun run start -- --help   # Run CLI from TypeScript source
bun run typecheck         # Run TypeScript type checking (tsc --noEmit)
bun run build             # Build standalone binary in dist/sshed
```

## License

MIT
