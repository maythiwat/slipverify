import { describe, it, expect, vi, beforeEach } from 'vitest'
import { rdcw } from '../providers/rdcw'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch as unknown as typeof fetch

vi.mock('promptparse/validate', () => ({
  slipVerify: vi.fn((payload: string) => {
    if (payload === 'VALID_MOCK_PAYLOAD') {
      return { transRef: 'mockTransRef123', sendingBank: '014' }
    }
    if (payload === 'VALID_MOCK_PAYLOAD_KBANK') {
      return { transRef: 'mockTransRefKBANK', sendingBank: '004' }
    }
    return null
  }),
  trueMoneySlipVerify: vi.fn((payload: string) => {
    return payload.startsWith('0049000201') // Simple mock logic for valid TrueMoney prefix
  }),
}))

beforeEach(() => {
  mockFetch.mockClear()
  vi.clearAllMocks()
})

import { truemoney } from '../providers/truemoney'

describe('truemoney provider', () => {
  it('calls TrueMoney API correctly and processes success response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          status: 'ok',
          data: { amount: '20025', message: 'ค่าอาหาร' },
        }),
    })

    const provider = truemoney({ accessToken: 'fake_tm_token' })
    const result = await provider.inquiry('0049000201...')

    expect(mockFetch).toHaveBeenCalledWith(
      'https://apis.truemoneyservices.com/utils/v1/trans-qr-info',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fake_tm_token',
        },
        body: JSON.stringify({ qr_value: '0049000201...' }),
      },
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).amount).toBe('20025')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).message).toBe('ค่าอาหาร')
  })

  it('returns valid: true when API responds with 200 OK', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          status: 'ok',
          data: { amount: '100' },
        }),
    })

    const provider = truemoney({ accessToken: 'fake_tm_token' })
    const result = await provider.inquiry('0049000201...')

    expect(result.valid).toBe(true)
  })

  it('throws on HTTP error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: new Headers(),
      json: () =>
        Promise.resolve({
          err: 'Invalid qr_value format',
        }),
    })

    const provider = truemoney({ accessToken: 'fake_tm_token' })

    await expect(provider.inquiry('0049000201...')).rejects.toThrow(
      'truemoney API error (HTTP 400)',
    )
  })

  it('rejects invalid TrueMoney payload format before fetching API', async () => {
    const provider = truemoney({ accessToken: 'fake_tm_token' })

    await expect(provider.inquiry('invalid_payload')).rejects.toThrow(
      'Invalid TrueMoney payload provided.',
    )
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('throws on rate limit error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers(),
      json: () => Promise.resolve({}),
    })

    const provider = truemoney({ accessToken: 'fake_tm_token' })

    await expect(provider.inquiry('0049000201_limited_hit')).rejects.toThrow(
      'truemoney API error (HTTP 429)',
    )
  })
})

describe('rdcw provider', () => {
  it('calls RDCW API correctly with Basic Auth', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ valid: true, data: { sender: 'John' } }),
    })

    const provider = rdcw({ clientId: 'id', clientSecret: 'sec' })
    const result = await provider.inquiry('123456')

    expect(mockFetch).toHaveBeenCalledWith(
      'https://suba.rdcw.co.th/v2/inquiry',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Basic aWQ6c2Vj', // base64(id:sec)
        },
        body: JSON.stringify({ payload: '123456' }),
      },
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).sender).toBe('John')
  })

  it('throws on RDCW error responses', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: new Headers(),
      json: () => Promise.resolve({ code: 1004, message: 'Invalid payload' }),
    })

    const provider = rdcw({ clientId: 'id', clientSecret: 'sec' })

    await expect(provider.inquiry('invalid')).rejects.toThrow(
      'rdcw API error (HTTP 400)',
    )
  })
})

import { scb } from '../providers/scb'

