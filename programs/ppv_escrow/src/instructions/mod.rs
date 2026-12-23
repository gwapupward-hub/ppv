pub mod approve_settlement;
pub mod cancel;
pub mod custody;
pub mod decide_proof;
pub mod delivery;
pub mod expire;
pub mod fund;
pub mod initialize_agreement;
pub mod mark_completed;
pub mod milestone;
pub mod open_dispute;
pub mod pause;
pub mod refund;
pub mod release;
pub mod resolve_dispute;
pub mod select_counterparty;
pub mod settle;
pub mod settlement_proof;
pub mod split_dispute;
pub mod submit_proof;
pub mod terms;

// Anchor's `#[program]` macro resolves the generated `__client_accounts_*`
// modules through these globs, so each handler carries its own name rather than
// four ambiguous `handler`s.
pub use approve_settlement::*;
pub use cancel::*;
pub use decide_proof::*;
pub use expire::*;
pub use fund::*;
pub use initialize_agreement::*;
pub use mark_completed::*;
pub use milestone::*;
pub use open_dispute::*;
pub use pause::*;
pub use refund::*;
pub use release::*;
pub use resolve_dispute::*;
pub use select_counterparty::*;
pub use settle::*;
pub use settlement_proof::*;
pub use split_dispute::*;
pub use submit_proof::*;
pub use terms::*;
