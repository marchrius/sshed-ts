#!/usr/bin/env bash
set -euo pipefail

REPO="${SSHED_REPO:-marchrius/sshed-ts}"
VERSION="${SSHED_VERSION:-latest}"
INSTALL_DIR="${SSHED_INSTALL_DIR:-/usr/local/bin}"
BIN_NAME="sshed"

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"

case "$OS" in
  linux) OS="linux" ;;
  darwin) OS="darwin" ;;
  *)
    echo "Unsupported OS: $OS" >&2
    exit 1
    ;;
esac

case "$ARCH" in
  x86_64|amd64) ARCH="x64" ;;
  aarch64|arm64) ARCH="arm64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

ASSET="sshed-${OS}-${ARCH}"
if [ "$VERSION" = "latest" ]; then
  URL="https://github.com/${REPO}/releases/latest/download/${ASSET}"
else
  URL="https://github.com/${REPO}/releases/download/${VERSION}/${ASSET}"
fi

TMP_FILE="$(mktemp)"
trap 'rm -f "$TMP_FILE"' EXIT

echo "Downloading ${URL}..."
curl -fsSL "$URL" -o "$TMP_FILE"
chmod +x "$TMP_FILE"

if [ -w "$INSTALL_DIR" ]; then
  mv "$TMP_FILE" "${INSTALL_DIR}/${BIN_NAME}"
else
  echo "Installing to ${INSTALL_DIR} (requires sudo)..."
  sudo install -m 755 "$TMP_FILE" "${INSTALL_DIR}/${BIN_NAME}"
fi

echo "Installed ${BIN_NAME} to ${INSTALL_DIR}/${BIN_NAME}"

install_file() {
  local src="$1"
  local dest="$2"
  local dir
  dir="$(dirname "$dest")"
  if [ -w "$dir" ] 2>/dev/null || { [ ! -d "$dir" ] && [ -w "$(dirname "$dir")" ] 2>/dev/null; }; then
    mkdir -p "$dir"
    install -m 644 "$src" "$dest"
  else
    sudo mkdir -p "$dir"
    sudo install -m 644 "$src" "$dest"
  fi
}

# Install Zsh completion if zsh is available
if command -v zsh >/dev/null 2>&1; then
  ZSH_COMP_TMP="$(mktemp)"
  if SHELL="$(command -v zsh)" "${INSTALL_DIR}/${BIN_NAME}" completion > "$ZSH_COMP_TMP" 2>/dev/null; then
    ZSH_SITE_DIR="/usr/local/share/zsh/site-functions"
    install_file "$ZSH_COMP_TMP" "${ZSH_SITE_DIR}/_${BIN_NAME}"
    echo "Installed Zsh completion to ${ZSH_SITE_DIR}/_${BIN_NAME}"
  fi
  rm -f "$ZSH_COMP_TMP"
fi

# Install Bash completion if bash-completion directory exists or bash is active
if command -v bash >/dev/null 2>&1; then
  BASH_COMP_DIR=""
  if [ -d "/usr/share/bash-completion/completions" ]; then
    BASH_COMP_DIR="/usr/share/bash-completion/completions"
  elif [ -d "/etc/bash_completion.d" ]; then
    BASH_COMP_DIR="/etc/bash_completion.d"
  elif [ -d "/usr/local/etc/bash_completion.d" ]; then
    BASH_COMP_DIR="/usr/local/etc/bash_completion.d"
  fi

  if [ -n "$BASH_COMP_DIR" ]; then
    BASH_COMP_TMP="$(mktemp)"
    if SHELL="$(command -v bash)" "${INSTALL_DIR}/${BIN_NAME}" completion > "$BASH_COMP_TMP" 2>/dev/null; then
      install_file "$BASH_COMP_TMP" "${BASH_COMP_DIR}/${BIN_NAME}"
      echo "Installed Bash completion to ${BASH_COMP_DIR}/${BIN_NAME}"
    fi
    rm -f "$BASH_COMP_TMP"
  fi
fi
