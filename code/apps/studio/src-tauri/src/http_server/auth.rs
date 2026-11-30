use axum::{
    extract::Request,
    http::{header, HeaderMap, HeaderValue, Method, StatusCode},
    response::{Html, IntoResponse, Redirect, Response},
    Json,
};
use serde::Serialize;
use serde_json::json;
use std::{
    collections::HashMap,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;

const APPROVAL_TIMEOUT: Duration = Duration::from_secs(120);
const SESSION_TIMEOUT: Duration = Duration::from_secs(8 * 60 * 60);
const LOGIN: &str = "/_mebaco/login";
const LOGIN_SCRIPT: &str = "/_mebaco/login.js";
const APPROVAL: &str = "/_mebaco/approval";

fn secret() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

#[derive(Default)]
pub(super) struct Auth {
    tokens: HashMap<Uuid, Token>,
    approvals: HashMap<Uuid, Approval>,
    sessions: HashMap<String, Instant>,
}

struct Token {
    value: String,
    expires: Instant,
    revoked: bool,
}

struct Approval {
    secret: String,
    expires: Instant,
    approved: bool,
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

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PendingApproval {
    request_id: Uuid,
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

    pub(super) fn session(&self, headers: &HeaderMap, cookie: &str) -> bool {
        headers
            .get_all(header::COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok())
            .flat_map(|value| value.split(';'))
            .filter_map(|item| item.trim().split_once('='))
            .any(|(name, value)| {
                name == cookie
                    && self
                        .sessions
                        .get(value)
                        .is_some_and(|expires| *expires > Instant::now())
            })
    }

    pub(super) fn pending(&mut self) -> Vec<PendingApproval> {
        self.approvals
            .retain(|_, approval| approval.expires > Instant::now());
        let mut pending: Vec<_> = self
            .approvals
            .iter()
            .filter(|(_, approval)| !approval.approved)
            .map(|(id, approval)| PendingApproval {
                request_id: *id,
                remaining_seconds: remaining(approval.expires),
            })
            .collect();
        pending.sort_by_key(|item| (item.remaining_seconds, item.request_id));
        pending
    }

    pub(super) fn approve(&mut self, id: Uuid) -> Result<(), String> {
        let approval = self
            .approvals
            .get_mut(&id)
            .filter(|approval| approval.expires > Instant::now())
            .ok_or("The browser approval request has expired or does not exist.")?;
        approval.approved = true;
        Ok(())
    }
}

fn equal_secret(left: &str, right: &str) -> bool {
    use subtle::ConstantTimeEq;
    bool::from(left.as_bytes().ct_eq(right.as_bytes()))
}

pub(super) fn login_redirect(uri: &axum::http::Uri) -> Response {
    let next = uri.path_and_query().map_or("/", |value| value.as_str());
    let query = url::form_urlencoded::Serializer::new(String::new())
        .append_pair("next", next)
        .finish();
    Redirect::to(&format!("{LOGIN}?{query}")).into_response()
}

pub(super) fn browser_route(
    auth: &mut Auth,
    request: &Request,
    cookie: &str,
    origin_matches: bool,
) -> Response {
    let response = match (request.method(), request.uri().path()) {
        (&Method::GET, LOGIN) => Html(include_str!("approval.html")).into_response(),
        (&Method::GET, LOGIN_SCRIPT) => (
            [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
            include_str!("approval.js"),
        )
            .into_response(),
        (&Method::POST, APPROVAL) if origin_matches => {
            auth.approvals
                .retain(|_, approval| approval.expires > Instant::now());
            if auth.approvals.len() >= 16 {
                return StatusCode::TOO_MANY_REQUESTS.into_response();
            }
            let request_id = Uuid::new_v4();
            let secret = secret();
            auth.approvals.insert(
                request_id,
                Approval {
                    secret: secret.clone(),
                    expires: Instant::now() + APPROVAL_TIMEOUT,
                    approved: false,
                },
            );
            Json(json!({ "requestId": request_id, "secret": secret })).into_response()
        }
        (&Method::GET, APPROVAL) => {
            let Some((id, secret)) = request
                .headers()
                .get(header::AUTHORIZATION)
                .and_then(|value| value.to_str().ok())
                .and_then(|value| value.strip_prefix("Bearer "))
                .and_then(|value| value.split_once('.'))
                .and_then(|(id, secret)| Uuid::parse_str(id).ok().map(|id| (id, secret)))
            else {
                return StatusCode::UNAUTHORIZED.into_response();
            };
            let Some(approval) = auth.approvals.get(&id).filter(|approval| {
                approval.expires > Instant::now() && equal_secret(&approval.secret, secret)
            }) else {
                return StatusCode::GONE.into_response();
            };
            if !approval.approved {
                return StatusCode::ACCEPTED.into_response();
            }
            auth.approvals.remove(&id);
            auth.sessions.retain(|_, expires| *expires > Instant::now());
            let secret = self::secret();
            auth.sessions
                .insert(secret.clone(), Instant::now() + SESSION_TIMEOUT);
            let value = format!(
                "{cookie}={secret}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={}",
                SESSION_TIMEOUT.as_secs()
            );
            let mut response = StatusCode::NO_CONTENT.into_response();
            response.headers_mut().insert(
                header::SET_COOKIE,
                HeaderValue::from_str(&value).expect("cookie contains ASCII"),
            );
            response
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    };
    let mut response = response;
    response.headers_mut().insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static("default-src 'none'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"));
    response
}
