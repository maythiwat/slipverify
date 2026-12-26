import { Provider, ProviderResult } from '../lib/types'
import { SlipVerifyError } from '../lib/error'

export interface Slip2SureReceiver {
  account?: string
  promptpay?: string | { type: 'MSISDN' | 'NATID' | 'EWALLETID'; value: string }
  mobile?: string
  ref1?: string
  ref2?: string
  ref3?: string
  name?: string | string[]
  /** Bank code or short name. Must be sent together with another field. */
  bank?: string
}

/** Conditions checked by Slip2Sure. See https://docs.slip2sure.com/validate */
export interface Slip2SureValidate {
  /** Exact amount in THB, or a comparison. */
  amount?: number | { op: 'gt' | 'lt' | 'gte' | 'lte' | 'eq'; value: number }
  /** Maximum age in minutes, or the earliest transfer time (ISO 8601 with offset). */
  max_age?: number | string
  /** Accepted receivers. The slip must match any one of them. */
  receivers?: Slip2SureReceiver[]
  /** Fail when this application has already verified the slip. */
  check_duplicate?: boolean
}

export interface Slip2SureProviderConfig {
  apiKey: string
  /** When set, `valid` is `true` only if the slip passes every condition. */
  validate?: Slip2SureValidate
}

export function slip2sure(config: Slip2SureProviderConfig): Provider {
  const { apiKey, validate } = config

  return {
    name: 'slip2sure',
    inquiry: async (payload: string): Promise<ProviderResult> => {
      const response = await fetch(
        'https://api.slip2sure.com/api/v0/slip/v1/verifyByPayload',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'x-api-version': '2026-12-08',
          },
          body: JSON.stringify({ payload, validate }),
        },
      )

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json()

      if (!response.ok) {
        // SLIP_PENDING is also a 404, but the slip may still be valid: let it throw
        if (data?.result === 'SLIP_NOT_EXIST') {
          return {
            valid: false,
            data,
          }
        }
        throw new SlipVerifyError({
          provider: 'slip2sure',
          response,
          body: data,
        })
      }

      return {
        // A slip that fails `validate` is still a 200, so check the result too
        valid:
          !!data?.info && (!validate || data.validate_result?.passed === true),
        data,
      }
    },
  }
}
