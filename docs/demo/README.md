# Demo video

**[Watch the 3-minute walkthrough](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing)**
— 2:59, 1920×1080, narrated. It is hosted on Google Drive rather than committed here.

> The Drive sharing setting must be **Anyone with the link**, otherwise the player asks for access.

It is a scripted take of the real product, not a mock-up, and it is one continuous flow: the
listing created on camera is the listing the buyer locks, releases and pays out later in the
same video.

| Time | Screen | Beat |
|---|---|---|
| 0:00 | landing, hero tabs (Lock → Inspect → Release → Meter) | the model in three steps |
| 0:32 | seller desk → link ready | the seller names the item, picks *Sell or rent*, sets 0.5 CKB and 0.1/unit, adds two photos, publishes |
| 1:02 | that same link | the buyer locks 0.5 CKB, pays, and the receipt flips to "funds secured, not captured" |
| 1:35 | proof drawer + state matrix | the merchant node implementation detail: hold invoice, payer payment, statuses, no on-chain transaction per trade |
| 2:03 | release → settlement; seller copy → payout | the preimage settles the hold, the seller payout invoice is paid, hash shown |
| 2:34 | `/rent` meter, wallet dialog | per-unit keysend, capped; JoyID/OKX/UniSat identity |

The video runs on the CKB rail. The cWBTC token rail and the cancel branch are not in this cut;
both are documented in [evidence/](../evidence/README.md).