import { Provider, ProviderResult } from '../lib/types'
import { SlipVerifyError } from '../lib/error'
import { trueMoneySlipVerify } from 'promptparse/validate'

export interface ThunderValidate {
  matchAmount?: number
  matchAccount?: boolean
  checkDuplicate?: boolean
}

export interface ThunderProviderConfig {
  apiKey: string
  validate?: ThunderValidate
}

export function thunder(config: ThunderProviderConfig): Provider {
  const { apiKey, validate } = config

  return {
    name: 'thunder',
    inquiry: async (payload: string): Promise<ProviderResult> => {
      const slipType = trueMoneySlipVerify(payload) ? 'truewallet' : 'bank'

      const response = await fetch(
        `https://api.thunder.in.th/v2/verify/${slipType}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({ payload, ...validate }),
        },
      )

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json()

      if (!response.ok) {
        if (data?.error?.code === 'SLIP_NOT_FOUND') {
          return {
            valid: false,
            data: data.error,
          }
        }
        throw new SlipVerifyError({ provider: 'thunder', response, body: data })
      }

      return {
        valid:
          data?.success === true &&
          (validate?.matchAmount === undefined ||
            data.data?.isAmountMatched === true) &&
          (!validate?.matchAccount || !!data.data?.matchedAccount) &&
          (!validate?.checkDuplicate || data.data?.isDuplicate === false),
        data: data.data,
      }
    },
  }
}
