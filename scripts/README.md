# FusionX Deployment Scripts

Automation scripts for air-gapped code transfer and secure deployment.

## Overview

These scripts implement the security model documented in `DEPLOYMENT_SECURITY.md`:
- Air-gapped code transfer via USB
- GPG-signed git bundles
- Verification workflows
- Push to GitLab via TPM-backed SSH

---

## Scripts

### 1. `bundle-and-sign.sh` (Dev VM)

Creates a GPG-signed git bundle for air-gapped transfer.

**Usage:**
```bash
# Basic usage (bundle only)
./scripts/bundle-and-sign.sh challengermode

# With automatic USB copy
./scripts/bundle-and-sign.sh challengermode /dev/sdb1
```

**What it does:**
1. ✓ Creates git bundle from specified branch
2. ✓ Generates SHA256 checksum
3. ✓ Signs checksum with your GPG key
4. ✓ Verifies bundle integrity and signature
5. ✓ Optionally copies to USB drive
6. ✓ Prompts for cleanup

**Output files:**
- `/tmp/fusionx-<branch>.bundle` - Git repository bundle
- `/tmp/fusionx-<branch>.bundle.sha256` - SHA256 checksum
- `/tmp/fusionx-<branch>.bundle.sha256.asc` - GPG signature

---

### 2. `unpack-and-push.sh` (Push VM) - *Coming Soon*

Verifies and unpacks git bundle on push VM, then pushes to GitLab.

**Planned usage:**
```bash
# Verify and import bundle
./scripts/unpack-and-push.sh /mnt/usb/fusionx-challengermode.bundle

# Push to GitLab
./scripts/unpack-and-push.sh --push origin challengermode
```

**What it will do:**
1. ✓ Verify GPG signature
2. ✓ Verify SHA256 checksum
3. ✓ Verify git bundle integrity
4. ✓ Import bundle to local repo
5. ✓ Push to GitLab via TPM SSH
6. ✓ Optionally wipe USB

---

## Prerequisites

### Dev VM
- Git repository with commits
- GPG key configured (Ed25519 recommended)
- USB drive for transfer

### Push VM
- GPG (with your public key imported and trusted)
- Git repository (can be initialized fresh)
- SSH configured with TPM PKCS#11 (see DEPLOYMENT_SECURITY.md)
- Firewall configured (GitLab + DNS only)

---

## Quick Start

### First-time Setup (Dev VM)

```bash
# 1. Generate GPG key (if not already done)
gpg --full-generate-key
# Choose: (9) ECC sign+encrypt, Curve 25519, 2y expiry

# 2. Export public key for push VM
gpg --armor --export your.email@example.com > ~/fusionx-gpg-pubkey.asc

# 3. Copy public key to push VM (via USB or during initial setup)
```

### First-time Setup (Push VM)

```bash
# 1. Import GPG public key
gpg --import ~/fusionx-gpg-pubkey.asc

# 2. Trust the key
gpg --edit-key your.email@example.com
# At gpg> prompt: trust, then 5 (ultimate), then quit

# 3. Verify SSH to GitLab works
ssh -T git@gitlab.com
```

---

## Full Workflow Example

### On Dev VM:

```bash
# 1. Make your changes
git checkout -b feature-branch
# ... make changes ...
git add .
git commit -m "Your commit message"

# 2. Create signed bundle
./scripts/bundle-and-sign.sh feature-branch /dev/sdb1

# 3. Safely remove USB
```

### On Push VM:

```bash
# 1. Insert USB (will be mounted read-only)
./scripts/unpack-and-push.sh /dev/sdb1 feature-branch

# 2. Script handles:
#    - Mounting USB read-only
#    - GPG verification
#    - Checksum verification
#    - Bundle verification
#    - Import to local repo
#    - Push to GitLab
#    - Optional USB wipe

# 3. Done! ✓
```

---

## Security Notes

### Why This Approach?

1. **Air-gapped transfer** - Code never touches network until verified on push VM
2. **GPG signing** - Ensures code authenticity (only you can sign with your key)
3. **Checksum verification** - Detects corruption or tampering
4. **Bundle verification** - Git ensures repository integrity
5. **Read-only USB mount** - Prevents malware from writing to USB
6. **TPM SSH** - Hardware-backed authentication, key can't be extracted
7. **Firewall** - Push VM can only talk to GitLab (no data exfiltration)

### Attack Scenarios Mitigated

| Attack | Mitigation |
|--------|-----------|
| Compromised dev VM injects malware | Push VM verifies GPG signature (attacker doesn't have your key) |
| USB gets infected | Mounted read-only on push VM |
| Man-in-the-middle on network | Code verified before touching network |
| Push VM compromised | Firewall blocks all non-GitLab traffic, TPM key can't be extracted |
| Insider threat | Multi-sig required for mainnet (3 of 4 keys) |

---

## Troubleshooting

### GPG "No public key" error on push VM
```bash
# Import and trust the public key
gpg --import ~/fusionx-gpg-pubkey.asc
gpg --edit-key your.email@example.com
# Type: trust, 5, quit
```

### "USB device not found"
```bash
# List available devices
lsblk

# Use correct device (usually /dev/sdb1 or /dev/sdc1)
./scripts/bundle-and-sign.sh branch-name /dev/sdb1
```

### SSH to GitLab fails
```bash
# Test SSH connection
ssh -T git@gitlab.com
# You should be prompted for TPM PIN

# If fails, check SSH config
cat ~/.ssh/config
# Should have PKCS11Provider pointing to /usr/lib64/libtpm2_pkcs11.so
```

---

## Development

### Testing Scripts Locally (without USB)

```bash
# Test bundle creation without USB
./scripts/bundle-and-sign.sh test-branch

# Manually verify files
ls -lh /tmp/fusionx-test-branch.*
git bundle verify /tmp/fusionx-test-branch.bundle
gpg --verify /tmp/fusionx-test-branch.bundle.sha256.asc
```

### Adding New Scripts

Follow the pattern:
1. Add script to `scripts/` directory
2. Make executable: `chmod +x scripts/your-script.sh`
3. Document in this README
4. Add usage examples
5. Test thoroughly before committing

---

## Related Documentation

- [`DEPLOYMENT_SECURITY.md`](../DEPLOYMENT_SECURITY.md) - Complete security playbook
- [`ROADMAP-2026.md`](../ROADMAP-2026.md) - Product roadmap and phases
- [`contracts/script/verify.sh`](../contracts/script/verify.sh) - Contract bytecode verification

---

## Support

For issues or questions:
1. Check [`DEPLOYMENT_SECURITY.md`](../DEPLOYMENT_SECURITY.md) for detailed procedures
2. Review troubleshooting section above
3. Test with `--dry-run` flags where available
