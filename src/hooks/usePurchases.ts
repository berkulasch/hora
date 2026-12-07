import { useEffect, useState } from 'react';
import {
  getCustomerInfo,
  hasPro,
  initPurchases,
  onCustomerInfoChange,
  resetPurchases,
} from '@/services/purchases';

/** Keeps RevenueCat in step with the signed-in Supabase user. Mount once at the root. */
export function usePurchasesIdentity(uid: string | undefined): void {
  useEffect(() => {
    if (uid) void initPurchases(uid);
    else void resetPurchases();
  }, [uid]);
}

/** Whether the current user has an active "Hora Pro" entitlement. Always false until purchases are enabled. */
export function useIsPro(): boolean {
  const [isPro, setIsPro] = useState(false);

  useEffect(() => {
    let mounted = true;
    void getCustomerInfo().then((info) => {
      if (mounted) setIsPro(hasPro(info));
    });
    const unsubscribe = onCustomerInfoChange((info) => setIsPro(hasPro(info)));
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return isPro;
}
