/**
 * The shape of the Solana JSON-RPC responses this indexer reads, and a minimal
 * client for them.
 *
 * Deliberately the raw RPC shapes rather than a client library's objects: the
 * indexer is the demonstration that PPV history is reconstructible from a
 * public RPC endpoint and the PPV SDK, with no privileged access and no
 * proprietary database. A dependency here would make that claim harder to
 * check, not easier.
 */

export type RpcInstruction = {
  programIdIndex: number;
  accounts: number[];
  data: string;
  stackHeight?: number | null;
};

export type RpcInnerInstructions = {
  /** Index of the outer instruction these were invoked from. */
  index: number;
  instructions: RpcInstruction[];
};

/**
 * The transaction formats this indexer reads.
 *
 * One JSON shape covers all three. Version 0 adds addresses loaded from lookup
 * tables, reported in `meta.loadedAddresses`. Version 1 (SIMD-0385) has no
 * lookup tables and carries its compute budget in `transactionConfig` instead
 * of in instructions, neither of which moves an event.
 */
export const SUPPORTED_TRANSACTION_VERSIONS: ReadonlyArray<"legacy" | number> = ["legacy", 0, 1];
export const MAX_SUPPORTED_TRANSACTION_VERSION = 1;

/** JSON-RPC's code for a transaction newer than the client said it can read. */
const UNSUPPORTED_TRANSACTION_VERSION = -32015;

export type RpcTransaction = {
  slot: number;
  blockTime: number | null;
  /** Absent only from a node that was not told which versions the client reads. */
  version?: "legacy" | number;
  transaction: {
    signatures: string[];
    message: {
      accountKeys: string[];
      instructions: RpcInstruction[];
      /** Version 0 only. */
      addressTableLookups?: Array<{ writableIndexes: number[]; readonlyIndexes: number[] }> | null;
    };
  };
  meta: {
    err: unknown | null;
    innerInstructions?: RpcInnerInstructions[] | null;
    loadedAddresses?: { writable: string[]; readonly: string[] } | null;
  } | null;
};

export type RpcSignatureEntry = {
  signature: string;
  slot: number;
  err: unknown | null;
  blockTime?: number | null;
};

export type SignaturePage = {
  /** Return signatures older than this one. Paging runs newest to oldest. */
  before?: string;
  limit?: number;
};

/**
 * Everything the indexer needs from a chain. Narrow on purpose: tests supply a
 * fixture implementation, and no test needs a validator to run.
 */
export type ChainSource = {
  signaturesForAddress(address: string, page?: SignaturePage): Promise<RpcSignatureEntry[]>;
  transaction(signature: string): Promise<RpcTransaction | null>;
};

export class RpcError extends Error {
  /** The JSON-RPC error code, when the endpoint answered with one. */
  readonly code: number | null;

  constructor(message: string, code: number | null = null) {
    super(message);
    this.name = "RpcError";
    this.code = code;
  }
}

/**
 * A transaction exists and this indexer cannot read all of it.
 *
 * Never skipped: whatever it did is part of the history, so a replay that went
 * on without it would present a partial history as the whole one.
 */
export class UnreadableTransactionError extends RpcError {
  readonly signature: string;

  constructor(signature: string, reason: string, code: number | null = null) {
    super(`transaction ${signature} cannot be read: ${reason}`, code);
    this.name = "UnreadableTransactionError";
    this.signature = signature;
  }
}

/** Its format is newer than this indexer. The remedy is an update, not a retry. */
export class UnsupportedTransactionVersionError extends UnreadableTransactionError {
  constructor(signature: string, version: string, code: number | null = null) {
    super(
      signature,
      `its version is ${version} and this indexer reads ${SUPPORTED_TRANSACTION_VERSIONS.join(", ")}`,
      code,
    );
    this.name = "UnsupportedTransactionVersionError";
  }
}

/**
 * Throws unless every instruction and account of a transaction can be resolved.
 *
 * An account index is a position in a list whose makeup depends on the version,
 * so a format that is only half understood does not fail: it names the wrong
 * program and reads as "no events here".
 */
export function assertReadableTransaction(tx: RpcTransaction): void {
  const signature = tx.transaction.signatures[0];
  if (!signature) throw new UnreadableTransactionError("(unsigned)", "it carries no signature");
  const version = tx.version ?? "legacy";
  if (!SUPPORTED_TRANSACTION_VERSIONS.includes(version)) {
    throw new UnsupportedTransactionVersionError(signature, String(version));
  }
  if (!tx.meta) throw new UnreadableTransactionError(signature, "the endpoint returned no execution metadata");
  if (tx.meta.err != null) return;
  if (!tx.meta.innerInstructions) {
    throw new UnreadableTransactionError(signature, "the endpoint did not record its inner instructions");
  }

  const lookups = tx.transaction.message.addressTableLookups ?? [];
  const loaded = tx.meta.loadedAddresses;
  const expected = lookups.reduce(
    (total, table) => total + table.writableIndexes.length + table.readonlyIndexes.length,
    0,
  );
  const provided = (loaded?.writable.length ?? 0) + (loaded?.readonly.length ?? 0);
  if (version !== 0 && expected + provided > 0) {
    throw new UnreadableTransactionError(signature, `version ${version} has no address lookup tables`);
  }
  if (expected > provided) {
    throw new UnreadableTransactionError(signature, "the endpoint did not resolve its lookup tables");
  }
  const keyCount = tx.transaction.message.accountKeys.length + provided;
  for (const { instructions } of tx.meta.innerInstructions) {
    for (const instruction of instructions) {
      if ([instruction.programIdIndex, ...instruction.accounts].some((index) => index >= keyCount)) {
        throw new UnreadableTransactionError(signature, "an instruction names an account outside its list");
      }
    }
  }
}

