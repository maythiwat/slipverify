# Slip Verify SDK

Unified SDK for verifying Thai bank & e-wallet transfer slip QR codes

## Features

- **Unified Interface**: Use a single `inquiry` function with various providers.
- **Payload Validation**: The `kbank`, `scb` and `truemoney` providers use `promptparse` to reject malformed payloads before calling the API.
- **Flexible & Extensible**: Easily switch between providers, or implement your own.
- **TypeScript Support**: Fully typed out of the box.

## Requirements

- **Node.js** >= 18 (uses native `fetch`)
- **Bun** >= 1.0

> This SDK is designed for **server-side use only**. It handles sensitive credentials and should not be used in client-side environments.

## Installation

```bash
npm install slipverify
```

## Supported Providers

Providers are listed alphabetically within each group. The order is not a recommendation.

**Banks:**

| Provider | Credentials                | Bank slip | TrueMoney slip | Sandbox (via `env`) |
| -------- | -------------------------- | :-------: | :------------: | :-----------------: |
| `kbank`  | `clientId`, `clientSecret` |    ✅     |       -        |         ✅          |
| `scb`    | `apiKey`, `apiSecret`      |    ✅     |       -        |         ✅          |

**E-wallets:**

| Provider    | Credentials   | Bank slip | TrueMoney slip |
| ----------- | ------------- | :-------: | :------------: |
| `truemoney` | `accessToken` |     -     |       ✅       |

**3rd party services:**

| Provider    | Credentials                | Bank slip | TrueMoney slip | [`validate`](#validating-slips) | API docs                                                 |
| ----------- | -------------------------- | :-------: | :------------: | :-----------------------------: | -------------------------------------------------------- |
| `easyslip`  | `accessToken`              |    ✅     |       ✅       |               ✅                | [Docs](https://document.easyslip.com/en/v2/verify/bank)  |
| `rdcw`      | `clientId`, `clientSecret` |    ✅     |   ✅ (beta)    |                -                | [Docs](https://slip.rdcw.co.th/docs)                     |
| `slip2sure` | `apiKey`                   |    ✅     |       ✅       |               ✅                | [Docs](https://docs.slip2sure.com)                       |
| `slipok`    | `branchId`, `apiKey`       |    ✅     |       -        |               ✅                | [Docs](https://slipok.com/api-documentation/)            |
| `thunder`   | `apiKey`                   |    ✅     |       ✅       |               ✅                | [Docs](https://document.thunder.in.th/en/v2/verify/bank) |

The slip type is detected from the payload, so no extra option is needed.

## Usage

```typescript
import { inquiry, SlipVerifyError } from 'slipverify'
import { kbank } from 'slipverify/providers'

const provider = kbank({
  clientId: 'YOUR_CLIENT_ID',
  clientSecret: 'YOUR_CLIENT_SECRET',
  env: 'sandbox',
})

try {
  const result = await inquiry({
    provider,
    payload: '00020101021129370016A00000067701...',
  })

  if (result.valid) {
    console.log('Slip is valid!', result.data)
  } else {
    console.log('Slip is invalid.')
  }
} catch (error) {
  if (error instanceof SlipVerifyError) {
    console.error(error.message) // "kbank API error (HTTP 401)"
    console.error(error.provider) // "kbank"
    console.error(error.response) // { status, headers, body }
  }
}
```

### All Providers

Every provider is called the same way. Only the credentials differ:

```typescript
import { inquiry } from 'slipverify'
import {
  easyslip,
  kbank,
  rdcw,
  scb,
  slip2sure,
  slipok,
  thunder,
  truemoney,
} from 'slipverify/providers'

// EasySlip
const easyslipProvider = easyslip({ accessToken: '...' })

// KBank
const kbankProvider = kbank({
  clientId: '...',
  clientSecret: '...',
  env: 'sandbox',
})

// RDCW
const rdcwProvider = rdcw({ clientId: '...', clientSecret: '...' })

// SCB
const scbProvider = scb({ apiKey: '...', apiSecret: '...', env: 'sandbox' })

// Slip2Sure
const slip2sureProvider = slip2sure({ apiKey: '...' })

// SlipOK
const slipokProvider = slipok({ branchId: '...', apiKey: '...' })

// Thunder
const thunderProvider = thunder({ apiKey: '...' })

// TrueMoney
const truemoneyProvider = truemoney({ accessToken: '...' })

const result = await inquiry({ provider: easyslipProvider, payload: '...' })
```

### Validating Slips

By default, `valid` only tells you that the slip exists. It does not mean that the slip has the right amount, was paid to you, or has not been used before.

Some providers can check these for you. Pass `validate` when creating the provider, and `valid` is then `true` only if every condition passes. Conditions that are not set are not checked.

| Provider    | Amount        | Receiver                                     | Duplicate         | Transfer time |
| ----------- | ------------- | -------------------------------------------- | ----------------- | ------------- |
| `easyslip`  | `matchAmount` | `matchAccount` (accounts registered with it) | `checkDuplicate`  | -             |
| `slip2sure` | `amount`      | `receivers` (sent with the request)          | `check_duplicate` | `max_age`     |
| `slipok`    | `amount`      | `log` (accounts linked to the branch)        | `log`             | -             |
| `thunder`   | `matchAmount` | `matchAccount` (accounts registered with it) | `checkDuplicate`  | -             |

```typescript
// EasySlip and Thunder
easyslip({
  accessToken: '...',
  validate: { matchAmount: 100, matchAccount: true, checkDuplicate: true },
})

// Slip2Sure
slip2sure({
  apiKey: '...',
  validate: {
    amount: 100,
    max_age: 60, // minutes, or an ISO 8601 time with offset
    receivers: [{ account: '1234556780' }],
    check_duplicate: true,
  },
})

// SlipOK (`log` also saves the slip to your branch)
slipok({
  branchId: '...',
  apiKey: '...',
  validate: { amount: 100, log: true },
})
```

When `valid` is `false`, `result.data` holds the provider's response with the reason.

For the other providers, compare the fields in `result.data` yourself. Fields and units differ between providers: for example, `truemoney` returns `amount` in satang (`20025` is 200.25 THB). Whichever provider you use, also store the transaction reference and reject repeats in your own system.

## Error Handling

API errors, such as bad credentials, exceeded quota or a slip the bank has not confirmed yet, throw `SlipVerifyError` with full HTTP response context:

```typescript
try {
  const result = await inquiry({ provider, payload })
} catch (error) {
  if (error instanceof SlipVerifyError) {
    error.message // "kbank API error (HTTP 401)"
    error.provider // "kbank"
    error.response // { status: 401, headers: {...}, body: {...} }
  }
}
```

## Custom Providers

Implement the `Provider` interface to create your own:

```typescript
import { inquiry, type Provider, type ProviderResult } from 'slipverify'

const custom: Provider = {
  name: 'custom',
  inquiry: async (payload: string): Promise<ProviderResult> => {
    return {
      valid: true,
      data: {
        /* ... */
      },
    }
  },
}

const result = await inquiry({ provider: custom, payload: '...' })
```

## License

This project is MIT licensed (see [LICENSE.md](LICENSE.md)).
