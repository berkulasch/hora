import { Platform } from 'react-native';
import Purchases, {
  CustomerInfo,
  LOG_LEVEL,
  PurchasesOffering,
  PurchasesPackage,
} from 'react-native-purchases';

/**
 * In-app purchases via RevenueCat ("Hora Pro" subscription).
 *
 * The native SDK ships in the binary now so a paywall can later be turned on
 * with an OTA update. Until `EXPO_PUBLIC_REVENUECAT_IOS_KEY` is set (EAS env,
 * "production"), every function here is a safe no-op and nobody is Pro.
 *
 * RevenueCat setup: one entitlement with identifier `pro`, attached to the
 * App Store subscription products, exposed through the "default" offering.
 */
export const PRO_ENTITLEMENT = 'pro';

const API_KEY = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : undefined;

export const isPurchasesEnabled = !!API_KEY;

let configured = false;

/** Configures the SDK for this user, or switches user if already configured. */
export async function initPurchases(uid: string): Promise<void> {
  if (!API_KEY) return;
  try {
    if (!configured) {
      if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.WARN);
      Purchases.configure({ apiKey: API_KEY, appUserID: uid });
      configured = true;
    } else {
      await Purchases.logIn(uid);
    }
  } catch {
    // Purchases must never block the app; Pro simply stays off.
  }
}

/** Call on sign-out so the next account doesn't inherit the previous entitlement. */
export async function resetPurchases(): Promise<void> {
  if (!configured) return;
  try {
    if (!(await Purchases.isAnonymous())) await Purchases.logOut();
  } catch {
    // ignore
  }
}

export function hasPro(info: CustomerInfo | null | undefined): boolean {
  return !!info?.entitlements.active[PRO_ENTITLEMENT];
}

export async function getCustomerInfo(): Promise<CustomerInfo | null> {
  if (!configured) return null;
  try {
    return await Purchases.getCustomerInfo();
  } catch {
    return null;
  }
}

export function onCustomerInfoChange(cb: (info: CustomerInfo) => void): () => void {
  if (!configured) return () => {};
  Purchases.addCustomerInfoUpdateListener(cb);
  return () => {
    Purchases.removeCustomerInfoUpdateListener(cb);
  };
}

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  if (!configured) return null;
  try {
    return (await Purchases.getOfferings()).current;
  } catch {
    return null;
  }
}

/** Returns the updated customer info, or null if the user cancelled. Throws on real errors. */
export async function purchasePackage(pkg: PurchasesPackage): Promise<CustomerInfo | null> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return customerInfo;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return null;
    throw e;
  }
}

/** Required by App Review for subscriptions: a visible "Restore Purchases" action. */
export async function restorePurchases(): Promise<CustomerInfo | null> {
  if (!configured) return null;
  return Purchases.restorePurchases();
}