/** An `RpcError` the endpoint caused by rate limiting, after the retries ran out. */
export class RpcRateLimitError extends RpcError {
  readonly attempts: number;

  constructor(message: string, attempts: number) {
    super(message);
    this.name = "RpcRateLimitError";
    this.attempts = attempts;
  }
}

/* ------------------------------------------------ bounded 429 tolerance */

/**
 * The only status this client retries.
 *
 * Run 35465469908 completed the whole live custody matrix and then failed in
 * read-only history reconstruction, because `getTransaction` returned HTTP 429
 * once and this client threw on the first one. Replaying a lifecycle reads one
 * transaction per signature, so a run that sends more transactions is more
 * likely to trip a provider's per-second ceiling — precisely when the history
 * is most worth reading.
 */
export const RATE_LIMIT_STATUS = 429;

/** One request, then at most this many more. Never unbounded. */
export const RATE_LIMIT_MAX_RETRIES = 4;

/** Base delay before retry 1, 2, 3, 4. Doubling, and nothing beyond the last. */
export const RATE_LIMIT_BACKOFF_MS: readonly number[] = Object.freeze([500, 1000, 2000, 4000]);

/** No single wait exceeds this, however long `Retry-After` asks for. */
export const RATE_LIMIT_MAX_DELAY_MS = 8_000;

/**
 * The methods this source may send, and therefore the only ones it may retry.
 *
 * An allowlist. A read is safe to repeat because it changes nothing; that is
 * the entire justification for retrying at all, and it does not extend to a
 * method nobody has considered. `sendTransaction` and friends are absent
 * because this source has no business sending one — `httpChainSource` exposes
 * two read methods and `call` is not reachable from outside.
 */
export const READ_ONLY_METHODS: readonly string[] = Object.freeze([
  "getSignaturesForAddress",
  "getTransaction",
]);

/**
 * `Retry-After` in milliseconds, or null when it is absent or not sane.
 *
 * Both forms are accepted: delay-seconds and an HTTP date. An HTTP-date always
 * carries a day or month name, and `Date.parse` is far too willing without
 * that check — `Date.parse("-5")` is not NaN, it is a date in 5 BC, so a
 * negative delay-seconds would be read as a timestamp long past and quietly
 * accepted.
 */
export function parseRetryAfter(
  value: string | null | undefined,
  options: { now?: number; maxDelayMs?: number } = {},
): number | null {
  const now = options.now ?? Date.now();
  const maxDelayMs = options.maxDelayMs ?? RATE_LIMIT_MAX_DELAY_MS;
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === "") return null;

  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    if (!Number.isFinite(seconds)) return null;
    return Math.min(seconds * 1000, maxDelayMs);
  }

  if (!/[A-Za-z]/.test(text)) return null;
  const when = Date.parse(text);
  if (Number.isNaN(when)) return null;
  const delta = when - now;
  if (delta <= 0) return 0;
  return Math.min(delta, maxDelayMs);
}

/**
 * How long to wait before retry number `attempt` (1-based).
 *
 * `Retry-After` wins when the endpoint gave a sane one — it knows its own
 * window and we do not. Otherwise the doubling schedule applies with equal
 * jitter, so two clients that hit the limit together do not come back
 * together. `random: () => 1` yields exactly the documented schedule.
 */
export function rateLimitDelayMs(
  attempt: number,
  retryAfterHeader: string | null | undefined,
  options: { now?: number; random?: () => number } = {},
): number {
  const now = options.now ?? Date.now();
  const random = options.random ?? Math.random;
  const honoured = parseRetryAfter(retryAfterHeader, { now });
  if (honoured !== null) return honoured;
  const index = Math.max(1, Math.min(attempt, RATE_LIMIT_BACKOFF_MS.length)) - 1;
  const base = RATE_LIMIT_BACKOFF_MS[index] ?? RATE_LIMIT_MAX_DELAY_MS;
  const capped = Math.min(base, RATE_LIMIT_MAX_DELAY_MS);
  return Math.round(capped / 2 + random() * (capped / 2));
}

/**
 * One safe word for why a request never got an answer.
 *
 * Drawn from a fixed list rather than from the error's own text: a transport
 * error carries the full request, endpoint included, and a dedicated endpoint
 * may carry a credential in its URL. The message is classified, never quoted.
 */
