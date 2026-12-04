'use client';

/** The shekel/dollar rate for client components; the root layout provides it from getUsdRate(). */
import { createContext, useContext } from 'react';
import { FALLBACK_USD_RATE } from './usdRate';

const UsdRateContext = createContext<number>(FALLBACK_USD_RATE);

export function UsdRateProvider({ rate, children }: { rate: number; children: React.ReactNode }) {
  return <UsdRateContext.Provider value={rate}>{children}</UsdRateContext.Provider>;
}

export function useUsdRate(): number {
  return useContext(UsdRateContext);
}
