pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

#[cfg(test)]
mod tests;

declare_id!("H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf");

#[program]
pub mod reviews {
    #[allow(unused_imports)]
    use super::*;
}
