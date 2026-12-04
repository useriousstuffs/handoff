# Evidence — 2026-12-04 — Real FNN v0.10.1 testnet (CKB)

> This is the real testnet proof, separate from the mock-RUSD UI demo.
> **Asset:** CKB (`Fibt`). **Not yet:** real RUSD channels/payments.

## Environment

- Fiber **v0.10.1** Windows binaries (`fnn.exe`, `fnn-cli.exe`)
- Two local testnet nodes: escrow RPC `8227` / P2P `8228`, payer RPC `8237` / P2P `8238`
- Chain hash `0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606`
- CKB RPC: `https://testnet.ckbapp.dev/`
- Faucet: Nervos Pudge `https://faucet.nervos.org/` (API `https://faucet-api.nervos.org/claim_events`)

Public node addresses (no private keys committed):

```
escrow: ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdlsp4ghcdgdsc4camcqy5cr83dhgehj6gc03ka8
payer:  ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqtn00x47gahkqj053ljxutk6sfceytv3qqeatkj0
```

Faucet claims (100,000 CKB each, committed):

```
escrow: 0x7cf103f65b42a1eec444870b5c46eb76d2573235609d491f9756e8e3715c0474
payer:  0x38b24b5aab185e2cdf188ee03b82a1d5b65fb36abc8c4cd354552b77caa079e7
```

## Channel

```
channel_id: 0xa109cae2e53d5afdcf751e173831f94b62ce71d832b5e5bcdda3e3b7c6ade735
outpoint:   0xa50139df68bba78bad29fcc1a4a8e63637cadae913c971278765cdc44612926e00000000
funding:    500 CKB
state:      ChannelReady (private)
```

After restarting both nodes, the channel and balances persisted.

## Real hold invoice — settle

```
payment_hash: 0xa771ae4fbb84b63acacd5787b95f7e8ae6f10d18b471546645449484dc4163e7
amount:       5 CKB (0x1dcd6500)
invoice:      Open -> Received -> Paid
payment:      Created -> Inflight -> Success
```

`settle_invoice` revealed the preimage client-side; the receiver invoice became `Paid`,
the payer payment became `Success`.

## Real hold invoice — cancel

```
payment_hash: 0x5e6fd89d5751250d0654eb88b0a0d2fc683c6f4812cbf7596cf87b9a90d08112
amount:       2 CKB (0xbebc200)
invoice:      Open -> Received -> Cancelled
payment:      Created -> Inflight -> Failed
```

## Channel balances after

```
payer:  local 0x932622b00 (395 CKB)   remote 0x1dcd6500 (5 CKB)
escrow: local 0x1dcd6500 (5 CKB)      remote 0x932622b00 (395 CKB)
```

The 5 CKB settlement moved exactly; the cancelled 2 CKB returned.

## Public relay note

`bottle` and `bracer` accepted TCP connections, but this Windows node never received
their Fiber `Init` (RPC: “Peer’s feature not found, waiting for peer to send Init
message”). Setting a unique node name and a loopback announced address fixed Init for
the **local** peer pair; the public relays still did not complete. A public IP /
announced address on a VPS is the next thing to try for public routing.

## Reproduce

The smoke script used for this proof is
`C:\Users\HP\Documents\handoff-design-import\real-testnet-flow.mjs` (not committed; it
expects the two RPC endpoints and a ready channel).
