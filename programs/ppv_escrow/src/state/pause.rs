//! A pause that can only hold back new business, and only for a while.

use anchor_lang::prelude::*;

use crate::errors::EscrowError;

pub const PAUSE_SCHEMA_VERSION: u8 = 1;

/// One pause ends by itself after at most this long, and the next may not start
/// until this long after it ended. A stolen pause key can therefore stop new
/// business half the time and nothing else, ever.
pub const MAX_PAUSE_SECONDS: i64 = 72 * 60 * 60;

#[account]
#[derive(InitSpace)]
pub struct IngressPause {
    pub schema_version: u8,
    pub bump: u8,
    /// May pause. Named by the program's upgrade authority and never the same.
    pub authority: Pubkey,
    /// The last paused second, or zero if there never was a pause.
    pub paused_until: i64,
    pub reserved: [u8; 32],
}

impl IngressPause {
    pub fn require_open(&self, now: i64) -> Result<()> {
        require!(now > self.paused_until, EscrowError::IngressPaused);
        Ok(())
    }

    /// Returns the last second of the new pause.
    pub fn require_pausable(&self, signer: &Pubkey, seconds: i64, now: i64) -> Result<i64> {
        require_keys_eq!(*signer, self.authority, EscrowError::NotThePauseAuthority);
        require!(
            (1..=MAX_PAUSE_SECONDS).contains(&seconds),
            EscrowError::InvalidPause
        );
        require!(
            self.paused_until == 0 || now > self.paused_until.saturating_add(MAX_PAUSE_SECONDS),
            EscrowError::PauseCoolingDown
        );
        Ok(now.checked_add(seconds).ok_or(EscrowError::Overflow)?)
    }

    pub fn require_valid_authority(authority: &Pubkey, upgrade_authority: &Pubkey) -> Result<()> {
        require!(
            *authority != Pubkey::default() && authority != upgrade_authority,
            EscrowError::InvalidPauseAuthority
        );
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_000_000;

    #[test]
    fn a_pause_is_bounded_ends_by_itself_and_cannot_be_chained() {
        let key = Pubkey::new_unique();
        let mut p = IngressPause {
            schema_version: PAUSE_SCHEMA_VERSION,
            bump: 255,
            authority: key,
            paused_until: 0,
            reserved: [0; 32],
        };
        assert!(p.require_open(NOW).is_ok());
        assert!(p.require_pausable(&Pubkey::new_unique(), 10, NOW).is_err());
        for seconds in [i64::MIN, -1, 0, MAX_PAUSE_SECONDS + 1] {
            assert!(p.require_pausable(&key, seconds, NOW).is_err());
        }
        let until = p.require_pausable(&key, MAX_PAUSE_SECONDS, NOW).unwrap();
        assert_eq!(until, NOW + MAX_PAUSE_SECONDS);
        p.paused_until = until;
        assert!(p.require_open(until).is_err());
        assert!(p.require_open(until + 1).is_ok());
        let again = until + MAX_PAUSE_SECONDS;
        assert!(p.require_pausable(&key, 1, NOW + 1).is_err());
        assert!(p.require_pausable(&key, 1, again).is_err());
        assert!(p.require_pausable(&key, 1, again + 1).is_ok());
    }

    #[test]
    fn the_pause_key_is_real_and_separate() {
        let (upgrade, pause) = (Pubkey::new_unique(), Pubkey::new_unique());
        assert!(IngressPause::require_valid_authority(&pause, &upgrade).is_ok());
        assert!(IngressPause::require_valid_authority(&upgrade, &upgrade).is_err());
        assert!(IngressPause::require_valid_authority(&Pubkey::default(), &upgrade).is_err());
    }
}
