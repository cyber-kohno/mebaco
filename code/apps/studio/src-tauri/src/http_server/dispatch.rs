use super::auth::{self, Auth};
use axum::{
    body::{to_bytes, Body},
    extract::{Request, State},
    http::{header, HeaderName, HeaderValue, Method, StatusCode},
    response::{IntoResponse, Redirect, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::ipc::Channel;
use tokio::sync::{oneshot, Semaphore};
use tokio_util::io::ReaderStream;
use uuid::Uuid;

pub(super) type Routes = matchit::Router<HashMap<Method, String>>;
type MultiMap = HashMap<String, Vec<String>>;

pub(super) struct HttpState {
    pub base_url: String,
    pub origin: String,
    pub authority: String,
    pub default_authority: Option<String>,
    pub dev_proxy_origin: Option<String>,
    pub protected: bool,
    pub browser_auth: bool,
    pub static_root: Option<PathBuf>,
    pub routes: Routes,
    pub cors: HashSet<HeaderValue>,
    pub channel: Channel<RouteRequest>,
    pub cookie: String,
    pub auth: Mutex<Auth>,
    pub pending: Mutex<HashMap<Uuid, oneshot::Sender<Option<RouteResponse>>>>,
    pub concurrency: Semaphore,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RouteRequest {
    request_id: Uuid,
    handler: String,
    request: RequestData,
}

#[derive(Clone, Serialize)]
struct RequestData {
    method: String,
    path: String,
    params: HashMap<String, String>,
    query: MultiMap,
    headers: MultiMap,
    body: Option<Value>,
}

#[derive(Deserialize)]
pub struct RouteResponse {
    status: u16,
    #[serde(default)]
    headers: HashMap<String, String>,
    #[serde(default, deserialize_with = "present_value")]
    body: Option<Value>,
}

fn present_value<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<Value>, D::Error> {
    Value::deserialize(deserializer).map(Some)
}

const MAX_BODY: usize = 1024 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);

pub(super) async fn handle(State(state): State<Arc<HttpState>>, req: Request) -> Response {
    let authority = req
        .uri()
        .authority()
        .map(|value| value.as_str())
        .or_else(|| {
            req.headers()
                .get(header::HOST)
                .and_then(|value| value.to_str().ok())
        });
    if !authority.is_some_and(|value| {
        value.eq_ignore_ascii_case(&state.authority)
            || state
                .default_authority
                .as_ref()
                .is_some_and(|host| value.eq_ignore_ascii_case(host))
    }) {
        return StatusCode::MISDIRECTED_REQUEST.into_response();
    }
    let supplied_origin = req.headers().get(header::ORIGIN);
    let cors_origin = supplied_origin
        .filter(|value| state.cors.contains(*value))
        .cloned();
    let origin_matches = supplied_origin
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| {
            value == state.origin || Some(value) == state.dev_proxy_origin.as_deref()
        });
    let mut response = if req.method() == Method::OPTIONS
        && req
            .headers()
            .contains_key(header::ACCESS_CONTROL_REQUEST_METHOD)
    {
        preflight(&state, &req, cors_origin.is_some())
    } else {
        respond(&state, req, origin_matches).await
    };
    let headers = response.headers_mut();
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    headers.insert(
        header::X_FRAME_OPTIONS,
        HeaderValue::from_static("SAMEORIGIN"),
    );
    headers.append(header::VARY, HeaderValue::from_static("Origin"));
    if let Some(origin) = cors_origin {
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
    }
    response
}

fn preflight(state: &HttpState, request: &Request, allowed: bool) -> Response {
    if !allowed {
        return StatusCode::FORBIDDEN.into_response();
    }
    let Ok(matched) = state.routes.at(request.uri().path()) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let Some(method) = request
        .headers()
        .get(header::ACCESS_CONTROL_REQUEST_METHOD)
        .and_then(|method| Method::from_bytes(method.as_bytes()).ok())
    else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    if !matched.value.contains_key(&method) {
        return StatusCode::METHOD_NOT_ALLOWED.into_response();
    }
    let supported_headers = request
        .headers()
        .get_all(header::ACCESS_CONTROL_REQUEST_HEADERS)
        .iter()
        .all(|value| {
            value.to_str().is_ok_and(|value| {
                value.split(',').all(|name| {
                    matches!(
                        name.trim().to_ascii_lowercase().as_str(),
                        "authorization" | "content-type"
                    )
                })
            })
        });
    if !supported_headers {
        return StatusCode::FORBIDDEN.into_response();
    }
    (
        StatusCode::NO_CONTENT,
        [
            (
                header::ACCESS_CONTROL_ALLOW_METHODS,
                HeaderValue::from_str(method.as_str()).expect("HTTP method"),
            ),
            (
                header::ACCESS_CONTROL_ALLOW_HEADERS,
                HeaderValue::from_static("Authorization, Content-Type"),
            ),
            (
                header::VARY,
                HeaderValue::from_static(
                    "Access-Control-Request-Method, Access-Control-Request-Headers",
                ),
            ),
        ],
    )
        .into_response()
}

async fn respond(state: &HttpState, req: Request, origin_matches: bool) -> Response {
    let path = req.uri().path();
    if path == "/_mebaco" || path.starts_with("/_mebaco/") {
        if !state.browser_auth {
            return StatusCode::NOT_FOUND.into_response();
        }
        let Ok(mut auth) = state.auth.lock() else {
            return StatusCode::SERVICE_UNAVAILABLE.into_response();
        };
        return auth::browser_route(&mut auth, &req, &state.cookie, origin_matches);
    }
    let (bearer, session) = if state.protected {
        let Ok(auth) = state.auth.lock() else {
            return StatusCode::SERVICE_UNAVAILABLE.into_response();
        };
        (
            auth.bearer(req.headers()),
            state.browser_auth && auth.session(req.headers(), &state.cookie),
        )
    } else {
        (false, false)
    };
    if let Ok(matched) = state.routes.at(path) {
        let Some(handler) = matched.value.get(req.method()) else {
            let mut methods: Vec<_> = matched.value.keys().map(Method::as_str).collect();
            methods.sort_unstable();
            return (
                StatusCode::METHOD_NOT_ALLOWED,
                [(header::ALLOW, methods.join(", "))],
            )
                .into_response();
        };
        let same_origin_request = origin_matches
            || (!req.headers().contains_key(header::ORIGIN)
                && matches!(*req.method(), Method::GET | Method::HEAD)
                && req
                    .headers()
                    .get("sec-fetch-site")
                    .is_some_and(|site| site == "same-origin" || site == "none"));
        if state.protected && !(bearer || (session && same_origin_request)) {
            return unauthorized();
        }
        let Some(params) = matched
            .params
            .iter()
            .map(|(key, value)| {
                percent_encoding::percent_decode_str(value)
                    .decode_utf8()
                    .ok()
                    .map(|value| (key.to_string(), value.into_owned()))
            })
            .collect::<Option<HashMap<_, _>>>()
        else {
            return StatusCode::BAD_REQUEST.into_response();
        };
        let path = path.to_string();
        return dispatch_route(state, req, handler.clone(), path, params).await;
    }
    if let Some(root) = state.static_root.as_deref() {
        if !matches!(*req.method(), Method::GET | Method::HEAD) {
            return StatusCode::NOT_FOUND.into_response();
        }
        if state.protected && !session && !bearer {
            return if req
                .headers()
                .get("sec-fetch-mode")
                .is_some_and(|mode| mode == "navigate")
                || req
                    .headers()
                    .get(header::ACCEPT)
                    .and_then(|value| value.to_str().ok())
                    .is_some_and(|value| value.contains("text/html"))
            {
                auth::login_redirect(req.uri())
            } else {
                unauthorized()
            };
        }
        return static_file(root, req).await;
    }
    StatusCode::NOT_FOUND.into_response()
}

fn unauthorized() -> Response {
    (
        StatusCode::UNAUTHORIZED,
        [(header::WWW_AUTHENTICATE, "Bearer")],
    )
        .into_response()
}

async fn dispatch_route(
    state: &HttpState,
    req: Request,
    handler: String,
    path: String,
    params: HashMap<String, String>,
) -> Response {
    let Ok(_permit) = state.concurrency.try_acquire() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    let (parts, body) = req.into_parts();
    let bytes = match tokio::time::timeout(REQUEST_TIMEOUT, to_bytes(body, MAX_BODY)).await {
        Ok(Ok(bytes)) => bytes,
        Ok(Err(_)) => return StatusCode::PAYLOAD_TOO_LARGE.into_response(),
        Err(_) => return StatusCode::REQUEST_TIMEOUT.into_response(),
    };
    let body = if bytes.is_empty() {
        None
    } else {
        let content_type = parts
            .headers
            .get(header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.split(';').next())
            .unwrap_or("")
            .trim()
            .to_ascii_lowercase();
        if content_type == "application/json" || content_type.ends_with("+json") {
            match serde_json::from_slice(&bytes) {
                Ok(value) => Some(value),
                Err(_) => return StatusCode::BAD_REQUEST.into_response(),
            }
        } else if content_type == "text/plain" || content_type.is_empty() {
            match String::from_utf8(bytes.to_vec()) {
                Ok(value) => Some(Value::String(value)),
                Err(_) => return StatusCode::BAD_REQUEST.into_response(),
            }
        } else {
            return StatusCode::UNSUPPORTED_MEDIA_TYPE.into_response();
        }
    };
    let mut query = MultiMap::new();
    for (key, value) in
        url::form_urlencoded::parse(parts.uri.query().unwrap_or_default().as_bytes())
    {
        query
            .entry(key.into_owned())
            .or_default()
            .push(value.into_owned());
    }
    let mut headers = MultiMap::new();
    for (key, value) in &parts.headers {
        if key != header::AUTHORIZATION && key != header::COOKIE {
            if let Ok(value) = value.to_str() {
                headers
                    .entry(key.to_string())
                    .or_default()
                    .push(value.to_string());
            }
        }
    }
    let request_id = Uuid::new_v4();
    let message = RouteRequest {
        request_id,
        handler,
        request: RequestData {
            method: parts.method.to_string(),
            path,
            params,
            query,
            headers,
            body,
        },
    };
    let (sender, receiver) = oneshot::channel();
    if let Ok(mut requests) = state.pending.lock() {
        requests.insert(request_id, sender);
    } else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    }
    let _pending = PendingRequest {
        state,
        id: request_id,
    };
    if state.channel.send(message).is_err() {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    }
    match tokio::time::timeout(REQUEST_TIMEOUT, receiver).await {
        Ok(Ok(Some(response))) => format_response(response, parts.method == Method::HEAD)
            .unwrap_or_else(|| StatusCode::INTERNAL_SERVER_ERROR.into_response()),
        Ok(Ok(None)) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
        Ok(Err(_)) => StatusCode::SERVICE_UNAVAILABLE.into_response(),
        Err(_) => StatusCode::GATEWAY_TIMEOUT.into_response(),
    }
}

