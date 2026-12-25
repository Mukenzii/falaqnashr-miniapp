# Docker for this project runs in its own small Lima machine ("falaq"), kept
# apart from Docker Desktop and from other projects' machines. Sourced by
# docker-local.sh.
if [ -z "${DOCKER_HOST:-}${DOCKER_CONTEXT:-}" ]; then
    export DOCKER_CONFIG="$HOME/.config/falaq-docker"
    export DOCKER_HOST="unix://$HOME/.lima/falaq/sock/docker.sock"
    if [ ! -f "$DOCKER_CONFIG/config.json" ]; then
        mkdir -p "$DOCKER_CONFIG"
        echo '{"cliPluginsExtraDirs":["/opt/homebrew/lib/docker/cli-plugins"]}' >"$DOCKER_CONFIG/config.json"
    fi
    if [ ! -f "$HOME/.lima/falaq/lima.yaml" ]; then
        limactl start -y --name falaq docker/lima-falaq.yaml
    elif [ ! -S "$HOME/.lima/falaq/sock/docker.sock" ]; then
        limactl start -y falaq
    fi
    remaining=60
    until docker info >/dev/null 2>&1; do
        if [ "$remaining" -eq 0 ]; then
            echo "Docker did not start in the falaq machine." >&2
            exit 1
        fi
        remaining=$((remaining - 1))
        sleep 1
    done
fi
