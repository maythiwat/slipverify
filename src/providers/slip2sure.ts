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
  bank?: string
}

export interface Slip2SureValidate {
  amount?: number | { op: 'gt' | 'lt' | 'gte' | 'lte' | 'eq'; value: number }
  max_age?: number | string
  receivers?: Slip2SureReceiver[]
  check_duplicate?: boolean
}

export interface Slip2SureProviderConfig {
  apiKey: string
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
          },
          body: JSON.stringify({ payload, validate }),
        },
      )

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json()

      if (!response.ok) {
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
        valid:
          !!data?.info && (!validate || data.validate_result?.passed === true),
        data,
      }
    },
  }
}
