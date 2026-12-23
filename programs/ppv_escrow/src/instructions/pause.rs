//! Holding back new business.
//!
//! An upgrade waits out a time lock of up to 72 hours. Without this, anyone
//! could keep funding agreements in a program already known to be broken. The
//! pause is read by the two instructions that take on new obligations and by
//! nothing that delivers, approves, pays, refunds, expires, releases, disputes
//! or divides.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::bpf_loader_upgradeable;

use crate::constants::PAUSE_SEED;
use crate::errors::EscrowError;
use crate::events::{IngressPaused, PauseAuthoritySet};
use crate::state::{IngressPause, PAUSE_SCHEMA_VERSION};

/// The caller must pass the pause address even when no pause account exists, so
/// leaving it out cannot be mistaken for "not paused". An address nobody has
/// created yet is not paused.
pub fn require_ingress_open(pause: &UncheckedAccount, now: i64) -> Result<()> {
    if pause.owner != &crate::ID {
        return Ok(());
    }
    IngressPause::try_deserialize(&mut &pause.try_borrow_data()?[..])?.require_open(now)
}

#[event_cpi]
#[derive(Accounts)]
pub struct CreatePause<'info> {
    pub upgrade_authority: Signer<'info>,
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        init,
        payer = payer,
        space = 8 + IngressPause::INIT_SPACE,
        seeds = [PAUSE_SEED],
        bump
    )]
    pub pause: Account<'info, IngressPause>,
    #[account(
        seeds = [crate::ID.as_ref()],
        seeds::program = bpf_loader_upgradeable::ID,
        bump,
        constraint = program_data.upgrade_authority_address == Some(upgrade_authority.key())
            @ EscrowError::NotTheUpgradeAuthority,
    )]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_pause(ctx: Context<CreatePause>, authority: Pubkey) -> Result<()> {
    let set_by = ctx.accounts.upgrade_authority.key();
    IngressPause::require_valid_authority(&authority, &set_by)?;
    let pause = &mut ctx.accounts.pause;
    pause.schema_version = PAUSE_SCHEMA_VERSION;
    pause.bump = ctx.bumps.pause;
    pause.authority = authority;
    pause.paused_until = 0;
    pause.reserved = [0; 32];
    emit_cpi!(PauseAuthoritySet {
        authority,
        set_by,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct SetPauseAuthority<'info> {
    pub upgrade_authority: Signer<'info>,
    #[account(mut, seeds = [PAUSE_SEED], bump = pause.bump)]
    pub pause: Account<'info, IngressPause>,
    #[account(
        seeds = [crate::ID.as_ref()],
        seeds::program = bpf_loader_upgradeable::ID,
        bump,
        constraint = program_data.upgrade_authority_address == Some(upgrade_authority.key())
            @ EscrowError::NotTheUpgradeAuthority,
    )]
    pub program_data: Account<'info, ProgramData>,
}

pub fn handle_set_pause_authority(
    ctx: Context<SetPauseAuthority>,
    authority: Pubkey,
) -> Result<()> {
    let set_by = ctx.accounts.upgrade_authority.key();
    IngressPause::require_valid_authority(&authority, &set_by)?;
    ctx.accounts.pause.authority = authority;
    emit_cpi!(PauseAuthoritySet {
        authority,
        set_by,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}

#[event_cpi]
#[derive(Accounts)]
pub struct PauseIngress<'info> {
    pub authority: Signer<'info>,
    #[account(mut, seeds = [PAUSE_SEED], bump = pause.bump)]
    pub pause: Account<'info, IngressPause>,
}

pub fn handle_pause_ingress(ctx: Context<PauseIngress>, seconds: i64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let authority = ctx.accounts.authority.key();
    let paused_until = ctx
        .accounts
        .pause
        .require_pausable(&authority, seconds, now)?;
    ctx.accounts.pause.paused_until = paused_until;
    emit_cpi!(IngressPaused {
        authority,
        paused_until,
        timestamp: now,
    });
    Ok(())
}
