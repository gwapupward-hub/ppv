# Letting someone else check a record (PD-07)

**Design only. Nothing here is built or authorized.** No program change is needed to check the *current* version: the programs store
its hashes and signatures. Earlier versions exist only in transaction history.

## What a match shows, and what it cannot

| A match shows | It never shows |
| --- | --- |
| proof of a file: these exact bytes were recorded no later than this time | that the content is true, original or good, or that this wallet was *first*: anyone can copy a public hash into a later proof |
| text: the same content under [canonicalization v1](../../canonicalization-v1.md). Spacing and key order do not count | that it was byte for byte the same |
| proof: this wallet recorded it | who a person is, or who made or owns the work. For an agreement: who proposed the current text |
| both wallets signed this version, at the two signature times. **Only those times date an agreement**: revising keeps the original creation time | that they had authority, understood it, or that a court will enforce it |
| the record is executed, cancelled or revoked now | that anything was delivered, accepted or paid |
| | on devnet: that the record will still exist tomorrow |

The last line of every result repeats this in one sentence.

## Two ways to check

| | Public check | Shared link |
| --- | --- | --- |
| For | anyone who already has the file or text | someone who should *see* the agreement |
| Shows | match, no match, revoked; version, wallets, times | the same, and the parts the sharer chose |
| Account or wallet | none | none |
| Server learns | the record's address and the visitor's network address; never the file or its hash | who shared, which record, the size, when it is opened and from which network address; not the key |
| Ends | when the chain record does | on expiry or withdrawal |

### Public check

1. The page takes a receipt number or record address, and a file or text.
2. The server returns the chain record. **The browser computes the hash and compares. Nothing about the file is sent.**
3. It reads the chain through GWAP's provider. "Check it yourself" gives the address and a small command for any other provider, so a careful visitor need not trust GWAP. The page itself is served by GWAP.

Searching *by hash* is not offered. That does not make it impossible: anyone can search the public chain for a hash.

### Shared link

`https://app.gwapspot.com/check/s/<id>#<key>`

1. The sharer chooses parts, an end date (default 7 days, at most 90) and sees a preview.
2. The browser encrypts that copy with a fresh random key (AES-256-GCM, Web Crypto) and uploads only the encrypted copy.
3. The key is in the part after `#`. Browsers do not send that part to servers, so GWAP's server does not receive it. The visitor still trusts the page GWAP serves.
4. The page removes the key from the address bar, decrypts, recomputes both hashes and compares with the chain.
5. Withdrawing deletes the copy. **What someone has already seen or saved cannot be taken back**, and the page says so.

Anyone with the whole link can open it. An optional code, sent by another way, helps against forwarded links.

## Showing only part

| Level | How | Needs |
| --- | --- | --- |
| Status only | public check | nothing new |
| Text *or* terms | they are two separate hashes, so one can be shown and checked without the other. The text may itself contain the terms, and no program checks that the two agree | nothing new |
| Single clauses | the signed document contains the root of a salted hash tree over its clauses; a share reveals chosen clauses with their salts | a new document format, agreed *before* signing. Canonicalization v1 is frozen and stays; existing agreements cannot do this |

Without the other hash's content, the page must say "terms not shown", not "verified". Hashes of short or guessable text can be
found by trying. The new format should add a random value; for v1 the risk stays and must be disclosed.

## Versions, names, files

* **Version:** a check passes only if both signatures name the same version and the same two hashes as the record. Otherwise it says which is missing. An old version shows "does not match the current version". Saying *which* earlier version needs transaction history and is left out.
* **.gwap names:** wallets sign, names do not. Show the wallet, and beside it "uses the name x.gwap *today*". A name may have moved since. A name lookup that fails must not turn a match into a failure.
* **Files:** SHA-256 over the raw bytes, tagged as a file in the proof's context, so that a file and a text are not confused if the proof was made with GWAP's tool. The program accepts any value. Large files need a streaming hash library; browsers have none built in. Limit 2 GB.

## Interfaces

| Request | Who | Returns |
| --- | --- | --- |
| `GET /api/ppv/check/{address or receipt}` | anyone | cluster, slot, time read, kind, hashes, version, state, signatures, revocation |
| `POST /api/ppv/shares` | a party, signed in | `{id, expiresAt}`; body: record address, encrypted copy (at most 64 KB), end date |
| `GET /api/ppv/shares/{id}` | anyone with the link | encrypted copy and record address |
| `DELETE /api/ppv/shares/{id}` | the creator | 204 |
| `GET /api/ppv/shares` | signed in | own open links, without content |

