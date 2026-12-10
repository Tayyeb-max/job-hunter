#!/usr/bin/env bash
# Install / update Job Hunter on goju (no sudo). Run from the laptop (git-bash).
# Waits for ssh, ships node + app (+ seed data on first install), starts it, verifies.
set -u
S=C:/Users/tayye/AppData/Local/hermes/cache/scratch
SSH=/c/Windows/System32/OpenSSH/ssh.exe
SCP=/c/Windows/System32/OpenSSH/scp.exe
H=goju@192.168.1.9
LOG=$S/jh_deploy.log
exec > >(tee -a "$LOG") 2>&1

echo "[$(date +%T)] waiting for goju ssh..."
until $SSH -o BatchMode=yes -o ConnectTimeout=8 $H true 2>/dev/null; do sleep 20; done
echo "[$(date +%T)] goju is up"

NODEVER=$(cat $S/nodever.txt)
$SSH $H 'mkdir -p ~/jh/data ~/jh/logs ~/jh/dl' || exit 1
$SCP -q $S/jh-app.tgz $S/node.tar.xz $H:jh/dl/ || exit 1
FIRST=$($SSH $H 'test -f ~/jh/data/store.json && echo no || echo yes')
if [ "$FIRST" = yes ]; then $SCP -q $S/jh-seed.tgz $H:jh/dl/ || exit 1; fi

# env file is created once, with the secrets generated on the laptop
$SSH $H 'test -f ~/jh/env' || {
  { cat $S/jh_secrets.txt
    echo "COOKIE_SECURE=1"; echo "DATA_DIR=/home/goju/jh/data"; echo "PORT=3300"
    echo "HOSTNAME=127.0.0.1"; echo "NODE_ENV=production"; echo "NEXT_TELEMETRY_DISABLED=1"; } \
  | $SSH $H 'umask 077; cat > ~/jh/env'
}

$SSH $H "bash -s" <<EOF
set -e
cd ~/jh
if [ ! -x node/bin/node ]; then
  mkdir -p node && tar -xJf dl/node.tar.xz -C node --strip-components=1
fi
pkill -f 'jh/app/server.js' 2>/dev/null || true
rm -rf app.new && mkdir app.new && tar -xzf dl/jh-app.tgz -C app.new
rm -rf app.old && { [ -d app ] && mv app app.old || true; } && mv app.new/app app && rmdir app.new
if [ "$FIRST" = yes ]; then tar -xzf dl/jh-seed.tgz -C dl && cp -r dl/jhseed/* data/ ; fi
chmod 700 data
cat > start.sh <<'EOS'
#!/usr/bin/env bash
set -a; . /home/goju/jh/env; set +a
cd /home/goju/jh/app
exec /home/goju/jh/node/bin/node server.js >> /home/goju/jh/logs/app.log 2>&1
EOS
chmod 700 start.sh
( crontab -l 2>/dev/null | grep -v 'jh/start.sh' ; echo '* * * * * flock -n ~/jh/run.lock ~/jh/start.sh' ) | crontab -
EOF

echo "[$(date +%T)] waiting for the app..."
for i in $(seq 1 24); do
  code=$($SSH $H 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3300/login')
  [ "$code" = 200 ] && break; sleep 5
done
echo "local app on goju: HTTP $code"
echo "public:"; curl -s --max-time 20 -o /dev/null -w "  https://jobs.tayyabaslam.dev/login -> %{http_code}\n" https://jobs.tayyabaslam.dev/login
$SSH $H 'tail -5 ~/jh/logs/app.log'
echo "JH_DEPLOY_DONE"
