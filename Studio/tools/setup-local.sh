#!/bin/sh
# Creates Studio's state/local.json on Linux or macOS. It never overwrites an existing file and
# never prints the password or the key. Same result as tools/setup-local.ps1 on Windows.
# Usage: sh tools/setup-local.sh [--admin-user NAME] [--server-name NAME] [--openmu-port PORT]
set -eu

admin_user=''
server_name='OpenMU'
openmu_port='8090'
while [ $# -gt 0 ]; do
    case "$1" in
        --admin-user) admin_user="${2-}"; shift 2 ;;
        --server-name) server_name="${2-}"; shift 2 ;;
        --openmu-port) openmu_port="${2-}"; shift 2 ;;
        *) echo "Unknown option: $1" >&2; exit 2 ;;
    esac
done

studio="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
state="$studio/state"
target="$state/local.json"
if [ -e "$target" ]; then echo 'state/local.json already exists. Nothing was changed.' >&2; exit 1; fi
# 1 to 65535, digits only, no leading zero (JSON numbers cannot have one).
case "$openmu_port" in ''|0*|*[!0-9]*|??????*) echo 'The OpenMU port is not valid.' >&2; exit 1 ;; esac
if [ "$openmu_port" -gt 65535 ]; then echo 'The OpenMU port is not valid.' >&2; exit 1; fi

read_secret() {
    printf '%s: ' "$1" >&2
    if [ -t 0 ]; then
        old=$(stty -g); trap 'stty "$old"' EXIT; trap 'stty "$old"; printf "\n" >&2; exit 130' INT TERM; stty -echo
        IFS= read -r value || value=''
        stty "$old"; trap - EXIT INT TERM; printf '\n' >&2
    else
        IFS= read -r value || value=''
    fi
}

if [ -z "$admin_user" ]; then
    printf 'OpenMU Administrator user (also signs in to Studio): ' >&2
    IFS= read -r admin_user || admin_user=''
fi
read_secret 'Password of that user'; password="$value"
read_secret 'OpenMU Operator API key (MCP)'; key="$value"
value=''
if [ -z "$admin_user" ] || [ -z "$password" ] || [ -z "$key" ]; then echo 'Missing data. Nothing was changed.' >&2; exit 1; fi

# JSON string: escape backslash and double quote; refuse control characters instead of guessing.
json() {
    case "$1" in *[[:cntrl:]]*) echo 'A value contains control characters. Nothing was changed.' >&2; exit 1 ;; esac
    printf '"%s"' "$(printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g')"
}
user_json=$(json "$admin_user"); name_json=$(json "$server_name"); password_json=$(json "$password"); key_json=$(json "$key")
password=''; key=''

mkdir -p "$state" "$studio/logs"
umask 077
temp="$target.tmp.$$"
trap 'rm -f "$temp"' EXIT
{
    printf '{\n'
    printf '  "ServerName": %s,\n' "$name_json"
    printf '  "AdminUser": %s,\n' "$user_json"
    printf '  "AdminPassword": %s,\n' "$password_json"
    printf '  "ConsoleApiKey": %s,\n' "$key_json"
    printf '  "ServicePorts": { "game": %s }\n' "$openmu_port"
    printf '}\n'
} > "$temp"
# ln refuses an existing target, so a local.json created meanwhile is never replaced.
if ! ln "$temp" "$target" 2>/dev/null; then echo 'state/local.json already exists. Nothing was changed.' >&2; exit 1; fi
rm -f "$temp"; trap - EXIT
echo "Done: state/local.json created (readable only by you). OpenMU on 127.0.0.1:$openmu_port. Start Studio with: bun run console/server.ts"