describe('scb provider', () => {
  it('rejects invalid payload', async () => {
    const provider = scb({ apiKey: 'key', apiSecret: 'sec', env: 'sandbox' })

    await expect(provider.inquiry('000201010211...')).rejects.toThrow(
      'Invalid payload provided to SCB provider.',
    )
  })

  it('calls SCB sandbox API correctly with parsed transRef and sendingBank', async () => {
    const validPayload = 'VALID_MOCK_PAYLOAD'

    // Mock token response from SCB
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          status: { code: 1000, description: 'Success' },
          data: { accessToken: 'scb_fake_token', expiresIn: 1800 },
        }),
    })

    // Mock verify response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          status: { code: 1000, description: 'Success' },
          data: { transRef: '201904227kAylzNUdnJ1z0w', amount: '500' },
        }),
    })

    const provider = scb({
      apiKey: 'key123',
      apiSecret: 'sec456',
      env: 'sandbox',
    })
    const result = await provider.inquiry(validPayload)

    // First call should be token
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'https://api-sandbox.partners.scb/partners/sandbox/v1/oauth/token',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          resourceOwnerId: 'key123',
        }),
      }),
    )

    // Second call should be verslip
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      'https://api-sandbox.partners.scb/partners/sandbox/v1/payment/billpayment/transactions/mockTransRef123?sendingBank=014',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          authorization: 'Bearer scb_fake_token',
          resourceOwnerId: 'key123',
          'accept-language': 'EN',
        }),
      }),
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).amount).toBe('500')
  })
})

import { kbank } from '../providers/kbank'

describe('kbank provider', () => {
  it('rejects invalid payload', async () => {
    const provider = kbank({
      clientId: 'id',
      clientSecret: 'sec',
      env: 'sandbox',
    })

    await expect(provider.inquiry('000201010211...')).rejects.toThrow(
      'Invalid payload provided to KBANK provider.',
    )
  })

  it('fetches OAuth token and calls KBANK verslip verify API correctly', async () => {
    const validPayload = 'VALID_MOCK_PAYLOAD_KBANK'

    // Mock token response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({ access_token: 'fake_token', expires_in: 3600 }),
    })

    // Mock verify response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          statusCode: '0000',
          data: { transRef: 'refkbank123', amount: '100' },
        }),
    })

    const provider = kbank({
      clientId: 'client123',
      clientSecret: 'secret456',
      env: 'sandbox',
    })
    const result = await provider.inquiry(validPayload)

    // First call should be token
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'https://openapi-sandbox.kasikornbank.com/v2/oauth/token',
      expect.objectContaining({ method: 'POST' }),
    )

    // Second call should be verslip
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      'https://openapi-sandbox.kasikornbank.com/v1/verslip/kbank/verify',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer fake_token',
        }),
      }),
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).amount).toBe('100')
  })
})

import { slipok } from '../providers/slipok'

describe('slipok provider', () => {
  it('calls SlipOK API correctly and processes success response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          success: true,
          data: {
            success: true,
            message: '✅',
            transRef: '010092101507665143',
            amount: 50,
            sender: { displayName: 'นาย กสิกร ร' },
            receiver: { displayName: 'ธนาทร ร' },
          },
        }),
    })

    const provider = slipok({ branchId: 'branch1', apiKey: 'key123' })
    const result = await provider.inquiry('qr_payload_data')

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.slipok.com/api/line/apikey/branch1',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-authorization': 'key123',
        },
        body: JSON.stringify({ data: 'qr_payload_data' }),
      },
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).amount).toBe(50)
  })

  it('throws on HTTP error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers(),
      json: () => Promise.resolve({ success: false, message: 'Unauthorized' }),
    })

    const provider = slipok({ branchId: 'branch1', apiKey: 'bad_key' })

    await expect(provider.inquiry('qr_payload')).rejects.toThrow(
      'slipok API error (HTTP 401)',
    )
  })
})

import { thunder, type ThunderValidate } from '../providers/thunder'

describe('thunder provider', () => {
  it('calls Thunder API correctly and processes success response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          success: true,
          data: {
            isDuplicate: false,
            rawSlip: {
              transRef: '68370160657749I376388B35',
              amount: { amount: 1500 },
              sender: { bank: { short: 'KBANK' } },
              receiver: { bank: { short: 'SCB' } },
            },
          },
          message: 'Bank slip verified successfully',
        }),
    })

    const provider = thunder({ apiKey: 'thunder_key' })
    const result = await provider.inquiry('qr_payload_data')

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.thunder.in.th/v2/verify/bank',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer thunder_key',
        },
        body: JSON.stringify({ payload: 'qr_payload_data' }),
      },
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).rawSlip.transRef).toBe(
      '68370160657749I376388B35',
    )
  })

  it('throws on HTTP error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers(),
      json: () => Promise.resolve({ success: false, message: 'Unauthorized' }),
    })

    const provider = thunder({ apiKey: 'bad_key' })

    await expect(provider.inquiry('qr_payload')).rejects.toThrow(
      'thunder API error (HTTP 401)',
    )
  })

  it('returns valid false for SLIP_NOT_FOUND (404)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers(),
      json: () =>
        Promise.resolve({
          success: false,
          error: {
            code: 'SLIP_NOT_FOUND',
            message: 'The slip could not be found or is invalid',
          },
        }),
    })

    const provider = thunder({ apiKey: 'thunder_key' })
    const result = await provider.inquiry('qr_payload')

    expect(result.valid).toBe(false)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).code).toBe('SLIP_NOT_FOUND')
  })
})

