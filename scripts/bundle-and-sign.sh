#!/bin/bash
# FusionX Git Bundle & GPG Signing Automation
# Usage: ./scripts/bundle-and-sign.sh <branch-name> [usb-device]
#
# This script automates the air-gapped code transfer workflow:
# 1. Creates git bundle from specified branch
# 2. Generates SHA256 checksum
# 3. Signs checksum with GPG
# 4. Optionally copies to USB drive

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
BUNDLE_DIR="/tmp"
PROJECT_NAME="fusionx"

# Functions
print_header() {
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

# Check arguments
if [ $# -lt 1 ]; then
    print_error "Usage: $0 <branch-name> [usb-device]"
    echo "Example: $0 challengermode"
    echo "Example: $0 challengermode /dev/sdb1"
    exit 1
fi

BRANCH_NAME="$1"
USB_DEVICE="${2:-}"

# Check if we're in a git repository
if ! git rev-parse --is-inside-work-tree > /dev/null 2>&1; then
    print_error "Not in a git repository!"
    exit 1
fi

# Check if branch exists
if ! git show-ref --verify --quiet "refs/heads/$BRANCH_NAME"; then
    print_error "Branch '$BRANCH_NAME' does not exist!"
    echo "Available branches:"
    git branch -a
    exit 1
fi

# Check if GPG is available
if ! command -v gpg &> /dev/null; then
    print_error "GPG is not installed!"
    exit 1
fi

# Check if GPG key exists
if ! gpg --list-keys | grep -q "uid"; then
    print_error "No GPG keys found! Run 'gpg --full-generate-key' first."
    exit 1
fi

print_header "FusionX Bundle & Sign Workflow"

# Step 1: Create git bundle
print_info "Step 1: Creating git bundle for branch '$BRANCH_NAME'..."
BUNDLE_FILE="${BUNDLE_DIR}/${PROJECT_NAME}-${BRANCH_NAME}.bundle"
CHECKSUM_FILE="${BUNDLE_FILE}.sha256"
SIGNATURE_FILE="${CHECKSUM_FILE}.asc"

# Remove old files if they exist
rm -f "$BUNDLE_FILE" "$CHECKSUM_FILE" "$SIGNATURE_FILE"

# Create bundle with all branches (ensures refs are complete)
git bundle create "$BUNDLE_FILE" --all

# Verify bundle was created
if [ ! -f "$BUNDLE_FILE" ]; then
    print_error "Failed to create bundle!"
    exit 1
fi

BUNDLE_SIZE=$(du -h "$BUNDLE_FILE" | cut -f1)
print_success "Bundle created: $BUNDLE_FILE ($BUNDLE_SIZE)"

# Step 2: Verify bundle integrity
print_info "Step 2: Verifying bundle integrity..."
if git bundle verify "$BUNDLE_FILE" > /dev/null 2>&1; then
    print_success "Bundle verification passed"
else
    print_error "Bundle verification failed!"
    exit 1
fi

# Step 3: Generate checksum
print_info "Step 3: Generating SHA256 checksum..."
sha256sum "$BUNDLE_FILE" > "$CHECKSUM_FILE"
CHECKSUM=$(cat "$CHECKSUM_FILE" | cut -d' ' -f1)
print_success "Checksum: $CHECKSUM"

# Step 4: Sign with GPG
print_info "Step 4: Signing checksum with GPG..."
print_warning "You may be prompted for your GPG passphrase"

if gpg --armor --detach-sign "$CHECKSUM_FILE"; then
    print_success "GPG signature created: $SIGNATURE_FILE"
else
    print_error "GPG signing failed!"
    exit 1
fi

# Step 5: Verify GPG signature
print_info "Step 5: Verifying GPG signature..."
if gpg --verify "$SIGNATURE_FILE" "$CHECKSUM_FILE" 2>&1 | grep -q "Good signature"; then
    print_success "GPG signature verification passed"
else
    print_error "GPG signature verification failed!"
    exit 1
fi

# Summary
print_header "Bundle Creation Complete"
echo -e "${GREEN}Files ready for transfer:${NC}"
echo "  Bundle:    $BUNDLE_FILE ($BUNDLE_SIZE)"
echo "  Checksum:  $CHECKSUM_FILE"
echo "  Signature: $SIGNATURE_FILE"
echo ""

# Step 6: Optional USB copy
if [ -n "$USB_DEVICE" ]; then
    print_info "Step 6: Copying files to USB..."

    # Check if device exists
    if [ ! -b "$USB_DEVICE" ]; then
        print_error "USB device $USB_DEVICE not found!"
        echo "Available block devices:"
        lsblk
        exit 1
    fi

    # Create mount point
    USB_MOUNT="/mnt/usb-fusionx-$$"
    sudo mkdir -p "$USB_MOUNT"

    # Mount USB
    print_info "Mounting $USB_DEVICE..."
    if sudo mount "$USB_DEVICE" "$USB_MOUNT"; then
        print_success "USB mounted at $USB_MOUNT"
    else
        print_error "Failed to mount USB!"
        sudo rmdir "$USB_MOUNT"
        exit 1
    fi

    # Copy files
    print_info "Copying files to USB..."
    sudo cp "$BUNDLE_FILE" "$CHECKSUM_FILE" "$SIGNATURE_FILE" "$USB_MOUNT/"

    # Verify copy
    if [ -f "$USB_MOUNT/$(basename $BUNDLE_FILE)" ]; then
        print_success "Files copied successfully"
        ls -lh "$USB_MOUNT/${PROJECT_NAME}-${BRANCH_NAME}."*
    else
        print_error "File copy verification failed!"
        sudo umount "$USB_MOUNT"
        sudo rmdir "$USB_MOUNT"
        exit 1
    fi

    # Unmount
    print_info "Unmounting USB..."
    sudo umount "$USB_MOUNT"
    sudo rmdir "$USB_MOUNT"
    print_success "USB unmounted safely"

    echo -e "${GREEN}✓ Files are ready on USB!${NC}"
    echo -e "${YELLOW}You can now safely remove the USB drive.${NC}"
else
    echo -e "${YELLOW}To copy to USB later, run:${NC}"
    echo "  sudo mkdir -p /mnt/usb"
    echo "  sudo mount /dev/sdX1 /mnt/usb"
    echo "  sudo cp ${BUNDLE_FILE}* /mnt/usb/"
    echo "  sudo umount /mnt/usb"
fi

echo ""
print_header "Next Steps"
echo "1. Transfer USB to push VM"
echo "2. On push VM, run: ./scripts/unpack-and-push.sh"
echo "   (or manually follow DEPLOYMENT_SECURITY.md)"
echo ""

# Step 7: Cleanup prompt
echo -e "${YELLOW}Do you want to remove the bundle files from /tmp? (y/N)${NC}"
read -r CLEANUP
if [[ "$CLEANUP" =~ ^[Yy]$ ]]; then
    rm -f "$BUNDLE_FILE" "$CHECKSUM_FILE" "$SIGNATURE_FILE"
    print_success "Cleanup complete"
else
    print_info "Bundle files kept in /tmp for manual inspection"
fi

print_success "All done! 🚀"
