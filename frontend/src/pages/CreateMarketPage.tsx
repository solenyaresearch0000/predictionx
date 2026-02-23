import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAccount, useWaitForTransactionReceipt } from 'wagmi'
import { parseUnits, decodeEventLog, type Address } from 'viem'
import { useCreateMarket } from '../hooks'
import { challengerFactoryV2Abi } from '../abis'
import { parseOdds, WAD } from '../config/contracts'

// ─── Timezone offsets ───────────────────────────────────────────────────────
const TIMEZONES: { label: string; offsetMinutes: number }[] = [
  { label: 'UTC',      offsetMinutes: 0 },
  { label: 'EST (UTC-5)', offsetMinutes: -300 },
  { label: 'CST (UTC-6)', offsetMinutes: -360 },
  { label: 'MST (UTC-7)', offsetMinutes: -420 },
  { label: 'PST (UTC-8)', offsetMinutes: -480 },
  { label: 'GMT+1',    offsetMinutes: 60 },
  { label: 'GMT+2',    offsetMinutes: 120 },
  { label: 'GMT+3',    offsetMinutes: 180 },
  { label: 'GMT+5:30', offsetMinutes: 330 },
  { label: 'GMT+8',    offsetMinutes: 480 },
  { label: 'GMT+9',    offsetMinutes: 540 },
  { label: 'GMT+10',   offsetMinutes: 600 },
]

const HOURS   = Array.from({ length: 12 }, (_, i) => i + 1)   // 1-12
const MINUTES = ['00', '15', '30', '45']

interface DateTimeValue {
  date:   string  // YYYY-MM-DD or ''
  hour:   string  // '1'-'12'
  minute: string  // '00','15','30','45'
  ampm:   'AM' | 'PM'
  tz:     string  // timezone label
}

const emptyDT = (): DateTimeValue => ({
  date: '', hour: '12', minute: '00', ampm: 'PM', tz: 'UTC',
})

/** Convert a DateTimeValue to a Unix timestamp (seconds). Returns null if date is empty. */
function toUnixTs(dt: DateTimeValue): number | null {
  if (!dt.date) return null
  const tz  = TIMEZONES.find(t => t.label === dt.tz) ?? TIMEZONES[0]
  let hour  = parseInt(dt.hour, 10)
  if (dt.ampm === 'AM' && hour === 12) hour = 0
  if (dt.ampm === 'PM' && hour !== 12) hour += 12
  // Build UTC ms: parse date as UTC midnight then add hours/minutes minus tz offset
  const [y, mo, d] = dt.date.split('-').map(Number)
  const utcMs = Date.UTC(y, mo - 1, d, hour, parseInt(dt.minute, 10)) - tz.offsetMinutes * 60_000
  return Math.floor(utcMs / 1000)
}

/** Format a DateTimeValue to human readable string */
function formatDT(dt: DateTimeValue): string {
  if (!dt.date) return ''
  const ts = toUnixTs(dt)
  if (!ts) return ''
  const d = new Date(ts * 1000)
  return d.toLocaleString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }) + ' ' + dt.tz
}

