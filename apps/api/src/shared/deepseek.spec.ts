import { callDeepSeek } from "./deepseek";

describe("DeepSeek transport", () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env;

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = originalEnv;
  });

  const rejectWith = (error: Error) => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(error) as unknown as typeof global.fetch;
  };

  it("turns a stalled request into a gateway error instead of waiting forever", async () => {
    process.env = { ...originalEnv, DEEPSEEK_TIMEOUT_MS: "1500" };
    const timeout = Object.assign(new Error("timed out"), {
      name: "TimeoutError",
    });
    rejectWith(timeout);

    await expect(callDeepSeek("key", {})).rejects.toThrow(
      "DeepSeek did not answer within 2 seconds. Retry the request."
    );
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.deepseek.com/chat/completions",
      expect.objectContaining({ signal: expect.anything() })
    );
  });

  it("passes other transport failures through", async () => {
    const failure = new Error("socket hang up");
    rejectWith(failure);

    await expect(callDeepSeek("key", {})).rejects.toBe(failure);
  });
});