import { easyslip, type EasySlipValidate } from '../providers/easyslip'

describe('easyslip provider', () => {
  it('calls EasySlip v2 API correctly and processes success response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          success: true,
          data: {
            isDuplicate: false,
            rawSlip: {
              transRef: '68370160657749I376388B35',
              amount: { amount: 1000 },
            },
          },
          message: 'Bank slip verified successfully',
        }),
    })

    const provider = easyslip({ accessToken: 'easy_key' })
    const result = await provider.inquiry('qr_payload_data')

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.easyslip.com/v2/verify/bank',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer easy_key',
        },
        body: JSON.stringify({ payload: 'qr_payload_data' }),
      },
    )

    expect(result.valid).toBe(true)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).rawSlip.transRef).toBe(
      '68370160657749I376388B35',
    )
  })

  it('returns valid false for SLIP_NOT_FOUND (404)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      headers: new Headers(),
      json: () =>
        Promise.resolve({
          success: false,
          error: {
            code: 'SLIP_NOT_FOUND',
            message: 'The slip could not be found or is invalid',
          },
        }),
    })

    const provider = easyslip({ accessToken: 'easy_key' })
    const result = await provider.inquiry('qr_payload')

    expect(result.valid).toBe(false)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((result.data as any).code).toBe('SLIP_NOT_FOUND')
  })

  it('throws on HTTP error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      headers: new Headers(),
      json: () =>
        Promise.resolve({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Unauthorized' },
        }),
    })

    const provider = easyslip({ accessToken: 'bad_key' })

    await expect(provider.inquiry('qr_payload')).rejects.toThrow(
      'easyslip API error (HTTP 401)',
    )
  })
})

import { slip2sure } from '../providers/slip2sure'

describe('slip2sure provider', () => {
  const mockError = (status: number, result: string) =>
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status,
      headers: new Headers(),
      json: () => Promise.resolve({ result, message: result }),
    })

  it('calls Slip2Sure API correctly and processes success response', async () => {
    const body = {
      kind: 'bank',
      info: { transRef: '016038143702ATF07422', amount: 100 },
      credit: { usage: 1 },
      is_exist: false,
    }
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body),
    })

    const provider = slip2sure({ apiKey: 'fake_key' })
    const result = await provider.inquiry('qr_payload_data')

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.slip2sure.com/api/v0/slip/v1/verifyByPayload',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'fake_key',
        },
        body: JSON.stringify({ payload: 'qr_payload_data' }),
      },
    )
    expect(result).toEqual({ valid: true, data: body })
  })

  it('returns valid false for SLIP_NOT_EXIST (404)', async () => {
    mockError(404, 'SLIP_NOT_EXIST')

    const result = await slip2sure({ apiKey: 'fake_key' }).inquiry('qr_payload')

    expect(result.valid).toBe(false)
  })

  it.each([
    ['passes', { passed: true, failed: [] }, true],
    ['fails', { passed: false, failed: ['amount'] }, false],
    ['is missing from the response', undefined, false],
  ])(
    'sends validate and maps valid when the result %s',
    async (_, validate_result, expected) => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ kind: 'bank', info: {}, validate_result }),
      })
      const validate = {
        amount: 100,
        receivers: [{ account: '1234556780' }],
        check_duplicate: true,
      }

      const result = await slip2sure({ apiKey: 'fake_key', validate }).inquiry(
        'qr_payload',
      )

      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
        payload: 'qr_payload',
        validate,
      })
      expect(result.valid).toBe(expected)
      expect(result.data).toMatchObject({ kind: 'bank' })
    },
  )

  it('throws on SLIP_PENDING (404) instead of reporting an invalid slip', async () => {
    mockError(404, 'SLIP_PENDING')

    await expect(
      slip2sure({ apiKey: 'fake_key' }).inquiry('qr_payload'),
    ).rejects.toMatchObject({
      provider: 'slip2sure',
      response: { status: 404, body: { result: 'SLIP_PENDING' } },
    })
  })

  it('throws on HTTP error', async () => {
    mockError(401, 'UNAUTHORIZED')

    await expect(
      slip2sure({ apiKey: 'bad_key' }).inquiry('qr_payload'),
    ).rejects.toThrow('slip2sure API error (HTTP 401)')
  })
})

