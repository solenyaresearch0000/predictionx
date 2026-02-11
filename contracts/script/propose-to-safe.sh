#!/usr/bin/env bash
# propose-to-safe.sh — Extract dry-run transactions and format for Safe proposal
#
# Usage:
#   1. Run the dry-run first:
#      forge script script/DeploySafe.s.sol:DeploySafe --rpc-url bsc_testnet --slow --dry-run -vvvv
#
#   2. Then run this script:
#      ./script/propose-to-safe.sh [chain_id]
#
# This outputs JSON suitable for importing into Safe Transaction Builder
# (https://app.safe.global/transactions/queue)

set -euo pipefail

CHAIN_ID="${1:-97}"
DRY_RUN_DIR="broadcast/DeploySafe.s.sol/${CHAIN_ID}/dry-run"
RUN_FILE="${DRY_RUN_DIR}/run-latest.json"

if [ ! -f "$RUN_FILE" ]; then
    echo "ERROR: No dry-run found at $RUN_FILE"
    echo "Run the forge script with --dry-run first."
    exit 1
fi

echo "=== Extracting transactions from dry-run ==="
echo "Chain ID: $CHAIN_ID"
echo "Source: $RUN_FILE"
echo ""

# Extract each transaction's fields for Safe proposal
TX_COUNT=$(jq '.transactions | length' "$RUN_FILE")
echo "Found $TX_COUNT transactions"
echo ""

# Output in Safe Transaction Builder batch format
jq '{
    version: "1.0",
    chainId: "'$CHAIN_ID'",
    meta: {
        name: "FusionX Deployment",
        description: "Multi-sig deployment of FusionX V2 contracts"
    },
    transactions: [.transactions[] | {
        to: (.transaction.to // "0x"),
        value: (.transaction.value // "0"),
        data: (.transaction.data // "0x"),
        contractMethod: null,
        contractInputsValues: null
    }]
}' "$RUN_FILE" > "${DRY_RUN_DIR}/safe-batch.json"

echo "Safe Transaction Builder batch written to: ${DRY_RUN_DIR}/safe-batch.json"
echo ""
echo "=== Individual Transactions ==="
jq -r '.transactions[] | "TX \(.hash // "CREATE"):\n  to:    \(.transaction.to // "CONTRACT_CREATE")\n  value: \(.transaction.value // "0")\n  data:  \(.transaction.data[:66] // "0x")...\n"' "$RUN_FILE"

echo ""
echo "Next steps:"
echo "  1. Import safe-batch.json into Safe Transaction Builder"
echo "  2. Have 3 of 4 signers review and sign"
echo "  3. Execute the batch transaction"
echo "  4. Run: ./script/verify.sh <deployed_addresses>"
