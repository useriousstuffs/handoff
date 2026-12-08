import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ErrorScenario,
  HandoffItem,
  createOrderForHandoff,
  getAssetLabel,
  setAssetLabel,
  setFeeBps,
  setHoldWindowHours,
} from '../domain/escrow';
import { EDGE_CASE_HANDOFFS, SEED_HANDOFFS } from '../data/seedHandoffs';
import {
  cancelOrderApi,
  createHandoffApi,
  createOrderApi,
  designErrorMessage,
  errorScenarioFor,
  loadHandoffsApi,
  setPayoutInvoiceApi,
  updateHandoffApi,
  payOrderApi,
  releaseOrderApi,
  syncOrderApi,
} from './api';

const STORAGE_KEY = 'handoff_escrow_state_v1';

interface PersistedState {
  handoffs: HandoffItem[];
  demoMode: boolean;
  demoWalletBalanceRusd: string;
}

interface HandoffContextValue {
  handoffs: HandoffItem[];
  demoMode: boolean;
  assetLabel: string;
  /** Seller fee in basis points, from deployment config. */
  feeBps: number;
  /** Hold invoice window in hours, from the server's final_expiry_delta. */
  holdWindowHours: number;
  demoWalletBalanceRusd: string;
  /** Buyer wallet address from the CCC connector, or null when not connected. */
  walletAddress: string | null;
  setWalletAddress: (address: string | null) => void;
  isBusyId: string | null;
  busyActionLabel: string | null;
  getHandoff: (id: string) => HandoffItem | undefined;
  setDemoMode: (enabled: boolean) => void;
  createHandoff: (input: {
    title: string;
    description: string;
    mode: 'SALE' | 'RENT' | 'BOTH';
    priceRusd: string;
    rentPriceRusd?: string;
    meetupPlace: string;
    meetupStartsAt: string;
    meetupEndsAt: string;
    images: string[];
  }) => Promise<HandoffItem>;
  lockFunds: (handoffId: string) => Promise<void>;
  payWithDemoWallet: (handoffId: string) => Promise<void>;
  releaseFunds: (handoffId: string) => Promise<void>;
  cancelAndRefund: (handoffId: string) => Promise<void>;
  createNewHold: (handoffId: string) => Promise<void>;
  refreshStatus: (handoffId: string) => Promise<void>;
  /** Save the seller's payout invoice; rejects with the server's validation message. */
  setPayoutInvoice: (handoffId: string, payoutInvoice: string) => Promise<void>;
  /** Update the mode and prices of an open listing; rejects with the server message. */
  updateListing: (
    handoffId: string,
    input: { mode: 'SALE' | 'RENT' | 'BOTH'; salePrice?: string; rentPrice?: string }
  ) => Promise<void>;
  setScenario: (handoffId: string, scenario: ErrorScenario) => void;
  applyMatrixState: (
    handoffId: string,
    config: {
      handoffStatus: HandoffItem['status'];
      orderStatus: NonNullable<HandoffItem['order']>['status'] | null;
      errorScenario?: ErrorScenario;
    }
  ) => void;
  resetDemoData: () => void;
}

const HandoffContext = createContext<HandoffContextValue | null>(null);

function loadInitialState(): PersistedState {
  if (typeof window === 'undefined') {
    return {
      handoffs: SEED_HANDOFFS,
      demoMode: true,
      demoWalletBalanceRusd: '5,000',
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        handoffs: SEED_HANDOFFS,
        demoMode: true,
        demoWalletBalanceRusd: '5,000',
      };
    }
    const parsed = JSON.parse(raw) as PersistedState;
    if (!Array.isArray(parsed.handoffs)) {
      throw new Error('Invalid persisted handoffs');
    }
    return {
      handoffs: parsed.handoffs,
      demoMode: typeof parsed.demoMode === 'boolean' ? parsed.demoMode : true,
      demoWalletBalanceRusd: parsed.demoWalletBalanceRusd || '5,000',
    };
  } catch {
    return {
      handoffs: SEED_HANDOFFS,
      demoMode: true,
      demoWalletBalanceRusd: '5,000',
    };
  }
}



