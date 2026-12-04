/**
 * Visibility-aware real-time polling hook with exponential backoff and
 * per-request AbortController cancellation.
 *
 * Uses setTimeout scheduling after each run completes so slow upstream calls
 * never stack overlapping requests. Pauses when document.visibilityState is
 * not "visible" and triggers an immediate poll on return to "visible".
 */

import { useEffect, useRef, useState } from "react";

export interface PollingControllerOptions {
    enabled: boolean;
    intervalMs: number;
    maxBackoffMultiplier?: number;
    immediate?: boolean;
    onPoll: (signal: AbortSignal) => Promise<void>;
    onStateChange?: (state: PollingState) => void;
    getVisibilityState?: () => DocumentVisibilityState;
}

export interface PollingState {
    lastSyncedTs: number | null;
    isPolling: boolean;
    consecutiveErrors: number;
}

export interface PollingController {
    start: () => void;
    stop: () => void;
    triggerNow: () => void;
    handleVisibilityChange: () => void;
}

/**
 * Pure scheduler controller for visibility-aware polling with backoff.
 * Separated from React so it can be unit-tested deterministically with fake timers.
 */
export function createPollingController(
    options: PollingControllerOptions,
): PollingController {
    const maxMultiplier = options.maxBackoffMultiplier ?? 4;
    const getVisibility =
        options.getVisibilityState ??
        (() =>
            typeof document !== "undefined" ? document.visibilityState : "visible");

    let stopped = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let activeAbort: AbortController | null = null;
    let inFlight = false;
    let state: PollingState = {
        lastSyncedTs: null,
        isPolling: false,
        consecutiveErrors: 0,
    };

    const emit = (next: PollingState) => {
        state = next;
        options.onStateChange?.(state);
    };

    const clearTimer = () => {
        if (timerId !== null) {
            clearTimeout(timerId);
            timerId = null;
        }
    };

    const scheduleNext = () => {
        clearTimer();
        if (stopped || !options.enabled || getVisibility() !== "visible") {
            return;
        }
        const multiplier = Math.min(maxMultiplier, 2 ** state.consecutiveErrors);
        const delay = options.intervalMs * multiplier;
        timerId = setTimeout(() => {
            void runOnce();
        }, delay);
    };

    const runOnce = async () => {
        if (stopped || !options.enabled || inFlight || getVisibility() !== "visible") {
            return;
        }
        clearTimer();
        inFlight = true;
        const controller = new AbortController();
        activeAbort = controller;
        emit({ ...state, isPolling: true });

        try {
            await options.onPoll(controller.signal);
            if (!stopped && !controller.signal.aborted) {
                emit({
                    lastSyncedTs: Date.now(),
                    isPolling: false,
                    consecutiveErrors: 0,
                });
            }
        } catch {
            if (!stopped && !controller.signal.aborted) {
                emit({
                    ...state,
                    isPolling: false,
                    consecutiveErrors: state.consecutiveErrors + 1,
                });
            }
        } finally {
            inFlight = false;
            if (activeAbort === controller) {
                activeAbort = null;
            }
            if (state.isPolling) {
                emit({ ...state, isPolling: false });
            }
            scheduleNext();
        }
    };

    return {
        start() {
            if (!options.enabled) {
                return;
            }
            stopped = false;
            if (getVisibility() === "visible") {
                if (options.immediate) {
                    void runOnce();
                } else {
                    scheduleNext();
                }
            }
        },
        stop() {
            stopped = true;
            clearTimer();
            if (activeAbort !== null) {
                activeAbort.abort();
                activeAbort = null;
            }
        },
        triggerNow() {
            if (!stopped && options.enabled) {
                void runOnce();
            }
        },
        handleVisibilityChange() {
            if (stopped || !options.enabled) {
                return;
            }
            if (getVisibility() !== "visible") {
                clearTimer();
                if (activeAbort !== null) {
                    activeAbort.abort();
                    activeAbort = null;
                }
                return;
            }
            void runOnce();
        },
    };
}

export interface UseLivePollingOptions {
    enabled: boolean;
    intervalMs: number;
    maxBackoffMultiplier?: number;
    immediate?: boolean;
    onPoll: (signal: AbortSignal) => Promise<void>;
}

/** React hook wrapping createPollingController with document visibility listener. */
export function useLivePolling(
    options: UseLivePollingOptions,
): PollingState & { triggerNow: () => void } {
    const [state, setState] = useState<PollingState>({
        lastSyncedTs: null,
        isPolling: false,
        consecutiveErrors: 0,
    });
    const onPollRef = useRef(options.onPoll);
    onPollRef.current = options.onPoll;
    const ctrlRef = useRef<PollingController | null>(null);

    useEffect(() => {
        if (!options.enabled) {
            return;
        }
        const controller = createPollingController({
            enabled: options.enabled,
            intervalMs: options.intervalMs,
            maxBackoffMultiplier: options.maxBackoffMultiplier,
            immediate: options.immediate,
            onPoll: (signal) => onPollRef.current(signal),
            onStateChange: setState,
        });
        ctrlRef.current = controller;
        controller.start();

        const onVis = () => controller.handleVisibilityChange();
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", onVis);
        }
        return () => {
            if (typeof document !== "undefined") {
                document.removeEventListener("visibilitychange", onVis);
            }
            controller.stop();
            if (ctrlRef.current === controller) {
                ctrlRef.current = null;
            }
        };
    }, [options.enabled, options.intervalMs, options.maxBackoffMultiplier, options.immediate]);

    return {
        ...state,
        triggerNow: () => ctrlRef.current?.triggerNow(),
    };
}
