import { describe, expect, it, vi } from "vitest";
import { FiberRpcClient } from "@/lib/fiber/rpc";

const reply = (result: unknown) =>
  new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("list_channels response shape", () => {
  it("accepts a flag-less ChannelReady and a pipe-joined transitional flag string", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      reply({
        channels: [
          {
            // ChannelReady carries no flags at all: ChannelState is a
            // tag/content enum, so `state_flags` is absent.
            channel_id: "0x01",
            state: { state_name: "ChannelReady" },
            local_balance: "0x1",
            remote_balance: "0x0",
          },
          {
            channel_id: "0x02",
            state: { state_name: "NegotiatingFunding", state_flags: "OUR_INIT_SENT|INIT_SENT" },
            local_balance: "0x1",
            remote_balance: "0x0",
          },
          {
            channel_id: "0x03",
            // The Fiber docs show the same field as an array; both shapes must parse.
            state: { state_name: "NegotiatingFunding", state_flags: ["OUR_INIT_SENT", "INIT_SENT"] },
            local_balance: "0x1",
            remote_balance: "0x0",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const channels = await new FiberRpcClient("http://127.0.0.1:1").listChannels();
    expect(channels.channels).toHaveLength(3);
    expect(channels.channels[0]?.state?.state_flags).toBeUndefined();
    expect(channels.channels[1]?.state?.state_flags).toBe("OUR_INIT_SENT|INIT_SENT");
    expect(channels.channels[2]?.state?.state_flags).toEqual(["OUR_INIT_SENT", "INIT_SENT"]);

    vi.unstubAllGlobals();
  });
});