`id` is 128 random bits. Unknown, expired and withdrawn give the same 404. No answer is cached. SDK: `verifyRecord({connection, address, content?, terms?, file?})` returns a
fixed set of results: `match`, `mismatch`, `partial`, `pending`, `one_signature`, `expired`, `cancelled`, `revoked`, `not_found`, `wrong_program`, `wrong_cluster`, `unavailable`. **An error is never shown as "no match".**

## Threats

| Threat | Answer | Left over |
| --- | --- | --- |
| Guessing links | 128-bit id, 256-bit key, same 404 | none known |
| Collecting public records | they are public on chain already; 30 checks a minute per address, 300 per network | a patient reader gets chain data |
| A link in a chat preview, log or history | key after `#`; no preview content; `no-referrer`; key removed from the bar | browser extensions; synced history before removal |
| Forged page or screenshot | the page tells people to open the address themselves; "check it yourself" | people trust pictures |
| Old result shown as new | each result has the slot and time and is read live | copies |
| Lookalike record from another program | check that the owner is PPV's program and that the address derives from the record's own fields | none known |
| The programs are upgraded and records change meaning | show who can upgrade; Core and Commerce signers are [still open](release-gates.md) (TA-12) | **trust in the signers** |
| Withdrawn shares in backups | encrypted, key never stored; backups expire | the encrypted copy until then |
| Changed server answer | outside check with another provider | users rarely do it |
| Script injected into the page | text shown as text only; strict content policy enforced on this page; no analytics or other scripts | the policy today only reports |
| Harmful content behind GWAP's address | size limit, text only, no links made clickable, report button | GWAP's server cannot read the copy, so it can only remove it |
| Sharing against the other party's wish | the sharer confirms; the other party is told in the terms | a party can always copy its own contract. **Decision FD-LB-70** |
| Knowing who checks | no account, no file data; addresses only for limits, kept one hour | the provider sees connections |

## Using it

* First words: **Match**, **Does not match**, or **Could not check**. Then what it means, then details.
* Never color alone; results announced to screen readers; works by keyboard, at 400 percent zoom, and on a phone. Target: WCAG 2.2 AA, tested with people.
* A large, permanent "test network" notice until mainnet.
* Target: a first-time visitor understands a result within one minute. Not measured.

## Acceptance tests

| Id | Must hold |
| --- | --- |
| VT-1 | Same file: match. One byte changed: no match. In Chrome, Firefox and Safari |
| VT-2 | No request carries the file, its hash or the link key (recorded traffic) |
| VT-3 | Without login or wallet, all public checks work; all share writes are refused |
| VT-4 | Signatures on different versions, one signature, cancelled, revoked, expired: each its own result |
| VT-5 | Provider down or wrong cluster: "could not check", never "does not match" |
| VT-6 | Unknown, expired, withdrawn links cannot be told apart, also by time taken |
| VT-7 | A changed encrypted copy, or one attached to another record, is refused |
| VT-8 | A stranger cannot create, list or withdraw links for a record |
| VT-9 | Terms not shared: no result says the terms match |
| VT-10 | A name that moved or cannot be looked up does not change the result |
| VT-11 | Limits hold per address and network; a blocked visitor gets a clear message |
| VT-12 | The command-line check agrees with the page for all test records |
| VT-13 | Escrow absent or failing: everything above still passes |
| VT-14 | Account deletion withdraws all of its links |
| VT-15 | Accessibility checks and five people from outside |

## Size

New code without tests, estimated. Time is decided by decisions and review, not by writing.

| Part | Size | Depends on |
| --- | --- | --- |
| A. Public check of texts, results, command | small: about 600 lines | honest wording (FD-LB-59) |
| B. Files | small: about 250 lines and one library | A |
| C. Shared links | medium: about 900 lines | A; storage and deletion rules in force |
| D. Single clauses | medium: new document format, SDK, app | people asking for it |

**Recommendation: A and B first.** They need no stored content at all. C after the privacy work is released. D only on demand.

| Class | What |
| --- | --- |
| Verified | what the programs store; two separate hashes; frozen format; today's proof check is owner-only (receipts have a public page); the content policy only reports |
| Estimated | sizes, limits, times |
| Unresolved | FD-LB-69, 70; whether sharing personal data needs more than a notice |
