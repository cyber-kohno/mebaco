use axum::http::{header, HeaderMap};
use serde::Serialize;
use std::{
    collections::HashMap,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

fn secret() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

#[derive(Default)]
pub(super) struct Auth {
    tokens: HashMap<Uuid, Token>,
}

struct Token {
    value: String,
    expires: Instant,
    revoked: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct IssuedToken {
    token_id: Uuid,
    token: String,
    expires_at: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TokenStatus {
    state: &'static str,
    remaining_seconds: u64,
}

fn remaining(expires: Instant) -> u64 {
    expires
        .saturating_duration_since(Instant::now())
        .as_nanos()
        .div_ceil(1_000_000_000) as u64
}

impl Auth {
    pub(super) fn issue(&mut self, seconds: u32) -> Result<IssuedToken, String> {
        if !(1..=86400).contains(&seconds) {
            return Err("expiresInSeconds must be between 1 and 86400.".into());
        }
        if self.tokens.len() >= 4096 {
            self.tokens
                .retain(|_, token| !token.revoked && token.expires > Instant::now());
        }
        if self.tokens.len() >= 4096 {
            return Err("Too many tokens are active for this server.".into());
        }
        let duration = Duration::from_secs(seconds.into());
        let expires_at = (SystemTime::now() + duration)
            .duration_since(UNIX_EPOCH)
            .map_err(|error| error.to_string())?;
        let expires_at =
            time::OffsetDateTime::from_unix_timestamp_nanos(expires_at.as_nanos() as i128)
                .map_err(|error| error.to_string())?
                .format(&time::format_description::well_known::Rfc3339)
                .map_err(|error| error.to_string())?;
        let token_id = Uuid::new_v4();
        let token = secret();
        self.tokens.insert(
            token_id,
            Token {
                value: token.clone(),
                expires: Instant::now() + duration,
                revoked: false,
            },
        );
        Ok(IssuedToken {
            token_id,
            token,
            expires_at,
        })
    }

    pub(super) fn token_status(&self, id: Uuid) -> TokenStatus {
        let Some(token) = self.tokens.get(&id) else {
            return TokenStatus {
                state: "unknown",
                remaining_seconds: 0,
            };
        };
        let seconds = remaining(token.expires);
        if token.revoked {
            TokenStatus {
                state: "revoked",
                remaining_seconds: 0,
            }
        } else if seconds == 0 {
            TokenStatus {
                state: "expired",
                remaining_seconds: 0,
            }
        } else {
            TokenStatus {
                state: "active",
                remaining_seconds: seconds,
            }
        }
    }

    pub(super) fn revoke(&mut self, id: Uuid) -> Result<(), String> {
        let token = self.tokens.get_mut(&id).ok_or("Unknown tokenId.")?;
        token.revoked = true;
        token.value.clear();
        Ok(())
    }

    pub(super) fn bearer(&self, headers: &HeaderMap) -> bool {
        let Some((scheme, value)) = headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.split_once(' '))
        else {
            return false;
        };
        scheme.eq_ignore_ascii_case("bearer")
            && value.len() == 64
            && self.tokens.values().any(|token| {
                !token.revoked
                    && token.expires > Instant::now()
                    && equal_secret(&token.value, value)
            })
    }
}

fn equal_secret(left: &str, right: &str) -> bool {
    use subtle::ConstantTimeEq;
    bool::from(left.as_bytes().ct_eq(right.as_bytes()))
}
