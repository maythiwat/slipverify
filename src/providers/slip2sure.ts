import { Provider, ProviderResult } from '../lib/types'
import { SlipVerifyError } from '../lib/error'

export interface Slip2SureProviderConfig {
  apiKey: string
}

export function slip2sure(config: Slip2SureProviderConfig): Provider {
  const { apiKey } = config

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
          body: JSON.stringify({ payload }),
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
        valid: !!data?.info,
        data,
      }
    },
  }
}
