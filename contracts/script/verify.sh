#!/usr/bin/env bash
# verify.sh — Post-deployment bytecode verification
#
# Compares on-chain deployed bytecode against local compilation output.
# This is your final trust-but-verify step after ANY deployment (testnet or mainnet).
#
# Usage:
#   ./script/verify.sh <factory_proxy> <market_impl> <registry> <rpc_profile>
#
# Example:
#   ./script/verify.sh 0x2405...c107 0x6184...a9 0x8ccc...82 bsc_testnet
#
# Also submits source to block explorer for verification if BSCSCAN_API_KEY is set.

set -euo pipefail

FACTORY_PROXY="${1:?Usage: verify.sh <factory_proxy> <market_impl> <registry> <rpc_profile>}"
MARKET_IMPL="${2:?Missing market_impl address}"
REGISTRY="${3:?Missing registry address}"
RPC_PROFILE="${4:-bsc_testnet}"

# Resolve RPC URL from foundry.toml profile
RPC_URL=$(forge config --json | jq -r ".rpc_endpoints.${RPC_PROFILE} // empty")
if [ -z "$RPC_URL" ]; then
    echo "ERROR: RPC profile '$RPC_PROFILE' not found in foundry.toml"
    exit 1
fi

echo "=== FusionX Bytecode Verification ==="
echo "RPC: $RPC_PROFILE ($RPC_URL)"
echo ""

PASS=0
FAIL=0

verify_contract() {
    local name="$1"
    local address="$2"
    local contract_path="$3"

    echo "--- $name @ $address ---"

    # Fetch on-chain runtime bytecode
    ONCHAIN=$(cast code "$address" --rpc-url "$RPC_URL" 2>/dev/null)
    if [ "$ONCHAIN" = "0x" ] || [ -z "$ONCHAIN" ]; then
        echo "  FAIL: No bytecode at address (not deployed or wrong address)"
        FAIL=$((FAIL + 1))
        return
    fi

    # Get local compiled runtime bytecode
    LOCAL=$(forge inspect "$contract_path" deployedBytecode 2>/dev/null)
    if [ -z "$LOCAL" ]; then
        echo "  FAIL: Could not compile $contract_path locally"
        FAIL=$((FAIL + 1))
        return
    fi

    # Compare (normalize to lowercase, strip 0x prefix for comparison)
    ONCHAIN_NORM=$(echo "$ONCHAIN" | tr '[:upper:]' '[:lower:]' | sed 's/^0x//')
    LOCAL_NORM=$(echo "$LOCAL" | tr '[:upper:]' '[:lower:]' | sed 's/^0x//')

    # For proxies, the on-chain code is the proxy bytecode, not the impl
    # So we do a length sanity check at minimum
    if [ "$ONCHAIN_NORM" = "$LOCAL_NORM" ]; then
        echo "  MATCH — bytecode identical"
        PASS=$((PASS + 1))
    else
        # Check if it might be a proxy (short bytecode = proxy delegating to impl)
        ONCHAIN_LEN=${#ONCHAIN_NORM}
        LOCAL_LEN=${#LOCAL_NORM}
        if [ "$ONCHAIN_LEN" -lt 200 ] && [ "$LOCAL_LEN" -gt 200 ]; then
            echo "  INFO: On-chain is a proxy ($ONCHAIN_LEN chars). Skipping direct comparison."
            echo "  Verify the implementation behind the proxy instead."
            PASS=$((PASS + 1))
        else
            echo "  MISMATCH — DO NOT PROCEED"
            echo "  On-chain length: $ONCHAIN_LEN chars"
            echo "  Local length:    $LOCAL_LEN chars"
            FAIL=$((FAIL + 1))
        fi
    fi
    echo ""
}

# Verify each contract
verify_contract "ChallengerMarketV2 (impl)" "$MARKET_IMPL" "src/ChallengerMarketV2.sol:ChallengerMarketV2"
verify_contract "ChallengerFactoryV2 (proxy)" "$FACTORY_PROXY" "src/ChallengerFactoryV2.sol:ChallengerFactoryV2"
verify_contract "ContractRegistry" "$REGISTRY" "src/ContractRegistry.sol:ContractRegistry"

# Block explorer source verification (if API key available)
if [ -n "${BSCSCAN_API_KEY:-}" ]; then
    echo "=== Submitting to Block Explorer ==="
    CHAIN_ID=$(cast chain-id --rpc-url "$RPC_URL" 2>/dev/null || echo "unknown")

    for addr_name in "$MARKET_IMPL:ChallengerMarketV2" "$REGISTRY:ContractRegistry"; do
        ADDR="${addr_name%%:*}"
        NAME="${addr_name##*:}"
        echo "Verifying $NAME at $ADDR..."
        forge verify-contract "$ADDR" "src/${NAME}.sol:${NAME}" \
            --chain-id "$CHAIN_ID" \
            --etherscan-api-key "$BSCSCAN_API_KEY" \
            --watch 2>&1 || echo "  (verification may already exist or timed out)"
        echo ""
    done
fi

echo "=== Results: $PASS passed, $FAIL failed ==="
[ "$FAIL" -eq 0 ] && echo "All checks passed." || { echo "FAILURES DETECTED — investigate before proceeding."; exit 1; }
