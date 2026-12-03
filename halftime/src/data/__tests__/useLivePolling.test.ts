import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPollingController, type PollingState } from "../useLivePolling";

describe("createPollingController", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test("does not poll when disabled", async () => {
        const onPoll = vi.fn().mockResolvedValue(undefined);
        const ctrl = createPollingController({
            enabled: false,
            intervalMs: 1000,
            onPoll,
            getVisibilityState: () => "visible",
        });

        ctrl.start();
        await vi.advanceTimersByTimeAsync(5000);
        expect(onPoll).not.toHaveBeenCalled();
        ctrl.stop();
    });

    test("pauses when hidden and polls immediately on return to visible", async () => {
        let visibility: DocumentVisibilityState = "hidden";
        const onPoll = vi.fn().mockResolvedValue(undefined);
        const ctrl = createPollingController({
            enabled: true,
            intervalMs: 1000,
            onPoll,
            getVisibilityState: () => visibility,
        });

        ctrl.start();
        await vi.advanceTimersByTimeAsync(3000);
        expect(onPoll).not.toHaveBeenCalled();

        visibility = "visible";
        ctrl.handleVisibilityChange();
        await vi.advanceTimersByTimeAsync(0);
        expect(onPoll).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1000);
        expect(onPoll).toHaveBeenCalledTimes(2);
        ctrl.stop();
    });

    test("applies exponential backoff on consecutive errors", async () => {
        let latestState: PollingState = {
            lastSyncedTs: null,
            isPolling: false,
            consecutiveErrors: 0,
        };
        const onPoll = vi.fn().mockRejectedValue(new Error("upstream down"));
        const ctrl = createPollingController({
            enabled: true,
            intervalMs: 1000,
            maxBackoffMultiplier: 4,
            onPoll,
            onStateChange: (s) => {
                latestState = s;
            },
            getVisibilityState: () => "visible",
        });

        ctrl.start();
        // First scheduled tick at 1000ms -> fails -> consecutiveErrors = 1
        await vi.advanceTimersByTimeAsync(1000);
        expect(onPoll).toHaveBeenCalledTimes(1);
        expect(latestState.consecutiveErrors).toBe(1);

        // Next tick waits 2000ms (2^1 * 1000)
        await vi.advanceTimersByTimeAsync(1500);
        expect(onPoll).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(500);
        expect(onPoll).toHaveBeenCalledTimes(2);
        expect(latestState.consecutiveErrors).toBe(2);

        ctrl.stop();
    });
});