struct PendingRequest<'a> {
    state: &'a HttpState,
    id: Uuid,
}
impl Drop for PendingRequest<'_> {
    fn drop(&mut self) {
        if let Ok(mut pending) = self.state.pending.lock() {
            pending.remove(&self.id);
        }
    }
}

fn format_response(value: RouteResponse, head: bool) -> Option<Response> {
    let status = StatusCode::from_u16(value.status)
        .ok()
        .filter(|status| (200..=599).contains(&status.as_u16()))?;
    let mut response = if head
        || matches!(
            status,
            StatusCode::NO_CONTENT | StatusCode::RESET_CONTENT | StatusCode::NOT_MODIFIED
        ) {
        status.into_response()
    } else {
        match value.body {
            None => status.into_response(),
            Some(Value::String(text)) => (status, text).into_response(),
            Some(json) => (status, Json(json)).into_response(),
        }
    };
    for (name, value) in value.headers {
        let name = HeaderName::from_bytes(name.as_bytes()).ok()?;
        if matches!(
            name.as_str(),
            "set-cookie"
                | "content-length"
                | "transfer-encoding"
                | "connection"
                | "upgrade"
                | "trailer"
                | "keep-alive"
        ) || name.as_str().starts_with("access-control-")
        {
            return None;
        }
        response
            .headers_mut()
            .insert(name, HeaderValue::from_str(&value).ok()?);
    }
    Some(response)
}