describe('slip checks shared across providers', () => {
  const TRUEMONEY_PAYLOAD = '0049000201...'

  const mockResponse = (status: number, body: unknown) =>
    mockFetch.mockResolvedValueOnce({
      ok: status < 400,
      status,
      headers: new Headers(),
      json: () => Promise.resolve(body),
    })
  const sentBody = () => JSON.parse(mockFetch.mock.calls[0][1].body)

  it('truemoney returns valid false when the transaction is not found', async () => {
    const body = { status: 'err', err: 'Transaction not found' }
    mockResponse(400, body)

    const result = await truemoney({ accessToken: 't' }).inquiry(
      TRUEMONEY_PAYLOAD,
    )

    expect(result).toEqual({ valid: false, data: body })
  })

  it.each([
    [0, true],
    [1, false],
  ])('rdcw verifies TrueMoney slips (code %i)', async (code, expected) => {
    mockResponse(200, { code, data: { amount: 100 } })

    const result = await rdcw({ clientId: 'i', clientSecret: 's' }).inquiry(
      TRUEMONEY_PAYLOAD,
    )

    expect(mockFetch.mock.calls[0][0]).toBe(
      'https://suba.rdcw.co.th/v2/truemoney',
    )
    expect(sentBody()).toEqual({ qr: TRUEMONEY_PAYLOAD })
    expect(result).toEqual({ valid: expected, data: { amount: 100 } })
  })

  it('slipok sends validate options', async () => {
    mockResponse(200, { success: true, data: { success: true } })

    const result = await slipok({
      branchId: 'b',
      apiKey: 'k',
      validate: { amount: 100, log: true },
    }).inquiry('qr')

    expect(sentBody()).toEqual({ data: 'qr', amount: 100, log: true })
    expect(result.valid).toBe(true)
  })

  it.each([1011, 1012, 1013, 1014])(
    'slipok returns valid false for code %i',
    async (code) => {
      const body = { code, message: 'rejected' }
      mockResponse(400, body)

      const result = await slipok({ branchId: 'b', apiKey: 'k' }).inquiry('qr')

      expect(result).toEqual({ valid: false, data: body })
    },
  )

  it('slipok throws when the bank has not confirmed the slip yet', async () => {
    mockResponse(400, { code: 1010, message: 'delay', data: { delay: 8 } })

    await expect(
      slipok({ branchId: 'b', apiKey: 'k' }).inquiry('qr'),
    ).rejects.toMatchObject({ response: { body: { code: 1010 } } })
  })

  describe.each([
    [
      'easyslip',
      'https://api.easyslip.com',
      (validate?: EasySlipValidate) => easyslip({ accessToken: 'k', validate }),
    ],
    [
      'thunder',
      'https://api.thunder.in.th',
      (validate?: ThunderValidate) => thunder({ apiKey: 'k', validate }),
    ],
  ])('%s', (_, baseUrl, create) => {
    const validate = {
      matchAmount: 100,
      matchAccount: true,
      checkDuplicate: true,
    }
    const passing = {
      isDuplicate: false,
      matchedAccount: { bankNumber: '1' },
      isAmountMatched: true,
    }

    it.each([
      ['every condition passes', {}, true],
      ['the amount differs', { isAmountMatched: false }, false],
      ['the receiver differs', { matchedAccount: null }, false],
      ['the slip is a duplicate', { isDuplicate: true }, false],
      ['a result is missing', { isAmountMatched: undefined }, false],
    ])('maps valid when %s', async (_, override, expected) => {
      mockResponse(200, { success: true, data: { ...passing, ...override } })

      const result = await create(validate).inquiry('qr')

      expect(sentBody()).toEqual({ payload: 'qr', ...validate })
      expect(result.valid).toBe(expected)
    })

    it('ignores conditions that were not requested', async () => {
      mockResponse(200, {
        success: true,
        data: { isDuplicate: true, matchedAccount: null },
      })

      expect((await create().inquiry('qr')).valid).toBe(true)
    })

    it('verifies TrueMoney slips', async () => {
      mockResponse(200, { success: true, data: passing })

      const result = await create().inquiry(TRUEMONEY_PAYLOAD)

      expect(mockFetch.mock.calls[0][0]).toBe(`${baseUrl}/v2/verify/truewallet`)
      expect(result.valid).toBe(true)
    })
  })
})