// ─── DateTimePicker sub-component ────────────────────────────────────────────
function DateTimePicker({
  label,
  required,
  value,
  onChange,
  error,
}: {
  label: string
  required?: boolean
  value: DateTimeValue
  onChange: (v: DateTimeValue) => void
  error?: string
}) {
  const sel = 'bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] focus:outline-none focus:border-[var(--fusionx-primary)] px-2 py-2.5 text-sm'
  const inputCls = `${sel} w-full`

  return (
    <div>
      <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
        {label}{required && <span className="text-[var(--fusionx-danger)] ml-1">*</span>}
      </label>

      <div className="flex flex-wrap gap-2">
        {/* Date */}
        <input
          type="date"
          value={value.date}
          onChange={e => onChange({ ...value, date: e.target.value })}
          className={`${inputCls} min-w-[140px] flex-1`}
          style={{ colorScheme: 'dark' }}
        />

        {/* Hour */}
        <select
          value={value.hour}
          onChange={e => onChange({ ...value, hour: e.target.value })}
          className={`${sel} w-16`}
        >
          {HOURS.map(h => (
            <option key={h} value={String(h)}>{h}</option>
          ))}
        </select>

        {/* Minute */}
        <select
          value={value.minute}
          onChange={e => onChange({ ...value, minute: e.target.value })}
          className={`${sel} w-16`}
        >
          {MINUTES.map(m => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        {/* AM/PM */}
        <select
          value={value.ampm}
          onChange={e => onChange({ ...value, ampm: e.target.value as 'AM' | 'PM' })}
          className={`${sel} w-16`}
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>

        {/* Timezone */}
        <select
          value={value.tz}
          onChange={e => onChange({ ...value, tz: e.target.value })}
          className={`${sel} flex-1 min-w-[100px]`}
        >
          {TIMEZONES.map(t => (
            <option key={t.label} value={t.label}>{t.label}</option>
          ))}
        </select>
      </div>

      {/* Human-readable summary */}
      {value.date && !error && (
        <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1.5">
          {formatDT(value)}
        </p>
      )}

      {error && (
        <p className="text-xs text-[var(--fusionx-danger)] mt-1">{error}</p>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export function CreateMarketPage() {
  const navigate = useNavigate()
  const { isConnected } = useAccount()
  const [statement, setStatement]   = useState('')
  const [collateral, setCollateral] = useState('')
  const [odds, setOdds]             = useState('1.5')
  const [startDT, setStartDT]       = useState<DateTimeValue>(emptyDT())
  const [endDT, setEndDT]           = useState<DateTimeValue>(emptyDT())
  const [step, setStep]             = useState<'input' | 'approve' | 'create'>('input')

  const {
    needsApproval,
    approve,
    isApproving,
    isApproveConfirming,
    isApproveConfirmed,
    approveError,
    createMarket,
    createHash,
    isCreating,
    isCreateConfirming,
    isCreateConfirmed,
    createError,
    isLoading,
    refetchAllowance,
    defaultTokenAddress,
    hasValidFactory,
    hasValidToken,
  } = useCreateMarket()

  // Get full receipt to extract MarketCreated event
  const { data: createReceipt } = useWaitForTransactionReceipt({ hash: createHash })

  // Parse inputs
  const collateralBigInt = collateral ? parseUnits(collateral, 18) : 0n
  const oddsBigInt       = parseOdds(odds)
  const isOddsValid      = oddsBigInt >= parseOdds('1.01') && oddsBigInt <= parseOdds('10')

  // Timestamp bigints
  const startTs  = toUnixTs(startDT)
  const endTs    = toUnixTs(endDT)
  const nowSecs  = Math.floor(Date.now() / 1000)

  const startTimeBigInt = startTs ? BigInt(startTs) : 0n
  const endTimeBigInt   = endTs   ? BigInt(endTs)   : 0n

  // Timestamp validation errors
  const endTimeError: string | undefined = (() => {
    if (!endDT.date) return undefined
    if (endTs && endTs <= nowSecs) return 'End time must be in the future'
    return undefined
  })()

  const startTimeError: string | undefined = (() => {
    if (!startDT.date || !endDT.date) return undefined
    if (startTs && endTs && startTs >= endTs) return 'Start time must be before end time'
    return undefined
  })()

  const timesValid = !endTimeError && !startTimeError

  // End time is required
  const endTimeRequired = true
  const isValid =
    statement.length > 0 &&
    collateralBigInt > 0n &&
    isOddsValid &&
    timesValid &&
    (!endTimeRequired || endDT.date !== '')

  // Max NO capacity preview
  const maxNoCapacity = collateralBigInt > 0n && oddsBigInt > 0n
    ? (collateralBigInt * WAD) / oddsBigInt
    : 0n

  // Navigate to the new market page after creation
  useEffect(() => {
    if (!isCreateConfirmed || !createReceipt) return
    // Parse MarketCreated event from receipt to get the new market address
    let newMarketAddress: string | null = null
    for (const log of createReceipt.logs) {
      try {
        const decoded = decodeEventLog({
          abi: challengerFactoryV2Abi,
          data: log.data,
          topics: log.topics,
        })
        if (decoded.eventName === 'MarketCreated') {
          newMarketAddress = ((decoded.args as unknown) as { market: string }).market
          break
        }
      } catch {
        // Not a factory event, skip
      }
    }
    if (newMarketAddress) {
      navigate(`/market/${newMarketAddress}`)
    } else {
      navigate('/')
    }
  }, [isCreateConfirmed, createReceipt, navigate])

  // Move to create step after approval
  useEffect(() => {
    if (isApproveConfirmed) {
      refetchAllowance()
      setStep('create')
    }
  }, [isApproveConfirmed, refetchAllowance])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid || !hasValidFactory || !hasValidToken || !defaultTokenAddress) return

    if (needsApproval(collateralBigInt)) {
      setStep('approve')
      await approve(collateralBigInt)
    } else {
      setStep('create')
      await createMarket(
        defaultTokenAddress as Address,
        statement,
        collateralBigInt,
        oddsBigInt,
        startTimeBigInt,
        endTimeBigInt,
      )
    }
  }

  const handleCreate = async () => {
    if (!defaultTokenAddress) return
    await createMarket(
      defaultTokenAddress as Address,
      statement,
      collateralBigInt,
      oddsBigInt,
      startTimeBigInt,
      endTimeBigInt,
    )
  }

  const hasConfigError = !hasValidFactory || !hasValidToken

  const btnCls = 'w-full py-4 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-xl transition-colors disabled:opacity-50'

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-2">Create a Challenge</h1>
      <p className="text-[var(--fusionx-text-secondary)] mb-8">
        Stake your conviction and let others challenge your prediction
      </p>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Statement */}
        <div>
          <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
            Prediction Statement
          </label>
          <textarea
            value={statement}
            onChange={e => setStatement(e.target.value)}
            placeholder="e.g., Bitcoin will reach $100k by end of 2024"
            rows={3}
            className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] placeholder-[var(--fusionx-text-secondary)] focus:outline-none focus:border-[var(--fusionx-primary)]"
          />
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">Make it specific and verifiable</p>
        </div>

        {/* Collateral */}
        <div>
          <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
            Collateral Amount
          </label>
          <div className="relative">
            <input
              type="number"
              value={collateral}
              onChange={e => setCollateral(e.target.value)}
              placeholder="1000"
              min="0"
              step="0.01"
              className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] focus:outline-none focus:border-[var(--fusionx-primary)]"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--fusionx-text-secondary)]">USDT</span>
          </div>
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            Maximum amount challengers can win against you
          </p>
        </div>

        {/* Odds */}
        <div>
          <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
            Odds for Challengers
          </label>
          <div className="relative">
            <input
              type="number"
              value={odds}
              onChange={e => setOdds(e.target.value)}
              placeholder="1.5"
              min="1.01"
              max="10"
              step="0.01"
              className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] focus:outline-none focus:border-[var(--fusionx-primary)]"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--fusionx-text-secondary)]">x</span>
          </div>
          {!isOddsValid && odds && (
            <p className="text-xs text-[var(--fusionx-danger)] mt-1">Odds must be between 1.01x and 10x</p>
          )}
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            Higher odds = more attractive for challengers, but higher risk for you
          </p>
        </div>

        {/* ─── Timing ─────────────────────────────────────────────────── */}
        <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl space-y-5">
          <h3 className="font-medium text-[var(--fusionx-text)]">Market Timing</h3>

          <DateTimePicker
            label="Start Time (optional)"
            value={startDT}
            onChange={setStartDT}
            error={startTimeError}
          />

          <DateTimePicker
            label="End Time"
            required
            value={endDT}
            onChange={setEndDT}
            error={endTimeError}
          />

          {!endDT.date && (
            <p className="text-xs text-[var(--fusionx-text-secondary)]">
              End time is required — challengers cannot bet after this point.
            </p>
          )}
        </div>

        {/* Preview */}
        {isValid && (
          <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-lg">
            <h3 className="font-medium text-[var(--fusionx-text)] mb-3">Preview</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--fusionx-text-secondary)]">Your Collateral</span>
                <span>{collateral} USDT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fusionx-text-secondary)]">Challenger Odds</span>
                <span className="text-[var(--fusionx-primary)]">{odds}x</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fusionx-text-secondary)]">Max Challenge Capacity</span>
                <span>{(Number(maxNoCapacity) / 1e18).toFixed(2)} USDT</span>
              </div>
              {startDT.date && (
                <div className="flex justify-between">
                  <span className="text-[var(--fusionx-text-secondary)]">Betting Opens</span>
                  <span className="text-right text-xs">{formatDT(startDT)}</span>
                </div>
              )}
              {endDT.date && (
                <div className="flex justify-between">
                  <span className="text-[var(--fusionx-text-secondary)]">Betting Closes</span>
                  <span className="text-right text-xs">{formatDT(endDT)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[var(--fusionx-border)]">
                <span className="text-[var(--fusionx-text-secondary)]">Platform Fee</span>
                <span>5% on winnings</span>
              </div>
            </div>
          </div>
        )}

        {/* Config error */}
        {hasConfigError && (
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
            <p className="text-sm text-red-400 font-medium mb-2">Configuration Error</p>
            <p className="text-xs text-red-400/80">
              {!hasValidFactory && 'Missing VITE_FACTORY_ADDRESS in .env. '}
              {!hasValidToken   && 'Missing VITE_USDT_ADDRESS in .env.'}
            </p>
          </div>
        )}

        {/* Submit */}
        {!isConnected ? (
          <p className="text-center text-[var(--fusionx-text-secondary)] py-3">Connect wallet to create market</p>
        ) : (
          <div className="space-y-3">
            {/* Step indicator */}
            {step !== 'input' && (
              <div className="flex items-center gap-3 px-4 py-3 bg-[var(--fusionx-bg-input)] rounded-lg">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === 'approve' ? 'bg-[var(--fusionx-primary)] text-black' : 'bg-[var(--fusionx-success)] text-white'
                }`}>1</div>
                <span className={`text-sm ${step === 'approve' ? 'text-[var(--fusionx-text)] font-medium' : 'text-[var(--fusionx-text-secondary)]'}`}>
                  {isApproving ? 'Approving USDT spend...' : isApproveConfirming ? 'Confirming approval...' : step === 'approve' ? 'Approve USDT' : 'Approved'}
                </span>
                <div className="flex-1" />
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === 'create' ? 'bg-[var(--fusionx-primary)] text-black' : 'bg-[var(--fusionx-bg-card)] text-[var(--fusionx-text-secondary)]'
                }`}>2</div>
                <span className={`text-sm ${step === 'create' ? 'text-[var(--fusionx-text)] font-medium' : 'text-[var(--fusionx-text-secondary)]'}`}>
                  {isCreating ? 'Creating market...' : isCreateConfirming ? 'Confirming...' : 'Create Market'}
                </span>
              </div>
            )}

            {/* Action button */}
            {step === 'approve' ? (
              <button
                type="button"
                disabled={isApproving || isApproveConfirming || hasConfigError}
                onClick={() => approve(collateralBigInt)}
                className={btnCls}
              >
                {isApproving ? 'Approving USDT Spend...' : isApproveConfirming ? 'Confirming Approval...' : 'Approve USDT Spend'}
              </button>
            ) : step === 'create' ? (
              <button
                type="button"
                disabled={isCreating || isCreateConfirming || hasConfigError}
                onClick={handleCreate}
                className={btnCls}
              >
                {isCreating ? 'Creating Market...' : isCreateConfirming ? 'Confirming Transaction...' : 'Create Market'}
              </button>
            ) : (
              <button
                type="submit"
                disabled={!isValid || isLoading || hasConfigError}
                className={btnCls}
              >
                Create Challenge
              </button>
            )}

            {/* Error messages */}
            {approveError && (
              <p className="text-xs text-red-400 text-center">Approval failed: {approveError.message.slice(0, 150)}</p>
            )}
            {createError && (
              <p className="text-xs text-red-400 text-center">Creation failed: {createError.message.slice(0, 150)}</p>
            )}
          </div>
        )}
      </form>

      {/* Info box */}
      <div className="mt-8 p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-lg">
        <h3 className="font-medium text-[var(--fusionx-text)] mb-2">How it works</h3>
        <ul className="text-sm text-[var(--fusionx-text-secondary)] space-y-1">
          <li>• Your collateral backs challengers' potential winnings</li>
          <li>• If your prediction is correct, you keep your collateral + a share of challengers' bets</li>
          <li>• If wrong, challengers receive their stake × odds paid from your collateral</li>
          <li>• An admin reviews the outcome before payouts open (24h timelock)</li>
        </ul>
      </div>
    </div>
  )
}