async fn static_file(root: &Path, req: Request) -> Response {
    let path = req.uri().path();
    let mut candidate = root.to_path_buf();
    for part in path.trim_start_matches('/').split_terminator('/') {
        let Ok(decoded) = percent_encoding::percent_decode_str(part).decode_utf8() else {
            return StatusCode::NOT_FOUND.into_response();
        };
        if decoded.is_empty()
            || decoded.starts_with('.')
            || decoded.ends_with('.')
            || decoded.ends_with(' ')
            || decoded.contains(['/', '\\', ':', '\0'])
        {
            return StatusCode::NOT_FOUND.into_response();
        }
        candidate.push(decoded.as_ref());
    }
    let Ok(mut file) = tokio::fs::canonicalize(candidate).await else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if !file.starts_with(root) {
        return StatusCode::NOT_FOUND.into_response();
    }
    if tokio::fs::metadata(&file)
        .await
        .is_ok_and(|meta| meta.is_dir())
    {
        if !path.ends_with('/') {
            let suffix = req
                .uri()
                .query()
                .map_or(String::new(), |query| format!("?{query}"));
            return Redirect::permanent(&format!("/{}/{}", path.trim_matches('/'), suffix))
                .into_response();
        }
        let Ok(index) = tokio::fs::canonicalize(file.join("index.html")).await else {
            return StatusCode::NOT_FOUND.into_response();
        };
        file = index;
    }
    if !file.starts_with(root) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let Ok(metadata) = tokio::fs::metadata(&file).await else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if !metadata.is_file() {
        return StatusCode::NOT_FOUND.into_response();
    }
    let mime = mime_guess::from_path(&file)
        .first_or_octet_stream()
        .to_string();
    let body = if req.method() == Method::HEAD {
        Body::empty()
    } else {
        let Ok(file) = tokio::fs::File::open(file).await else {
            return StatusCode::NOT_FOUND.into_response();
        };
        Body::from_stream(ReaderStream::new(file))
    };
    (
        [
            (header::CONTENT_TYPE, mime),
            (header::CONTENT_LENGTH, metadata.len().to_string()),
        ],
        body,
    )
        .into_response()
}
