import { Provider, ProviderResult } from '../lib/types'
import { SlipVerifyError } from '../lib/error'

export interface SlipOkValidate {
  amount?: number
  log?: boolean
}

export interface SlipOkProviderConfig {
  branchId: string
  apiKey: string
  validate?: SlipOkValidate
}

const INVALID_SLIP_CODES = [
  1011, // expired or not found
  1012, // duplicate
  1013, // amount mismatch
  1014, // receiver mismatch
]

export function slipok(config: SlipOkProviderConfig): Provider {
  const { branchId, apiKey, validate } = config

  return {
    name: 'slipok',
    inquiry: async (payload: string): Promise<ProviderResult> => {
      const response = await fetch(
        `https://api.slipok.com/api/line/apikey/${branchId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-authorization': apiKey,
          },
          body: JSON.stringify({ data: payload, ...validate }),
        },
      )

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json()

      if (!response.ok) {
        if (INVALID_SLIP_CODES.includes(Number(data?.code))) {
          return {
            valid: false,
            data,
          }
        }
        throw new SlipVerifyError({ provider: 'slipok', response, body: data })
      }

      return {
        valid: data?.data?.success === true,
        data: data.data,
      }
    },
  }
}