export function HandoffProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [isBusyId, setIsBusyId] = useState<string | null>(null);
  const [busyActionLabel, setBusyActionLabel] = useState<string | null>(null);
  // Buyer identity from the wallet connector. Deliberately not persisted: a page
  // reload asks the connector again rather than trusting a stale localStorage value.
  const [walletAddress, setWalletAddressState] = useState<string | null>(null);
  const setWalletAddress = useCallback((address: string | null) => {
    setWalletAddressState((prev) => (prev === address ? prev : address));
  }, []);
  // Ticker for amounts; hydrated from the node's configured asset.
  const [assetLabel, setAssetLabelState] = useState(getAssetLabel());
  // Fee and hold window are server config, not design copy: hydrate them so the
  // receipt never claims "1%" when FEE_BPS says something else.
  const [deployment, setDeployment] = useState({ feeBps: 100, holdWindowHours: 24 });

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  // The payer affordance and the amount ticker are server capabilities, not
  // client preferences: hydrate both so a deployment with DEMO_PAYER=false shows
  // the external-wallet flow, and DEMO_ASSET=CKB labels amounts in CKB. This uses
  // /api/health because asset/demo flags are config and must survive a node outage.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { data?: { demoPayer?: boolean; asset?: string; feeBps?: number; holdWindowHours?: number } } | null) => {
        const demoPayer = payload?.data?.demoPayer;
        const asset = payload?.data?.asset;
        const feeBps = payload?.data?.feeBps;
        const holdWindowHours = payload?.data?.holdWindowHours;
        if (cancelled) return;
        if (typeof asset === 'string') {
          setAssetLabel(asset);
          setAssetLabelState(getAssetLabel());
        }
        if (typeof feeBps === 'number' || typeof holdWindowHours === 'number') {
          // Domain strings (state copy) read these module values, so set them before the
          // state update that triggers the re-render.
          if (typeof feeBps === 'number') setFeeBps(feeBps);
          if (typeof holdWindowHours === 'number') setHoldWindowHours(holdWindowHours);
          setDeployment((prev) => ({
            feeBps: typeof feeBps === 'number' ? feeBps : prev.feeBps,
            holdWindowHours:
              typeof holdWindowHours === 'number' ? holdWindowHours : prev.holdWindowHours,
          }));
        }
        if (typeof demoPayer !== 'boolean') return;
        setState((prev) =>
          prev.demoMode === demoPayer ? prev : { ...prev, demoMode: demoPayer }
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab synchronization (two tabs open edge case)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as PersistedState;
          if (Array.isArray(parsed.handoffs)) {
            setState(parsed);
          }
        } catch {
          // Ignore malformed event
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const getHandoff = useCallback(
    (id: string) => {
      const found = state.handoffs.find((h) => h.id === id);
      if (found) return found;
      if (id === 'h-coldcard-5') {
        const coldcard = state.handoffs.find((h) => h.title.includes('Coldcard'));
        if (coldcard) return coldcard;
      }
      return EDGE_CASE_HANDOFFS[id];
    },
    [state.handoffs]
  );

  const upsertHandoff = useCallback((updated: HandoffItem) => {
    setState((prev) => {
      const exists = prev.handoffs.some((h) => h.id === updated.id);
      const nextHandoffs = exists
        ? prev.handoffs.map((h) => (h.id === updated.id ? updated : h))
        : [updated, ...prev.handoffs];
      return { ...prev, handoffs: nextHandoffs };
    });
  }, []);

  const loadHandoffs = useCallback(async () => {
    try {
      const loaded = await loadHandoffsApi();
      setState((prev) => ({ ...prev, handoffs: loaded }));
    } catch {
      // Keep the local snapshot if the API/mock node is unavailable.
    }
  }, []);

  const setPayoutInvoice = useCallback(
    async (handoffId: string, payoutInvoice: string) => {
      // The server validates currency, asset and the exact net amount; a rejection
      // propagates with its message so the seller sees why.
      await setPayoutInvoiceApi(handoffId, payoutInvoice);
      await loadHandoffs();
    },
    [loadHandoffs]
  );

  useEffect(() => {
    void loadHandoffs();
  }, [loadHandoffs]);

  const setDemoMode = useCallback((enabled: boolean) => {
    setState((prev) => ({ ...prev, demoMode: enabled }));
  }, []);

  const createHandoff = useCallback(
    async (input: {
      title: string;
      description: string;
      mode: 'SALE' | 'RENT' | 'BOTH';
      priceRusd: string;
      rentPriceRusd?: string;
      meetupPlace: string;
      meetupStartsAt: string;
      meetupEndsAt: string;
      images: string[];
    }): Promise<HandoffItem> => {
      const item = await createHandoffApi(input);
      setState((prev) => ({ ...prev, handoffs: [item, ...prev.handoffs] }));
      return item;
    },
    []
  );

  const updateListing = useCallback(
    async (
      handoffId: string,
      input: { mode: 'SALE' | 'RENT' | 'BOTH'; salePrice?: string; rentPrice?: string }
    ) => {
      // The server owns the guards (open listing, no active order, no running meter) and
      // returns a plain-language message when it refuses.
      const updated = await updateHandoffApi(handoffId, input);
      upsertHandoff(updated);
    },
    [upsertHandoff]
  );

  const lockFunds = useCallback(
    async (handoffId: string) => {
      const target = getHandoff(handoffId);
      if (!target) return;
      setIsBusyId(handoffId);
      setBusyActionLabel('Creating hold invoice…');
      try {
        const order = await createOrderApi(target.id, walletAddress);
        upsertHandoff({ ...target, status: 'RESERVED', order });
      } catch (error) {
        const fallback = target.order ?? createOrderForHandoff(target);
        upsertHandoff({
          ...target,
          order: {
            ...fallback,
            errorScenario: errorScenarioFor(error),
            ...(designErrorMessage(error) ? { errorMessage: designErrorMessage(error)! } : {}),
          },
        });
      } finally {
        setIsBusyId(null);
        setBusyActionLabel(null);
      }
    },
    [getHandoff, upsertHandoff, walletAddress]
  );

  const payWithDemoWallet = useCallback(
    async (handoffId: string) => {
      const target = getHandoff(handoffId);
      if (!target?.order) return;
      setIsBusyId(handoffId);
      setBusyActionLabel(`Locking ${getAssetLabel()} in Fiber hold…`);
      try {
        let order = await payOrderApi(target.order.id);
        // Settlement is asynchronous: the payment can still be Inflight when this
        // returns. Poll the order so the buyer sees "Funds secured" instead of
        // staying on "Awaiting" after their money has actually moved.
        if (order.status === 'AWAITING_PAYMENT') {
          setBusyActionLabel('Waiting for the hold to confirm…');
          for (let attempt = 0; attempt < 15 && order.status === 'AWAITING_PAYMENT'; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            order = await syncOrderApi(target.order.id).catch(() => order);
          }
        }
        upsertHandoff({ ...target, status: 'RESERVED', order });
      } catch (error) {
        upsertHandoff({
          ...target,
          order: {
            ...target.order,
            errorScenario: errorScenarioFor(error),
            ...(designErrorMessage(error) ? { errorMessage: designErrorMessage(error)! } : {}),
          },
        });
      } finally {
        setIsBusyId(null);
        setBusyActionLabel(null);
      }
    },
    [getHandoff, upsertHandoff]
  );

  const releaseFunds = useCallback(
    async (handoffId: string) => {
      const target = getHandoff(handoffId);
      if (!target?.order) return;
      setIsBusyId(handoffId);
      setBusyActionLabel('Settling hold invoice…');
      try {
        const order = await releaseOrderApi(target.order.id);
        upsertHandoff({ ...target, status: 'SOLD', order });
      } catch {
        upsertHandoff({
          ...target,
          order: { ...target.order, errorScenario: 'RELEASE_FAILED' },
        });
      } finally {
        setIsBusyId(null);
        setBusyActionLabel(null);
      }
    },
    [getHandoff, upsertHandoff]
  );

  const cancelAndRefund = useCallback(
    async (handoffId: string) => {
      const target = getHandoff(handoffId);
      if (!target?.order) return;
      setIsBusyId(handoffId);
      setBusyActionLabel(`Cancelling hold & returning ${getAssetLabel()}…`);
      try {
        const order = await cancelOrderApi(target.order.id);
        upsertHandoff({ ...target, status: 'OPEN', order });
      } catch {
        upsertHandoff({
          ...target,
          order: { ...target.order, errorScenario: 'CANCEL_FALLBACK' },
        });
      } finally {
        setIsBusyId(null);
        setBusyActionLabel(null);
      }
    },
    [getHandoff, upsertHandoff]
  );

  const createNewHold = useCallback(
    async (handoffId: string) => {
      const target = getHandoff(handoffId);
      if (!target) return;
      setIsBusyId(handoffId);
      setBusyActionLabel('Preparing fresh hold invoice…');
      try {
        const order = await createOrderApi(target.id, walletAddress);
        upsertHandoff({ ...target, status: 'RESERVED', order });
      } catch {
        const fallback = target.order ?? createOrderForHandoff(target);
        upsertHandoff({
          ...target,
          status: 'OPEN',
          order: { ...fallback, errorScenario: 'EXPIRED_WHILE_POLLING' },
        });
      } finally {
        setIsBusyId(null);
        setBusyActionLabel(null);
      }
    },
    [getHandoff, upsertHandoff, walletAddress]
  );


  const refreshStatus = useCallback(
    async (handoffId: string) => {
      const target = getHandoff(handoffId);
      if (!target) return;

      // A failed action can leave a placeholder order that never reached the node.
      // Syncing it would 404 forever, so re-read the listing from the server instead.
      if (!target.order || target.order.errorScenario) {
        setIsBusyId(handoffId);
        setBusyActionLabel('Re-reading listing…');
        try {
          await loadHandoffs();
        } finally {
          setIsBusyId(null);
          setBusyActionLabel(null);
        }
        return;
      }

      setIsBusyId(handoffId);
      setBusyActionLabel('Checking Fiber escrow status…');
      try {
        const order = await syncOrderApi(target.order.id);
        const status =
          order.status === 'RELEASED'
            ? 'SOLD'
            : order.status === 'CANCELLED' || order.status === 'EXPIRED'
              ? 'OPEN'
              : 'RESERVED';
        upsertHandoff({ ...target, status, order });
      } catch (error) {
        upsertHandoff({
          ...target,
          order: {
            ...target.order,
            errorScenario: errorScenarioFor(error),
            ...(designErrorMessage(error) ? { errorMessage: designErrorMessage(error)! } : {}),
          },
        });
      } finally {
        setIsBusyId(null);
        setBusyActionLabel(null);
      }
    },
    [getHandoff, loadHandoffs, upsertHandoff]
  );

  const setScenario = useCallback(
    (handoffId: string, scenario: ErrorScenario) => {
      const target = getHandoff(handoffId);
      if (!target) return;
      const order = target.order ?? createOrderForHandoff(target);
      upsertHandoff({
        ...target,
        order: {
          ...order,
          errorScenario: scenario,
        },
      });
    },
    [getHandoff, upsertHandoff]
  );

  const applyMatrixState = useCallback(
    (
      handoffId: string,
      config: {
        handoffStatus: HandoffItem['status'];
        orderStatus: NonNullable<HandoffItem['order']>['status'] | null;
        errorScenario?: ErrorScenario;
      }
    ) => {
      const target = getHandoff(handoffId);
      if (!target) return;

      if (!config.orderStatus) {
        upsertHandoff({
          ...target,
          status: config.handoffStatus,
          order: null,
        });
        return;
      }

      const base = target.order ?? createOrderForHandoff(target);
      const nowIso = new Date().toISOString();
      const map: Record<
        NonNullable<HandoffItem['order']>['status'],
        Pick<NonNullable<HandoffItem['order']>, 'invoiceStatus' | 'paymentStatus'>
      > = {
        AWAITING_PAYMENT: { invoiceStatus: 'Open', paymentStatus: 'Created' },
        HELD: { invoiceStatus: 'Received', paymentStatus: 'Inflight' },
        RELEASED: { invoiceStatus: 'Paid', paymentStatus: 'Success' },
        CANCELLED: { invoiceStatus: 'Cancelled', paymentStatus: 'Failed' },
        EXPIRED: { invoiceStatus: 'Expired', paymentStatus: 'Created' },
      };

      upsertHandoff({
        ...target,
        status: config.handoffStatus,
        order: {
          ...base,
          status: config.orderStatus,
          invoiceStatus: map[config.orderStatus].invoiceStatus,
          paymentStatus: map[config.orderStatus].paymentStatus,
          heldAt:
            config.orderStatus === 'HELD' || config.orderStatus === 'RELEASED'
              ? base.heldAt || nowIso
              : null,
          settledAt: config.orderStatus === 'RELEASED' ? nowIso : null,
          cancelledAt: config.orderStatus === 'CANCELLED' ? nowIso : null,
          errorScenario: config.errorScenario ?? 'NONE',
        },
      });
    },
    [getHandoff, upsertHandoff]
  );

  const resetDemoData = useCallback(() => {
    setState({
      handoffs: SEED_HANDOFFS,
      demoMode: true,
      demoWalletBalanceRusd: '5,000',
    });
    void loadHandoffs();
  }, [loadHandoffs]);

  return (
    <HandoffContext.Provider
      value={{
        handoffs: state.handoffs,
        demoMode: state.demoMode,
        assetLabel,
        feeBps: deployment.feeBps,
        holdWindowHours: deployment.holdWindowHours,
        demoWalletBalanceRusd: state.demoWalletBalanceRusd,
        walletAddress,
        setWalletAddress,
        isBusyId,
        busyActionLabel,
        getHandoff,
        setDemoMode,
        createHandoff,
        lockFunds,
        payWithDemoWallet,
        releaseFunds,
        cancelAndRefund,
        createNewHold,
        refreshStatus,
        setPayoutInvoice,
        updateListing,
        setScenario,
        applyMatrixState,
        resetDemoData,
      }}
    >
      {children}
    </HandoffContext.Provider>
  );
}

export function useHandoffStore(): HandoffContextValue {
  const ctx = useContext(HandoffContext);
  if (!ctx) {
    throw new Error('useHandoffStore must be used inside HandoffProvider');
  }
  return ctx;
}
