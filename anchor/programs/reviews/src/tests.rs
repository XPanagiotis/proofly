#[cfg(test)]
mod tests {
    use crate::state::*;
    use anchor_lang::Space;

    const DISC: usize = 8;

    #[test]
    fn account_sizes_match_spec() {
        assert_eq!(DISC + Issuer::INIT_SPACE, 160);
        assert_eq!(DISC + Event::INIT_SPACE, 151);
        assert_eq!(DISC + Session::INIT_SPACE, 197);
        assert_eq!(DISC + Topic::INIT_SPACE, 103);
        assert_eq!(DISC + Credential::INIT_SPACE, 124);
        assert_eq!(DISC + Review::INIT_SPACE, 178);
    }

    #[test]
    fn enum_indices_are_locked() {
        assert_eq!(EventKind::Workshop as u8, 0);
        assert_eq!(EventKind::Talk as u8, 1);
        assert_eq!(EventKind::Meetup as u8, 2);
        assert_eq!(EventKind::Course as u8, 3);
        assert_eq!(EventKind::Conference as u8, 4);
        assert_eq!(CredentialKind::Participation.seed(), [0]);
        assert_eq!(CredentialKind::Expertise.seed(), [1]);
        // Borsh index == seed byte
        let mut bytes = Vec::new();
        anchor_lang::AnchorSerialize::serialize(&CredentialKind::Expertise, &mut bytes).unwrap();
        assert_eq!(bytes, vec![1]);
    }
}
