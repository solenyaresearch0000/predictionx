# FusionX Deployment Security Guide

Operational security playbook for code delivery and contract deployment.

---

## Table of Contents

1. [Deployment Model](#deployment-model)
2. [GPG Setup (Fedora 42)](#gpg-setup-fedora-42)
3. [SSH Keys via TPM](#ssh-keys-via-tpm)
4. [Air-Gapped Code Transfer](#air-gapped-code-transfer)
5. [Push VM Firewall](#push-vm-firewall)
6. [Smart Contract Deployment](#smart-contract-deployment)
7. [Post-Deployment Verification](#post-deployment-verification)
8. [Mainnet Upgrade Path (Multi-Sig)](#mainnet-upgrade-path-multi-sig)

---

## Deployment Model

Two separate paths, same codebase:

| Environment | Script | Signer | Ownership |
|-------------|--------|--------|-----------|
| **Testnet** (current) | `DeployBscTestnet.s.sol` | Single EOA via `PRIVATE_KEY` env var | Deployer EOA |
| **Mainnet** (future) | `DeploySafe.s.sol` | Hardware wallet (`--ledger`) | 3-of-4 Safe multi-sig |

The testnet script is for fast iteration. The mainnet script is ready but dormant until you set up your Safe and hardware wallets.

---

## GPG Setup (Fedora 42)

GPG is used to sign git bundles so the push VM can verify the code came from you.

### 1. Install and configure

```bash
# Fedora 42 has gnupg2 by default, verify:
gpg --version

# If missing:
sudo dnf install gnupg2
```

### 2. Generate a key

```bash
# Use Ed25519 — fastest, smallest, no known weaknesses
gpg --full-generate-key
```

When prompted:
- Key type: **(9) ECC (sign and encrypt)** then **Curve 25519**
- Expiration: **2y** (you can extend later; forces periodic review)
- Real name: your name
- Email: the email you use for GitLab
- Passphrase: **strong, unique passphrase** — you'll type this when signing bundles

### 3. Verify and export

```bash
# List your keys
gpg --list-keys --keyid-format long

# Export your PUBLIC key (you'll import this on the push VM)
gpg --armor --export your.email@example.com > ~/fusionx-gpg-pubkey.asc
```

### 4. Import on the push VM

Transfer `fusionx-gpg-pubkey.asc` to the push VM (via USB alongside bundles, or once during initial setup):

```bash
# On the push VM (Fedora 42):
gpg --import fusionx-gpg-pubkey.asc

# Mark it as trusted (otherwise gpg --verify warns about unknown trust)
gpg --edit-key your.email@example.com
# At the gpg> prompt, type: trust
# Select: 5 (ultimate trust)
# Type: quit
```

### 5. Configure git to sign commits (optional but recommended)

```bash
# On your dev VM:
git config --global user.signingkey $(gpg --list-keys --keyid-format long | grep -A1 pub | tail -1 | awk '{print $1}')
git config --global commit.gpgsign true
```

### 6. Hardening

```bash
# Lock down GPG home directory permissions
chmod 700 ~/.gnupg
chmod 600 ~/.gnupg/*

# Use a strong pinentry (GUI prompt, not terminal echo)
echo "pinentry-program /usr/bin/pinentry-gnome3" >> ~/.gnupg/gpg-agent.conf
gpgconf --kill gpg-agent  # restart agent to pick up change
```

---

## SSH Keys via TPM

Your friend's guide is solid. The only Fedora-specific adjustment:

```bash
# Fedora 42 packages:
sudo dnf install tpm2-tools tpm2-pkcs11 tpm2-pkcs11-tools

# The PKCS#11 library path on Fedora is:
/usr/lib64/libtpm2_pkcs11.so
# (NOT /usr/lib/x86_64-linux-gnu/ — that's Debian/Ubuntu)
```

Update the SSH config accordingly:

```
Host gitlab.com
    PKCS11Provider /usr/lib64/libtpm2_pkcs11.so
    IdentitiesOnly yes
    AddKeysToAgent no
    ForwardAgent no
```

Everything else in your friend's guide (tpm2_ptool init, addtoken, addkey, ssh-keygen -D) works the same on Fedora.

---

## Air-Gapped Code Transfer

### On the dev VM (this machine):

```bash
# Create bundle of all branches
cd /home/user/Desktop/claude/FusionX
git bundle create /tmp/fusionx.bundle --all

# Checksum
sha256sum /tmp/fusionx.bundle > /tmp/fusionx.bundle.sha256

# Sign the checksum with your GPG key
gpg --armor --detach-sign /tmp/fusionx.bundle.sha256

# Copy all 3 files to USB:
#   fusionx.bundle
#   fusionx.bundle.sha256
#   fusionx.bundle.sha256.asc
```

### On the push VM (Fedora 42):

```bash
# Mount USB read-only
sudo mount -o ro /dev/sdX1 /mnt/usb

# Verify GPG signature on checksum
gpg --verify /mnt/usb/fusionx.bundle.sha256.asc /mnt/usb/fusionx.bundle.sha256

# Verify checksum matches bundle
cd /mnt/usb && sha256sum -c fusionx.bundle.sha256

# Verify git bundle integrity
git bundle verify /mnt/usb/fusionx.bundle

# Pull into local repo
cd ~/fusionx-push-repo
git pull /mnt/usb/fusionx.bundle main

# Push to GitLab (SSH via TPM key — requires your PIN)
git push origin main

# Unmount and wipe USB
cd ~
sudo umount /mnt/usb
sudo shred -vfz -n 3 /dev/sdX  # entire device, not partition
```

---

## Push VM Firewall

Since you're on Qubes OS with a Fedora 42 AppVM, you have two options. The simplest is `firewalld` which Fedora ships by default.

### Option A: firewalld (simplest on Fedora)

```bash
# Check status
sudo systemctl status firewalld

# Start if not running
sudo systemctl enable --now firewalld

# Drop ALL outbound by default — we'll whitelist only GitLab
sudo firewall-cmd --set-default-zone=drop

# Resolve GitLab IPs (do this once, from a trusted network)
dig +short gitlab.com A
# As of 2026: 172.65.251.78 (Cloudflare — may change)
# Also check: dig +short gitlab.com AAAA

# Allow outbound to GitLab only (SSH + HTTPS)
sudo firewall-cmd --permanent --zone=drop --add-rich-rule='rule family="ipv4" destination address="172.65.251.78/32" port port="22" protocol="tcp" accept'
sudo firewall-cmd --permanent --zone=drop --add-rich-rule='rule family="ipv4" destination address="172.65.251.78/32" port port="443" protocol="tcp" accept'

# Allow DNS (needed to resolve gitlab.com for SSH)
sudo firewall-cmd --permanent --zone=drop --add-rich-rule='rule family="ipv4" port port="53" protocol="udp" accept'
sudo firewall-cmd --permanent --zone=drop --add-rich-rule='rule family="ipv4" port port="53" protocol="tcp" accept'

# Reload
sudo firewall-cmd --reload

# Verify
sudo firewall-cmd --zone=drop --list-all
```

### Option B: Qubes firewall (even better)

Since you're on Qubes, the **best** approach is to set the firewall at the Qubes level, not inside the VM. This is enforced by the hypervisor and can't be bypassed even if the VM is compromised:

1. Open **Qubes Manager** (or `qvm-firewall`)
2. Select your push VM AppVM
3. Set firewall rules:

```bash
# CLI equivalent:
qvm-firewall <push-vm-name> reset
qvm-firewall <push-vm-name> del --rule-no 0  # remove default allow
qvm-firewall <push-vm-name> add accept dsthost=gitlab.com dstports=22 proto=tcp
qvm-firewall <push-vm-name> add accept dsthost=gitlab.com dstports=443 proto=tcp
qvm-firewall <push-vm-name> add drop  # default deny everything else
```

**Option B is strictly superior** — the firewall is enforced by dom0/sys-firewall, outside the VM's trust boundary. Even if someone gets root in the push VM, they cannot change these rules.

### Recommendation

Use **both**. Qubes firewall as the primary enforcement, firewalld inside the VM as defense-in-depth. Belt and suspenders.

---

## Smart Contract Deployment

### Current Setup (Testnet)

Your existing `DeployBscTestnet.s.sol` works fine for testnet. One improvement — **stop putting the private key in env vars where it could leak to process lists or shell history**.

Better approach using Foundry's built-in keystore:

```bash
# Import your testnet deployer key into Foundry's encrypted keystore (one-time)
cast wallet import fusionx-testnet --interactive
# Paste private key when prompted, set an encryption password

# Deploy using the keystore (password prompted, key never in env/history)
forge script script/DeployBscTestnet.s.sol:DeployBscTestnet \
    --rpc-url bsc_testnet \
    --account fusionx-testnet \
    --broadcast -vvvv

# Your key is stored encrypted at:
#   ~/.foundry/keystores/fusionx-testnet
```

This is **significantly safer** than `PRIVATE_KEY=0x... forge script`:
- Key is AES-encrypted at rest
- Never appears in `ps aux`, `/proc/*/environ`, or `.bash_history`
- Foundry prompts for the decryption password each time

Update `DeployBscTestnet.s.sol` to support keystore by changing the broadcast call:

The script already works with `--account` — Foundry's `vm.startBroadcast()` without arguments uses whatever signer the CLI provides (keystore, ledger, or env var). You just need to remove the explicit `vm.envUint("PRIVATE_KEY")` and `vm.startBroadcast(deployerPrivateKey)` line.

For a quick fix without modifying the existing script, you can also just use:

```bash
# The --account flag overrides the script's vm.envUint if you use vm.startBroadcast() without args
# But since the current script explicitly reads PRIVATE_KEY, the cleanest path is:
PRIVATE_KEY=$(cast wallet decrypt fusionx-testnet --password) forge script ...
```

Or just use the keystore-aware version of the script:

```bash
forge script script/DeployBscTestnet.s.sol:DeployBscTestnet \
    --rpc-url bsc_testnet \
    --account fusionx-testnet \
    --sender <your-deployer-address> \
    --broadcast -vvvv
```

### Mainnet (Future — When Ready)

`DeploySafe.s.sol` is already in `script/`. When you're ready:

1. Deploy a Safe 3-of-4 on BSC mainnet via [app.safe.global](https://app.safe.global)
2. Run the deployment with hardware wallet:

```bash
SAFE_ADDRESS=0x<your-safe> forge script script/DeploySafe.s.sol:DeploySafe \
    --rpc-url bsc_mainnet \
    --broadcast \
    --ledger \
    --sender <hw-wallet-address> \
    -vvvv
```

3. Verify: `./script/verify.sh <proxy> <impl> <registry> bsc_mainnet`

The deployer EOA broadcasts the creation transactions, but ownership is immediately transferred to the Safe. After deployment, the deployer EOA has zero privileges.

---

## Post-Deployment Verification

### verify.sh

Located at `contracts/script/verify.sh`. Compares on-chain bytecode against local compilation and optionally submits to BscScan for source verification.

```bash
cd /home/user/Desktop/claude/FusionX/contracts

# Verify current testnet deployment:
./script/verify.sh \
    0x24053386eae5546dd5b23a66debdf5b433c5c107 \
    0x6184c192d10c407357a7bb83729fadbb014a59a9 \
    0x8ccc68f73c78a3b65662a1905139c6b4f1e3c582 \
    bsc_testnet

# With block explorer verification:
BSCSCAN_API_KEY=<key> ./script/verify.sh ...
```

### CREATE2 Deterministic Addresses (Optional)

For mainnet, you can pre-compute deployment addresses so signers can verify the expected address before signing:

```bash
# Compute init-code hash for the factory
INIT_HASH=$(forge inspect ChallengerFactoryV2 bytecode | cast keccak)
echo "Factory init-code hash: $INIT_HASH"

# If using CREATE2 via a deterministic deployer (e.g., 0x4e59b44847b379578588920cA78FbF26c0B4956C):
cast create2 --starts-with 0x00 --init-code-hash $INIT_HASH
```

This is optional for testnet but recommended for mainnet so all 3 signers can independently confirm the expected contract address.

---

## Mainnet Upgrade Path (Multi-Sig)

When you're ready to go from testnet to mainnet:

### Prerequisites
- [ ] Deploy Safe 3-of-4 on BSC mainnet (app.safe.global)
- [ ] Signer 1: Hardware wallet A (Ledger)
- [ ] Signer 2: Hardware wallet B (Trezor — different vendor)
- [ ] Signer 3: Trusted team member's hardware wallet
- [ ] Signer 4: Cold storage (disaster recovery only)
- [ ] Fund deployer EOA with BNB for gas

### Deployment Workflow

```
1. forge script DeploySafe.s.sol --dry-run     → generates raw transactions
2. ./script/propose-to-safe.sh 56              → formats for Safe Transaction Builder
3. Import safe-batch.json into Safe UI         → 3/4 signers review and sign
4. Execute batch transaction                   → contracts deployed, ownership = Safe
5. ./script/verify.sh                          → bytecode verification
6. Deployer EOA has no remaining privileges    → can be drained of remaining BNB
```

### Post-Deployment Admin Actions (via Safe)

After mainnet deployment, ALL admin actions go through the Safe:
- `setAllowedToken()` — whitelist trading tokens
- `setPlatformFee()` — adjust fees
- `upgradeToAndCall()` — UUPS proxy upgrades
- `upgradeBeacon()` — market implementation upgrades
- `transferOwnership()` — ownership changes

Each requires 3 of 4 hardware wallet signatures.

---

## Security Checklist

### Before Every Deployment
- [ ] All tests pass: `forge test -vv`
- [ ] Security audit findings addressed (see `contracts/SECURITY_AUDIT.md`)
- [ ] Private key not in shell history or env files
- [ ] Using Foundry keystore (`--account`) or hardware wallet (`--ledger`)
- [ ] RPC endpoint is correct chain

### Before Mainnet
- [ ] Fresh compilation from audited commit hash
- [ ] CREATE2 addresses pre-computed and shared with all signers
- [ ] Safe deployed and tested with a dummy transaction
- [ ] Bytecode verification passes
- [ ] Emergency pause mechanism tested (if applicable)
- [ ] Deployer EOA drained after ownership transfer