export function transportReason(error: unknown): string {
  const candidate = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = String(candidate?.cause?.code ?? candidate?.code ?? "");
  const known: Record<string, string> = {
    ENOTFOUND: "the host could not be resolved",
    EAI_AGAIN: "the host could not be resolved",
    ECONNREFUSED: "the connection was refused",
    ECONNRESET: "the connection was reset",
    ETIMEDOUT: "the connection timed out",
    UND_ERR_CONNECT_TIMEOUT: "the connection timed out",
    UND_ERR_HEADERS_TIMEOUT: "the response headers timed out",
    UND_ERR_BODY_TIMEOUT: "the response body timed out",
    CERT_HAS_EXPIRED: "the TLS certificate is not valid",
    ERR_TLS_CERT_ALTNAME_INVALID: "the TLS certificate is not valid",
  };
  return known[code] ?? "the request could not be completed";
}

type Fetch = (input: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  headers?: { get(name: string): string | null } | null;
  json(): Promise<unknown>;
}>;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A `ChainSource` backed by an HTTP JSON-RPC endpoint.
 *
 * Reads tolerate a bounded run of HTTP 429 and nothing else. `sleep` and
 * `random` are injectable so the tests prove the schedule without spending it.
 */
export function httpChainSource(
  endpoint: string,
  options?: {
    commitment?: "confirmed" | "finalized";
    fetchImpl?: Fetch;
    maxRateLimitRetries?: number;
    sleepImpl?: (ms: number) => Promise<void>;
    random?: () => number;
    now?: () => number;
  },
): ChainSource {
  const commitment = options?.commitment ?? "confirmed";
  const doFetch = options?.fetchImpl ?? (globalThis.fetch as unknown as Fetch);
  if (!doFetch) throw new RpcError("no fetch implementation available");
  const maxRateLimitRetries = options?.maxRateLimitRetries ?? RATE_LIMIT_MAX_RETRIES;
  const doSleep = options?.sleepImpl ?? sleep;
  const random = options?.random ?? Math.random;
  const now = options?.now ?? Date.now;

  let nextId = 1;
  async function call<T>(method: string, params: unknown[]): Promise<T> {
    // Structural, not advisory. This function is not reachable from outside
    // the source, and the only two callers below name read methods; the guard
    // exists so a future edit that adds a third caller has to think about it.
    if (!READ_ONLY_METHODS.includes(method)) {
      throw new RpcError(
        `${method} is not a read method; this chain source sends reads only and cannot submit ` +
          "a transaction",
      );
    }

    for (let attempt = 0; ; attempt += 1) {
      let response;
      try {
        response = await doFetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
        });
      } catch (error) {
        // The endpoint may carry a credential in its URL and a transport error
        // quotes the whole request, so the reason is classified, never quoted.
        throw new RpcError(`${method} could not reach the configured RPC endpoint: ${transportReason(error)}`);
      }

      if (response.status === RATE_LIMIT_STATUS) {
        if (attempt >= maxRateLimitRetries) {
          throw new RpcRateLimitError(
            `${method} failed with HTTP ${RATE_LIMIT_STATUS} after ${attempt + 1} attempts. The ` +
              "configured RPC endpoint is rate limiting this client; this is a fact about the " +
              "endpoint and not about the chain.",
            attempt + 1,
          );
        }
        await doSleep(
          rateLimitDelayMs(attempt + 1, response.headers?.get?.("retry-after"), { now: now(), random }),
        );
        continue;
      }

      // Every other status, 4xx and 5xx alike, is final. A read that is
      // refused, unauthorized or served by a broken backend is not made
      // correct by asking again, and a retry loop over it hides the cause.
      if (!response.ok) throw new RpcError(`${method} failed with HTTP ${response.status}`);

      const body = (await response.json()) as { result?: T; error?: { code?: number; message?: string } };
      // A JSON-RPC error arrived with HTTP 200: the endpoint answered, and the
      // answer is "no". Retrying it is not proven safe, so it is not retried.
      if (body.error) {
        throw new RpcError(
          `${method} failed: ${body.error.message ?? "unknown error"}`,
          body.error.code ?? null,
        );
      }
      return body.result as T;
    }
  }

  return {
    async signaturesForAddress(address, page) {
      return call<RpcSignatureEntry[]>("getSignaturesForAddress", [
        address,
        { commitment, ...(page?.before ? { before: page.before } : {}), ...(page?.limit ? { limit: page.limit } : {}) },
      ]);
    },
    async transaction(signature) {
      try {
        return await call<RpcTransaction | null>("getTransaction", [
          signature,
          {
            commitment,
            encoding: "json",
            maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION,
          },
        ]);
      } catch (error) {
        if (error instanceof RpcError && error.code === UNSUPPORTED_TRANSACTION_VERSION) {
          throw new UnsupportedTransactionVersionError(
            signature,
            `newer than ${MAX_SUPPORTED_TRANSACTION_VERSION}`,
            error.code,
          );
        }
        throw error;
      }
    },
  };
}
