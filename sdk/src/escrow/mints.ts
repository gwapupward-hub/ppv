import type { Address } from "./pdas.js";

/**
 * The tokens a PPV client will open or fund an agreement in.
 *
 * This is a client rule. The program accepts any Classic SPL mint, so another
 * client can still open an agreement in a token that is not listed here, and a
 * seller's client must call {@link requireSupportedMint} before it shows such an
 * agreement as safe to accept.
 *
 * A listed token is not risk-free. The issuer of USDC can freeze any token
 * account, a vault included, and a frozen vault pays nobody until it is thawed.
 */
export const CLUSTERS = ["mainnet-beta", "devnet", "localnet"] as const;
export type Cluster = (typeof CLUSTERS)[number];

/** https://developers.circle.com/stablecoins/usdc-contract-addresses */
export const SUPPORTED_MINTS: Readonly<Record<Exclude<Cluster, "localnet">, Readonly<Record<Address, string>>>> =
  Object.freeze({
    "mainnet-beta": Object.freeze({ EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC" }),
    devnet: Object.freeze({ "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU": "USDC" }),
  });

/** A local validator has no real tokens, so it takes any mint. */
export function isSupportedMint(cluster: Cluster, mint: Address): boolean {
  if (cluster === "localnet") return true;
  return Object.hasOwn(SUPPORTED_MINTS, cluster) && Object.hasOwn(SUPPORTED_MINTS[cluster], mint);
}

export function requireSupportedMint(cluster: Cluster, mint: Address): void {
  if (!isSupportedMint(cluster, mint)) throw new RangeError(`${mint} is not a supported token on ${cluster}`);
}
