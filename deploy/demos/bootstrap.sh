#!/usr/bin/env bash
#
# One-time setup of a fresh Lightsail instance (Ubuntu 24.04 LTS) for the two
# portfolio demo APIs. Paste it as the instance's launch script when creating
# it, or run it as root afterwards; running it again changes nothing that is
# already in place, and never touches a filled-in .env.
#
#   curl -fsSL https://raw.githubusercontent.com/EduardoHAnacleto/PortfolioHub/main/deploy/demos/bootstrap.sh | sudo bash
#
# What it does, and nothing else:
#   - Docker Engine and the compose plugin, from Docker's own repository
#   - a swap file, so a memory spike slows the host down instead of killing an API
#   - unattended security updates, rebooting at REBOOT_TIME when a kernel needs it
#   - SSH by key only
#   - /opt/portfolio-demos with the compose file and a .env to fill in
#
# It does not start the demos: that waits for .env. deploy/README.md has the
# whole sequence.
set -euo pipefail

RAW=${RAW:-https://raw.githubusercontent.com/EduardoHAnacleto/PortfolioHub/main/deploy/demos}
SWAP_SIZE=${SWAP_SIZE:-2G}
# UTC. 15:00 UTC is 03:00 in Auckland (04:00 in summer): the quietest hour for
# the recruiters the demos are shown to.
REBOOT_TIME=${REBOOT_TIME:-15:00}
OWNER=${OWNER:-ubuntu}

ROOT=/opt/portfolio-demos

say() { printf '\n==> %s\n' "$*"; }

[[ $EUID -eq 0 ]] || { echo "error: run as root (sudo)" >&2; exit 1; }
# shellcheck source=/dev/null
. /etc/os-release
[[ $ID == ubuntu ]] || echo "warning: written for Ubuntu 24.04; this is $PRETTY_NAME" >&2
id "$OWNER" >/dev/null 2>&1 || { echo "error: no user '$OWNER' (set OWNER=...)" >&2; exit 1; }

export DEBIAN_FRONTEND=noninteractive

say "packages"
apt-get update -q
apt-get install -y -q ca-certificates curl unattended-upgrades

say "Docker Engine, from download.docker.com"
# Ubuntu's own docker.io lags behind and ships no compose plugin.
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

# live-restore keeps the containers running while the daemon itself restarts:
# an upgrade of docker-ce would otherwise take the demos down with it.
if [[ ! -f /etc/docker/daemon.json ]]; then
  cat >/etc/docker/daemon.json <<'JSON'
{
  "live-restore": true,
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
fi
systemctl enable docker >/dev/null
systemctl restart docker
# The instance's own user runs compose without sudo. The docker group is root
# in all but name; on Lightsail this user already has passwordless sudo.
usermod -aG docker "$OWNER"

say "swap ($SWAP_SIZE)"
# Lightsail instances come without any. On 1 GB shared by two .NET APIs, a
# spike with no swap ends with the kernel killing the largest process.
if ! swapon --show=NAME --noheadings | grep -qx /swapfile; then
  [[ -f /swapfile ]] || fallocate -l "$SWAP_SIZE" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
echo 'vm.swappiness = 10' >/etc/sysctl.d/90-portfolio-demos.conf
sysctl --quiet --load /etc/sysctl.d/90-portfolio-demos.conf

say "unattended security updates, rebooting at $REBOOT_TIME UTC when needed"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF
# A kernel fix only applies after a reboot. The containers come back on their
# own (restart: unless-stopped), and the demos reseed on start.
cat >/etc/apt/apt.conf.d/52portfolio-demos-reboot <<CONF
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "$REBOOT_TIME";
CONF

say "SSH: keys only"
cat >/etc/ssh/sshd_config.d/60-portfolio-demos.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
CONF
sshd -t
systemctl reload ssh

say "$ROOT"
install -d -m 0750 -o "$OWNER" -g "$OWNER" "$ROOT"
# The compose file always follows the repository; .env is yours and is only
# created when missing.
curl -fsSL "$RAW/docker-compose.yml" -o "$ROOT/docker-compose.yml"
curl -fsSL "$RAW/.env.example" -o "$ROOT/.env.example"
if [[ ! -f $ROOT/.env ]]; then
  install -m 0600 -o "$OWNER" -g "$OWNER" "$ROOT/.env.example" "$ROOT/.env"
fi
chown "$OWNER:$OWNER" "$ROOT/docker-compose.yml" "$ROOT/.env.example"

say "done"
echo "Next: fill in $ROOT/.env, then: cd $ROOT && docker compose pull && docker compose up -d"
